import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Descriptions, Form, Input, Space } from 'antd';
import { authApi, ChangePassword, GoogleConnection, useAuth } from '@/features/auth';
import { PageHeading } from '@/shared/components/PageHeading';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { RemoteState } from '@/shared/components/RemoteState';
export function Profile() {
  const { user, error, refresh } = useAuth();
  const client = useQueryClient();
  const confirmMutation = useConfirmMutation();
  const update = useMutation({
    mutationFn: (values: { displayName: string }) => authApi.profile(values.displayName),
    onSuccess: (next) => client.setQueryData(['account'], next),
  });
  const logout = useMutation({ mutationFn: authApi.logout });
  return (
    <div className="page-stack">
      <PageHeading title="Your profile" description="Manage your account and session access." />
      <RemoteState
        error={error}
        retry={refresh}
        errorTitle="Your account details could not be refreshed. Please try again."
      />
      <section className="surface panel">
        <Form
          key={user?.id}
          initialValues={{ displayName: user?.displayName }}
          layout="vertical"
          onFinish={(values) => update.mutate(values as { displayName: string })}
        >
          <Form.Item
            label="Display name"
            name="displayName"
            rules={[{ required: true, whitespace: true, max: 100 }]}
          >
            <Input autoComplete="name" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={update.isPending}>
            Save profile
          </Button>
        </Form>
        <MutationFeedback error={update.error} success={update.isSuccess && 'Profile updated.'} />
        <Descriptions
          column={1}
          items={[
            { key: 'email', label: 'Email', children: user?.email },
            { key: 'systemRole', label: 'System role', children: user?.systemRole },
            { key: 'status', label: 'Account status', children: user?.status },
          ]}
        />
      </section>
      {user?.status === 'ACTIVE' && <GoogleConnection />}
      {user?.status === 'ACTIVE' && <ChangePassword />}
      <section className="surface panel">
        <h2>Sessions</h2>
        <p>
          Sign out here ends this SciGraph session. Sign out everywhere ends your SciGraph sessions
          on all devices. Your Google account can remain signed in to your browser.
        </p>
        <Space wrap>
          <Button
            loading={logout.isPending}
            disabled={logout.isPending}
            onClick={() => logout.mutate(false)}
          >
            Sign out here
          </Button>
          <Button
            danger
            loading={logout.isPending}
            disabled={logout.isPending}
            onClick={() => {
              void confirmMutation({
                title: 'Sign out on every device?',
                content:
                  'You will need to sign in to SciGraph again on every device. Your Google account will stay signed in to your browser.',
                onOk: () => logout.mutateAsync(true),
              });
            }}
          >
            Sign out everywhere
          </Button>
        </Space>
        <MutationFeedback error={logout.error} />
        <Alert
          type="info"
          title="Project access is separate"
          description="Your Project roles and permissions can differ between Projects. System Admin does not automatically grant access to private research."
        />
      </section>
    </div>
  );
}
