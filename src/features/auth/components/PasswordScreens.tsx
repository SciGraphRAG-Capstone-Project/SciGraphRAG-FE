import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Space } from 'antd';
import { ApiError } from '@/shared/api/client';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { authApi } from '../api';

function NewPasswordFields() {
  return (
    <>
      <Form.Item
        label="New password"
        name="newPassword"
        rules={[{ required: true, min: 8, max: 128 }]}
        extra="Use 8–128 characters."
      >
        <Input.Password autoComplete="new-password" maxLength={128} />
      </Form.Item>
      <Form.Item
        label="Confirm new password"
        name="confirmation"
        dependencies={['newPassword']}
        rules={[
          { required: true, message: 'Confirm your new password.' },
          ({ getFieldValue }) => ({
            validator(_, value: string) {
              return !value || getFieldValue('newPassword') === value
                ? Promise.resolve()
                : Promise.reject(new Error('The passwords do not match.'));
            },
          }),
        ]}
      >
        <Input.Password autoComplete="new-password" maxLength={128} />
      </Form.Item>
    </>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState<string>();
  const [complete, setComplete] = useState(false);
  const [requestForm] = Form.useForm<{ email: string }>();
  const [resetForm] = Form.useForm<{ otp: string; newPassword: string; confirmation: string }>();
  const request = useMutation({
    mutationFn: authApi.requestPasswordReset,
    onSuccess: (_data, address) => setEmail(address),
  });
  const reset = useMutation({
    mutationFn: authApi.resetPassword,
    gcTime: 0,
    onSuccess: () => {
      resetForm.resetFields();
      reset.reset();
      setComplete(true);
    },
  });
  useServerValidation(requestForm, request.error, ['email']);
  useServerValidation(resetForm, reset.error, ['otp', 'newPassword']);
  return (
    <div className="page-stack">
      <h1>Reset your password</h1>
      {complete ? (
        <Alert
          type="success"
          showIcon
          role="status"
          title="Password reset. Sign in with your new password."
          description="All previous SciGraph sessions have ended."
        />
      ) : email ? (
        <>
          <Alert
            type="info"
            showIcon
            role="status"
            title="Check your email"
            description={`If ${email} belongs to an active account with a password, a reset code will be sent. Google-only accounts should continue with Google.`}
          />
          <Form
            key="reset"
            form={resetForm}
            preserve={false}
            layout="vertical"
            disabled={reset.isPending || request.isPending}
            onFinish={({ otp, newPassword }) => reset.mutate({ email, otp, newPassword })}
          >
            <Form.Item
              label="Reset code"
              name="otp"
              rules={[
                {
                  required: true,
                  pattern: /^[0-9]{6}$/,
                  message: 'Enter the six-digit reset code.',
                },
              ]}
            >
              <Input autoComplete="one-time-code" inputMode="numeric" maxLength={6} />
            </Form.Item>
            <NewPasswordFields />
            <p className="muted">Resetting your password signs you out on every device.</p>
            <Button block type="primary" htmlType="submit" loading={reset.isPending}>
              Reset password
            </Button>
          </Form>
          <MutationFeedback
            error={reset.error}
            errorTitle={
              reset.error instanceof ApiError && reset.error.status === 401
                ? 'The reset code could not be accepted. Check it or request a new code.'
                : undefined
            }
          />
          <Space wrap>
            <Button
              loading={request.isPending}
              disabled={reset.isPending}
              onClick={() => {
                reset.reset();
                request.mutate(email);
              }}
            >
              Send a new code
            </Button>
            <Button
              disabled={reset.isPending || request.isPending}
              onClick={() => {
                setEmail(undefined);
                resetForm.resetFields();
                reset.reset();
                request.reset();
              }}
            >
              Use another email
            </Button>
          </Space>
        </>
      ) : (
        <>
          <p className="muted">
            Enter the email you registered with to request a password reset code.
          </p>
          <Form
            key="request"
            form={requestForm}
            layout="vertical"
            disabled={request.isPending}
            onFinish={({ email: address }) => request.mutate(address.trim())}
          >
            <Form.Item
              label="Email"
              name="email"
              rules={[{ required: true, type: 'email', max: 254 }]}
            >
              <Input autoComplete="email" />
            </Form.Item>
            <Button block type="primary" htmlType="submit" loading={request.isPending}>
              Send reset code
            </Button>
          </Form>
        </>
      )}
      <MutationFeedback error={request.error} />
      <Link to="/login">Back to sign in</Link>
    </div>
  );
}

export function ChangePassword() {
  const navigate = useNavigate();
  const [form] = Form.useForm<{
    currentPassword: string;
    newPassword: string;
    confirmation: string;
  }>();
  const change = useMutation({
    mutationFn: authApi.changePassword,
    gcTime: 0,
    onSuccess: () => {
      form.resetFields();
      change.reset();
      navigate('/login', { replace: true, state: { passwordChanged: true } });
    },
  });
  useServerValidation(form, change.error, ['currentPassword', 'newPassword']);
  return (
    <section className="surface panel">
      <h2>Change password</h2>
      <p>
        For accounts registered with a password. If you only use Google, manage your password with
        Google.
      </p>
      <Form
        form={form}
        preserve={false}
        layout="vertical"
        disabled={change.isPending}
        onFinish={({ currentPassword, newPassword }) =>
          change.mutate({ currentPassword, newPassword })
        }
      >
        <Form.Item label="Current password" name="currentPassword" rules={[{ required: true }]}>
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <NewPasswordFields />
        <p className="muted">Changing your password signs you out on every device.</p>
        <Button type="primary" htmlType="submit" loading={change.isPending}>
          Change password and sign out
        </Button>
      </Form>
      <MutationFeedback
        error={change.error}
        errorTitle={
          change.error instanceof ApiError && change.error.status === 401
            ? 'The password change could not be verified. Check your current password, or sign in again if your session has expired.'
            : undefined
        }
      />
    </section>
  );
}
