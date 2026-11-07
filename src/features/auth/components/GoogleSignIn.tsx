import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Alert } from 'antd';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { authApi } from '../api';
import { useAuth } from '../model/auth-context';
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
let initialized = false;
let receive: ((credential: string) => void) | undefined;
function load() {
  loading ??= new Promise<void>((resolve, reject) => {
    if (window.google) {
      resolve();
      return;
    }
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
export function GoogleSignIn() {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  const element = useRef<HTMLDivElement>(null);
  const auth = useAuth();
  const [failed, setFailed] = useState(false);
  const signIn = useMutation({
    mutationFn: authApi.google,
    onSuccess: (user) => {
      auth.signedIn(user);
    },
  });
  const mutate = signIn.mutate;
  useEffect(() => {
    if (!clientId) return;
    let alive = true;
    const callback = (credential: string) => {
      if (alive) mutate(credential);
    };
    void load()
      .then(() => {
        if (!alive || !element.current || !window.google) return;
        receive = callback;
        if (!initialized) {
          window.google.accounts.id.initialize({
            client_id: clientId,
            auto_select: false,
            callback: ({ credential }) => receive?.(credential),
          });
          initialized = true;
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
  }, [clientId, mutate]);
  if (!clientId || failed)
    return (
      <Alert
        type="info"
        title="Google account access"
        description={
          failed
            ? 'Google could not be reached. Try email sign-in.'
            : 'Google sign-in requires the approved identity-provider configuration. Email sign-in is available.'
        }
      />
    );
  return (
    <div className="page-stack">
      <div ref={element} aria-label="Google sign-in" inert={signIn.isPending || auth.loading} />
      <MutationFeedback error={signIn.error} />
    </div>
  );
}
