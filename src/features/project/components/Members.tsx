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
    permissions: Partial<Record<PermissionCode, { effect?: 'ALLOW' | 'DENY'; reason?: string }>>;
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
  const pendingTransfer = useQuery({
    queryKey: projectKeys.pendingTransfer(project.id),
    queryFn: () => projectApi.pendingTransfer(project.id),
    enabled: writable(project),
    refetchInterval: 15_000,
  });
  const refreshProject = () =>
    client.invalidateQueries({ queryKey: projectKeys.detail(project.id), exact: true });
  const refreshMembers = () =>
    client.invalidateQueries({ queryKey: projectKeys.members(project.id, memberPage) });
  const refreshInvitations = () =>
    client.invalidateQueries({ queryKey: projectKeys.invitations(project.id, invitationPage) });
  const invite = useCommand(
    (input: { email: string; role: 'RESEARCHER' | 'CURATOR' }, key) =>
      projectApi.invite(project.id, input, key),
    async () => {
      inviteForm.resetFields();
      setInvitationPage(0);
      await Promise.all([refreshProject(), refreshInvitations()]);
    },
  );
  useServerValidation(inviteForm, invite.error, ['email', 'role']);
  const action = useMutation({
    mutationFn: async (input: {
      kind: 'remove' | 'role' | 'revoke' | 'leave';
      id?: string;
      role?: 'RESEARCHER' | 'CURATOR';
    }) => {
      if (input.kind === 'leave') await projectApi.leave(project.id);
      else if (input.kind === 'remove') await projectApi.remove(project.id, input.id!);
      else if (input.kind === 'revoke') await projectApi.revoke(project.id, input.id!);
      else await projectApi.role(project.id, input.id!, input.role!);
    },
    onSuccess: async (_, input) => {
      if (input.kind === 'leave') {
        await client.cancelQueries({ queryKey: projectKeys.detail(project.id) });
        client.removeQueries({ queryKey: projectKeys.detail(project.id) });
        await client.invalidateQueries({ queryKey: projectKeys.all });
        navigate('/projects', { replace: true });
        return;
      }
      await Promise.all([
        refreshProject(),
        input.kind === 'revoke' ? refreshInvitations() : refreshMembers(),
      ]);
    },
  });
  const overrides = useMutation({
    mutationFn: (values: {
      permissions: Partial<Record<PermissionCode, { effect?: 'ALLOW' | 'DENY'; reason?: string }>>;
    }) => {
      const inputs: PermissionOverride[] = (catalog.data ?? [])
        .filter((item) => item.customizable && !item.protected)
        .flatMap((item) => {
          const value = values.permissions[item.code];
          return value?.effect === 'ALLOW' || value?.effect === 'DENY'
            ? [
                {
                  permissionCode: item.code,
                  effect: value.effect,
                  reason: value.reason?.trim() ?? '',
                },
              ]
            : [];
        });
      return projectApi.overrides(project.id, selected!.id, inputs);
    },
    onSuccess: async () => {
      setSelected(undefined);
      await Promise.all([refreshProject(), refreshMembers()]);
    },
  });
  const ownership = useMutation({
    mutationFn: (
      input: { kind: 'create'; targetMemberId: string } | { kind: 'accept' | 'decline' | 'cancel' },
    ) => {
      if (input.kind === 'create') return projectApi.transfer(project.id, input.targetMemberId);
      if (input.kind === 'accept') return projectApi.acceptTransfer(pendingTransfer.data!.id);
      if (input.kind === 'decline') return projectApi.declineTransfer(pendingTransfer.data!.id);
      return projectApi.cancelTransfer(pendingTransfer.data!.id);
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: projectKeys.pendingTransfer(project.id) }),
        refreshProject(),
        refreshMembers(),
        client.invalidateQueries({ queryKey: projectKeys.all }),
      ]);
    },
  });
  const transferTarget = members.data?.items.find(
    (member) => member.id === pendingTransfer.data?.targetMemberId,
  );
  const transferTargetLabel = transferTarget
    ? transferTarget.userDisplayName || transferTarget.userEmail || transferTarget.userId
    : 'the selected member';
  const acceptingOwnership = pendingTransfer.data?.targetMemberId === project.currentMembership.id;
  return (
    <div className="page-stack">
      <PageHeading
        title="Members & permissions"
        description="Roles and access apply only to this Project."
      />
      <MutationFeedback error={action.error} success={action.isSuccess && 'Membership updated.'} />
      {pendingTransfer.error && (
        <Alert
          showIcon
          type="warning"
          title="Ownership transfer status is temporarily unavailable"
          description="Member management is still available. Retry to check whether a transfer is waiting for acceptance."
          action={
            <Button
              loading={pendingTransfer.isFetching}
              onClick={() => void pendingTransfer.refetch()}
            >
              Retry
            </Button>
          }
        />
      )}
      <MutationFeedback error={ownership.error} />
      {pendingTransfer.data && acceptingOwnership && (
        <Alert
          showIcon
          type="warning"
          title="You’ve been asked to become the Project Owner"
          description="Accepting gives you full ownership responsibilities. The current Owner becomes a Researcher."
          action={
            <Space wrap>
              <Button
                type="primary"
                loading={ownership.isPending}
                onClick={() => {
                  void confirmMutation({
                    title: 'Accept Project ownership?',
                    content:
                      'You will become the Owner and take responsibility for membership, permissions, and Project lifecycle actions.',
                    okText: 'Accept ownership',
                    onOk: () => ownership.mutateAsync({ kind: 'accept' }),
                  });
                }}
              >
                Accept ownership
              </Button>
              <Button
                danger
                disabled={ownership.isPending}
                onClick={() => {
                  void confirmMutation({
                    title: 'Decline Project ownership?',
                    content:
                      'You will remain in your current role. The current Owner can send a new transfer request later.',
                    okText: 'Decline ownership',
                    okButtonProps: { danger: true },
                    onOk: () => ownership.mutateAsync({ kind: 'decline' }),
                  });
                }}
              >
                Decline
              </Button>
            </Space>
          }
        />
      )}
      {pendingTransfer.data && owner && (
        <Alert
          showIcon
          type="info"
          title={`Waiting for ${transferTargetLabel} to accept ownership`}
          description="You remain the Project Owner until the selected member accepts the request."
          action={
            <Button
              danger
              loading={ownership.isPending}
              onClick={() => {
                void confirmMutation({
                  title: 'Cancel ownership transfer?',
                  content:
                    'The selected member will no longer be able to accept this request. You can send another transfer request afterward.',
                  okText: 'Cancel transfer',
                  okButtonProps: { danger: true },
                  onOk: () => ownership.mutateAsync({ kind: 'cancel' }),
                });
              }}
            >
              Cancel transfer
            </Button>
          }
        />
      )}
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
              render: (_, member) => member.userDisplayName || member.userEmail || 'Project member',
            },
            {
              title: 'Role',
              render: (_, member) =>
                editable && member.role !== 'OWNER' ? (
                  <Select
                    aria-label={`Role for ${member.userDisplayName || member.userEmail || 'Project member'}`}
                    value={member.role}
                    disabled={
                      action.isPending || pendingTransfer.data?.targetMemberId === member.id
                    }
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
                        disabled={pendingTransfer.data?.targetMemberId === member.id}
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
                    {editable && can(project, 'OWNERSHIP_TRANSFER') && !pendingTransfer.data && (
                      <Button
                        type="primary"
                        loading={ownership.isPending}
                        onClick={() => {
                          const label = member.userDisplayName || member.userEmail || member.userId;
                          void confirmMutation({
                            title: `Transfer ownership to ${label}?`,
                            content:
                              'The member must accept before ownership changes. After acceptance, you become a Researcher and lose Owner-only controls.',
                            okText: 'Send transfer request',
                            onOk: () =>
                              ownership.mutateAsync({
                                kind: 'create',
                                targetMemberId: member.id,
                              }),
                          });
                        }}
                      >
                        Transfer ownership
                      </Button>
                    )}
                    {(writable(project) || project.status === 'ARCHIVED') && (
                      <Button
                        danger
                        disabled={pendingTransfer.data?.targetMemberId === member.id}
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
                      <time dateTime={value}>{new Date(value).toLocaleString('en-US')}</time>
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
            Ownership changes only after the selected member accepts the transfer request.
          </p>
        </>
      )}
      <Modal
        title="Member permission overrides"
        open={Boolean(selected)}
        width={720}
        destroyOnHidden
        footer={null}
        onCancel={() => {
          setSelected(undefined);
          overrideForm.resetFields();
        }}
      >
        <RemoteState pending={catalog.isPending} error={catalog.error}>
          <Alert
            type="info"
            showIcon
            title="Overrides apply only to this member"
            description="Leave a permission unchanged to use the member’s role default. Clear a selection to remove an existing override."
          />
          <Form
            key={selected?.id}
            form={overrideForm}
            layout="vertical"
            onFinish={(values) => overrides.mutate(values)}
          >
            <div className="permission-fields">
              {catalog.data
                ?.filter((item) => item.active && item.customizable && !item.protected)
                .map((item) => {
                  const roleDefault = selected ? item.roleDefaults[selected.role] : 'DENY';
                  return (
                    <section className="permission-setting" key={item.code}>
                      <div className="permission-row">
                        <div>
                          <strong>{item.name}</strong>
                          <p>
                            {item.description ||
                              `Controls ${item.resourceScope.toLowerCase()} access.`}
                          </p>
                          <p>Role default: {displayLabel(roleDefault)}</p>
                        </div>
                        <Form.Item name={['permissions', item.code, 'effect']} noStyle>
                          <Select
                            aria-label={`${item.name} permission`}
                            allowClear
                            placeholder={`Use role default (${displayLabel(roleDefault)})`}
                            options={[
                              { value: 'ALLOW', label: 'Allow' },
                              { value: 'DENY', label: 'Deny' },
                            ]}
                          />
                        </Form.Item>
                      </div>
                      <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => {
                          const effect = getFieldValue(['permissions', item.code, 'effect']) as
                            'ALLOW' | 'DENY' | undefined;
                          return effect ? (
                            <Form.Item
                              label="Reason for override (optional)"
                              name={['permissions', item.code, 'reason']}
                              extra="Saved as a note and shown here when this permission is edited later. It does not affect access."
                              rules={[{ max: 500 }]}
                            >
                              <Input.TextArea
                                rows={2}
                                placeholder="Explain why this member needs a different permission."
                              />
                            </Form.Item>
                          ) : null;
                        }}
                      </Form.Item>
                    </section>
                  );
                })}
            </div>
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
