import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let sdk: typeof import('./google-identity');
type Identity = NonNullable<Window['google']>['accounts']['id'];

beforeEach(async () => {
  vi.resetModules();
  delete window.google;
  sdk = await import('./google-identity');
});
afterEach(() => {
  document
    .querySelectorAll('script[src="https://accounts.google.com/gsi/client"]')
    .forEach((node) => node.remove());
  delete window.google;
  vi.useRealTimers();
});

function provideIdentity() {
  const identity = {
    initialize: vi.fn<Identity['initialize']>(),
    renderButton: vi.fn<Identity['renderButton']>(),
  };
  window.google = { accounts: { id: identity } };
  return identity;
}
function script() {
  return document.querySelector<HTMLScriptElement>(
    'script[src="https://accounts.google.com/gsi/client"]',
  )!;
}

describe('Google SDK readiness', () => {
  it('uses an available SDK without loading another script', async () => {
    const identity = provideIdentity();
    expect(await sdk.loadGoogleIdentity()).toBe(identity);
    expect(script()).toBeNull();
  });

  it('shares a pending script load and resolves only after the SDK is available', async () => {
    const first = sdk.loadGoogleIdentity();
    expect(sdk.loadGoogleIdentity()).toBe(first);
    expect(
      document.querySelectorAll('script[src="https://accounts.google.com/gsi/client"]'),
    ).toHaveLength(1);
    const identity = provideIdentity();
    script().dispatchEvent(new Event('load'));
    expect(await first).toBe(identity);
  });

  it.each(['error', 'load'])('allows retry after script %s without a usable SDK', async (event) => {
    const first = sdk.loadGoogleIdentity();
    const rejected = expect(first).rejects.toThrow('Google is unavailable.');
    const failed = script();
    failed.dispatchEvent(new Event(event));
    await rejected;
    expect(failed.isConnected).toBe(false);
    const retry = sdk.loadGoogleIdentity();
    const identity = provideIdentity();
    script().dispatchEvent(new Event('load'));
    expect(await retry).toBe(identity);
  });

  it('bounds an unresponsive load and lets the user retry', async () => {
    vi.useFakeTimers();
    const pending = sdk.loadGoogleIdentity();
    const rejected = expect(pending).rejects.toThrow('Google is unavailable.');
    await vi.advanceTimersByTimeAsync(15_000);
    await rejected;
    expect(script()).toBeNull();
    const retry = sdk.loadGoogleIdentity();
    const identity = provideIdentity();
    script().dispatchEvent(new Event('load'));
    expect(await retry).toBe(identity);
  });
});

describe('Google credential dispatch', () => {
  it('initializes once and routes credentials to the button that started the popup', () => {
    const identity = provideIdentity();
    const login = vi.fn();
    const link = vi.fn();
    const disposeLogin = sdk.mountGoogleButton(
      identity,
      document.createElement('div'),
      'test-client',
      login,
    );
    const disposeLink = sdk.mountGoogleButton(
      identity,
      document.createElement('div'),
      'test-client',
      link,
    );
    const response = identity.initialize.mock.calls[0][0].callback;
    const loginState = identity.renderButton.mock.calls[0][1].state;
    const linkState = identity.renderButton.mock.calls[1][1].state;
    expect(identity.initialize).toHaveBeenCalledTimes(1);
    expect(loginState).not.toBe(linkState);
    response({ credential: 'synthetic-login', state: loginState });
    expect(login).toHaveBeenCalledExactlyOnceWith('synthetic-login');
    expect(link).not.toHaveBeenCalled();
    disposeLogin();
    response({ credential: 'synthetic-late-popup', state: loginState });
    expect(login).toHaveBeenCalledTimes(1);
    expect(link).not.toHaveBeenCalled();
    response({ credential: 'synthetic-link', state: linkState });
    expect(link).toHaveBeenCalledExactlyOnceWith('synthetic-link');
    disposeLink();
  });

  it('ignores empty credentials and responses without a registered button state', () => {
    const identity = provideIdentity();
    const receive = vi.fn();
    const dispose = sdk.mountGoogleButton(
      identity,
      document.createElement('div'),
      'test-client',
      receive,
    );
    const response = identity.initialize.mock.calls[0][0].callback;
    const state = identity.renderButton.mock.calls[0][1].state;
    response({ credential: 'synthetic-no-state' });
    response({ credential: 'synthetic-unknown-state', state: 'unknown' });
    response({ state });
    response({ credential: '   ', state });
    expect(receive).not.toHaveBeenCalled();
    dispose();
  });

  it('does not leave a callback registered when rendering fails', () => {
    const identity = provideIdentity();
    const receive = vi.fn();
    identity.renderButton.mockImplementation(() => {
      throw new Error('Provider rendering failed');
    });
    expect(() =>
      sdk.mountGoogleButton(identity, document.createElement('div'), 'test-client', receive),
    ).toThrow('Provider rendering failed');
    const state = identity.renderButton.mock.calls[0][1].state;
    identity.initialize.mock.calls[0][0].callback({ credential: 'synthetic-late', state });
    expect(receive).not.toHaveBeenCalled();
  });
});

describe('Google credential claims', () => {
  it('reads the normalized email needed for guided local authentication', () => {
    const payload = btoa(JSON.stringify({ email: ' Researcher@Example.COM ' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(sdk.googleEmailFromCredential(`header.${payload}.signature`)).toBe(
      'researcher@example.com',
    );
  });

  it.each(['', 'not-a-jwt', 'header.invalid.signature'])(
    'does not trust an unreadable credential: %s',
    (credential) => {
      expect(sdk.googleEmailFromCredential(credential)).toBeUndefined();
    },
  );
});
