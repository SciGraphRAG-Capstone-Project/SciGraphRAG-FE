import { useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import { FolderOpenOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import {
  usePreviewProjects,
  type PreviewProject,
  type PreviewTopicProfile,
} from '@/entities/project';
import { PreviewFeedback, PreviewPage, StatGrid } from '@/shared/components/PreviewPage';
import { useRouteProject } from '../model/useRouteProject';

const domains = [
  'Computer science / Artificial intelligence',
  'Computer science / Information retrieval',
  'Biology / Molecular biology',
  'Environmental science / Climate science',
];
type ProjectInput = Pick<
  PreviewProject,
  'name' | 'description' | 'domain' | 'topic' | 'scope' | 'inclusion' | 'exclusion' | 'keywords'
>;

function TopicFields() {
  return (
    <>
      <Form.Item
        name="domain"
        label="Research domain"
        rules={[{ required: true, message: 'Choose a research domain.' }]}
      >
        <Select options={domains.map((value) => ({ value, label: value }))} />
      </Form.Item>
      <Form.Item
        name="topic"
        label="Research topic"
        rules={[{ required: true, whitespace: true, message: 'Describe your research topic.' }]}
      >
        <Input maxLength={200} />
      </Form.Item>
      <Form.Item
        name="scope"
        label="Topic scope"
        rules={[{ required: true, whitespace: true, message: 'Describe the scope.' }]}
      >
        <Input.TextArea rows={2} maxLength={2000} />
      </Form.Item>
      <div className="form-grid">
        <Form.Item
          name="inclusion"
          label="Inclusion criteria"
          rules={[{ required: true, whitespace: true, message: 'Add inclusion criteria.' }]}
        >
          <Input.TextArea rows={2} maxLength={1000} />
        </Form.Item>
        <Form.Item
          name="exclusion"
          label="Exclusion criteria"
          rules={[{ required: true, whitespace: true, message: 'Add exclusion criteria.' }]}
        >
          <Input.TextArea rows={2} maxLength={1000} />
        </Form.Item>
      </div>
      <Form.Item
        name="keywords"
        label="Keywords"
        rules={[{ required: true, whitespace: true, message: 'Add research keywords.' }]}
      >
        <Input placeholder="Separate keywords with commas" maxLength={500} />
      </Form.Item>
    </>
  );
}

export function ProjectList() {
  const { projects, addProject, selectProject } = usePreviewProjects();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('Active');
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<ProjectInput>();
  const navigate = useNavigate();
  const filtered = projects.filter(
    (project) =>
      `${project.name} ${project.topic}`.toLowerCase().includes(query.trim().toLowerCase()) &&
      (status === 'All' || project.status === status),
  );
  return (
    <PreviewPage
      title="Research projects"
      description="A shared space for every research question, collection, and connection."
      actions={
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
          New project
        </Button>
      }
    >
      <StatGrid
        items={[
          { label: 'Your projects', value: String(projects.length), note: 'Fictional workspace' },
          { label: 'Active', value: String(projects.filter((p) => p.status === 'Active').length) },
          {
            label: 'Collaborate',
            value: 'Together',
            note: 'Membership is specific to each project',
          },
        ]}
      />
      <div className="preview-toolbar">
        <Input
          prefix={<SearchOutlined />}
          aria-label="Search projects"
          placeholder="Search projects or topics"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          allowClear
        />
        <Select
          aria-label="Project status"
          value={status}
          onChange={setStatus}
          options={['Active', 'Archived', 'All'].map((value) => ({ value, label: value }))}
        />
        <Link to="/invitations">View your invitations →</Link>
      </div>
      <div className="card-grid">
        {filtered.map((project) => (
          <article className="surface panel project-card" key={project.id}>
            <div>
              <FolderOpenOutlined
                style={{ fontSize: 28, color: 'var(--accent)', marginBottom: 20 }}
              />
              <div>
                <Tag color={project.status === 'Active' ? 'green' : 'default'}>
                  {project.status}
                </Tag>
                <Tag>{project.role}</Tag>
              </div>
              <h2 style={{ marginTop: 14 }}>{project.name}</h2>
              <span className="record-subtitle">{project.domain}</span>
            </div>
            <p>{project.description}</p>
            <footer>
              <span className="muted small">
                {project.papers} papers · {project.members} members
              </span>
              <Link to={`/projects/${project.id}`} onClick={() => selectProject(project.id)}>
                Open project →
              </Link>
            </footer>
          </article>
        ))}
      </div>
      {!filtered.length && (
        <section className="surface panel">
          <Empty description="No projects match your filters" />
          <Button
            onClick={() => {
              setQuery('');
              setStatus('All');
            }}
          >
            Clear filters
          </Button>
        </section>
      )}
      <Modal
        title="Create a research project"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        okText="Create preview project"
        width={760}
        destroyOnHidden
      >
        <p className="muted">
          Set a precise topic so your team can judge which papers belong. This creates a sample
          project for this session.
        </p>
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => {
            const id = crypto.randomUUID();
            addProject({
              ...values,
              id,
              status: 'Active',
              role: 'Owner',
              members: 1,
              papers: 0,
              profileVersion: 1,
            });
            setOpen(false);
            navigate(`/projects/${id}`);
          }}
        >
          <Form.Item
            name="name"
            label="Project name"
            rules={[{ required: true, whitespace: true, message: 'Enter a project name.' }]}
          >
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} maxLength={1000} />
          </Form.Item>
          <TopicFields />
        </Form>
      </Modal>
    </PreviewPage>
  );
}

export function ProjectNavigation() {
  const { projectId } = useParams();
  return (
    <nav className="section-links" aria-label="Project sections">
      <NavLink to={`/projects/${projectId}`} end>
        Overview & topic
      </NavLink>
      <NavLink to={`/projects/${projectId}/members`}>Members & permissions</NavLink>
      <Link to="/corpora">Corpora</Link>
      <Link to="/builds">Graph builds</Link>
    </nav>
  );
}

export function ProjectDetail() {
  const { project, updateProject } = useRouteProject();
  const [inspectedProfile, setInspectedProfile] = useState<PreviewTopicProfile>();
  const [editing, setEditing] = useState<'details' | 'topic' | 'archive'>();
  const [feedback, setFeedback] = useState('');
  const [form] = Form.useForm<ProjectInput>();
  if (!project)
    return (
      <PreviewPage
        title="Project unavailable"
        description="This sample project could not be found."
      >
        <Empty description="Choose an available project" />
        <Link to="/projects">Back to projects</Link>
      </PreviewPage>
    );
  const editable = project.role === 'Owner' && project.status === 'Active';
  return (
    <PreviewPage
      title={project.name}
      description={project.description || 'Your shared research project.'}
      actions={
        <Tag color={project.status === 'Active' ? 'green' : 'default'}>
          {project.status} · {project.role}
        </Tag>
      }
    >
      <ProjectNavigation />
      {project.status === 'Archived' && (
        <Alert
          type="warning"
          showIcon
          title="Archived project"
          description="Research history is retained. This project is read-only in the preview."
        />
      )}
      {project.role !== 'Owner' && (
        <Alert
          type="info"
          showIcon
          title="Researcher view"
          description="Project settings, invitations, and permission management are shown as read-only for this sample membership."
        />
      )}
      <StatGrid
        items={[
          { label: 'Collection', value: String(project.papers), note: 'Papers' },
          { label: 'Team', value: String(project.members), note: 'Project members' },
          { label: 'Topic profile', value: `v${project.profileVersion}`, note: 'Current scope' },
        ]}
      />
      <div className="split-grid">
        <section className="surface panel">
          <div className="panel-header">
            <div>
              <span className="eyebrow">RESEARCH SCOPE</span>
              <h2>{project.topic}</h2>
            </div>
            <Button
              disabled={!editable}
              onClick={() => {
                form.setFieldsValue(project);
                setEditing('topic');
              }}
            >
              New topic version
            </Button>
          </div>
          <Descriptions
            column={1}
            items={[
              { key: 'domain', label: 'Domain', children: project.domain },
              { key: 'scope', label: 'Scope', children: project.scope },
              { key: 'inclusion', label: 'Include', children: project.inclusion },
              { key: 'exclusion', label: 'Exclude', children: project.exclusion },
            ]}
          />
          <Space wrap style={{ marginTop: 20 }}>
            {project.keywords.split(',').map((keyword) => (
              <Tag key={keyword}>{keyword.trim()}</Tag>
            ))}
          </Space>
          <p className="muted small" style={{ marginTop: 24 }}>
            Changing scope creates a new topic-profile version. Existing validations and graph
            builds keep their original scope.
          </p>
        </section>
        <aside className="page-stack">
          <section className="surface panel">
            <h2>Continue your research</h2>
            <Space orientation="vertical">
              <Link to="/corpora">Organize your paper collections →</Link>
              <Link to="/builds">Inspect graph builds →</Link>
              <Link to="/workspace">Ask a research question →</Link>
              <Link to="/graph">Explore connected concepts →</Link>
            </Space>
          </section>
          <section className="surface panel">
            <h2>Project settings</h2>
            <Space wrap>
              <Button
                disabled={!editable}
                onClick={() => {
                  form.setFieldsValue(project);
                  setEditing('details');
                }}
              >
                Edit project
              </Button>
              <Button danger disabled={!editable} onClick={() => setEditing('archive')}>
                Archive project
              </Button>
            </Space>
          </section>
        </aside>
      </div>
      <section className="surface preview-table">
        <div className="table-toolbar">
          <h2 style={{ margin: 0 }}>Topic profile history</h2>
          <span className="muted small">Available sample versions</span>
        </div>
        <Table<PreviewTopicProfile>
          rowKey="version"
          pagination={false}
          scroll={{ x: 600 }}
          dataSource={[
            ...(project.topicHistory ?? []),
            { ...project, version: project.profileVersion },
          ].sort((a, b) => b.version - a.version)}
          columns={[
            {
              title: 'Version',
              dataIndex: 'version',
              render: (version: number) => (
                <span>
                  Version {version}{' '}
                  {version === project.profileVersion && <Tag color="green">Current</Tag>}
                </span>
              ),
            },
            { title: 'Research topic', dataIndex: 'topic' },
            {
              title: 'Scope',
              render: (_, profile) => (
                <Button onClick={() => setInspectedProfile(profile)}>Inspect version</Button>
              ),
            },
          ]}
        />
      </section>
      <Drawer
        title={`Topic profile version ${inspectedProfile?.version ?? ''}`}
        open={Boolean(inspectedProfile)}
        onClose={() => setInspectedProfile(undefined)}
        size={560}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {inspectedProfile && (
          <>
            <h2>{inspectedProfile.topic}</h2>
            <Descriptions
              column={1}
              items={[
                { key: 'domain', label: 'Domain', children: inspectedProfile.domain },
                { key: 'scope', label: 'Scope', children: inspectedProfile.scope },
                { key: 'inclusion', label: 'Include', children: inspectedProfile.inclusion },
                { key: 'exclusion', label: 'Exclude', children: inspectedProfile.exclusion },
                { key: 'keywords', label: 'Keywords', children: inspectedProfile.keywords },
              ]}
            />
            <p className="muted small">
              Historical scope stays attached to the sample validations and builds that captured it.
            </p>
          </>
        )}
      </Drawer>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title={
          editing === 'topic'
            ? 'Create topic-profile version'
            : editing === 'archive'
              ? 'Archive this project?'
              : 'Edit project'
        }
        open={Boolean(editing)}
        onCancel={() => setEditing(undefined)}
        okText={editing === 'archive' ? 'Preview archive' : 'Apply preview'}
        onOk={() => {
          if (editing === 'archive') {
            updateProject(project.id, { status: 'Archived' });
            setFeedback(
              'Project archived in this session preview. Research records were retained.',
            );
            setEditing(undefined);
          } else form.submit();
        }}
        width={editing === 'topic' ? 760 : 560}
        destroyOnHidden
      >
        {editing === 'archive' ? (
          <p>
            Future activity would stop while paper, graph, review, and usage history remain
            available. This only changes the sample project.
          </p>
        ) : (
          <Form
            form={form}
            layout="vertical"
            onFinish={(values) => {
              updateProject(project.id, {
                ...values,
                ...(editing === 'topic' ? { profileVersion: project.profileVersion + 1 } : {}),
              });
              setFeedback(
                editing === 'topic'
                  ? 'A new sample topic-profile version was created. No existing validation or build was changed.'
                  : 'Project details updated in this session preview.',
              );
              setEditing(undefined);
            }}
          >
            {editing === 'topic' ? (
              <TopicFields />
            ) : (
              <>
                <Form.Item
                  name="name"
                  label="Project name"
                  rules={[{ required: true, whitespace: true, message: 'Enter a project name.' }]}
                >
                  <Input maxLength={150} />
                </Form.Item>
                <Form.Item name="description" label="Description">
                  <Input.TextArea rows={3} maxLength={1000} />
                </Form.Item>
              </>
            )}
          </Form>
        )}
      </Modal>
    </PreviewPage>
  );
}
