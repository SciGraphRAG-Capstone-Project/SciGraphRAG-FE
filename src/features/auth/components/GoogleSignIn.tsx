import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button } from 'antd';
import { ApiError, session } from '@/shared/api/client';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { authApi } from '../api';
import { useAuth } from '../model/auth-context';
import { googleConnection } from '../model/google-connection';
import { loadGoogleIdentity, mountGoogleButton } from '../model/google-identity';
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
