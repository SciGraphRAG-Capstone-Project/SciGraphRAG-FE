import { useState } from 'react';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Upload,
  type UploadFile,
} from 'antd';
import { FileTextOutlined, InboxOutlined, PlusOutlined } from '@ant-design/icons';
import { demoPapers, type DemoPaper } from '@/entities/paper/demo';
import { PageHeading } from '@/shared/components/PageHeading';
import '../paper.css';

const statusColors: Record<DemoPaper['status'], string> = {
  Ready: 'green',
  Processing: 'blue',
  'Needs attention': 'orange',
};
type ImportMethod = 'pdf' | 'arxiv';
interface ImportValues {
  identifier?: string;
}

export function PaperLibrary() {
  const [query, setQuery] = useState('');
  const [corpus, setCorpus] = useState('all');
  const [selected, setSelected] = useState<DemoPaper>();
  const [importOpen, setImportOpen] = useState(false);
  const [method, setMethod] = useState<ImportMethod>('pdf');
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [importNotice, setImportNotice] = useState('');
  const [fileError, setFileError] = useState('');
  const [form] = Form.useForm<ImportValues>();
  const normalizedQuery = query.trim().toLowerCase();
  const papers = demoPapers.filter(
    (paper) =>
      (corpus === 'all' || corpus === paper.topic) &&
      `${paper.title} ${paper.authors} ${paper.year}`.toLowerCase().includes(normalizedQuery),
  );

  function openImport() {
    setMethod('pdf');
    setFiles([]);
    setImportNotice('');
    setFileError('');
    form.resetFields();
    setImportOpen(true);
  }

  function previewImport(values: ImportValues) {
    if (method === 'pdf' && files.length === 0) return;
    setImportNotice(
      method === 'pdf'
        ? `${files.length} PDF ${files.length === 1 ? 'file selected' : 'files selected'} for preview. Nothing was uploaded or added to your library.`
        : `Import preview for arXiv ${values.identifier?.trim()}. Nothing was fetched or added to your library.`,
    );
  }

  return (
    <div className="page-stack paper-library">
      <PageHeading
        title="Paper library"
        description="Your source collection, ready to read and connect."
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={openImport}>
            Add papers
          </Button>
        }
      />
      <section className="surface" aria-label="Paper collection">
        <div className="table-toolbar paper-toolbar">
          <Input.Search
            aria-label="Search papers"
            placeholder="Search titles, authors, or year"
            allowClear
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            style={{ maxWidth: 350 }}
          />
          <Space wrap>
            <span className="paper-record-count">{papers.length} papers</span>
            <Select
              aria-label="Library corpus"
              value={corpus}
              onChange={setCorpus}
              style={{ minWidth: 235 }}
              options={[
                { value: 'all', label: 'All corpora' },
                { value: 'Scientific question answering', label: 'Scientific question answering' },
                { value: 'Evaluation methods', label: 'Evaluation methods' },
              ]}
            />
          </Space>
        </div>
        <Table<DemoPaper>
          rowKey="id"
          dataSource={papers}
          scroll={{ x: 800 }}
          pagination={false}
          locale={{
            emptyText: (
              <div className="paper-empty">
                <FileTextOutlined />
                <h3>No papers found</h3>
                <p>Try another title, author, year, or corpus.</p>
                <Button
                  onClick={() => {
                    setQuery('');
                    setCorpus('all');
                  }}
                >
                  Clear filters
                </Button>
              </div>
            ),
          }}
          columns={[
            {
              title: 'Paper',
              dataIndex: 'title',
              width: 470,
              render: (title: string, paper) => (
                <div className="paper-record">
                  <FileTextOutlined className="paper-document-icon" />
                  <div>
                    <button className="paper-title-button" onClick={() => setSelected(paper)}>
                      {title}
                    </button>
                    <p>{paper.authors}</p>
                  </div>
                </div>
              ),
            },
            { title: 'Year', dataIndex: 'year', width: 90 },
            {
              title: 'Status',
              dataIndex: 'status',
              width: 160,
              render: (status: DemoPaper['status']) => (
                <Tag color={statusColors[status]}>{status}</Tag>
              ),
            },
            {
              title: '',
              key: 'details',
              width: 95,
              render: (_, paper) => (
                <Button
                  size="small"
                  onClick={() => setSelected(paper)}
                  aria-label={`Details for ${paper.title}`}
                >
                  Details
                </Button>
              ),
            },
          ]}
        />
        <div className="paper-library-note">
          Fictional demo papers · sources and passages are provided for interface review.
        </div>
      </section>
      <Drawer
        title="Paper details"
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={540}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {selected && (
          <article className="paper-detail">
            <Tag color={statusColors[selected.status]}>{selected.status}</Tag>
            <h2>{selected.title}</h2>
            <p className="paper-detail-authors">{selected.authors}</p>
            <Descriptions
              column={1}
              size="small"
              items={[
                { key: 'year', label: 'Published', children: selected.year },
                { key: 'corpus', label: 'Corpus', children: selected.topic },
                { key: 'source', label: 'Collection', children: 'Fictional demo research' },
              ]}
            />
            <section>
              <h3>Abstract</h3>
              <p>{selected.abstract}</p>
            </section>
            {selected.status === 'Ready' ? (
              <section>
                <div className="paper-preview-label">
                  <h3>Source preview</h3>
                  <span>Page {selected.page}</span>
                </div>
                <blockquote>{selected.passage}</blockquote>
                <p className="paper-demo-caption">
                  Illustrative passage, not a quotation from a published paper.
                </p>
              </section>
            ) : (
              <Alert
                showIcon
                type={selected.status === 'Processing' ? 'info' : 'warning'}
                title={
                  selected.status === 'Processing'
                    ? 'Evidence is being prepared'
                    : 'A readable document is needed'
                }
                description={
                  selected.status === 'Processing'
                    ? 'This sample previews a paper that is still processing. Its passages are not available yet.'
                    : 'The sample PDF could not be read. Check the document and provide a readable replacement before using it as evidence.'
                }
              />
            )}
          </article>
        )}
      </Drawer>
      <Modal
        title="Add papers"
        open={importOpen}
        onCancel={() => setImportOpen(false)}
        onOk={() => form.submit()}
        okText="Preview import"
        okButtonProps={{ disabled: method === 'pdf' && files.length === 0 }}
        destroyOnHidden
        width={580}
      >
        <div className="paper-import-intro">
          <p>Choose how you would add sources to your collection.</p>
          <Alert
            type="info"
            showIcon
            title="Design preview"
            description="Files and identifiers stay in this browser session. This dialog does not upload, fetch, or process papers."
          />
        </div>
        <Form
          form={form}
          layout="vertical"
          onFinish={previewImport}
          onValuesChange={() => setImportNotice('')}
          requiredMark="optional"
        >
          <Form.Item label="Import method">
            <Select
              aria-label="Import method"
              value={method}
              onChange={(value: ImportMethod) => {
                setMethod(value);
                setImportNotice('');
                setFileError('');
              }}
              options={[
                { value: 'pdf', label: 'Upload PDF files' },
                { value: 'arxiv', label: 'Import from arXiv' },
              ]}
            />
          </Form.Item>
          {method === 'pdf' ? (
            <Form.Item label="PDF files">
              <Upload.Dragger
                accept=".pdf,application/pdf"
                multiple
                maxCount={3}
                fileList={files}
                beforeUpload={(file) => {
                  if (!file.name.toLowerCase().endsWith('.pdf')) {
                    setFileError('Select a PDF file for this preview.');
                    return Upload.LIST_IGNORE;
                  }
                  setFileError('');
                  return false;
                }}
                onChange={({ fileList }) => {
                  setFiles(fileList);
                  setImportNotice('');
                }}
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">Drop papers here, or browse files</p>
                <p className="ant-upload-hint">PDF · up to 3 sample selections · no upload</p>
              </Upload.Dragger>
            </Form.Item>
          ) : (
            <Form.Item
              name="identifier"
              label="arXiv identifier"
              normalize={(value: string) => value.trim()}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: 'Enter an arXiv identifier to preview.',
                },
                {
                  pattern: /^\d{4}\.\d{4,5}(v\d+)?$/,
                  message: 'Use an identifier such as 2601.01234.',
                },
              ]}
            >
              <Input placeholder="e.g. 2601.01234" autoComplete="off" />
            </Form.Item>
          )}
        </Form>
        {fileError && <Alert type="warning" showIcon title={fileError} />}
        {importNotice && (
          <Alert type="info" showIcon title="Sample import preview" description={importNotice} />
        )}
      </Modal>
    </div>
  );
}
