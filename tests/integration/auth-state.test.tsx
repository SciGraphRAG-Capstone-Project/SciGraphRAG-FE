import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, authApi, useAuth } from '@/features/auth';
import { ApiError, session } from '@/shared/api/client';
import { demoUsers } from '@/mocks/fixtures';
import type { User } from '@/shared/api/types';

let client: QueryClient;
afterEach(() => {
  cleanup();
  client.clear();
  session.set(null);
  vi.restoreAllMocks();
});
function Account() {
  const auth = useAuth();
  return (
    <>
      <p>{auth.loading ? 'Account loading' : (auth.user?.email ?? 'Signed out')}</p>
      <button
        onClick={() => {
          session.set('new-account');
          auth.signedIn(demoUsers[3]);
        }}
      >
        Switch account
      </button>
      <button onClick={auth.refresh}>Refresh account</button>
    </>
  );
}
function mountAccount() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Account />
      </AuthProvider>
    </QueryClientProvider>,
  );
}
it('waits for the new account and ignores an obsolete account response after switching', async () => {
  session.set(null);
  vi.spyOn(authApi, 'restore').mockRejectedValue(new ApiError('AUTHENTICATION_REQUIRED', 401));
  let resolve!: (user: User) => void;
  const previous = new Promise<User>((done) => {
    resolve = done;
  });
  const me = vi.spyOn(authApi, 'me').mockReturnValueOnce(previous).mockResolvedValue(demoUsers[3]);
  mountAccount();
  expect(await screen.findByText('Signed out')).toBeVisible();
  act(() => session.set('pending-account'));
  expect(await screen.findByText('Account loading')).toBeVisible();
  await waitFor(() => expect(me).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('button', { name: 'Switch account' }));
  expect(await screen.findByText(demoUsers[3].email)).toBeVisible();
  await act(async () => {
    resolve(demoUsers[0]);
    await previous;
  });
  expect(screen.getByText(demoUsers[3].email)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh account' }));
  await waitFor(() => expect(me).toHaveBeenCalledTimes(2));
  act(() => session.set(null));
  expect(await screen.findByText('Signed out')).toBeVisible();
});

it('preserves a newer account when an earlier bootstrap refresh fails', async () => {
  session.set(null);
  let reject!: (error: ApiError) => void;
  const previous = new Promise<never>((_, fail) => {
    reject = fail;
  });
  vi.spyOn(authApi, 'restore').mockReturnValue(previous);
  vi.spyOn(authApi, 'me').mockResolvedValue(demoUsers[3]);
  mountAccount();
  fireEvent.click(screen.getByRole('button', { name: 'Switch account' }));
  await act(async () => {
    reject(new ApiError('AUTHENTICATION_REQUIRED', 401));
    await previous.catch(() => undefined);
  });
  expect(await screen.findByText(demoUsers[3].email)).toBeVisible();
  expect(session.get()).toBe('new-account');
  expect(client.getQueryData(['account'])).toEqual(demoUsers[3]);
});

it('does not change a session after its bootstrap provider unmounts', async () => {
  session.set('current-account');
  let reject!: (error: ApiError) => void;
  const previous = new Promise<never>((_, fail) => {
    reject = fail;
  });
  vi.spyOn(authApi, 'restore').mockReturnValue(previous);
  const view = mountAccount();
  view.unmount();
  await act(async () => {
    reject(new ApiError('AUTHENTICATION_REQUIRED', 401));
    await previous.catch(() => undefined);
  });
  expect(session.get()).toBe('current-account');
  expect(client.getQueryData(['account'])).toBeUndefined();
});

it('discards obsolete bootstrap account data after a newer sign-in', async () => {
  session.set('restored-account');
  const identityVersion = session.identityVersion();
  let resolve!: (account: Awaited<ReturnType<typeof authApi.restore>>) => void;
  const previous = new Promise<Awaited<ReturnType<typeof authApi.restore>>>((done) => {
    resolve = done;
  });
  vi.spyOn(authApi, 'restore').mockReturnValue(previous);
  vi.spyOn(authApi, 'me').mockResolvedValue(demoUsers[3]);
  mountAccount();
  fireEvent.click(screen.getByRole('button', { name: 'Switch account' }));
  await act(async () => {
    resolve({ user: demoUsers[0], identityVersion });
    await previous;
  });
  expect(await screen.findByText(demoUsers[3].email)).toBeVisible();
  expect(session.get()).toBe('new-account');
  expect(client.getQueryData(['account'])).toEqual(demoUsers[3]);
});

it('keeps the current account when joining an obsolete bootstrap refresh', async () => {
  session.set('current-account');
  vi.spyOn(authApi, 'restore').mockRejectedValue(new ApiError('SESSION_CHANGED', 401));
  vi.spyOn(authApi, 'me').mockResolvedValue(demoUsers[3]);
  mountAccount();
  expect(await screen.findByText(demoUsers[3].email)).toBeVisible();
  expect(session.get()).toBe('current-account');
});
