import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { authApi, ChangePassword, ForgotPassword } from '@/features/auth';
import { session } from '@/shared/api/client';
import { demoUsers } from '@/mocks/fixtures';
import { mockState, resetMockState } from '@/mocks/state';
import { server } from '@/mocks/server';

const origin = 'http://localhost:8080';
const email = demoUsers[0].email;
const newPassword = 'Synthetic-new-pass1!';
const clients: QueryClient[] = [];
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
  resetMockState();
  session.set(null);
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  session.set(null);
  server.resetHandlers();
});
afterAll(() => server.close());

function mount(change = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  clients.push(client);
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <MemoryRouter initialEntries={[change ? '/profile' : '/forgot-password']}>
            <Routes>
              <Route path="/profile" element={<ChangePassword />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/login" element={<h1>Sign in again</h1>} />
            </Routes>
          </MemoryRouter>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}
function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
}
function submit(label: string) {
  fireEvent.submit(screen.getByRole('button', { name: label }).closest('form')!);
}
async function requestCode(address = email) {
  fill('Email', address);
  submit('Send reset code');
  expect(await screen.findByText('Check your email')).toBeVisible();
}
function passwords(confirmation = newPassword) {
  fill('New password', newPassword);
  fill('Confirm new password', confirmation);
}

describe('Password lifecycle wire and session security', () => {
  it('uses a uniform reset request for unknown, inactive and Google-only accounts', async () => {
    mockState.users[1].status = 'SUSPENDED';
    mockState.passwords.delete(demoUsers[2].email);
    for (const address of [email, 'unknown@example.test', demoUsers[1].email, demoUsers[2].email])
      await expect(authApi.requestPasswordReset(address)).resolves.toBeUndefined();
    expect([...mockState.passwordResetExpires.keys()]).toEqual([email]);
  });
  it('does not attach a bearer to public reset operations or refresh a rejected code', async () => {
    await authApi.login({ email, password: 'Research123!' });
    const token = session.get();
    let requests = 0;
    server.use(
      http.post(`${origin}/api/v1/auth/password-reset/:action`, async ({ request, params }) => {
        expect(request.headers.get('Authorization')).toBeNull();
        requests++;
        if (params.action === 'request') return HttpResponse.json({ code: 200, data: null });
        expect(await request.json()).toEqual({ email, otp: '000000', newPassword });
        return HttpResponse.json({ errorCode: 'INVALID_CREDENTIALS' }, { status: 401 });
      }),
      http.post(`${origin}/api/v1/auth/token/refresh`, () => {
        throw new Error('Unexpected refresh');
      }),
    );
    await authApi.requestPasswordReset(email);
    await expect(
      authApi.resetPassword({ email, otp: '000000', newPassword }),
    ).rejects.toMatchObject({ status: 401 });
    expect(requests).toBe(2);
    expect(session.get()).toBe(token);
  });
  it('rejects expired and reused codes; successful reset invalidates the old password and session', async () => {
    await authApi.login({ email, password: 'Research123!' });
    await authApi.requestPasswordReset(email);
    mockState.passwordResetExpires.set(email, Date.now() - 1);
    await expect(
      authApi.resetPassword({ email, otp: '123456', newPassword }),
    ).rejects.toMatchObject({ status: 401 });
    await authApi.requestPasswordReset(email);
    await authApi.resetPassword({ email, otp: '123456', newPassword });
    expect(session.get()).toBeNull();
    expect(mockState.tokens.size).toBe(0);
    await expect(authApi.restore()).rejects.toMatchObject({ status: 401 });
    await expect(
      authApi.resetPassword({ email, otp: '123456', newPassword }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(authApi.login({ email, password: 'Research123!' })).rejects.toMatchObject({
      status: 401,
    });
    expect((await authApi.login({ email, password: newPassword })).email).toBe(email);
  });
  it('keeps a valid session on wrong current password and revokes it on a verified change', async () => {
    await authApi.login({ email, password: 'Research123!' });
    const token = session.get();
    server.use(
      http.post(`${origin}/api/v1/auth/token/refresh`, () => {
        throw new Error('Wrong password must not trigger refresh');
      }),
    );
    await expect(
      authApi.changePassword({ currentPassword: 'wrong', newPassword }),
    ).rejects.toMatchObject({ status: 401 });
    expect(session.get()).toBe(token);
    await authApi.changePassword({ currentPassword: 'Research123!', newPassword });
    expect(session.get()).toBeNull();
    expect(mockState.tokens.size).toBe(0);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe('Password screens', () => {
  it('validates matching passwords and completes reset without putting secrets in navigation or storage', async () => {
    mount();
    await requestCode();
    fill('Reset code', '123456');
    passwords('different');
    submit('Reset password');
    expect(await screen.findByText('The passwords do not match.')).toBeVisible();
    passwords();
    submit('Reset password');
    expect(
      await screen.findByText('Password reset. Sign in with your new password.'),
    ).toBeVisible();
    expect(screen.queryByLabelText('Reset code')).not.toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    fireEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
    expect(await screen.findByRole('heading', { name: 'Sign in again' })).toBeVisible();
  });
  it('explains rejected reset codes, supports resending and clears secrets when changing email', async () => {
    mount();
    await requestCode();
    fill('Reset code', '000000');
    passwords();
    submit('Reset password');
    expect(
      await screen.findByText(
        'The reset code could not be accepted. Check it or request a new code.',
      ),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Use another email' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use another email' }));
    await requestCode('someone@example.test');
    expect(screen.getByLabelText('Reset code')).toHaveValue('');
    expect(screen.getByLabelText('New password', { exact: true })).toHaveValue('');
    expect(screen.getByText(/If someone@example.test belongs to an active account/)).toBeVisible();
  });
  it('shows request failure and permits retry without revealing account existence', async () => {
    server.use(
      http.post(`${origin}/api/v1/auth/password-reset/request`, () =>
        HttpResponse.json({ errorCode: 'RATE_LIMITED' }, { status: 429 }),
      ),
    );
    mount();
    fill('Email', email);
    submit('Send reset code');
    expect(
      await screen.findByText('Too many requests. Please wait before trying again.'),
    ).toBeVisible();
    expect(screen.queryByText('Check your email')).not.toBeInTheDocument();
    server.resetHandlers();
    submit('Send reset code');
    expect(await screen.findByText('Check your email')).toBeVisible();
  });
  it('handles current-password rejection and sends only contract fields on successful change', async () => {
    await authApi.login({ email, password: 'Research123!' });
    mount(true);
    fill('Current password', 'wrong');
    passwords();
    submit('Change password and sign out');
    expect(await screen.findByText(/The password change could not be verified/)).toBeVisible();
    expect(session.get()).not.toBeNull();
    fill('Current password', 'Research123!');
    let payload: unknown;
    server.use(
      http.post(`${origin}/api/v1/auth/password/change`, async ({ request }) => {
        payload = await request.json();
        expect(request.headers.get('Authorization')).toMatch(/^Bearer /);
        return HttpResponse.json({ code: 200, data: null });
      }),
    );
    submit('Change password and sign out');
    expect(await screen.findByRole('heading', { name: 'Sign in again' })).toBeVisible();
    expect(payload).toEqual({ currentPassword: 'Research123!', newPassword });
    expect(session.get()).toBeNull();
  });
});
