import { useEffect, useRef, useState } from 'react';
import { MailOutlined, CheckCircleOutlined, SafetyOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Modal, Space } from 'antd';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { authApi, GoogleSignIn, useAuth } from '@/features/auth';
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
  const auth = useAuth();
  const { user } = auth;
  const [switchOpen, setSwitchOpen] = useState(false);
  const switchFrom = useRef<string | undefined>(undefined);
  const [switchForm] = Form.useForm<{ email: string; password: string }>();
  const preview = useQuery({
    queryKey: projectKeys.invitationPreview(token),
    queryFn: () => projectApi.invitationPreview(token),
    retry: false,
  });
  const response = useMutation({
    mutationFn: (accept: boolean) => projectApi.respond(token, accept),
    onSuccess: async (member) => {
      await client.invalidateQueries({ queryKey: projectKeys.all });
      await client.invalidateQueries({ queryKey: projectKeys.invitationPreview(token) });
      if (member)
        await client.invalidateQueries({ queryKey: projectKeys.detail(member.projectId) });
    },
  });
  const switchLogin = useMutation({
    mutationFn: authApi.login,
    onSuccess: (nextUser) => {
      auth.signedIn(nextUser);
      switchForm.resetFields();
      setSwitchOpen(false);
      response.reset();
    },
  });
  useEffect(() => {
    if (switchOpen && switchFrom.current && user?.id && user.id !== switchFrom.current) {
      setSwitchOpen(false);
      response.reset();
      void client.invalidateQueries({ queryKey: projectKeys.invitationPreview(token) });
    }
  }, [switchOpen, user?.id, client, token, response]);
  const error = response.error instanceof ApiError ? response.error : undefined;
  const previewError = preview.error instanceof ApiError ? preview.error : undefined;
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
  const invitationStatus = preview.data?.status;
  const canRespond = invitationStatus === 'PENDING';
  const unavailable =
    invitationStatus === 'EXPIRED'
      ? {
          title: 'This invitation has expired',
          description: 'Ask the Project Owner to send you a new invitation.',
        }
      : invitationStatus && invitationStatus !== 'PENDING'
        ? {
            title: `This invitation was ${displayLabel(invitationStatus).toLowerCase()}`,
            description:
              invitationStatus === 'ACCEPTED'
                ? 'This invitation has already been accepted. Open your projects to continue.'
                : 'This invitation can no longer be used. Ask the Project Owner for a new one if needed.',
          }
        : undefined;
  const previewExpectedError =
    previewError?.code === 'INVITATION_EMAIL_MISMATCH'
      ? {
          title: 'Use the account that received this invitation',
          description:
            'This invitation belongs to a different email address. Switch accounts and sign in with the invited email.',
        }
      : previewError?.code === 'INVITATION_INVALID_OR_USED'
        ? {
            title: 'This invitation is no longer available',
            description: 'Check the link or ask the Project Owner to send you a new invitation.',
          }
        : undefined;
  return (
    <>
      <h2>
        {preview.data
          ? `You’re invited to collaborate on ${preview.data.projectName}`
          : 'You’re invited to collaborate'}
      </h2>
      {preview.isPending ? (
        <p className="muted">Loading invitation details…</p>
      ) : preview.data ? (
        <p className="muted">
          Join as <strong>{displayLabel(preview.data.role)}</strong>. This invitation expires{' '}
          <time dateTime={preview.data.expiresAt}>
            {new Date(preview.data.expiresAt).toLocaleString('en-US')}
          </time>
          .
        </p>
      ) : (
        <p className="muted">Review this invitation before responding.</p>
      )}
      <div className="invitation-account">
        <SafetyOutlined aria-hidden />
        <div>
          <span className="small muted">Responding as</span>
          <strong>{user?.email}</strong>
        </div>
        <Button
          type="link"
          disabled={response.isPending}
          onClick={() => {
            switchFrom.current = user?.id;
            setSwitchOpen(true);
          }}
        >
          Switch account
        </Button>
      </div>
      <p className="small muted">
        Use the same verified email that received the invitation. You can change accounts here and
        keep this invitation open.
      </p>
      {expectedError && (
        <Alert
          type="error"
          showIcon
          title={expectedError.title}
          description={expectedError.description}
        />
      )}
      {(unavailable || previewExpectedError) && (
        <Alert
          type="error"
          showIcon
          title={(unavailable ?? previewExpectedError)?.title}
          description={(unavailable ?? previewExpectedError)?.description}
        />
      )}
      <MutationFeedback error={expectedError ? undefined : response.error} />
      <MutationFeedback error={previewExpectedError ? undefined : preview.error} />
      <Modal
        open={switchOpen}
        title="Switch account"
        footer={null}
        onCancel={() => setSwitchOpen(false)}
        destroyOnHidden
      >
        <p className="muted">Sign in with the email that received this invitation.</p>
        <Form
          form={switchForm}
          layout="vertical"
          onFinish={(values) => switchLogin.mutate(values)}
          onValuesChange={() => switchLogin.reset()}
        >
          <Form.Item
            label="Email"
            name="email"
            rules={[{ required: true, type: 'email', max: 254 }]}
          >
            <Input autoComplete="email" />
          </Form.Item>
          <Form.Item label="Password" name="password" rules={[{ required: true }]}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={switchLogin.isPending} block>
            Switch with email
          </Button>
        </Form>
        <MutationFeedback error={switchLogin.error} />
        <div className="login-divider">
          <span>or choose a Google account</span>
        </div>
        <GoogleSignIn />
      </Modal>
      {!terminal && canRespond && (
        <Space wrap className="invitation-actions">
          <Button
            type="primary"
            size="large"
            loading={response.isPending && response.variables === true}
            disabled={response.isPending}
            onClick={() => response.mutate(true)}
          >
            Accept invitation
          </Button>
          <Button
            size="large"
            loading={response.isPending && response.variables === false}
            disabled={response.isPending}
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
