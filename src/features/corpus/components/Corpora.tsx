import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, Drawer, Empty, Form, Input, Modal, Space, Table, Tag } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { usePreviewProjects } from '@/entities/project';
import { usePreviewCorpora, type PreviewCorpus as Corpus } from '@/entities/corpus';
import { demoPapers } from '@/entities/paper/demo';
import { PreviewFeedback, PreviewPage } from '@/shared/components/PreviewPage';

export function Corpora() {
  const { activeProject } = usePreviewProjects();
  const { corpora, setCorpora } = usePreviewCorpora(activeProject.id);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [editId, setEditId] = useState<string>();
  const [formOpen, setFormOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [removing, setRemoving] = useState<Corpus>();
  const [feedback, setFeedback] = useState('');
  const [form] = Form.useForm<{ name: string; description: string }>();
  const selected = corpora.find((corpus) => corpus.id === selectedId);
  const editable = activeProject.status === 'Active';
  return (
    <PreviewPage
      title="Paper collections"
      description={`${activeProject.name} · Organize sources into focused corpora.`}
      actions={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          disabled={!editable}
          onClick={() => {
            form.resetFields();
            setEditId(undefined);
            setFormOpen(true);
          }}
        >
          New corpus
        </Button>
      }
    >
      <Alert
        showIcon
        type="info"
        title={`Topic profile v${activeProject.profileVersion} · ${activeProject.topic}`}
        description="Adding a paper starts intake. Topic validation and readable source preparation determine whether it can contribute to a graph."
      />
      <div className="preview-toolbar">
        <Input
          aria-label="Search corpora"
          prefix={<SearchOutlined />}
          placeholder="Search collections"
          allowClear
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Link to="/papers">Open the paper library →</Link>
        <Link to="/builds">Inspect graph builds →</Link>
      </div>
      <div className="card-grid">
        {corpora
          .filter((corpus) => corpus.name.toLowerCase().includes(query.trim().toLowerCase()))
          .map((corpus) => (
            <article className="surface panel project-card" key={corpus.id}>
              <div>
                <Tag>{corpus.paperIds.length} papers</Tag>
                <h2 style={{ marginTop: 16 }}>{corpus.name}</h2>
              </div>
              <p>{corpus.description}</p>
              <footer>
                <Button onClick={() => setSelectedId(corpus.id)}>View collection</Button>
                <Space>
                  <Button
                    disabled={!editable}
                    onClick={() => {
                      setEditId(corpus.id);
                      form.setFieldsValue(corpus);
                      setFormOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                  <Button danger disabled={!editable} onClick={() => setRemoving(corpus)}>
                    Delete
                  </Button>
                </Space>
              </footer>
            </article>
          ))}
      </div>
      {!corpora.filter((corpus) => corpus.name.toLowerCase().includes(query.trim().toLowerCase()))
        .length && (
        <section className="surface panel">
          <Empty
            description={
              query ? 'No collections match your search' : 'Start your first paper collection'
            }
          />
        </section>
      )}
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title={editId ? 'Edit corpus' : 'Create a corpus'}
        open={formOpen}
        onCancel={() => setFormOpen(false)}
        onOk={() => form.submit()}
        okText="Apply preview"
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => {
            values = { name: values.name.trim(), description: values.description?.trim() ?? '' };
            if (
              corpora.some(
                (corpus) =>
                  corpus.id !== editId &&
                  corpus.name.toLowerCase() === values.name.trim().toLowerCase(),
              )
            ) {
              form.setFields([
                {
                  name: 'name',
                  errors: ['A collection with this name already exists in this view.'],
                },
              ]);
              return;
            }
            setCorpora((current) =>
              editId
                ? current.map((corpus) =>
                    corpus.id === editId ? { ...corpus, ...values } : corpus,
                  )
                : [...current, { ...values, id: crypto.randomUUID(), paperIds: [] }],
            );
            setFeedback(
              editId
                ? 'Collection details updated in this view.'
                : 'An empty sample collection was added to this view.',
            );
            setFormOpen(false);
          }}
        >
          <Form.Item
            name="name"
            label="Corpus name"
            rules={[{ required: true, whitespace: true, message: 'Enter a collection name.' }]}
          >
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>
      <Drawer
        title={selected?.name ?? 'Collection'}
        open={Boolean(selected)}
        onClose={() => setSelectedId(undefined)}
        size={700}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {selected && (
          <div className="page-stack">
            <p className="muted">{selected.description}</p>
            <Button
              type="primary"
              disabled={!editable}
              onClick={() => navigate(`/papers?corpus=${selected.id}`)}
            >
              Open library & intake preview
            </Button>
            <Table
              rowKey="id"
              dataSource={demoPapers.filter((paper) => selected.paperIds.includes(paper.id))}
              pagination={false}
              scroll={{ x: 500 }}
              columns={[
                {
                  title: 'Paper',
                  dataIndex: 'title',
                  render: (title: string, paper) => <Link to={`/papers/${paper.id}`}>{title}</Link>,
                },
                {
                  title: 'Status',
                  dataIndex: 'status',
                  render: (status: string) => <Tag>{status}</Tag>,
                },
                {
                  title: 'Collection',
                  render: (_, paper) => (
                    <Button
                      disabled={!editable}
                      onClick={() => {
                        setCorpora((current) =>
                          current.map((corpus) =>
                            corpus.id === selected.id
                              ? {
                                  ...corpus,
                                  paperIds: corpus.paperIds.filter((id) => id !== paper.id),
                                }
                              : corpus,
                          ),
                        );
                        setFeedback(
                          'Paper removed from this sample collection. Its source and historical evidence were retained.',
                        );
                      }}
                    >
                      Remove
                    </Button>
                  ),
                },
              ]}
            />
            <p className="muted small">
              Collection membership preview. No source file is deleted when a paper is removed.
            </p>
          </div>
        )}
      </Drawer>
      <Modal
        title={`Delete ${removing?.name ?? 'corpus'}?`}
        open={Boolean(removing)}
        onCancel={() => setRemoving(undefined)}
        okText="Preview deletion"
        okButtonProps={{ danger: true }}
        onOk={() => {
          setCorpora((current) => current.filter((corpus) => corpus.id !== removing?.id));
          if (selectedId === removing?.id) setSelectedId(undefined);
          setFeedback(
            'Collection removed from this view. No source papers or research history were deleted.',
          );
          setRemoving(undefined);
        }}
      >
        <p>
          Remove this sample collection while retaining its papers and historical graph evidence.
        </p>
      </Modal>
    </PreviewPage>
  );
}
