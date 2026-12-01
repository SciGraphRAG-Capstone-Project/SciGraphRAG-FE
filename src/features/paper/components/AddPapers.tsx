import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, InputNumber, Modal, Select, Space, Table, Upload } from 'antd';
import { canResearch } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import type { Batch, Candidate, ImportMethod } from '@/entities/paper/types';
import { ApiError } from '@/shared/api/client';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { uploadLimitBytes } from '@/shared/lib/client-config';
import { displayLabel } from '@/shared/lib/presentation';
import { paperApi } from '../api';
import { paperErrorTitle } from '../model/ingestion-feedback';

type InputMethod = 'UPLOAD_PDF' | 'DOI' | 'ARXIV_ID' | 'SEARCH';
type UploadState = 'SELECTED' | 'UPLOADING' | 'CREATED' | 'REUSED' | 'REPLAYED' | 'FAILED';
type UploadItem = {
  id: string;
  key: string;
  file: File;
  status: UploadState;
  error?: string;
};
type ImportValues = {
  reference?: string;
  query?: string;
  yearFrom?: number;
  yearTo?: number;
};
const MAX_UPLOAD_FILES = 20;
const MAX_CONCURRENT_UPLOADS = 4;

export type BatchReferenceDetails = {
  title: string;
  doi?: string;
  arxivId?: string;
};

async function runWithConcurrency<T>(items: T[], worker: (item: T) => Promise<void>) {
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(MAX_CONCURRENT_UPLOADS, items.length) }, async () => {
      while (cursor < items.length) {
        const item = items[cursor++];
        await worker(item);
      }
    }),
  );
}

export function AddPapers({
  onBatchAccepted,
}: {
  onBatchAccepted: (batch: Batch, references: Record<string, BatchReferenceDetails>) => void;
}) {
  const project = useProject();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<InputMethod>('UPLOAD_PDF');
  const uploadsRef = useRef<UploadItem[]>([]);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [fileError, setFileError] = useState('');
  const fileAttempt = useRef(crypto.randomUUID());
  const [selected, setSelected] = useState<string[]>([]);
  const pendingBatchReferences = useRef<Record<string, BatchReferenceDetails>>({});
  const [form] = Form.useForm<ImportValues>();
  const canIngest = canResearch(project, 'PAPER_INGEST');
  const canSearch = canResearch(project, 'PAPER_SEARCH');
  const methods: { value: InputMethod; label: string }[] = [
    ...(canIngest
      ? [
          { value: 'UPLOAD_PDF' as const, label: 'Upload PDF' },
          { value: 'DOI' as const, label: 'DOI' },
          { value: 'ARXIV_ID' as const, label: 'arXiv ID' },
        ]
      : []),
    ...(canSearch ? [{ value: 'SEARCH' as const, label: 'Search papers' }] : []),
  ];
  const method = methods.some((option) => option.value === selectedMethod)
    ? selectedMethod
    : (methods[0]?.value ?? 'SEARCH');
  function updateUploads(update: (current: UploadItem[]) => UploadItem[]) {
    const next = update(uploadsRef.current);
    uploadsRef.current = next;
    setUploads(next);
  }
  const uploadMany = useMutation({
    mutationFn: async (items: UploadItem[]) => {
      await runWithConcurrency(items, async (item) => {
        updateUploads((current) =>
          current.map((entry) =>
            entry.id === item.id ? { ...entry, status: 'UPLOADING', error: undefined } : entry,
          ),
        );
        try {
          const result = await paperApi.upload(project.id, item.file, item.key);
          updateUploads((current) =>
            current.map((entry) =>
              entry.id === item.id ? { ...entry, status: result.outcome } : entry,
            ),
          );
        } catch (error) {
          updateUploads((current) =>
            current.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    status: 'FAILED',
                    error:
                      paperErrorTitle(error) ??
                      (error instanceof Error ? error.message : 'Upload failed. Try again.'),
                  }
                : entry,
            ),
          );
        }
      });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['project', project.id, 'papers'] });
    },
  });
  const search = useMutation({
    mutationFn: (input: ImportValues) => {
      if (!canSearch) throw new ApiError('PERMISSION_DENIED', 403);
      return paperApi.search(project.id, {
        query: input.query!.trim(),
        yearFrom: input.yearFrom ?? undefined,
        yearTo: input.yearTo ?? undefined,
        sources: ['SEMANTIC_SCHOLAR'],
      });
    },
  });
  const ingest = useCommand(
    async (input: ImportValues & { method: ImportMethod; attempt: string }, key) => {
      if (!canIngest) throw new ApiError('PERMISSION_DENIED', 403);
      return paperApi.ingest(
        project.id,
        {
          method: input.method,
          reference: input.reference!.trim(),
        },
        key,
      );
    },
    async () => {
      setSelected([]);
      await client.invalidateQueries({ queryKey: ['project', project.id, 'papers'] });
    },
  );
  const batch = useCommand(
    (items: { method: ImportMethod; reference: string }[], key) => {
      if (!canIngest) throw new ApiError('PERMISSION_DENIED', 403);
      return paperApi.startBatch(project.id, items, key);
    },
    (result) => {
      onBatchAccepted(result, pendingBatchReferences.current);
      pendingBatchReferences.current = {};
      setSelected([]);
    },
  );
  const busy = uploadMany.isPending || ingest.isPending || search.isPending || batch.isPending;
  useServerValidation(form, ingest.error ?? search.error ?? batch.error, [
    'reference',
    'query',
    'yearFrom',
    'yearTo',
  ]);
  function submit(values: ImportValues) {
    if (busy) return;
    ingest.reset();
    batch.reset();
    if (method === 'UPLOAD_PDF') {
      const pending = uploadsRef.current.filter(
        (item) => item.status === 'SELECTED' || item.status === 'FAILED',
      );
      if (!pending.length) {
        setFileError('Choose one or more machine-readable PDF files.');
        return;
      }
      setFileError('');
      uploadMany.mutate(pending);
    } else if (method === 'SEARCH') {
      setSelected([]);
      search.mutate(values);
    } else {
      if (values.reference!.trim().split(/\r?\n/).filter(Boolean).length > 1) {
        form.setFields([
          { name: 'reference', errors: ['For multiple references, use Start reference batch.'] },
        ]);
        return;
      }
      ingest.mutate({
        ...values,
        reference: values.reference?.trim(),
        method: method as ImportMethod,
        attempt: fileAttempt.current,
      });
    }
  }
  if (!canIngest && !canSearch) return null;
  return (
    <>
      <Button
        type="primary"
        onClick={() => {
          ingest.reset();
          batch.reset();
          setOpen(true);
        }}
      >
        Add papers
      </Button>
      <Modal
        title="Add scientific papers"
        width={760}
        open={open && (canIngest || canSearch)}
        closable={!busy}
        mask={{ closable: !busy }}
        keyboard={!busy}
        destroyOnHidden
        footer={null}
        onCancel={() => {
          setOpen(false);
          form.resetFields();
          updateUploads(() => []);
          setFileError('');
          uploadMany.reset();
          ingest.reset();
          batch.reset();
          search.reset();
          setSelected([]);
        }}
      >
        <div className="page-stack">
          <p>Ingestion validates sources. It does not start a graph build.</p>
          {method !== 'UPLOAD_PDF' && (
            <p className="muted small">
              Import requires a matching arXiv PDF with verified CC BY or CC0 rights. Other sources
              can be added by uploading a PDF you are allowed to share.
            </p>
          )}
          <Select
            aria-label="Ingestion method"
            value={method}
            disabled={busy}
            onChange={(value) => {
              setSelectedMethod(value);
              form.resetFields();
              updateUploads(() => []);
              setFileError('');
              uploadMany.reset();
              batch.reset();
              ingest.reset();
              search.reset();
              setSelected([]);
            }}
            options={methods}
          />
          <Form
            name="paper-ingestion"
            form={form}
            layout="vertical"
            disabled={busy}
            onFinish={submit}
          >
            {method === 'UPLOAD_PDF' ? (
              <>
                <Upload
                  accept=".pdf,application/pdf"
                  multiple
                  disabled={busy}
                  fileList={[]}
                  showUploadList={false}
                  beforeUpload={(next) => {
                    if (
                      !next.name.toLowerCase().endsWith('.pdf') ||
                      (next.type && next.type !== 'application/pdf')
                    ) {
                      setFileError('Choose a PDF file.');
                      return Upload.LIST_IGNORE;
                    }
                    if (uploadLimitBytes && next.size > uploadLimitBytes) {
                      setFileError('This PDF exceeds the configured upload limit.');
                      return Upload.LIST_IGNORE;
                    }
                    if (uploadsRef.current.length >= MAX_UPLOAD_FILES) {
                      setFileError(`Choose at most ${MAX_UPLOAD_FILES} PDF files at a time.`);
                      return Upload.LIST_IGNORE;
                    }
                    const duplicate = uploadsRef.current.some(
                      (item) =>
                        item.file.name === next.name &&
                        item.file.size === next.size &&
                        item.file.lastModified === next.lastModified,
                    );
                    if (duplicate) {
                      setFileError(`${next.name} is already selected.`);
                      return Upload.LIST_IGNORE;
                    }
                    updateUploads((current) => [
                      ...current,
                      {
                        id: crypto.randomUUID(),
                        key: crypto.randomUUID(),
                        file: next,
                        status: 'SELECTED',
                      },
                    ]);
                    setFileError('');
                    uploadMany.reset();
                    return false;
                  }}
                >
                  <Button>Choose PDFs</Button>
                </Upload>
                {fileError && <Alert role="alert" type="error" title={fileError} />}
                {uploads.length > 0 && (
                  <Table<UploadItem>
                    aria-label="Selected PDF files"
                    rowKey="id"
                    size="small"
                    pagination={false}
                    dataSource={uploads}
                    columns={[
                      {
                        title: 'PDF file',
                        render: (_, item) => (
                          <div>
                            <div>{item.file.name}</div>
                            <div className="muted small">
                              {(item.file.size / 1024 / 1024).toFixed(1)} MB
                            </div>
                          </div>
                        ),
                      },
                      {
                        title: 'Result',
                        render: (_, item) => (
                          <div>
                            <div>{item.status}</div>
                            {item.error && <div className="muted small">{item.error}</div>}
                          </div>
                        ),
                      },
                      {
                        title: 'Action',
                        width: 100,
                        render: (_, item) => (
                          <Button
                            size="small"
                            disabled={busy}
                            onClick={() => {
                              updateUploads((current) =>
                                current.filter((entry) => entry.id !== item.id),
                              );
                              setFileError('');
                              uploadMany.reset();
                            }}
                          >
                            Remove
                          </Button>
                        ),
                      },
                    ]}
                  />
                )}
                <p className="muted small">
                  Machine-readable text is required. Scanned-only PDFs cannot be processed; OCR is
                  unavailable.
                </p>
                <p className="muted small">
                  Select up to {MAX_UPLOAD_FILES} PDFs. Up to {MAX_CONCURRENT_UPLOADS} files upload
                  at once; each file has an independent result.
                </p>
                <p className="muted small">
                  Uploaded papers can be downloaded by all active members of this Project.
                </p>
              </>
            ) : method === 'SEARCH' ? (
              <>
                <Form.Item
                  label="Keywords"
                  name="query"
                  rules={[{ required: true, min: 2, max: 1000 }]}
                >
                  <Input />
                </Form.Item>
                <Space align="start" wrap>
                  <Form.Item label="Year from" name="yearFrom">
                    <InputNumber min={1000} max={3000} precision={0} />
                  </Form.Item>
                  <Form.Item
                    label="Year to"
                    name="yearTo"
                    dependencies={['yearFrom']}
                    rules={[
                      {
                        validator: (_, value: number | undefined) =>
                          !value ||
                          !form.getFieldValue('yearFrom') ||
                          value >= form.getFieldValue('yearFrom')
                            ? Promise.resolve()
                            : Promise.reject(new Error('End year must follow start year.')),
                      },
                    ]}
                  >
                    <InputNumber min={1000} max={3000} precision={0} />
                  </Form.Item>
                </Space>
                <p className="muted small">Search metadata from Semantic Scholar.</p>
              </>
            ) : (
              <Form.Item
                label={
                  method === 'DOI' ? 'DOI references — one per line' : 'arXiv IDs — one per line'
                }
                name="reference"
                rules={[
                  { required: true, whitespace: true },
                  {
                    validator: (_, value: string | undefined) => {
                      const lines =
                        value
                          ?.split('\n')
                          .map((line) => line.trim())
                          .filter(Boolean) ?? [];
                      return lines.length > 100 || lines.some((line) => line.length > 2000)
                        ? Promise.reject(
                            new Error('Provide 1–100 references, each at most 2,000 characters.'),
                          )
                        : Promise.resolve();
                    },
                  },
                ]}
              >
                <Input.TextArea rows={4} />
              </Form.Item>
            )}
            <Space wrap>
              <Button
                type="primary"
                htmlType="submit"
                loading={uploadMany.isPending || search.isPending || ingest.isPending}
                disabled={
                  busy ||
                  (method === 'SEARCH' ? !canSearch : !canIngest) ||
                  (method === 'UPLOAD_PDF' &&
                    !uploads.some((item) => item.status === 'SELECTED' || item.status === 'FAILED'))
                }
              >
                {method === 'SEARCH'
                  ? 'Search candidates'
                  : method === 'UPLOAD_PDF'
                    ? uploads.some((item) => item.status === 'FAILED')
                      ? `Retry failed PDFs (${uploads.filter((item) => item.status === 'FAILED').length})`
                      : `Upload selected PDFs (${uploads.filter((item) => item.status === 'SELECTED').length})`
                    : 'Ingest single paper'}
              </Button>
              {canIngest && method !== 'SEARCH' && method !== 'UPLOAD_PDF' && (
                <Button
                  loading={batch.isPending}
                  disabled={busy || !canIngest}
                  onClick={() => {
                    ingest.reset();
                    void form
                      .validateFields()
                      .then((values) => {
                        const references = values
                          .reference!.split('\n')
                          .map((line) => line.trim())
                          .filter(Boolean);
                        pendingBatchReferences.current = {};
                        batch.mutate(
                          references.map((reference) => ({
                            method: method as ImportMethod,
                            reference,
                          })),
                        );
                      })
                      .catch(() => undefined);
                  }}
                >
                  Start reference batch
                </Button>
              )}
            </Space>
          </Form>
          <MutationFeedback
            error={ingest.error ?? batch.error ?? search.error}
            errorTitle={paperErrorTitle(
              ingest.error ?? batch.error ?? search.error,
              Boolean(batch.error),
            )}
            success={
              ingest.isSuccess &&
              (ingest.data.outcome === 'REUSED'
                ? 'This paper already exists in the Project Library. The existing paper was reused; no duplicate was created.'
                : ingest.data.outcome === 'REPLAYED'
                  ? 'This ingestion request was already completed. The existing result was returned.'
                  : `Paper added successfully (${ingest.data.status}). Refresh the Library for finalized sources.`)
            }
          />
          {!uploadMany.isPending &&
            uploads.some((item) =>
              ['CREATED', 'REUSED', 'REPLAYED', 'FAILED'].includes(item.status),
            ) && (
              <Alert
                role="status"
                type={uploads.some((item) => item.status === 'FAILED') ? 'warning' : 'success'}
                title={`${uploads.filter((item) => item.status === 'CREATED').length} created · ${uploads.filter((item) => item.status === 'REUSED').length} reused · ${uploads.filter((item) => item.status === 'REPLAYED').length} replayed · ${uploads.filter((item) => item.status === 'FAILED').length} failed`}
              />
            )}
          {search.data && (
            <>
              <Table<Candidate>
                rowKey="candidateId"
                dataSource={search.data}
                pagination={false}
                rowSelection={
                  canIngest
                    ? {
                        selectedRowKeys: selected,
                        onChange: (keys) => setSelected(keys.map(String)),
                        getCheckboxProps: (item) => ({
                          disabled: busy || item.fullTextAvailability === 'UNAVAILABLE',
                        }),
                      }
                    : undefined
                }
                columns={[
                  { title: 'Candidate', dataIndex: 'title' },
                  { title: 'Source', dataIndex: 'source', render: displayLabel },
                  { title: 'Full text', dataIndex: 'fullTextAvailability' },
                ]}
              />
              {canIngest && (
                <Button
                  type="primary"
                  loading={ingest.isPending || batch.isPending}
                  disabled={busy || !selected.length || selected.length > 100}
                  onClick={() => {
                    ingest.reset();
                    batch.reset();
                    if (selected.length === 1) {
                      ingest.mutate({
                        method: 'SEARCH_CANDIDATE',
                        reference: selected[0],
                        attempt: fileAttempt.current,
                      });
                    } else {
                      pendingBatchReferences.current = Object.fromEntries(
                        (search.data ?? [])
                          .filter((candidate) => selected.includes(candidate.candidateId))
                          .map((candidate) => [
                            candidate.candidateId,
                            {
                              title: candidate.title,
                              doi: candidate.doi,
                              arxivId: candidate.arxivId,
                            },
                          ]),
                      );
                      batch.mutate(
                        selected.map((reference) => ({ method: 'SEARCH_CANDIDATE', reference })),
                      );
                    }
                  }}
                >
                  Ingest selected candidates ({selected.length})
                </Button>
              )}
            </>
          )}
          {batch.isSuccess && (
            <Alert
              role="status"
              type="success"
              title="Batch accepted. Progress is available in the Library."
            />
          )}
          <p className="muted small">
            Each item has its own outcome. Successful papers remain if another item fails or the
            batch is cancelled.
          </p>
        </div>
      </Modal>
    </>
  );
}
