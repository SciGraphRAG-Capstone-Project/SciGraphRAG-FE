import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Upload,
} from 'antd';
import { canResearch } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import type { Batch, Candidate, ImportMethod } from '@/entities/paper/types';
import { ApiError } from '@/shared/api/client';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import {
  uploadLimitBytes,
  uploadStatement,
  uploadStatementVersion,
} from '@/shared/lib/client-config';
import { displayLabel } from '@/shared/lib/presentation';
import { paperApi } from '../api';
import { paperErrorTitle } from '../model/ingestion-feedback';

type InputMethod = 'UPLOAD_PDF' | 'DOI' | 'ARXIV_ID' | 'SEARCH';
type ImportValues = {
  reference?: string;
  query?: string;
  yearFrom?: number;
  yearTo?: number;
  accepted?: boolean;
  requestedAccessLevel?: 'PREVIEW_ONLY' | 'DOWNLOAD_ALLOWED';
};
export function AddPapers({ onBatchAccepted }: { onBatchAccepted: (batch: Batch) => void }) {
  const project = useProject();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<InputMethod>('UPLOAD_PDF');
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState('');
  const fileAttempt = useRef(crypto.randomUUID());
  const [selected, setSelected] = useState<string[]>([]);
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
    async (input: ImportValues & { method: 'UPLOAD_PDF' | ImportMethod; attempt: string }, key) => {
      if (!canIngest) throw new ApiError('PERMISSION_DENIED', 403);
      if (input.method === 'UPLOAD_PDF') {
        if (!file || !uploadStatement || !uploadStatementVersion || input.accepted !== true)
          throw new Error('Upload rights configuration or confirmation is unavailable');
        return paperApi.upload(
          project.id,
          file,
          {
            statementVersion: uploadStatementVersion,
            accepted: true,
            requestedAccessLevel: input.requestedAccessLevel ?? 'PREVIEW_ONLY',
          },
          key,
        );
      }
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
      onBatchAccepted(result);
      setSelected([]);
    },
  );
  const busy = ingest.isPending || search.isPending || batch.isPending;
  useServerValidation(form, ingest.error ?? search.error ?? batch.error, [
    'reference',
    'query',
    'yearFrom',
    'yearTo',
    'requestedAccessLevel',
  ]);
  function submit(values: ImportValues) {
    if (busy) return;
    ingest.reset();
    batch.reset();
    if (method === 'SEARCH') {
      setSelected([]);
      search.mutate(values);
    } else if (method === 'UPLOAD_PDF' && !file) {
      setFileError('Choose a machine-readable PDF file.');
    } else {
      if (
        method !== 'UPLOAD_PDF' &&
        values.reference!.trim().split(/\r?\n/).filter(Boolean).length > 1
      ) {
        form.setFields([
          { name: 'reference', errors: ['For multiple references, use Start reference batch.'] },
        ]);
        return;
      }
      ingest.mutate({
        ...values,
        reference: values.reference?.trim(),
        method,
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
          setFile(undefined);
          setFileError('');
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
              setFile(undefined);
              setFileError('');
              batch.reset();
              ingest.reset();
              search.reset();
              setSelected([]);
            }}
            options={methods}
          />
          <Form
            form={form}
            layout="vertical"
            disabled={busy}
            initialValues={{ requestedAccessLevel: 'PREVIEW_ONLY' }}
            onFinish={submit}
          >
            {method === 'UPLOAD_PDF' ? (
              <>
                <Upload
                  accept=".pdf,application/pdf"
                  maxCount={1}
                  fileList={
                    file ? [{ uid: fileAttempt.current, name: file.name, status: 'done' }] : []
                  }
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
                    fileAttempt.current = crypto.randomUUID();
                    setFile(next);
                    setFileError('');
                    ingest.reset();
                    return false;
                  }}
                  onRemove={() => {
                    setFile(undefined);
                    setFileError('');
                    ingest.reset();
                  }}
                >
                  <Button>Choose PDF</Button>
                </Upload>
                {fileError && <Alert role="alert" type="error" title={fileError} />}
                <p className="muted small">
                  Machine-readable text is required. Scanned-only PDFs cannot be processed; OCR is
                  unavailable.
                </p>
                {uploadStatement && uploadStatementVersion ? (
                  <>
                    <Form.Item
                      name="accepted"
                      valuePropName="checked"
                      rules={[
                        {
                          validator: (_, value) =>
                            value === true
                              ? Promise.resolve()
                              : Promise.reject(
                                  new Error('Confirm your rights to share this source.'),
                                ),
                        },
                      ]}
                    >
                      <Checkbox>{uploadStatement}</Checkbox>
                    </Form.Item>
                    <Form.Item label="Requested content access" name="requestedAccessLevel">
                      <Select
                        options={[
                          { value: 'PREVIEW_ONLY', label: 'Preview within this Project' },
                          {
                            value: 'DOWNLOAD_ALLOWED',
                            label: 'Preview and download — I have redistribution rights',
                          },
                        ]}
                      />
                    </Form.Item>
                  </>
                ) : (
                  <Alert
                    type="info"
                    title="Upload temporarily unavailable"
                    description="The approved sharing-rights statement and version must be configured before upload."
                  />
                )}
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
                loading={search.isPending || ingest.isPending}
                disabled={
                  busy ||
                  (method === 'SEARCH' ? !canSearch : !canIngest) ||
                  (method === 'UPLOAD_PDF' && (!uploadStatement || !uploadStatementVersion))
                }
              >
                {method === 'SEARCH' ? 'Search candidates' : 'Ingest single paper'}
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
              `Ingestion accepted (${ingest.data.status}). Refresh the Library for finalized sources.`
            }
          />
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
