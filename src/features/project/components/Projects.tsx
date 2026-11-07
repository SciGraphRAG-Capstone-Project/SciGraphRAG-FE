import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Empty, Form, Input, Modal, Select, Space, Table, Tag, Tooltip } from 'antd';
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
type ProjectInput = { name: string; description?: string; researchDomainId?: string };
function ProjectFields({ draft = true }: { draft?: boolean }) {
  const domains = useQuery({ queryKey: ['domains'], queryFn: projectApi.domains });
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
            extra="Optional in Draft. The domain is locked when the Project becomes Active."
          >
            <Select
              allowClear
              loading={domains.isPending}
              options={flattenDomains(domains.data ?? [])
                .filter((domain) => domain.status === 'ACTIVE')
                .map((domain) => ({ value: domain.id, label: domain.name }))}
            />
          </Form.Item>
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
        options={['DRAFT', 'ACTIVE', 'ARCHIVED', 'RECYCLE_BIN'].map((value) => ({
          value,
          label: value.replaceAll('_', ' '),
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
          className="surface"
          rowKey="id"
          dataSource={query.data?.items ?? []}
          scroll={{ x: 600 }}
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
              render: (_, project) => <Link to={`/projects/${project.id}`}>{project.name}</Link>,
            },
            { title: 'Status', dataIndex: 'status', render: (value) => <Tag>{value}</Tag> },
            { title: 'Your role', render: (_, project) => project.currentMembership.role },
            { title: 'Visibility', render: () => 'Private' },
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
export function ProjectDetail() {
  const project = useProject();
  const client = useQueryClient();
  const { modal } = App.useApp();
  const [editing, setEditing] = useState(false);
  const [form] = Form.useForm<ProjectInput>();
  const domains = useQuery({ queryKey: ['domains'], queryFn: projectApi.domains });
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
    mutationFn: (action: 'archive' | 'unarchive' | 'recycle' | 'permanent-delete') =>
      projectApi.lifecycle(project.id, action),
    onSuccess: changed,
  });
  useServerValidation(form, update.error, ['name', 'description', 'researchDomainId']);
  const owner =
    project.currentMembership.role === 'OWNER' && can(project, 'PROJECT_LIFECYCLE_MANAGE');
  function confirm(action: Parameters<typeof lifecycle.mutate>[0]) {
    modal.confirm({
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
        actions={<Tag>{project.currentMembership.role}</Tag>}
      />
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
        <p>Status: {project.status}</p>
        {project.purgeAfter && (
          <p>Permanent cleanup starts after {new Date(project.purgeAfter).toLocaleString()}.</p>
        )}
        <Space wrap>
          {can(project, 'PROJECT_METADATA_EDIT') && writable(project) && (
            <Button
              onClick={() => {
                form.setFieldsValue(project);
                setEditing(true);
              }}
            >
              Edit project
            </Button>
          )}
          {owner && project.status === 'DRAFT' && (
            <Tooltip title="Activation remains unavailable until the readiness criteria are approved.">
              <span>
                <Button disabled>Activate project</Button>
              </span>
            </Tooltip>
          )}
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
            <Button danger onClick={() => confirm('recycle')}>
              Move to Recycle Bin
            </Button>
          )}
          {owner && project.status === 'ARCHIVED' && (
            <Button danger onClick={() => confirm('recycle')}>
              Move to Recycle Bin
            </Button>
          )}
          {owner && project.status === 'RECYCLE_BIN' && (
            <>
              <Tooltip title="Restore will be available when its lifecycle rules are approved.">
                <span>
                  <Button disabled>Restore project</Button>
                </span>
              </Tooltip>
              <Button danger onClick={() => confirm('permanent-delete')}>
                Permanently delete
              </Button>
            </>
          )}
        </Space>
      </section>
      <MutationFeedback
        error={lifecycle.error}
        success={lifecycle.isSuccess && 'Project lifecycle updated.'}
      />
      <div className="card-grid">
        {[
          ['papers', 'Paper library', 'Bring scientific sources into this Project.'],
          ['workspace', 'Research workspace', 'Ask questions grounded in your active graph.'],
          ['members', 'Members & permissions', 'Manage collaboration and Project access.'],
        ].map(([route, title, description]) => (
          <section className="surface panel" key={route}>
            <h2>
              <Link to={`/projects/${project.id}/${route}`}>{title}</Link>
            </h2>
            <p className="muted">{description}</p>
          </section>
        ))}
      </div>
      <Modal
        title="Edit Project"
        open={editing}
        destroyOnHidden
        onCancel={() => setEditing(false)}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={(values) => update.mutate(values)}>
          <ProjectFields draft={project.status === 'DRAFT'} />
          <Button type="primary" htmlType="submit" loading={update.isPending}>
            Save changes
          </Button>
        </Form>
        <MutationFeedback error={update.error} />
      </Modal>
    </div>
  );
}
