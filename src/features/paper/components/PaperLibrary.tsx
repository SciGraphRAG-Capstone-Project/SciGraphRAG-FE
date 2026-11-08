import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Grid,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Upload,
} from 'antd';
import { canResearch, can } from '@/entities/project/types';
import {
  batchTerminal,
  type Batch,
  type Candidate,
  type ImportMethod,
  type ProjectPaper,
} from '@/entities/paper/types';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import {
  uploadLimitBytes,
  uploadStatement,
  uploadStatementVersion,
} from '@/shared/lib/client-config';
import { paperApi, paperKeys } from '../api';
import { PaperContent } from './PaperContent';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayLabel } from '@/shared/lib/presentation';
type InputMethod = 'UPLOAD_PDF' | ImportMethod | 'SEARCH';
type ImportValues = {
  reference?: string;
  query?: string;
  yearFrom?: number;
  yearTo?: number;
  sources?: string[];
  accepted?: boolean;
  requestedAccessLevel?: 'PREVIEW_ONLY' | 'DOWNLOAD_ALLOWED';
};
export function PaperLibrary() {
  const screens = Grid.useBreakpoint();
  const project = useProject();
  const client = useQueryClient();
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<InputMethod>('UPLOAD_PDF');
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState('');
  const fileAttempt = useRef(crypto.randomUUID());
  const [batchId, setBatchId] = useState<string>();
  const [selected, setSelected] = useState<string[]>([]);
  const [form] = Form.useForm<ImportValues>();
  const query = useQuery({
    queryKey: paperKeys.list(project.id, page),
    queryFn: () => paperApi.list(project.id, page),
  });
  const search = useMutation({
    mutationFn: (input: ImportValues) =>
      paperApi.search(project.id, {
        query: input.query!,
        yearFrom: input.yearFrom,
        yearTo: input.yearTo,
        sources: input.sources,
      }),
  });
  const ingest = useCommand(
    async (
      input: ImportValues & { method: InputMethod; reference?: string; attempt: string },
      key,
    ) => {
      if (input.method === 'UPLOAD_PDF') {
        if (!file || !uploadStatement || !uploadStatementVersion)
          throw new Error('Upload rights configuration is unavailable');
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
        { method: input.method as ImportMethod, reference: input.reference! },
        key,
      );
    },
    async () => {
      await client.invalidateQueries({ queryKey: ['project', project.id, 'papers'] });
    },
  );
  const batch = useCommand(
    (items: { method: ImportMethod; reference: string }[], key) =>
      paperApi.startBatch(project.id, items, key),
    (result) => {
      setBatchId(result.batchId);
      setSelected([]);
    },
  );
  const batchQuery = useQuery({
    queryKey: paperKeys.batch(project.id, batchId ?? ''),
    queryFn: () => paperApi.batch(project.id, batchId!),
    enabled: Boolean(batchId),
    refetchInterval: (q) =>
      q.state.data && !batchTerminal(q.state.data.status) && q.state.dataUpdateCount < 150
        ? 2000
        : false,
    refetchIntervalInBackground: false,
  });
  const cancel = useMutation({
    mutationFn: () => paperApi.cancel(project.id, batchId!),
    onSuccess: (result) => client.setQueryData(paperKeys.batch(project.id, result.batchId), result),
  });
  const batchStatus = batchQuery.data?.status;
  useEffect(() => {
    if (batchStatus && batchTerminal(batchStatus))
      void client.invalidateQueries({ queryKey: ['project', project.id, 'papers'] });
  }, [batchStatus, client, project.id]);
  const canIngest = canResearch(project, 'PAPER_INGEST');
  useServerValidation(form, ingest.error ?? search.error ?? batch.error, [
    'reference',
    'query',
    'yearFrom',
    'yearTo',
    'requestedAccessLevel',
  ]);
  const canSearch = canResearch(project, 'PAPER_SEARCH');
  function submit(values: ImportValues) {
    if (method === 'SEARCH') {
      setSelected([]);
      search.mutate(values);
    } else if (method === 'UPLOAD_PDF' && !file)
      setFileError('Choose a machine-readable PDF file.');
    else ingest.mutate({ ...values, method, attempt: fileAttempt.current });
  }
  return (
    <div className="page-stack">
      <PageHeading
        title="Project paper library"
        description="Validated full-text sources and provenance, directly within your Project."
        actions={
          (canIngest || canSearch) && (
            <Button
              type="primary"
              onClick={() => {
                ingest.reset();
                if (!canIngest) setMethod('SEARCH');
                setOpen(true);
              }}
            >
              Add papers
            </Button>
          )
        }
      />
      <div className="collection-summary">
        <span>
          <strong>{query.data?.page.totalElements ?? '—'}</strong> source papers
        </span>
        <p className="muted small">
          Browse your sources by page. Advanced Library filters and sorting are not available yet.
        </p>
      </div>
      <RemoteState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        <Table<ProjectPaper>
          className="surface mobile-friendly-table"
          rowKey={(item) => item.paper.id}
          dataSource={query.data?.items ?? []}
          scroll={screens.md ? { x: 650 } : undefined}
          pagination={{
            current: page + 1,
            pageSize: 20,
            total: query.data?.page.totalElements ?? 0,
            showSizeChanger: false,
            onChange: (next) => setPage(next - 1),
          }}
          columns={[
            {
              title: 'Paper',
              render: (_, item) => (
                <>
                  <Link
                    className="record-title"
                    to={`/projects/${project.id}/papers/${item.paper.id}`}
                  >
                    {item.paper.title}
                  </Link>
                  <p className="muted small">
                    {item.paper.authors?.join(', ') || 'Authors not provided'} ·{' '}
                    {item.paper.publicationYear ?? 'Year not provided'}
                  </p>
                  <div className="mobile-row-meta">
                    <StatusTag value={item.status} />
                    <span>
                      {displayLabel(item.provenance.accessLevel ?? 'UNKNOWN')} ·{' '}
                      {displayLabel(item.provenance.ingestionMethod)}
                    </span>
                  </div>
                </>
              ),
            },
            {
              title: 'Status',
              responsive: ['md'],
              dataIndex: 'status',
              render: (status) => <StatusTag value={status} />,
            },
            {
              title: 'Content access',
              responsive: ['md'],
              render: (_, item) => (
                <Tag>{displayLabel(item.provenance.accessLevel ?? 'UNKNOWN')}</Tag>
              ),
            },
            {
              title: 'Source',
              responsive: ['md'],
              render: (_, item) => displayLabel(item.provenance.ingestionMethod),
            },
          ]}
        />
      </RemoteState>
      {batchId && (
        <section className="surface panel">
          <h2>Ingestion progress</h2>
          <RemoteState
            pending={batchQuery.isPending}
            error={batchQuery.error}
            retry={() => {
              void batchQuery.refetch();
            }}
          >
            {batchQuery.data && <BatchProgress batch={batchQuery.data} />}
          </RemoteState>
          <Space wrap>
            <Button
              onClick={() => {
                void batchQuery.refetch();
              }}
            >
              Refresh progress
            </Button>
            {batchQuery.data &&
              !batchTerminal(batchQuery.data.status) &&
              canResearch(project, 'PAPER_INGEST_CANCEL') && (
                <Button
                  loading={cancel.isPending}
                  disabled={batchQuery.data.status === 'CANCEL_REQUESTED'}
                  onClick={() => cancel.mutate()}
                >
                  Request cancellation
                </Button>
              )}
          </Space>
          <MutationFeedback error={cancel.error} />
        </section>
      )}
      <Modal
        title="Add scientific papers"
        width={760}
        open={open}
        destroyOnHidden
        footer={null}
        onCancel={() => {
          setOpen(false);
          form.resetFields();
          setFile(undefined);
          search.reset();
          setSelected([]);
        }}
      >
        <div className="page-stack">
          <p>Ingestion validates sources. It does not start a graph build.</p>
          <Select
            aria-label="Ingestion method"
            value={method}
            onChange={(value) => {
              setMethod(value);
              form.resetFields();
              setFile(undefined);
              ingest.reset();
              search.reset();
              setSelected([]);
            }}
            options={[
              { value: 'UPLOAD_PDF', label: 'Upload PDF', disabled: !canIngest },
              { value: 'DOI', label: 'DOI', disabled: !canIngest },
              { value: 'ARXIV_ID', label: 'arXiv ID', disabled: !canIngest },
              { value: 'PAPER_URL', label: 'Paper URL', disabled: !canIngest },
              { value: 'SEARCH', label: 'Search papers', disabled: !canSearch },
            ]}
          />
          <Form
            form={form}
            layout="vertical"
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
                    <InputNumber min={1000} max={3000} />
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
                    <InputNumber min={1000} max={3000} />
                  </Form.Item>
                </Space>
                <Form.Item label="Sources (optional)" name="sources">
                  <Select mode="tags" maxCount={20} />
                </Form.Item>
              </>
            ) : (
              <Form.Item
                label={
                  method === 'DOI'
                    ? 'DOI references — one per line'
                    : method === 'ARXIV_ID'
                      ? 'arXiv IDs — one per line'
                      : 'Paper URLs — one per line'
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
                  (method === 'SEARCH' ? !canSearch : !canIngest) ||
                  (method === 'UPLOAD_PDF' && (!uploadStatement || !uploadStatementVersion)) ||
                  (method === 'SEARCH' && !can(project, 'PAPER_SEARCH'))
                }
                onClick={
                  method !== 'SEARCH' && method !== 'UPLOAD_PDF'
                    ? (event) => {
                        const reference: string = form.getFieldValue('reference') ?? '';
                        if (reference.trim().split('\n').filter(Boolean).length > 1) {
                          event.preventDefault();
                          form.setFields([
                            {
                              name: 'reference',
                              errors: ['For multiple references, use Start reference batch.'],
                            },
                          ]);
                        }
                      }
                    : undefined
                }
              >
                {method === 'SEARCH' ? 'Search candidates' : 'Ingest single paper'}
              </Button>
              {method !== 'SEARCH' && method !== 'UPLOAD_PDF' && (
                <Button
                  loading={batch.isPending}
                  disabled={!canIngest}
                  onClick={() => {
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
                rowSelection={{
                  selectedRowKeys: selected,
                  onChange: (keys) => setSelected(keys.map(String)),
                  getCheckboxProps: (item) => ({
                    disabled: item.fullTextAvailability === 'UNAVAILABLE',
                  }),
                }}
                columns={[
                  { title: 'Candidate', dataIndex: 'title' },
                  { title: 'Source', dataIndex: 'source' },
                  { title: 'Full text', dataIndex: 'fullTextAvailability' },
                ]}
              />
              <Button
                type="primary"
                loading={batch.isPending}
                disabled={!selected.length || selected.length > 100 || !canIngest}
                onClick={() =>
                  batch.mutate(
                    selected.map((reference) => ({ method: 'SEARCH_CANDIDATE', reference })),
                  )
                }
              >
                Ingest selected candidates ({selected.length})
              </Button>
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
    </div>
  );
}
function BatchProgress({ batch }: { batch: Batch }) {
  return (
    <>
      <p>
        <StatusTag value={batch.status} /> {batch.completedItems} of {batch.totalItems} complete
      </p>
      {batch.status === 'CANCEL_REQUESTED' && (
        <p>Cancellation is pending. Items already finalizing may complete safely.</p>
      )}
      <Table
        rowKey="itemId"
        dataSource={batch.items}
        pagination={false}
        scroll={{ x: 500 }}
        columns={[
          { title: 'Reference', dataIndex: 'reference' },
          { title: 'Status', dataIndex: 'status' },
          { title: 'Outcome', dataIndex: 'outcomeCode' },
        ]}
      />
    </>
  );
}
export { PaperContent };
