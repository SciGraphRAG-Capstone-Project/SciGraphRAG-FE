import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Divider, Form, Input, Select, Space } from 'antd';
import { GoogleOutlined, MailOutlined } from '@ant-design/icons';
import { PreviewFeedback } from '@/shared/components/PreviewPage';

export function Login() {
  const [feedback, setFeedback] = useState('');
  return (
    <div>
      <div className="auth-heading">
        <h1>Welcome back</h1>
        <p>Continue exploring the connections in your research.</p>
      </div>
      <Button
        block
        icon={<GoogleOutlined />}
        onClick={() =>
          setFeedback(
            'Google sign-in preview selected. No account was contacted or session created.',
          )
        }
      >
        Continue with Google
      </Button>
      <Divider>or use your email</Divider>
      <Form
        layout="vertical"
        onFinish={() =>
          setFeedback(
            'Sign-in form preview complete. Open the demo workspace to explore sample research.',
          )
        }
        onValuesChange={() => setFeedback('')}
      >
        <Form.Item
          name="email"
          label="Email"
          rules={[{ required: true, type: 'email', message: 'Enter a valid email address.' }]}
        >
          <Input autoComplete="email" prefix={<MailOutlined />} />
        </Form.Item>
        <Form.Item
          name="password"
          label="Password"
          rules={[{ required: true, message: 'Enter your password.' }]}
        >
          <Input.Password autoComplete="current-password" maxLength={128} />
        </Form.Item>
        <Button block type="primary" htmlType="submit">
          Preview sign in
        </Button>
      </Form>
      {feedback && (
        <div className="page-stack" style={{ marginTop: 20 }}>
          <PreviewFeedback>{feedback}</PreviewFeedback>
          <Link to="/projects">Explore the demo workspace →</Link>
        </div>
      )}
      <p className="muted small" style={{ marginTop: 24 }}>
        New to SciGraph? <Link to="/register">Create an account</Link>
      </p>
      <Link to="/workspace">Browse the design preview</Link>
    </div>
  );
}

export function Register() {
  const [ready, setReady] = useState(false);
  return (
    <div>
      <div className="auth-heading">
        <h1>Create your account</h1>
        <p>A shared home for papers, evidence, and research questions.</p>
      </div>
      <Form
        layout="vertical"
        onFinish={() => setReady(true)}
        onValuesChange={() => setReady(false)}
      >
        <Form.Item
          name="displayName"
          label="Display name"
          rules={[{ required: true, whitespace: true, message: 'Enter your display name.' }]}
        >
          <Input autoComplete="name" maxLength={100} />
        </Form.Item>
        <Form.Item
          name="email"
          label="Email"
          rules={[{ required: true, type: 'email', message: 'Enter a valid email address.' }]}
        >
          <Input autoComplete="email" />
        </Form.Item>
        <Form.Item
          name="password"
          label="Password"
          extra="Use 8–128 characters for this form preview."
          rules={[{ required: true, min: 8, max: 128, message: 'Use 8–128 characters.' }]}
        >
          <Input.Password autoComplete="new-password" maxLength={128} />
        </Form.Item>
        <Form.Item
          name="confirmation"
          label="Confirm password"
          dependencies={['password']}
          rules={[
            { required: true, message: 'Confirm your password.' },
            ({ getFieldValue }) => ({
              validator(_, value: string) {
                return !value || value === getFieldValue('password')
                  ? Promise.resolve()
                  : Promise.reject(new Error('The passwords do not match.'));
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" maxLength={128} />
        </Form.Item>
        <Button block type="primary" htmlType="submit">
          Preview registration
        </Button>
      </Form>
      {ready && (
        <div className="page-stack" style={{ marginTop: 20 }}>
          <PreviewFeedback>
            No account was created or email sent. Continue to inspect email verification.
          </PreviewFeedback>
          <Link to="/verify-email">Preview email verification →</Link>
        </div>
      )}
      <p className="muted small" style={{ marginTop: 24 }}>
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}

export function VerifyEmail() {
  const [scenario, setScenario] = useState('valid');
  const [submitted, setSubmitted] = useState(false);
  const [resent, setResent] = useState(false);
  return (
    <div>
      <div className="auth-heading">
        <h1>Check your email</h1>
        <p>Enter the six-digit code from your verification email.</p>
      </div>
      <Alert
        showIcon
        type="info"
        title="Email verification preview"
        description="No code was sent. Use any six digits to inspect the selected example state."
      />
      <Form
        layout="vertical"
        style={{ marginTop: 24 }}
        onFinish={() => setSubmitted(true)}
        onValuesChange={() => setSubmitted(false)}
      >
        <Form.Item
          name="code"
          label="Verification code"
          rules={[{ required: true, pattern: /^\d{6}$/, message: 'Enter all six digits.' }]}
        >
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
          />
        </Form.Item>
        <Form.Item label="Verification preview state">
          <Select
            aria-label="Verification preview state"
            value={scenario}
            onChange={(value) => {
              setScenario(value);
              setSubmitted(false);
            }}
            options={[
              { value: 'valid', label: 'Valid code' },
              { value: 'invalid', label: 'Invalid code' },
              { value: 'expired', label: 'Expired code' },
              { value: 'limited', label: 'Too many attempts' },
            ]}
          />
        </Form.Item>
        <Button block type="primary" htmlType="submit">
          Preview verification
        </Button>
      </Form>
      {submitted && (
        <Alert
          style={{ marginTop: 20 }}
          showIcon
          type={scenario === 'valid' ? 'info' : 'warning'}
          title={
            scenario === 'valid'
              ? 'Verified state preview'
              : scenario === 'expired'
                ? 'This code has expired'
                : scenario === 'limited'
                  ? 'Try again later'
                  : 'The code could not be verified'
          }
          description={
            scenario === 'valid'
              ? 'No account was verified. A verified user would continue to sign in.'
              : scenario === 'expired'
                ? 'Request a new code before trying again.'
                : scenario === 'limited'
                  ? 'The attempt limit has been reached in this example.'
                  : 'Check the six-digit code and try again.'
          }
        />
      )}
      <Space wrap style={{ marginTop: 24 }}>
        <Button disabled={resent} onClick={() => setResent(true)}>
          {resent ? 'Resend preview shown' : 'Preview resend code'}
        </Button>
        <Link to="/login">Back to sign in</Link>
      </Space>
      {resent && (
        <p className="muted small" role="status" style={{ marginTop: 16 }}>
          No email was sent. Resend cooldown is shown in this preview.
        </p>
      )}
    </div>
  );
}
