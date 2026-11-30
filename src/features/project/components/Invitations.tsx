import { MailOutlined, CheckCircleOutlined, SafetyOutlined } from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Space } from 'antd';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { authApi, useAuth } from '@/features/auth';
import { ApiError } from '@/shared/api/client';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { PageHeading } from '@/shared/components/PageHeading';
import { displayLabel } from '@/shared/lib/presentation';
import { projectApi, projectKeys } from '../api';
import { invitationPath } from '../utils/invitation-path';

function InvitationEntry() {
  const navigate = useNavigate();
  const [form] = Form.useForm<{ invitation: string }>();
  return (
    <>
      <h2>Join your research team</h2>
      <p className="muted">
        Paste the invitation link or code from your email. You can review the next step before
        joining.
      </p>
      <Form
        form={form}
        layout="vertical"
        onFinish={({ invitation }) => {
          const path = invitationPath(invitation, window.location.origin);
          if (path) {
            form.resetFields();
            navigate(path);
          }
        }}
      >
        <Form.Item
          label="Invitation link or code"
          name="invitation"
          extra="Copy only the link or code, without the surrounding email text."
          rules={[
            {
              validator: (_, value: string | undefined) =>
                value && invitationPath(value, window.location.origin)
                  ? Promise.resolve()
                  : Promise.reject(
                      new Error('Paste a complete invitation code or a link to this app.'),
                    ),
            },
          ]}
        >
          <Input.TextArea autoComplete="off" spellCheck={false} rows={3} />
        </Form.Item>
        <Button type="primary" htmlType="submit" size="large">
          Continue
        </Button>
      </Form>
      <p className="invitation-footnote muted">
        Invitations are valid for seven days. If yours has expired, ask the Project Owner for a new
        one.
      </p>
    </>
  );
}

function InvitationResponse({ token }: { token: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const response = useMutation({
    mutationFn: (accept: boolean) => projectApi.respond(token, accept),
    onSuccess: async (member) => {
      await client.invalidateQueries({ queryKey: projectKeys.all });
      if (member)
        await client.invalidateQueries({ queryKey: projectKeys.detail(member.projectId) });
    },
  });
  const logout = useMutation({ mutationFn: () => authApi.logout(false) });
  const error = response.error instanceof ApiError ? response.error : undefined;
  const terminal =
    error && ['INVITATION_EXPIRED', 'INVITATION_INVALID_OR_USED'].includes(error.code);
  const expectedError =
    error?.code === 'INVITATION_EMAIL_MISMATCH'
      ? {
          title: 'Use the account that received this invitation',
          description:
            'This invitation belongs to a different email address. Switch accounts and sign in with the invited email.',
        }
      : error?.code === 'INVITATION_EXPIRED'
        ? {
            title: 'This invitation has expired',
            description: 'Ask the Project Owner to send you a new invitation.',
          }
        : error?.code === 'INVITATION_INVALID_OR_USED'
          ? {
              title: 'This invitation is no longer active',
              description:
                'The Project Owner may have withdrawn it, or it may already have been used. Check your projects or ask the Owner to send you a new invitation.',
            }
          : error?.code === 'PROJECT_MEMBERSHIP_LOCKED'
            ? {
                title: 'This Project is not accepting invitation responses',
                description:
                  'The Project may be archived or in the Recycle Bin. Contact the Project Owner.',
              }
            : undefined;
  if (response.isSuccess) {
    const accepted = response.variables === true;
    const membership = response.data;
    return (
      <div className="invitation-result" role="status" aria-live="polite">
        <CheckCircleOutlined className="invitation-result-icon" aria-hidden />
        <h2>{accepted ? 'You’ve joined the Project' : 'Invitation declined'}</h2>
        <p className="muted">
          {accepted
            ? `You can now access the Project${membership ? ` as a ${displayLabel(membership.role)}` : ''}.`
            : 'You haven’t joined this Project. To join later, ask the Owner for a new invitation.'}
        </p>
        {accepted && membership && (
          <Button
            size="large"
            type="primary"
            onClick={() => navigate(`/projects/${encodeURIComponent(membership.projectId)}`)}
          >
            Open project
          </Button>
        )}
        <Link to="/projects">View your projects</Link>
      </div>
    );
  }
  return (
    <>
      <h2>You’re invited to collaborate</h2>
      <p className="muted">Accept to join the Project with the role assigned by its Owner.</p>
      <div className="invitation-account">
        <SafetyOutlined aria-hidden />
        <div>
          <span className="small muted">Responding as</span>
          <strong>{user?.email}</strong>
        </div>
        <Button
          type="link"
          disabled={response.isPending}
          loading={logout.isPending}
          onClick={() => logout.mutate()}
        >
          Switch account
        </Button>
      </div>
      <p className="small muted">
        Use the same verified email that received the invitation. Switching accounts signs you out
        on this device and keeps this invitation open.
      </p>
      {expectedError && (
        <Alert
          type="error"
          showIcon
          title={expectedError.title}
          description={expectedError.description}
        />
      )}
      <MutationFeedback error={expectedError ? undefined : response.error} />
      <MutationFeedback error={logout.error} />
      {!terminal && (
        <Space wrap className="invitation-actions">
          <Button
            type="primary"
            size="large"
            loading={response.isPending && response.variables === true}
            disabled={response.isPending || logout.isPending}
            onClick={() => response.mutate(true)}
          >
            Accept invitation
          </Button>
          <Button
            size="large"
            loading={response.isPending && response.variables === false}
            disabled={response.isPending || logout.isPending}
            onClick={() => response.mutate(false)}
          >
            Decline invitation
          </Button>
        </Space>
      )}
      <p className="invitation-footnote small muted">
        Declining closes this invitation. You’ll need a new one to join later.
      </p>
      <Space wrap>
        <Link to="/invitations">Use another invitation</Link>
        <Link to="/projects">View your projects</Link>
      </Space>
    </>
  );
}

export function Invitations() {
  const { invitationToken } = useParams();
  return (
    <div className="page-stack invitation-page">
      <PageHeading
        title="Project invitation"
        description="A shared space for your research team."
      />
      <section className="surface invitation-card">
        <span className="invitation-symbol" aria-hidden>
          <MailOutlined />
        </span>
        {invitationToken ? (
          <InvitationResponse key={invitationToken} token={invitationToken} />
        ) : (
          <>
            <InvitationEntry />
            <Link to="/projects">Back to your projects</Link>
          </>
        )}
      </section>
    </div>
  );
}
