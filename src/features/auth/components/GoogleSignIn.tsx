import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Modal } from 'antd';
import { ApiError, session } from '@/shared/api/client';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { authApi } from '../api';
import { useAuth } from '../model/auth-context';
import { googleConnection } from '../model/google-connection';
import {
  googleEmailFromCredential,
  loadGoogleIdentity,
  mountGoogleButton,
} from '../model/google-identity';

interface LinkConfirmation {
  credential: string;
  email?: string;
}

export function GoogleSignIn({ link = false }: { link?: boolean }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  const element = useRef<HTMLDivElement>(null);
  const auth = useAuth();
  const client = useQueryClient();
  const identityVersion = session.identityVersion();
  const busy = useRef(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [linkConfirmation, setLinkConfirmation] = useState<LinkConfirmation>();
  const [linkForm] = Form.useForm<{ email: string; password: string }>();
  const confirmLink = useMutation({
    mutationFn: async (input: { email: string; password: string }) => {
      if (!linkConfirmation) throw new ApiError('SESSION_CHANGED', 401);
      const signedIn = await authApi.login(input);
      const user = await authApi.linkGoogle(linkConfirmation.credential);
      if (user.id !== signedIn.id) throw new ApiError('SESSION_CHANGED', 401);
      return user;
    },
    onSuccess: (user) => {
      googleConnection.confirm(session.identityVersion());
      auth.signedIn(user);
      linkForm.resetFields();
      setLinkConfirmation(undefined);
      signIn.reset();
    },
  });
  const signIn = useMutation({
    mutationFn: async (credential: string) => {
      if (!link) return authApi.google(credential);
      const user = await authApi.linkGoogle(credential);
      if (user.id !== auth.user?.id) throw new ApiError('SESSION_CHANGED', 401);
      return user;
    },
    onSuccess: (user) => {
      if (link) {
        if (session.identityVersion() !== identityVersion) return;
        googleConnection.confirm(identityVersion);
        client.setQueryData(['account'], user);
      } else auth.signedIn(user);
    },
    onError: (error, credential) => {
      if (
        !link &&
        error instanceof ApiError &&
        error.status === 409 &&
        error.code === 'GOOGLE_LINK_REQUIRED'
      ) {
        const email = googleEmailFromCredential(credential);
        setLinkConfirmation({ credential, email });
        linkForm.setFieldsValue({ email });
      }
    },
    onSettled: () => {
      busy.current = false;
    },
  });
  const mutate = signIn.mutate;
  useEffect(() => {
    if (!clientId || auth.loading) return;
    let alive = true;
    let dispose: (() => void) | undefined;
    const callback = (credential: string) => {
      if (alive && !busy.current && session.identityVersion() === identityVersion) {
        busy.current = true;
        mutate(credential);
      }
    };
    void loadGoogleIdentity()
      .then((identity) => {
        if (!alive || !element.current) return;
        dispose = mountGoogleButton(identity, element.current, clientId, callback);
        setReady(true);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      dispose?.();
    };
  }, [clientId, mutate, identityVersion, attempt, auth.loading]);
  if (!clientId || failed)
    return (
      <Alert
        type="info"
        showIcon
        title={
          link
            ? 'Google account linking is unavailable. Try again later.'
            : failed
              ? 'Google could not be reached. Try email sign-in.'
              : 'Google sign-in is unavailable. Use your email and password.'
        }
        action={
          clientId && failed ? (
            <Button
              onClick={() => {
                setFailed(false);
                setReady(false);
                setAttempt((value) => value + 1);
              }}
            >
              Retry Google
            </Button>
          ) : undefined
        }
      />
    );
  return (
    <div className="page-stack">
      {!ready && <span role="status">Loading Google sign-in…</span>}
      <div
        className="google-button-host"
        ref={element}
        aria-label={link ? 'Link Google account' : 'Google sign-in'}
        inert={signIn.isPending || auth.loading}
      />
      <MutationFeedback
        error={linkConfirmation ? undefined : signIn.error}
        errorTitle={
          signIn.error instanceof ApiError &&
          signIn.error.status === 401 &&
          signIn.error.code === 'INVALID_CREDENTIALS'
            ? link
              ? 'Google account linking could not be verified. Try again.'
              : 'Google sign-in could not be verified. Try again, or use your email and password if you have an existing account.'
            : undefined
        }
        success={
          link && signIn.isSuccess && 'Google account linked. You can now sign in with Google.'
        }
      />
      <Modal
        open={Boolean(linkConfirmation)}
        title="Link Google to your existing account"
        okText="Sign in and link Google"
        confirmLoading={confirmLink.isPending}
        onOk={() => linkForm.submit()}
        onCancel={() => {
          confirmLink.reset();
          signIn.reset();
          linkForm.resetFields();
          setLinkConfirmation(undefined);
        }}
        destroyOnHidden
      >
        <p>
          This email already has a SciGraph account. Enter its password to confirm that the account
          belongs to you. Google will be linked after sign-in.
        </p>
        <Form
          name="google-account-link"
          form={linkForm}
          layout="vertical"
          onFinish={(values) => confirmLink.mutate(values)}
        >
          <Form.Item
            label="Account email"
            name="email"
            rules={[{ required: true, type: 'email', max: 254 }]}
          >
            <Input autoComplete="email" readOnly={Boolean(linkConfirmation?.email)} />
          </Form.Item>
          <Form.Item
            label="Current password"
            name="password"
            rules={[{ required: true, max: 128 }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
        </Form>
        <MutationFeedback
          error={confirmLink.error}
          errorTitle={
            confirmLink.error instanceof ApiError &&
            confirmLink.error.status === 401 &&
            confirmLink.error.code === 'INVALID_CREDENTIALS'
              ? 'Email or password is incorrect.'
              : undefined
          }
        />
      </Modal>
    </div>
  );
}
export function GoogleAccountLink() {
  return <GoogleSignIn link />;
}
