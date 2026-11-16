import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'antd';
import { ApiError, session } from '@/shared/api/client';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { authApi } from '../api';
import { useAuth } from '../model/auth-context';
import { googleConnection } from '../model/google-connection';
interface GoogleIdentity {
  initialize(input: {
    client_id: string;
    callback: (response: { credential: string }) => void;
    auto_select: boolean;
  }): void;
  renderButton(element: HTMLElement, options: { type: string; theme: string; size: string }): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}
let loading: Promise<void> | undefined;
let initialized: GoogleIdentity | undefined;
let receive: ((credential: string) => void) | undefined;
function load() {
  if (window.google) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(new Error('Google is unavailable.'));
    };
    document.head.append(script);
  });
  return loading;
}
export function GoogleSignIn({ link = false }: { link?: boolean }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  const element = useRef<HTMLDivElement>(null);
  const auth = useAuth();
  const client = useQueryClient();
  const identityVersion = session.identityVersion();
  const busy = useRef(false);
  const [failed, setFailed] = useState(false);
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
    onSettled: () => {
      busy.current = false;
    },
  });
  const mutate = signIn.mutate;
  useEffect(() => {
    if (!clientId) return;
    let alive = true;
    const callback = (credential: string) => {
      if (alive && !busy.current && session.identityVersion() === identityVersion) {
        busy.current = true;
        mutate(credential);
      }
    };
    void load()
      .then(() => {
        if (!alive || !element.current || !window.google) return;
        receive = callback;
        if (initialized !== window.google.accounts.id) {
          window.google.accounts.id.initialize({
            client_id: clientId,
            auto_select: false,
            callback: ({ credential }) => receive?.(credential),
          });
          initialized = window.google.accounts.id;
        }
        window.google.accounts.id.renderButton(element.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
        });
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      if (receive === callback) receive = undefined;
    };
  }, [clientId, mutate, identityVersion]);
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
      />
    );
  return (
    <div className="page-stack">
      <div
        ref={element}
        aria-label={link ? 'Link Google account' : 'Google sign-in'}
        inert={signIn.isPending || auth.loading}
      />
      <MutationFeedback
        error={signIn.error}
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
    </div>
  );
}
export function GoogleAccountLink() {
  return <GoogleSignIn link />;
}
