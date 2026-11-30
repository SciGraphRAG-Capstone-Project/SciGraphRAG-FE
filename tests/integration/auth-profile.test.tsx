import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { AuthProvider, Login, Register, VerifyEmail, authApi } from '@/features/auth';
import { Profile } from '@/features/profile';
import { googleConnection } from '@/features/auth/model/google-connection';
import { session } from '@/shared/api/client';
import { server } from '@/mocks/server';
import { resetMockState, mockState } from '@/mocks/state';
import { demoUsers } from '@/mocks/fixtures';

const origin = 'http://localhost:8080';
const credential = 'synthetic-google-credential-0';
const reference = 'c21a8df0-627e-4a96-8ea9-3871b904f1a5';
const clients: QueryClient[] = [];
let initialized = 0;
let renderings = 0;
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => {
  resetMockState();
  session.set(null);
  initialized = 0;
  renderings = 0;
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'synthetic-public-client');
  let receive: ((response: { credential: string; state: string }) => void) | undefined;
  window.google = {
    accounts: {
      id: {
        initialize(input) {
          initialized++;
          receive = input.callback;
        },
        renderButton(element, options) {
          renderings++;
          const button = document.createElement('button');
          button.textContent = 'Continue with Google';
          button.onclick = () => receive?.({ credential, state: options.state });
          element.replaceChildren(button);
        },
      },
    },
  };
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  session.set(null);
  server.resetHandlers();
  delete window.google;
  vi.unstubAllEnvs();
});
afterAll(() => server.close());

function mount(path = '/profile', returnTo?: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  clients.push(client);
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <AuthProvider>
            <MemoryRouter initialEntries={[{ pathname: path, state: { returnTo } }]}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/project-invitations/:token" element={<h1>Project invitation</h1>} />
                <Route path="/profile" element={<Profile />} />
                <Route
                  path="/projects"
                  element={
                    <>
                      <h1>Research projects</h1>
                      <Link to="/profile">Open profile</Link>
                    </>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}
async function passwordAccount() {
  await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
}
async function continueWithGoogle() {
  const button = await waitFor(() => {
    const current = screen.getByRole('button', { name: 'Continue with Google' });
    expect(current.closest('[inert]')).toBeNull();
    return current;
  });
  fireEvent.click(button);
}
function rejectGoogle(path = '/api/v1/auth/google') {
  server.use(
    http.post(`${origin}${path}`, () =>
      HttpResponse.json(
        { errorCode: 'INVALID_CREDENTIALS', correlationId: reference },
        { status: 401 },
      ),
    ),
  );
}

describe('Google connection knowledge and Profile UX', () => {
  it.each(['/login', '/register'])(
    'returns to the invitation after Google authentication from %s',
    async (path) => {
      mockState.googleLinks.set('synthetic-subject-0', demoUsers[0].id);
      mount(path, '/project-invitations/synthetic-invitation');
      await continueWithGoogle();
      expect(await screen.findByRole('heading', { name: 'Project invitation' })).toBeVisible();
      expect(googleConnection.connected()).toBe(true);
    },
  );

  it('shows connected after a successful Google login without offering linking again', async () => {
    mockState.googleLinks.set('synthetic-subject-0', demoUsers[0].id);
    mount('/login');
    await continueWithGoogle();
    expect(await screen.findByRole('heading', { name: 'Research projects' })).toBeVisible();
    const loginRenderings = renderings;
    fireEvent.click(screen.getByRole('link', { name: 'Open profile' }));
    expect(await screen.findByText('Google connected')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add Google sign-in' })).not.toBeInTheDocument();
    expect(initialized).toBe(1);
    expect(renderings).toBe(loginRenderings);
  });

  it('authenticates the existing local account before linking Google', async () => {
    mount('/login');
    await continueWithGoogle();
    const dialog = await screen.findByRole('dialog', {
      name: 'Link Google to your existing account',
    });
    fireEvent.change(within(dialog).getByLabelText('Account email'), {
      target: { value: demoUsers[0].email },
    });
    fireEvent.change(within(dialog).getByLabelText('Current password'), {
      target: { value: 'Research123!' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign in and link Google' }));
    expect(await screen.findByRole('heading', { name: 'Research projects' })).toBeVisible();
    expect(mockState.googleLinks.get('synthetic-subject-0')).toBe(demoUsers[0].id);
    expect(googleConnection.connected()).toBe(true);
  });

  it('offers optional setup for unknown status and records only successful explicit linking', async () => {
    await passwordAccount();
    mount();
    expect(await screen.findByRole('button', { name: 'Add Google sign-in' })).toBeVisible();
    expect(screen.getByText(/Already sign in with Google\? No setup is needed/)).toBeVisible();
    expect(renderings).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Add Google sign-in' }));
    await continueWithGoogle();
    expect(await screen.findByText('Google connected')).toBeVisible();
    expect(mockState.googleLinks.get('synthetic-subject-0')).toBe(demoUsers[0].id);
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
  });

  it('keeps rejected linking unknown and preserves the backend reference', async () => {
    await passwordAccount();
    rejectGoogle('/api/v1/auth/google/link');
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Add Google sign-in' }));
    await continueWithGoogle();
    const error = await screen.findByText(
      'Google account linking could not be verified. Try again.',
    );
    expect(error.closest('[role="alert"]')).not.toHaveTextContent(reference);
    expect(screen.queryByText('Google connected')).not.toBeInTheDocument();
    expect(googleConnection.connected()).toBe(false);
    expect(session.get()).not.toBeNull();
  });

  it('keeps successful Google knowledge through rotation and clears it across logout and account changes', async () => {
    mockState.googleLinks.set('synthetic-subject-0', demoUsers[0].id);
    await authApi.google(credential);
    expect(googleConnection.connected()).toBe(true);
    const previous = session.identityVersion();
    session.rotate('synthetic-rotated');
    expect(googleConnection.connected()).toBe(true);
    session.set(null);
    expect(googleConnection.connected()).toBe(false);
    await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
    googleConnection.confirm(previous);
    expect(googleConnection.connected()).toBe(false);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('does not treat bootstrap restoration as evidence of Google linking', async () => {
    mockState.googleLinks.set('synthetic-subject-0', demoUsers[0].id);
    await authApi.google(credential);
    expect(googleConnection.connected()).toBe(true);
    await authApi.restore();
    expect(googleConnection.connected()).toBe(false);
  });
});

describe('Authentication errors explain the current action', () => {
  it('returns to sign in after email verification succeeds', async () => {
    const email = demoUsers[0].email;
    mockState.otpExpires.set(email, Date.now() + 600_000);
    mount('/verify-email');
    fireEvent.change(screen.getByLabelText('Email', { exact: true }), {
      target: { value: email },
    });
    fireEvent.change(screen.getByLabelText('Verification code'), {
      target: { value: '123456' },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Verify email' }).closest('form')!);

    expect(await screen.findByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
    expect(screen.getByText('Email verified. You can now sign in.')).toBeVisible();
    expect(screen.getByLabelText('Email', { exact: true })).toHaveValue(email);
  });

  it('explains a rejected Google login without claiming that the existing account needs linking', async () => {
    rejectGoogle();
    mount('/login');
    await continueWithGoogle();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Google sign-in could not be verified.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent(reference);
    expect(screen.getByRole('alert')).not.toHaveTextContent('INVALID_CREDENTIALS');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Please sign in to continue.');
    expect(googleConnection.connected()).toBe(false);
  });

  it('explains a rejected password without identifying whether the account exists', async () => {
    server.use(
      http.post(`${origin}/api/v1/auth/login`, () =>
        HttpResponse.json(
          { errorCode: 'INVALID_CREDENTIALS', correlationId: reference },
          { status: 401 },
        ),
      ),
    );
    mount('/login');
    fireEvent.change(screen.getByLabelText('Email', { exact: true }), {
      target: { value: 'unknown@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Password', { exact: true }), {
      target: { value: 'synthetic-wrong-password' },
    });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).not.toBeDisabled());
    fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.');
    expect(screen.getByRole('alert')).not.toHaveTextContent(reference);
    expect(screen.getByRole('alert')).not.toHaveTextContent('INVALID_CREDENTIALS');
  });

  it('explains a rejected OTP without directing the user to sign in', async () => {
    rejectGoogle('/api/v1/auth/email-verifications/confirm');
    mount('/verify-email');
    fireEvent.change(screen.getByLabelText('Email', { exact: true }), {
      target: { value: 'pending@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '123456' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Verify email' }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The verification code could not be accepted.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent(reference);
    expect(screen.getByRole('alert')).not.toHaveTextContent('INVALID_CREDENTIALS');
  });

  it('shows a failed Profile refresh and recovers with retry while keeping the session', async () => {
    await passwordAccount();
    server.use(
      http.get(`${origin}/api/v1/users/me`, () =>
        HttpResponse.json(
          { errorCode: 'INTERNAL_ERROR', correlationId: reference },
          { status: 500 },
        ),
      ),
    );
    mount();
    const error = await screen.findByText(
      'Your account details could not be refreshed. Please try again.',
    );
    expect(error.closest('[role="alert"]')).not.toHaveTextContent(reference);
    expect(screen.getByText(demoUsers[0].email)).toBeVisible();
    expect(session.get()).not.toBeNull();
    server.resetHandlers();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(error).not.toBeInTheDocument());
    act(() => session.set(null));
    expect(googleConnection.connected()).toBe(false);
  });
});
