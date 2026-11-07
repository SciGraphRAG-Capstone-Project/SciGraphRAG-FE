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
it('waits for the new account and ignores an obsolete account response after switching', async () => {
  session.set(null);
  vi.spyOn(authApi, 'restore').mockRejectedValue(new ApiError('AUTHENTICATION_REQUIRED', 401));
  let resolve!: (user: User) => void;
  const previous = new Promise<User>((done) => {
    resolve = done;
  });
  const me = vi.spyOn(authApi, 'me').mockReturnValueOnce(previous).mockResolvedValue(demoUsers[3]);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Account />
      </AuthProvider>
    </QueryClientProvider>,
  );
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
