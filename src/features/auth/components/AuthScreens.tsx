import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Space } from 'antd';
import { ApiError } from '@/shared/api/client';
import type { OtpChallenge } from '@/shared/api/types';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { GoogleSignIn } from './GoogleSignIn';
import { authApi } from '../api';
import { useAuth } from '../model/auth-context';
function returnPath(state: unknown) {
  if (typeof state !== 'object' || !state || !('returnTo' in state)) return '/projects';
  const value = state.returnTo;
  return typeof value === 'string' && /^\/(?!\/)[a-zA-Z0-9/_-]*$/.test(value) ? value : '/projects';
}
export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();
  const [form] = Form.useForm<{ email: string; password: string }>();
  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: (user) => {
      form.resetFields();
      auth.signedIn(user);
    },
  });
  useServerValidation(form, login.error, ['email', 'password']);
  if (auth.user && !auth.loading) return <Navigate to={returnPath(location.state)} replace />;
  return (
    <div className="page-stack login-card">
      <div>
        <span className="eyebrow">WELCOME BACK</span>
        <h1>Sign in to SciGraph</h1>
        <p className="muted">Your papers, graph and research team are ready when you are.</p>
      </div>
      {typeof location.state === 'object' && location.state?.passwordChanged === true && (
        <Alert
          type="success"
          showIcon
          title="Password changed. Sign in with your new password."
          description="All previous SciGraph sessions have ended."
        />
      )}
      {typeof location.state === 'object' && location.state?.emailVerified === true && (
        <Alert type="success" showIcon title="Email verified. You can now sign in." />
      )}
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          email:
            typeof location.state === 'object' && typeof location.state?.email === 'string'
              ? location.state.email
              : undefined,
        }}
        onFinish={(values) => login.mutate(values)}
        onValuesChange={() => login.reset()}
      >
        <Form.Item label="Email" name="email" rules={[{ required: true, type: 'email', max: 254 }]}>
          <Input autoComplete="email" />
        </Form.Item>
        <Form.Item label="Password" name="password" rules={[{ required: true, max: 128 }]}>
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Button
          block
          type="primary"
          htmlType="submit"
          loading={login.isPending}
          disabled={auth.loading}
        >
          Sign in
        </Button>
      </Form>
      <MutationFeedback
        error={login.error}
        errorTitle={
          login.error instanceof ApiError &&
          login.error.status === 401 &&
          login.error.code === 'INVALID_CREDENTIALS'
            ? 'Email or password is incorrect.'
            : undefined
        }
      />
      <Link to="/forgot-password">Forgot password?</Link>
      {login.error instanceof ApiError && login.error.code === 'EMAIL_NOT_VERIFIED' && (
        <Button
          onClick={() => {
            const email = form.getFieldValue('email');
            form.resetFields(['password']);
            navigate('/verify-email', { state: { email } });
          }}
        >
          Verify your email
        </Button>
      )}
      <div className="login-divider">
        <span>or continue with Google</span>
      </div>
      <GoogleSignIn />
      <p className="small muted login-google-note">
        Choose a Google account in Google's sign-in window.
      </p>
      <p>
        New to SciGraph?{' '}
        <Link to="/register" state={location.state}>
          Create an account
        </Link>
      </p>
    </div>
  );
}
export function Register() {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();
  const [form] = Form.useForm<{ email: string; password: string; displayName: string }>();
  const register = useMutation({
    mutationFn: authApi.register,
    onSuccess: (challenge) => {
      const email = form.getFieldValue('email');
      form.resetFields();
      navigate('/verify-email', {
        state: { email, challenge, returnTo: returnPath(location.state) },
      });
    },
  });
  useServerValidation(form, register.error, ['email', 'password', 'displayName']);
  if (auth.user && !auth.loading) return <Navigate to={returnPath(location.state)} replace />;
  return (
    <div className="page-stack">
      <div>
        <h1>Create your account</h1>
        <p className="muted">
          Your account starts as a Researcher. Project roles are assigned separately.
        </p>
      </div>
      <Form form={form} layout="vertical" onFinish={(values) => register.mutate(values)}>
        <Form.Item
          label="Display name"
          name="displayName"
          rules={[{ required: true, whitespace: true, max: 100 }]}
        >
          <Input autoComplete="name" />
        </Form.Item>
        <Form.Item label="Email" name="email" rules={[{ required: true, type: 'email', max: 254 }]}>
          <Input autoComplete="email" />
        </Form.Item>
        <Form.Item
          label="Password"
          name="password"
          rules={[{ required: true, min: 8, max: 128 }]}
          extra="Use 8–128 characters."
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Button block type="primary" htmlType="submit" loading={register.isPending}>
          Create account
        </Button>
      </Form>
      <MutationFeedback error={register.error} />
      <GoogleSignIn />
      <Link to="/login" state={location.state}>
        Already have an account? Sign in
      </Link>
    </div>
  );
}
export function VerifyEmail() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { email?: string; challenge?: OtpChallenge } | null;
  const [challenge, setChallenge] = useState(state?.challenge);
  const [now, setNow] = useState(Date.now());
  const [form] = Form.useForm<{ email: string; otp: string }>();
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const verify = useMutation({
    mutationFn: authApi.verify,
    onSuccess: (_, input) => {
      form.resetFields(['otp']);
      navigate('/login', {
        replace: true,
        state: {
          email: input.email,
          emailVerified: true,
          returnTo: returnPath(location.state),
        },
      });
    },
  });
  const resend = useMutation({
    mutationFn: authApi.resend,
    onSuccess: (data) => {
      setChallenge(data);
      verify.reset();
    },
  });
  useServerValidation(form, verify.error ?? resend.error, ['email', 'otp']);
  const remaining = challenge
    ? Math.max(0, Math.ceil((Date.parse(challenge.resendAvailableAt) - now) / 1000))
    : 0;
  const expired = Boolean(challenge && Date.parse(challenge.expiresAt) <= now);
  return (
    <div className="page-stack">
      <h1>Verify your email</h1>
      <p className="muted">
        Use the six-digit code from your email. Verification does not automatically join a Project.
      </p>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ email: state?.email }}
        onFinish={(values) => verify.mutate(values)}
      >
        <Form.Item label="Email" name="email" rules={[{ required: true, type: 'email', max: 254 }]}>
          <Input autoComplete="email" />
        </Form.Item>
        <Form.Item
          label="Verification code"
          name="otp"
          rules={[
            {
              required: true,
              pattern: /^\d{6}$/,
              message: 'Enter the six-digit verification code.',
            },
          ]}
        >
          <Input autoComplete="one-time-code" inputMode="numeric" maxLength={6} />
        </Form.Item>
        <Space wrap>
          <Button
            type="primary"
            htmlType="submit"
            loading={verify.isPending}
            disabled={expired || verify.isSuccess}
          >
            Verify email
          </Button>
          <Button
            loading={resend.isPending}
            disabled={remaining > 0 || verify.isSuccess}
            onClick={() => {
              void form
                .validateFields(['email'])
                .then(({ email }) => resend.mutate(email))
                .catch(() => undefined);
            }}
          >
            {remaining ? `Resend in ${remaining}s` : 'Resend code'}
          </Button>
        </Space>
      </Form>
      {expired && <Alert type="warning" title="This code has expired. Request a new code." />}
      <MutationFeedback
        error={verify.error ?? resend.error}
        showErrorDetails={
          !(
            verify.error instanceof ApiError &&
            verify.error.status === 401 &&
            verify.error.code === 'INVALID_CREDENTIALS'
          )
        }
        errorTitle={
          verify.error instanceof ApiError &&
          verify.error.status === 401 &&
          verify.error.code === 'INVALID_CREDENTIALS'
            ? 'The verification code could not be accepted. Check the code or request a new one.'
            : undefined
        }
      />
      <Link to="/login" state={{ returnTo: returnPath(location.state) }}>
        Back to sign in
      </Link>
    </div>
  );
}
