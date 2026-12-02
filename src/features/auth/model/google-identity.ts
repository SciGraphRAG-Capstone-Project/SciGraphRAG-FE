interface GoogleCredentialResponse {
  credential?: string;
  state?: string;
}

interface GoogleIdentity {
  initialize(input: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select: boolean;
    ux_mode: 'popup';
  }): void;
  renderButton(
    element: HTMLElement,
    options: {
      type: string;
      theme: string;
      size: string;
      state: string;
      width: number;
      text: string;
      logo_alignment: string;
      locale: string;
    },
  ): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

const scriptUrl = 'https://accounts.google.com/gsi/client';
let loading: Promise<GoogleIdentity> | undefined;
const initialized = new WeakMap<GoogleIdentity, string>();
const callbacks = new Map<string, (credential: string) => void>();

export function googleEmailFromCredential(credential: string) {
  try {
    const payload = credential.split('.')[1];
    if (!payload) return undefined;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (value) => value.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (typeof claims.email !== 'string' || !claims.email.trim()) return undefined;
    return claims.email.trim().toLowerCase();
  } catch {
    return undefined;
  }
}

function availableIdentity() {
  const identity = window.google?.accounts?.id;
  return typeof identity?.initialize === 'function' && typeof identity.renderButton === 'function'
    ? identity
    : undefined;
}

export function loadGoogleIdentity(): Promise<GoogleIdentity> {
  const identity = availableIdentity();
  if (identity) return Promise.resolve(identity);
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timeout);
      script.onload = script.onerror = null;
      script.remove();
      loading = undefined;
      reject(new Error('Google is unavailable.'));
    };
    const timeout = window.setTimeout(fail, 15_000);
    script.src = scriptUrl;
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      const loaded = availableIdentity();
      if (!loaded) return fail();
      clearTimeout(timeout);
      script.onload = script.onerror = null;
      resolve(loaded);
    };
    document.head.append(script);
  });
  return loading;
}

export function mountGoogleButton(
  identity: GoogleIdentity,
  element: HTMLElement,
  clientId: string,
  onCredential: (credential: string) => void,
) {
  if (initialized.get(identity) !== clientId) {
    identity.initialize({
      client_id: clientId,
      auto_select: false,
      ux_mode: 'popup',
      callback: (response) => {
        if (
          typeof response?.state === 'string' &&
          typeof response.credential === 'string' &&
          response.credential.trim()
        )
          callbacks.get(response.state)?.(response.credential);
      },
    });
    initialized.set(identity, clientId);
  }
  // Google echoes this button's state so a late popup cannot target a new screen.
  const state = crypto.randomUUID();
  const dispose = () => {
    callbacks.delete(state);
    element.replaceChildren();
  };
  callbacks.set(state, onCredential);
  try {
    identity.renderButton(element, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      logo_alignment: 'left',
      locale: 'en',
      width: Math.min(400, Math.max(220, Math.floor(element.clientWidth || 320))),
      state,
    });
  } catch (error) {
    dispose();
    throw error;
  }
  return dispose;
}
