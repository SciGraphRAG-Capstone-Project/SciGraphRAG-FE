import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Empty, Form, Input, Modal, Select, Space, Table, Tag } from 'antd';
import { UserAddOutlined } from '@ant-design/icons';
import { PreviewFeedback, PreviewPage } from '@/shared/components/PreviewPage';
import { ProjectNavigation } from './Projects';
import { useRouteProject } from '../model/useRouteProject';
import {
  permissionDraft,
  explicitOverrides,
  previewPermissionCatalog,
  type PermissionDraft,
  type PreviewMember as Member,
} from '@/entities/project';
import { usePreviewProfile } from '@/entities/profile';
import { PermissionFields } from './PermissionFields';

export function ProjectMembers() {
  const { project, teams, updateTeam } = useRouteProject();
  const { profile } = usePreviewProfile();
  const [invite, setInvite] = useState(false);
  const [editing, setEditing] = useState<Member>();
  const [removing, setRemoving] = useState<Member>();
  const [feedback, setFeedback] = useState('');
  const [form] = Form.useForm<{ email: string; role: string; overrides: PermissionDraft }>();
  const [permissionForm] = Form.useForm<{ role: Member['role']; overrides: PermissionDraft }>();
  if (!project)
    return <Empty description={<Link to="/projects">Choose an available project</Link>} />;
  const editable = project.role === 'Owner' && project.status === 'Active';
  const { members, invitations, overrides } = teams[project.id];
  const projectMembers = members.map((member) =>
    member.id === 'mira' ? { ...member, name: profile.name, email: profile.email } : member,
  );
  return (
    <PreviewPage
      title="Members & permissions"
      description={`${project.name} · Keep access specific to your research team.`}
      actions={
        <Button
          type="primary"
          disabled={!editable}
          icon={<UserAddOutlined />}
          onClick={() => {
            form.resetFields();
            setInvite(true);
          }}
        >
          Invite member
        </Button>
      }
    >
      <ProjectNavigation />
      <Alert
        showIcon
        type="info"
        title={editable ? 'Project owner view' : 'Read-only membership view'}
        description="Owner manages membership. Researcher and Curator are project roles; they do not grant system administration access."
      />
      <section className="surface preview-table">
        <div className="table-toolbar">
          <h2 style={{ margin: 0 }}>Project members</h2>
          <Tag>{projectMembers.length} members</Tag>
        </div>
        <Table<Member>
          rowKey="id"
          dataSource={projectMembers}
          pagination={false}
          scroll={{ x: 720 }}
          columns={[
            {
              title: 'Member',
              dataIndex: 'name',
              render: (name: string, member) => (
                <>
                  <span className="record-title">{name}</span>
                  <span className="record-subtitle">{member.email}</span>
                </>
              ),
            },
            {
              title: 'Project role',
              dataIndex: 'role',
              render: (value: string) => <Tag>{value}</Tag>,
            },
            {
              title: 'Access',
              render: (_, member) => (
                <Space>
                  <Button
                    disabled={!editable || member.role === 'Owner'}
                    onClick={() => {
                      setEditing(member);
                      permissionForm.setFieldsValue({
                        role: member.role,
                        overrides: permissionDraft(overrides[member.id] ?? {}),
                      });
                    }}
                  >
                    Permissions
                  </Button>
                  <Button
                    danger
                    disabled={!editable || member.role === 'Owner'}
                    onClick={() => setRemoving(member)}
                  >
                    Remove
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </section>
      <section className="surface panel">
        <h2>Pending invitations</h2>
        {!invitations.length ? (
          <Empty description="No invitations in this preview" />
        ) : (
          invitations.map((item) => (
            <div className="permission-row" key={item.email}>
              <div>
                <strong>{item.email}</strong>
                <p>
                  {item.role} · {item.status} · {Object.keys(item.permissionOverrides ?? {}).length}{' '}
                  explicit overrides
                </p>
                {Object.keys(item.permissionOverrides ?? {}).length > 0 && (
                  <details className="small">
                    <summary>Inspect invitation permissions</summary>
                    {Object.entries(item.permissionOverrides ?? {}).map(([code, override]) => (
                      <p key={code}>
                        {previewPermissionCatalog.find((permission) => permission.code === code)
                          ?.label ?? code}
                        : {override.effect === 'ALLOW' ? 'Allow' : 'Deny'} · {override.reason}
                      </p>
                    ))}
                  </details>
                )}
              </div>
              <Button
                disabled={!editable || item.status !== 'Pending'}
                onClick={() => {
                  updateTeam(project.id, (team) => ({
                    ...team,
                    invitations: team.invitations.map((invitation) =>
                      invitation.email === item.email
                        ? { ...invitation, status: 'Withdrawn' }
                        : invitation,
                    ),
                  }));
                  setFeedback(
                    'Invitation withdrawal previewed. No email or membership was changed.',
                  );
                }}
              >
                Withdraw
              </Button>
            </div>
          ))
        )}
      </section>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title="Invite a project member"
        style={{ top: 24 }}
        styles={{ body: { maxHeight: 'calc(100dvh - 180px)', overflowY: 'auto' } }}
        open={invite}
        onCancel={() => setInvite(false)}
        onOk={() => form.submit()}
        okText="Preview invitation"
        destroyOnHidden
      >
        <p className="muted">
          Invite an active, registered Gmail account. The invitee must accept before receiving
          access.
        </p>
        <Form
          form={form}
          layout="vertical"
          initialValues={{ role: 'Researcher', overrides: permissionDraft({}) }}
          onFinish={(values) => {
            if (!editable) return;
            const email = values.email.trim().toLowerCase();
            if (
              members.some((member) => member.email === email) ||
              invitations.some((item) => item.email === email && item.status === 'Pending')
            ) {
              form.setFields([
                {
                  name: 'email',
                  errors: ['This person is already a member or has a pending invitation.'],
                },
              ]);
              return;
            }
            updateTeam(project.id, (team) => ({
              ...team,
              invitations: [
                ...team.invitations.filter((item) => item.email !== email),
                {
                  email,
                  role: values.role,
                  status: 'Pending',
                  permissionOverrides: explicitOverrides(values.overrides),
                },
              ],
            }));
            setFeedback(
              'Invitation added to the sample list. Registration was not checked and no invitation was sent.',
            );
            setInvite(false);
          }}
        >
          <Form.Item
            name="email"
            label="Gmail address"
            normalize={(value: string) => value.trim().toLowerCase()}
            rules={[
              {
                required: true,
                pattern: /^[^\s@]+@gmail\.com$/,
                message: 'Enter a Gmail address.',
              },
            ]}
          >
            <Input type="email" maxLength={254} />
          </Form.Item>
          <Form.Item name="role" label="Project role" rules={[{ required: true }]}>
            <Select options={['Researcher', 'Curator'].map((value) => ({ value, label: value }))} />
          </Form.Item>
          <PermissionFields />
        </Form>
      </Modal>
      <Modal
        title={`Permissions for ${editing?.name ?? 'member'}`}
        style={{ top: 24 }}
        styles={{ body: { maxHeight: 'calc(100dvh - 180px)', overflowY: 'auto' } }}
        open={Boolean(editing)}
        onCancel={() => setEditing(undefined)}
        okText="Apply permission preview"
        onOk={() => permissionForm.submit()}
        width={640}
        destroyOnHidden
      >
        <Form
          form={permissionForm}
          layout="vertical"
          onFinish={(values) => {
            if (!editing || !editable) return;
            updateTeam(project.id, (team) => ({
              ...team,
              members: team.members.map((member) =>
                member.id === editing.id ? { ...member, role: values.role } : member,
              ),
              overrides: { ...team.overrides, [editing.id]: explicitOverrides(values.overrides) },
            }));
            setFeedback(
              'Role and permission overrides updated in this view. Project access has not changed.',
            );
            setEditing(undefined);
          }}
        >
          <Form.Item name="role" label="Project role" rules={[{ required: true }]}>
            <Select
              aria-label="Project role"
              options={['Researcher', 'Curator'].map((value) => ({ value, label: value }))}
            />
          </Form.Item>
          <PermissionFields />
        </Form>
      </Modal>
      <Modal
        title={`Remove ${removing?.name ?? 'member'}?`}
        open={Boolean(removing)}
        onCancel={() => setRemoving(undefined)}
        okText="Preview removal"
        okButtonProps={{ danger: true }}
        onOk={() => {
          updateTeam(project.id, (team) => ({
            ...team,
            members: team.members.filter((member) => member.id !== removing?.id),
            overrides: Object.fromEntries(
              Object.entries(team.overrides).filter(([id]) => id !== removing?.id),
            ),
          }));
          setFeedback(
            'Member removed from this sample view. Past research and activity are retained.',
          );
          setRemoving(undefined);
        }}
      >
        <p>This would revoke future access while preserving their contribution history.</p>
      </Modal>
    </PreviewPage>
  );
}

export function Invitations() {
  const [decision, setDecision] = useState('');
  const [state, setState] = useState('Pending');
  return (
    <PreviewPage
      title="Your invitations"
      description="Review a project invitation before joining a research team."
    >
      <div className="preview-toolbar">
        <Select
          aria-label="Invitation preview state"
          value={state}
          onChange={(value) => {
            setState(value);
            setDecision('');
          }}
          options={['Pending', 'Expired', 'Withdrawn', 'Wrong account'].map((value) => ({
            value,
            label: value,
          }))}
        />
      </div>
      <article className="surface panel">
        <Tag color={state === 'Pending' ? 'gold' : 'default'}>{decision || state}</Tag>
        <h2 style={{ marginTop: 16 }}>Evidence synthesis lab</h2>
        <p className="muted">
          Sam Park invited the sample account mira.chen@gmail.com to join as a{' '}
          <strong>Researcher</strong>.
        </p>
        <p>Study source-grounded explanations and compare research evidence with the team.</p>
        {state === 'Pending' && !decision ? (
          <Space wrap>
            <Button type="primary" onClick={() => setDecision('Accepted preview')}>
              Preview accept invitation
            </Button>
            <Button onClick={() => setDecision('Declined preview')}>Preview decline</Button>
          </Space>
        ) : (
          !decision && (
            <Alert
              showIcon
              type="warning"
              title={
                state === 'Wrong account'
                  ? 'This invitation belongs to another account'
                  : `Invitation ${state.toLowerCase()}`
              }
              description={
                state === 'Wrong account'
                  ? 'Sign in with the invited email address.'
                  : 'Ask the project owner for a new invitation.'
              }
            />
          )
        )}
      </article>
      {decision && (
        <PreviewFeedback>{decision}. No project membership was created or changed.</PreviewFeedback>
      )}
      <Link to="/projects">Back to projects →</Link>
    </PreviewPage>
  );
}
