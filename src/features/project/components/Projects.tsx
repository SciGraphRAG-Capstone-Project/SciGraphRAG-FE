import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Empty, Form, Grid, Input, Modal, Select, Space, Table, Tag } from 'antd';
import type { Project, ProjectStatus } from '@/entities/project/types';
import { can, writable } from '@/entities/project/types';
import { flattenDomains } from '@/shared/api/types';
import { PageHeading } from '@/shared/components/PageHeading';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { RemoteState } from '@/shared/components/RemoteState';
import { useCommand } from '@/shared/hooks/useCommand';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { projectApi, projectKeys } from '../api';
import { useProject } from '@/entities/project';
import { useResearchDomains } from '../hooks/useResearchDomains';
import {
  ArrowRightOutlined,
  BookOutlined,
  BuildOutlined,
  CheckSquareOutlined,
  CompassOutlined,
  DeleteOutlined,
  ExperimentOutlined,
  LockOutlined,
  NodeIndexOutlined,
  ReloadOutlined,
  SettingOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayLabel } from '@/shared/lib/presentation';
type ProjectInput = { name: string; description?: string; researchDomainId?: string };
function ProjectFields({
  draft = true,
  domainSelected = false,
}: {
  draft?: boolean;
  domainSelected?: boolean;
}) {
  const domains = useResearchDomains();
  const activeDomains = flattenDomains(domains.data ?? []).filter(
    (domain) => domain.status === 'ACTIVE',
  );
  return (
    <>
      <Form.Item
        label="Project name"
        name="name"
        rules={[{ required: true, whitespace: true, min: 3, max: 150 }]}
      >
        <Input maxLength={150} />
      </Form.Item>
      <Form.Item label="Description" name="description" rules={[{ max: 2000 }]}>
        <Input.TextArea rows={3} maxLength={2000} />
      </Form.Item>
      {draft ? (
        <>
          <Form.Item
            label="Research domain"
            name="researchDomainId"
            extra={
              domainSelected
                ? 'Choose another active domain while in Draft. The domain is locked after activation.'
                : 'Optional in Draft. The domain is locked when the Project becomes Active.'
            }
          >
            <Select
              allowClear={!domainSelected}
              showSearch
              optionFilterProp="label"
              loading={domains.isFetching}
              placeholder="Choose an active research domain"
              notFoundContent={
                domains.isFetching
                  ? 'Loading research domains…'
                  : domains.error
                    ? 'Research domains could not be loaded'
                    : 'No active research domains available'
              }
              options={activeDomains.map((domain) => ({ value: domain.id, label: domain.name }))}
            />
          </Form.Item>
          <Button
            size="small"
            icon={<ReloadOutlined aria-hidden="true" />}
            loading={domains.isFetching}
            onClick={() => {
              void domains.refetch();
            }}
          >
            Refresh domains
          </Button>
          {domains.isSuccess && activeDomains.length === 0 && (
            <Alert
              type="info"
              showIcon
              title="No active research domains available"
              description="You can save a Draft now. An administrator must publish an active domain before you can activate the Project. Ask your administrator to set one up, then refresh the domains here. This catalog is shared by all accounts."
            />
          )}
          <RemoteState
            error={domains.error}
            retry={() => {
              void domains.refetch();
            }}
          />
        </>
      ) : (
        <p className="muted">
          The research domain is locked. Create a new Project to research another domain.
        </p>
      )}
    </>
  );
}
export function ProjectList() {
  const screens = Grid.useBreakpoint();
  const [status, setStatus] = useState<ProjectStatus>();
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<ProjectInput>();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: projectKeys.list(status, page),
    queryFn: () => projectApi.list(status, page),
  });
  const create = useCommand(projectApi.create, async () => {
    await client.invalidateQueries({ queryKey: projectKeys.all });
    setOpen(false);
    form.resetFields();
  });
  useServerValidation(form, create.error, ['name', 'description', 'researchDomainId']);
  return (
    <div className="page-stack">
      <PageHeading
        title="Research projects"
        description="Private spaces for your papers, evidence and collaborative research."
        actions={
          <Button type="primary" onClick={() => setOpen(true)}>
            New project
          </Button>
        }
      />
      <Select
        aria-label="Project lifecycle filter"
        placeholder="All accessible projects"
        allowClear
        style={{ width: 260 }}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setPage(0);
        }}
        options={['DRAFT', 'ACTIVE', 'ARCHIVED'].map((value) => ({
          value,
          label: displayLabel(value),
        }))}
      />
      <RemoteState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        <Table<Project>
          className="surface mobile-friendly-table"
          rowKey="id"
          dataSource={query.data?.items ?? []}
          scroll={screens.md ? { x: 600 } : undefined}
          locale={{ emptyText: <Empty description="No accessible projects in this view" /> }}
          pagination={{
            current: page + 1,
            pageSize: 20,
            total: query.data?.page.totalElements ?? 0,
            onChange: (value) => setPage(value - 1),
            showSizeChanger: false,
          }}
          columns={[
            {
              title: 'Project',
              render: (_, project) => (
                <>
                  <Link className="record-title" to={`/projects/${project.id}`}>
                    {project.name}
                  </Link>
                  <span className="record-subtitle">
                    {project.description || 'Private research project'}
                  </span>
                  <div className="mobile-row-meta">
                    <StatusTag value={project.status} />
                    <span>{displayLabel(project.currentMembership.role)} · Private</span>
                  </div>
                </>
              ),
            },
            {
              title: 'Status',
              responsive: ['md'],
              dataIndex: 'status',
              render: (value) => <StatusTag value={value} />,
            },
            {
              title: 'Your role',
              responsive: ['md'],
              render: (_, project) => displayLabel(project.currentMembership.role),
            },
            {
              title: 'Visibility',
              responsive: ['md'],
              render: () => (
                <span>
                  <LockOutlined /> Private
                </span>
              ),
            },
          ]}
        />
      </RemoteState>
      <Modal
        title="Create a private Project"
        open={open}
        destroyOnHidden
        footer={null}
        onCancel={() => setOpen(false)}
      >
        <Form form={form} layout="vertical" onFinish={(values) => create.mutate(values)}>
          <ProjectFields />
          <Button type="primary" htmlType="submit" loading={create.isPending}>
            Create draft
          </Button>
        </Form>
        <MutationFeedback error={create.error} />
      </Modal>
    </div>
  );
}
export function ProjectTrash() {
  const screens = Grid.useBreakpoint();
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const client = useQueryClient();
  const confirmMutation = useConfirmMutation();
  const query = useQuery({
    queryKey: projectKeys.list('RECYCLE_BIN', page),
    queryFn: () => projectApi.list('RECYCLE_BIN', page),
  });
  const lifecycle = useMutation({
    mutationFn: ({
      project,
      action,
    }: {
      project: Project;
      action: 'restore' | 'permanent-delete';
    }) => projectApi.lifecycle(project.id, action),
    onSuccess: async (_, { project }) => {
      client.removeQueries({ queryKey: projectKeys.detail(project.id) });
      await client.invalidateQueries({ queryKey: projectKeys.all });
    },
  });
  function confirm(project: Project, action: 'restore' | 'permanent-delete') {
    void confirmMutation({
      title:
        action === 'restore' ? `Restore ${project.name}?` : `Permanently delete ${project.name}?`,
      content:
        action === 'restore'
          ? 'The Project will return to its state before deletion. An Active Project can only be restored while its research domain remains active.'
          : 'This cannot be undone. The Project will no longer appear in your lists.',
      okText: action === 'restore' ? 'Restore project' : 'Permanently delete',
      okButtonProps: action === 'permanent-delete' ? { danger: true } : undefined,
      onOk: () => lifecycle.mutateAsync({ project, action }),
    });
  }
  return (
    <div className="page-stack">
      <PageHeading
        title="Trash"
        description="Projects remain here for up to 30 days before permanent cleanup starts."
        actions={
          <Button
            icon={<ArrowRightOutlined rotate={180} aria-hidden="true" />}
            onClick={() => navigate('/projects')}
          >
            Back to projects
          </Button>
        }
      />
      <RemoteState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        <Table<Project>
          className="surface mobile-friendly-table"
          rowKey="id"
          dataSource={query.data?.items ?? []}
          scroll={screens.md ? { x: 760 } : undefined}
          locale={{ emptyText: <Empty description="Trash is empty" /> }}
          pagination={{
            current: page + 1,
            pageSize: 20,
            total: query.data?.page.totalElements ?? 0,
            onChange: (value) => setPage(value - 1),
            showSizeChanger: false,
          }}
          columns={[
            {
              title: 'Project',
              render: (_, project) => (
                <>
                  <span className="record-title">{project.name}</span>
                  <span className="record-subtitle">
                    {project.description || 'Private research project'}
                  </span>
                </>
              ),
            },
            {
              title: 'Deleted',
              responsive: ['md'],
              render: (_, project) =>
                project.deletedAt ? new Date(project.deletedAt).toLocaleString('en-US') : '—',
            },
            {
              title: 'Permanent cleanup',
              responsive: ['md'],
              render: (_, project) =>
                project.purgeAfter ? new Date(project.purgeAfter).toLocaleString('en-US') : '—',
            },
            {
              title: 'Actions',
              render: (_, project) =>
                project.currentMembership.role === 'OWNER' &&
                can(project, 'PROJECT_LIFECYCLE_MANAGE') ? (
                  <Space wrap>
                    <Button
                      icon={<UndoOutlined aria-hidden="true" />}
                      loading={
                        lifecycle.isPending &&
                        lifecycle.variables?.project.id === project.id &&
                        lifecycle.variables.action === 'restore'
                      }
                      disabled={lifecycle.isPending}
                      onClick={() => confirm(project, 'restore')}
                    >
                      Restore
                    </Button>
                    <Button
                      danger
                      icon={<DeleteOutlined aria-hidden="true" />}
                      loading={
                        lifecycle.isPending &&
                        lifecycle.variables?.project.id === project.id &&
                        lifecycle.variables.action === 'permanent-delete'
                      }
                      disabled={lifecycle.isPending}
                      onClick={() => confirm(project, 'permanent-delete')}
                    >
                      Permanently delete
                    </Button>
                  </Space>
                ) : (
                  <span className="muted">Owner action required</span>
                ),
            },
          ]}
        />
      </RemoteState>
      <MutationFeedback
        error={lifecycle.error}
        success={
          lifecycle.isSuccess &&
          (lifecycle.variables.action === 'restore'
            ? 'Project restored.'
            : 'Project permanently deleted.')
        }
      />
    </div>
  );
}
export function ProjectDetail() {
  const project = useProject();
  const client = useQueryClient();
  const navigate = useNavigate();
  const confirmMutation = useConfirmMutation();
  const [editing, setEditing] = useState(false);
  const [form] = Form.useForm<ProjectInput>();
  const domains = useResearchDomains();
  const changed = async () => {
    await client.invalidateQueries({ queryKey: projectKeys.detail(project.id) });
    await client.invalidateQueries({ queryKey: projectKeys.all });
  };
  const update = useMutation({
    mutationFn: (input: ProjectInput) =>
      projectApi.update(
        project.id,
        project.status === 'DRAFT' ? input : { name: input.name, description: input.description },
      ),
    onSuccess: async () => {
      setEditing(false);
      await changed();
    },
  });
  const lifecycle = useMutation({
    mutationFn: (action: Parameters<typeof projectApi.lifecycle>[1]) =>
      projectApi.lifecycle(project.id, action),
    onSuccess: async (next, action) => {
      if (action === 'permanent-delete' || action === 'recycle') {
        await client.cancelQueries({ queryKey: projectKeys.detail(project.id) });
        await client.cancelQueries({ queryKey: projectKeys.all });
        client.removeQueries({ queryKey: projectKeys.detail(project.id) });
        // Discard paginated lists too: their rows and totals refer to the deleted Project.
        client.removeQueries({ queryKey: projectKeys.all });
        await navigate(action === 'recycle' ? '/trash' : '/projects', { replace: true });
        await client.invalidateQueries({ queryKey: projectKeys.all });
        return;
      }
      if (next) client.setQueryData(projectKeys.detail(project.id), next);
      await changed();
    },
  });
  useServerValidation(form, update.error, ['name', 'description', 'researchDomainId']);
  const owner =
    project.currentMembership.role === 'OWNER' && can(project, 'PROJECT_LIFECYCLE_MANAGE');
  const selectedDomain = flattenDomains(domains.data ?? []).find(
    (domain) => domain.id === project.researchDomainId,
  );
  const readyToActivate =
    project.name.trim().length >= 3 &&
    project.name.length <= 150 &&
    selectedDomain?.status === 'ACTIVE';
  const activeDomains = flattenDomains(domains.data ?? []).filter(
    (domain) => domain.status === 'ACTIVE',
  );
  function editProject() {
    form.setFieldsValue(project);
    setEditing(true);
  }
  function confirm(action: Parameters<typeof lifecycle.mutate>[0]) {
    void confirmMutation({
      title:
        action === 'permanent-delete'
          ? 'Permanently delete this Project?'
          : 'Move this Project to the Recycle Bin?',
      content:
        action === 'permanent-delete'
          ? 'This cannot be undone. Historical data handling follows the preservation policy.'
          : 'The Project can remain in the Recycle Bin for up to 30 days before permanent cleanup starts.',
      okText: 'Confirm',
      okButtonProps: { danger: true },
      onOk: () => lifecycle.mutateAsync(action),
    });
  }
  return (
    <div className="page-stack">
      <PageHeading
        title={project.name}
        description={project.description || 'A private research Project.'}
        actions={
          <Space wrap>
            <StatusTag value={project.status} />
            <Tag>{displayLabel(project.currentMembership.role)}</Tag>
            {can(project, 'PROJECT_METADATA_EDIT') && writable(project) && (
              <Button onClick={editProject}>Edit project</Button>
            )}
          </Space>
        }
      />
      <section className="research-intro surface">
        <div>
          <span className="eyebrow">YOUR RESEARCH WORKSPACE</span>
          <h2>
            {project.status === 'DRAFT'
              ? 'Set the foundation for your research.'
              : 'Follow the evidence. Find the connection.'}
          </h2>
          <p>
            {project.status === 'DRAFT'
              ? 'Choose an active research domain, then activate your Project to start research. Papers and collaborators can be added later.'
              : project.status !== 'ACTIVE'
                ? 'Explore the retained project information. Research changes are unavailable in this lifecycle state.'
                : 'Bring scientific papers together, explore their connections, and trace every answer back to its sources.'}
          </p>
          <span className="muted small">
            <LockOutlined /> Private to your project members
          </span>
        </div>
        <div className="research-intro-flow" aria-hidden="true">
          <BookOutlined />
          <span className="flow-line" />
          <NodeIndexOutlined />
          <span className="flow-line" />
          <ExperimentOutlined />
          <span>Papers</span>
          <span />
          <span>Graph</span>
          <span />
          <span>Insights</span>
        </div>
      </section>
      {project.status === 'DRAFT' && (
        <section className="surface panel page-stack" aria-label="Project activation">
          <div>
            <h2>Finish Project setup</h2>
            <p>
              Save an active research domain, then activate this Project. You do not need to add
              papers or invite members first.
            </p>
            <p>
              Research domain:{' '}
              {selectedDomain?.name ??
                (project.researchDomainId ? 'Selected domain is unavailable' : 'Not selected')}
            </p>
          </div>
          {domains.isSuccess && activeDomains.length === 0 ? (
            <Alert
              type="info"
              showIcon
              title="Waiting for an active research domain"
              description="The shared catalog has no active domains. Ask a system administrator to activate an approved research domain. Your Draft is saved; refresh the domains after setup, then choose one using Edit project."
            />
          ) : domains.isSuccess && !readyToActivate ? (
            <Alert
              type="info"
              showIcon
              title="Choose an active research domain"
              description="Use Edit project to select a domain and save your changes before activating. The selected domain is locked after activation."
            />
          ) : null}
          <RemoteState
            pending={domains.isPending}
            error={domains.error}
            retry={() => {
              void domains.refetch();
            }}
          />
          {owner ? (
            <Space wrap>
              {can(project, 'PROJECT_METADATA_EDIT') && (
                <Button onClick={editProject}>Choose research domain</Button>
              )}
              <Button
                icon={<ReloadOutlined aria-hidden="true" />}
                loading={domains.isFetching}
                onClick={() => {
                  void domains.refetch();
                }}
              >
                Refresh domains
              </Button>
              <Button
                type="primary"
                loading={lifecycle.isPending}
                disabled={!readyToActivate || domains.isFetching || Boolean(domains.error)}
                onClick={() => {
                  void confirmMutation({
                    title: 'Activate this Project?',
                    content: `The research domain (${selectedDomain?.name}) will be locked. You can then add papers and start research.`,
                    okText: 'Activate project',
                    onOk: () => lifecycle.mutateAsync('activate'),
                  });
                }}
              >
                Activate project
              </Button>
            </Space>
          ) : (
            <p className="muted">
              Ask your Project Owner to complete setup and activate this Project.
            </p>
          )}
        </section>
      )}
      <div className="section-heading">
        <div>
          <h2>Continue your research</h2>
          <p className="muted">Start with sources. Explore only what the evidence supports.</p>
        </div>
      </div>
      <div className="research-step-grid">
        {[
          {
            route: 'papers',
            title: 'Paper library',
            description:
              'Add scientific sources and inspect their provenance and processing status.',
            icon: <BookOutlined />,
            permission: 'PROJECT_VIEW' as const,
            step: '01',
          },
          {
            route: 'builds',
            title: 'Graph builds',
            description:
              'Follow graph construction from selected papers to a validated active graph.',
            icon: <BuildOutlined />,
            permission: 'PROJECT_VIEW' as const,
            step: '02',
          },
          {
            route: 'graph',
            title: 'Graph explorer',
            description:
              'Explore entities and relations, then inspect the evidence behind a connection.',
            icon: <NodeIndexOutlined />,
            permission: 'GRAPH_VIEW' as const,
            step: '03',
          },
          {
            route: 'workspace',
            title: 'Research workspace',
            description:
              'Ask a scientific question and read the source citations behind the answer.',
            icon: <ExperimentOutlined />,
            permission: 'GRAPH_QA' as const,
            step: '04',
          },
          {
            route: 'discovery',
            title: 'Hidden connections',
            description: 'Discover candidate paths with independent evidence for each hop.',
            icon: <CompassOutlined />,
            permission: 'GRAPH_HIDDEN_PATH_DISCOVER' as const,
            step: '05',
          },
          {
            route: 'curation',
            title: 'Scientific review',
            description:
              'Inspect assertions, qualifiers, and source evidence before making a decision.',
            icon: <CheckSquareOutlined />,
            permission: 'GRAPH_REVIEW' as const,
            step: '06',
          },
        ]
          .filter((item) => can(project, item.permission))
          .map((item) => (
            <Link
              className="research-step surface"
              to={`/projects/${project.id}/${item.route}`}
              key={item.route}
            >
              <div className="research-step-top">
                <span className="step-icon">{item.icon}</span>
                <span className="step-number">{item.step}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <ArrowRightOutlined className="step-arrow" />
            </Link>
          ))}
      </div>
      <section className="surface panel">
        <h2>Project overview</h2>
        <p>Visibility: Private</p>
        <p>
          Research domain:{' '}
          {project.researchDomainId
            ? (flattenDomains(domains.data ?? []).find(
                (domain) => domain.id === project.researchDomainId,
              )?.name ?? 'Selected from the approved catalog')
            : 'Not selected'}
        </p>
        <p>Status: {displayLabel(project.status)}</p>
        {project.purgeAfter && (
          <p>
            Permanent cleanup starts after {new Date(project.purgeAfter).toLocaleString('en-US')}.
          </p>
        )}
        {owner && (
          <details className="project-settings">
            <summary>
              <SettingOutlined /> Project settings
            </summary>
            <Space wrap>
              {owner && project.status === 'ACTIVE' && (
                <Button loading={lifecycle.isPending} onClick={() => lifecycle.mutate('archive')}>
                  Archive project
                </Button>
              )}
              {owner && project.status === 'ARCHIVED' && (
                <Button loading={lifecycle.isPending} onClick={() => lifecycle.mutate('unarchive')}>
                  Unarchive project
                </Button>
              )}
              {owner && writable(project) && (
                <Button
                  danger
                  icon={<DeleteOutlined aria-hidden="true" />}
                  disabled={lifecycle.isPending}
                  onClick={() => confirm('recycle')}
                >
                  Move to Recycle Bin
                </Button>
              )}
              {owner && project.status === 'ARCHIVED' && (
                <Button
                  danger
                  icon={<DeleteOutlined aria-hidden="true" />}
                  disabled={lifecycle.isPending}
                  onClick={() => confirm('recycle')}
                >
                  Move to Recycle Bin
                </Button>
              )}
            </Space>
          </details>
        )}
      </section>
      <MutationFeedback
        error={lifecycle.error}
        success={lifecycle.isSuccess && 'Project lifecycle updated.'}
      />
      {lifecycle.error && (
        <Alert
          type="info"
          showIcon
          title="Project state may have changed"
          description="Refresh the Project and try again. Activation needs an active research domain; restoration also requires the retention window to remain open."
          action={
            <Button
              onClick={() => {
                void changed();
              }}
            >
              Refresh project
            </Button>
          }
        />
      )}
      <Modal
        title="Edit Project"
        open={editing}
        destroyOnHidden
        onCancel={() => setEditing(false)}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={(values) => update.mutate(values)}>
          <ProjectFields
            draft={project.status === 'DRAFT'}
            domainSelected={Boolean(project.researchDomainId)}
          />
          <Button type="primary" htmlType="submit" loading={update.isPending}>
            Save changes
          </Button>
        </Form>
        <MutationFeedback error={update.error} />
      </Modal>
    </div>
  );
}
