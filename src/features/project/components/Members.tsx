import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Empty, Form, Input, Modal, Select, Space, Table, Tag } from 'antd';
import {
  can,
  writable,
  type Membership,
  type PermissionCode,
  type PermissionOverride,
  type Invitation,
} from '@/entities/project/types';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { projectApi, projectKeys } from '../api';
import { useProject } from '@/entities/project';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayLabel } from '@/shared/lib/presentation';
export function ProjectMembers() {
  const project = useProject();
  const client = useQueryClient();
  const navigate = useNavigate();
  const confirmMutation = useConfirmMutation();
  const [selected, setSelected] = useState<Membership>();
  const [memberPage, setMemberPage] = useState(0);
  const [invitationPage, setInvitationPage] = useState(0);
  const [inviteForm] = Form.useForm<{ email: string; role: 'RESEARCHER' | 'CURATOR' }>();
  const invitationRole = Form.useWatch('role', inviteForm) ?? 'RESEARCHER';
  const [overrideForm] = Form.useForm<{
    permissions: Partial<
      Record<PermissionCode, { effect?: 'INHERIT' | 'ALLOW' | 'DENY'; reason?: string }>
    >;
  }>();
  const owner = project.currentMembership.role === 'OWNER' && can(project, 'MEMBER_MANAGE');
  const editable = owner && writable(project);
  const members = useQuery({
    queryKey: projectKeys.members(project.id, memberPage),
    queryFn: () => projectApi.members(project.id, memberPage),
  });
  const catalog = useQuery({
    queryKey: projectKeys.permissions(project.id),
    queryFn: () => projectApi.permissions(project.id),
    enabled: owner,
  });
  const invitations = useQuery({
    queryKey: projectKeys.invitations(project.id, invitationPage),
    queryFn: () => projectApi.invitations(project.id, invitationPage),
    enabled: owner,
  });
  const invalidate = async () => {
    await client.invalidateQueries({ queryKey: projectKeys.detail(project.id) });
  };
  const invite = useCommand(
    (input: { email: string; role: 'RESEARCHER' | 'CURATOR' }, key) =>
      projectApi.invite(project.id, input, key),
    async () => {
      inviteForm.resetFields();
      setInvitationPage(0);
      await invalidate();
    },
  );
  useServerValidation(inviteForm, invite.error, ['email', 'role']);
  const action = useMutation({
    mutationFn: async (input: {
      kind: 'remove' | 'role' | 'revoke' | 'leave';
      id?: string;
      role?: 'RESEARCHER' | 'CURATOR';
    }) => {
      if (input.kind === 'leave') {
        await projectApi.leave(project.id);
        client.removeQueries({ queryKey: projectKeys.detail(project.id) });
        await client.invalidateQueries({ queryKey: projectKeys.all });
        navigate('/projects');
      } else if (input.kind === 'remove') await projectApi.remove(project.id, input.id!);
      else if (input.kind === 'revoke') await projectApi.revoke(project.id, input.id!);
      else await projectApi.role(project.id, input.id!, input.role!);
    },
    onSuccess: invalidate,
  });
  const overrides = useMutation({
    mutationFn: (values: {
      permissions: Partial<
        Record<PermissionCode, { effect?: 'INHERIT' | 'ALLOW' | 'DENY'; reason?: string }>
      >;
    }) => {
      const inputs: PermissionOverride[] = (catalog.data ?? [])
        .filter((item) => item.customizable && !item.protected)
        .flatMap((item) => {
          const value = values.permissions[item.code];
          return value?.effect === 'ALLOW' || value?.effect === 'DENY'
            ? [{ permissionCode: item.code, effect: value.effect, reason: value.reason!.trim() }]
            : [];
        });
      return projectApi.overrides(project.id, selected!.id, inputs);
    },
    onSuccess: async () => {
      setSelected(undefined);
      await invalidate();
    },
  });
  return (
    <div className="page-stack">
      <PageHeading
        title="Members & permissions"
        description="Roles and access apply only to this Project."
      />
      <MutationFeedback error={action.error} success={action.isSuccess && 'Membership updated.'} />
      <RemoteState
        pending={members.isPending}
        error={members.error}
        retry={() => {
          void members.refetch();
        }}
      >
        <Table<Membership>
          className="surface"
          rowKey="id"
          dataSource={members.data?.items ?? []}
          scroll={{ x: 750 }}
          pagination={{
            current: memberPage + 1,
            pageSize: 20,
            total: members.data?.page.totalElements ?? 0,
            showSizeChanger: false,
            onChange: (value) => setMemberPage(value - 1),
          }}
          columns={[
            {
              title: 'Member',
              render: (_, member) => member.userDisplayName || member.userEmail || member.userId,
            },
            {
              title: 'Role',
              render: (_, member) =>
                editable && member.role !== 'OWNER' ? (
                  <Select
                    aria-label={`Role for ${member.userDisplayName || member.userId}`}
                    value={member.role}
                    disabled={action.isPending}
                    options={['RESEARCHER', 'CURATOR'].map((value) => ({
                      value,
                      label: displayLabel(value),
                    }))}
                    onChange={(role) => {
                      void confirmMutation({
                        title: 'Change this member’s role?',
                        onOk: () => action.mutateAsync({ kind: 'role', id: member.id, role }),
                      });
                    }}
                  />
                ) : (
                  <Tag>{displayLabel(member.role)}</Tag>
                ),
            },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value) => <StatusTag value={value} />,
            },
            {
              title: 'Actions',
              render: (_, member) =>
                owner &&
                member.role !== 'OWNER' &&
                member.status === 'ACTIVE' && (
                  <Space wrap>
                    {editable && (
                      <Button
                        onClick={() => {
                          overrides.reset();
                          overrideForm.resetFields();
                          overrideForm.setFieldsValue({
                            permissions: Object.fromEntries(
                              (member.permissionOverrides ?? []).map((item) => [
                                item.permissionCode,
                                item,
                              ]),
                            ),
                          });
                          setSelected(member);
                        }}
                      >
                        Permissions
                      </Button>
                    )}
                    {(writable(project) || project.status === 'ARCHIVED') && (
                      <Button
                        danger
                        onClick={() => {
                          void confirmMutation({
                            title: 'Remove this member?',
                            content:
                              'Access ends immediately. Historical contributions are retained.',
                            onOk: () => action.mutateAsync({ kind: 'remove', id: member.id }),
                          });
                        }}
                      >
                        Remove
                      </Button>
                    )}
                  </Space>
                ),
            },
          ]}
        />
      </RemoteState>
      {project.currentMembership.role !== 'OWNER' &&
        (writable(project) || project.status === 'ARCHIVED') && (
          <Button
            danger
            onClick={() => {
              void confirmMutation({
                title: 'Leave this Project?',
                content:
                  'A new invitation is required to rejoin. Previous permission overrides will not be restored.',
                onOk: () => action.mutateAsync({ kind: 'leave' }),
              });
            }}
          >
            Leave project
          </Button>
        )}
      {owner && (
        <>
          <section className="surface panel">
            <h2>Invite a collaborator</h2>
            <p className="muted">
              Invitations expire after seven days. New users must verify the invited email before
              accepting.
            </p>
            <Form
              form={inviteForm}
              layout="vertical"
              initialValues={{ role: 'RESEARCHER' }}
              onFinish={(values) => invite.mutate({ ...values, email: values.email.trim() })}
              onValuesChange={() => invite.reset()}
              disabled={!editable || invite.isPending}
            >
              <Form.Item
                label="Invitee email"
                name="email"
                rules={[{ required: true, type: 'email', max: 254 }]}
              >
                <Input autoComplete="email" placeholder="colleague@university.edu" />
              </Form.Item>
              <Form.Item label="Project role" name="role" rules={[{ required: true }]}>
                <Select
                  options={['RESEARCHER', 'CURATOR'].map((value) => ({
                    value,
                    label: displayLabel(value),
                  }))}
                />
              </Form.Item>
              <p className="small muted">
                {invitationRole === 'CURATOR'
                  ? 'Curators review scientific results and curate the graph. Access follows Project permissions.'
                  : 'Researchers explore the literature and investigate connections. Access follows Project permissions.'}
              </p>
              <Button type="primary" htmlType="submit" loading={invite.isPending}>
                Send invitation
              </Button>
            </Form>
            <MutationFeedback error={invite.error} />
            {invite.isSuccess && (
              <Alert
                role="status"
                showIcon
                type="success"
                title="Invitation created."
                description={`${invite.data.email} can join as a ${displayLabel(invite.data.role)} using the invitation in their email. They appear in Members after accepting.`}
              />
            )}
          </section>
          <section className="surface panel">
            <div className="panel-header">
              <h2>Invitations</h2>
              <Button loading={invitations.isFetching} onClick={() => void invitations.refetch()}>
                Refresh invitations
              </Button>
            </div>
            <p className="muted small">
              Pending invitations are waiting for a response. Expired, declined or revoked
              invitations require a new invitation.
            </p>
            <RemoteState
              pending={invitations.isPending}
              error={invitations.error}
              retry={() => void invitations.refetch()}
            >
              <Table<Invitation>
                rowKey="id"
                dataSource={invitations.data?.items ?? []}
                scroll={{ x: 650 }}
                locale={{
                  emptyText: (
                    <Empty description="No invitations yet. Invite a collaborator above." />
                  ),
                }}
                pagination={{
                  hideOnSinglePage: true,
                  current: invitationPage + 1,
                  pageSize: 20,
                  total: invitations.data?.page.totalElements ?? 0,
                  showSizeChanger: false,
                  onChange: (value) => setInvitationPage(value - 1),
                }}
                columns={[
                  { title: 'Invited email', dataIndex: 'email' },
                  { title: 'Role', dataIndex: 'role', render: displayLabel },
                  {
                    title: 'Status',
                    dataIndex: 'status',
                    render: (value) => <StatusTag value={value} />,
                  },
                  {
                    title: 'Expires',
                    dataIndex: 'expiresAt',
                    render: (value: string) => (
                      <time dateTime={value}>{new Date(value).toLocaleString()}</time>
                    ),
                  },
                  {
                    title: 'Actions',
                    render: (_, invitation) =>
                      editable &&
                      invitation.status === 'PENDING' && (
                        <Button
                          danger
                          disabled={action.isPending}
                          onClick={() => {
                            void confirmMutation({
                              title: 'Revoke this invitation?',
                              content: `${invitation.email} will no longer be able to use this invitation. You can create a new one later.`,
                              okText: 'Revoke invitation',
                              okButtonProps: { danger: true },
                              onOk: () => action.mutateAsync({ kind: 'revoke', id: invitation.id }),
                            });
                          }}
                        >
                          Revoke
                        </Button>
                      ),
                  },
                ]}
              />
            </RemoteState>
          </section>
          <p className="inline-note">
            Ownership transfer requires recipient acceptance. Transfer completion and administrative
            recovery are not available yet.
          </p>
        </>
      )}
      <Modal
        title="Member permission overrides"
        open={Boolean(selected)}
        destroyOnHidden
        footer={null}
        onCancel={() => {
          setSelected(undefined);
          overrideForm.resetFields();
        }}
      >
        <RemoteState pending={catalog.isPending} error={catalog.error}>
          <p>Inherit uses the role default. Protected permissions cannot be overridden.</p>
          <Form
            key={selected?.id}
            form={overrideForm}
            layout="vertical"
            onFinish={(values) => overrides.mutate(values)}
          >
            {catalog.data
              ?.filter((item) => item.active && item.customizable && !item.protected)
              .map((item) => (
                <section key={item.code}>
                  <Form.Item
                    label={`${item.name} (default ${selected ? item.roleDefaults[selected.role] : 'DENY'})`}
                    name={['permissions', item.code, 'effect']}
                    initialValue="INHERIT"
                  >
                    <Select
                      options={['INHERIT', 'ALLOW', 'DENY'].map((value) => ({
                        value,
                        label: value,
                      }))}
                    />
                  </Form.Item>
                  <Form.Item
                    label={`Reason for ${item.name}`}
                    name={['permissions', item.code, 'reason']}
                    dependencies={[['permissions', item.code, 'effect']]}
                    rules={[
                      { max: 500 },
                      {
                        validator: (_, value: string | undefined) => {
                          const effect: string | undefined = overrideForm.getFieldValue([
                            'permissions',
                            item.code,
                            'effect',
                          ]);
                          return effect && effect !== 'INHERIT' && !value?.trim()
                            ? Promise.reject(new Error('Provide a reason for this override.'))
                            : Promise.resolve();
                        },
                      },
                    ]}
                  >
                    <Input />
                  </Form.Item>
                </section>
              ))}
            <Button
              type="primary"
              htmlType="submit"
              loading={overrides.isPending}
              disabled={!editable}
            >
              Save permission overrides
            </Button>
          </Form>
          <MutationFeedback error={overrides.error} />
        </RemoteState>
      </Modal>
    </div>
  );
}
