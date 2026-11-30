import { useState, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { Invitations, projectKeys } from '@/features/project';
import { authApi } from '@/features/auth';
import { AuthContext } from '@/features/auth/model/auth-context';
import { demoUsers, fixtureId, fixtureTime } from '@/mocks/fixtures';
import { mockState, resetMockState } from '@/mocks/state';
import { server } from '@/mocks/server';
import { session } from '@/shared/api/client';

const token = 'synthetic-invitation-code-for-tests';
const path = `/project-invitations/${token}`;
let client: QueryClient;
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
  mockState.invitations.push({
    id: fixtureId(300),
    token,
    projectId: fixtureId(11),
    email: demoUsers[1].email,
    role: 'RESEARCHER',
    status: 'PENDING',
    createdAt: fixtureTime,
    expiresAt: new Date(Date.now() + 60000).toISOString(),
  });
});
afterEach(() => {
  cleanup();
  client?.clear();
  server.resetHandlers();
  session.set(null);
});
afterAll(() => server.close());
function mount(entry = path) {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30000 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <App>
          <AuthHarness>
            <MemoryRouter initialEntries={[entry]}>
              <Routes>
                <Route path="/invitations" element={<Invitations />} />
                <Route path="/project-invitations/:invitationToken" element={<Invitations />} />
                <Route path="/projects/:projectId" element={<h1>Joined project overview</h1>} />
                <Route
                  path="/projects"
                  element={<Link to="/invitations">Another invitation</Link>}
                />
              </Routes>
            </MemoryRouter>
          </AuthHarness>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}
function AuthHarness({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(demoUsers[1]);
  return (
    <AuthContext.Provider value={{ user, loading: false, refresh: () => {}, signedIn: setUser }}>
      {children}
    </AuthContext.Provider>
  );
}
describe('F24 / WF11 invitation UX', () => {
  it('opens a pasted code without requiring the recipient to construct a URL', async () => {
    mount('/invitations');
    fireEvent.change(screen.getByLabelText('Invitation link or code'), {
      target: { value: token },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Responding as')).toBeVisible();
    expect(screen.getByText(demoUsers[1].email)).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Accept invitation' })).toBeEnabled();
    expect(mockState.invitations[0].status).toBe('PENDING');
  });
  it('keeps an invalid entry on the form with actionable validation', async () => {
    mount('/invitations');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByText('Paste a complete invitation code or a link to this app.'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
  });
  it('uses the membership response for direct access and invalidates stale lists', async () => {
    mount();
    const key = projectKeys.list(undefined, 0);
    client.setQueryData(key, { items: [] });
    fireEvent.click(await screen.findByRole('button', { name: 'Accept invitation' }));
    expect(await screen.findByRole('heading', { name: 'You’ve joined the Project' })).toBeVisible();
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(mockState.invitations[0].status).toBe('ACCEPTED');
    expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open project' }));
    expect(await screen.findByRole('heading', { name: 'Joined project overview' })).toBeVisible();
  });
  it('distinguishes declining from joining and resets the next invitation screen', async () => {
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Decline invitation' }));
    expect(await screen.findByRole('heading', { name: 'Invitation declined' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Open project' })).not.toBeInTheDocument();
    expect(mockState.invitations[0].status).toBe('DECLINED');
    fireEvent.click(screen.getByRole('link', { name: 'View your projects' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Another invitation' }));
    expect(screen.getByLabelText('Invitation link or code')).toHaveValue('');
  });
  it('explains an email mismatch without claiming access or hiding recovery', async () => {
    mockState.invitations[0].email = demoUsers[2].email;
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Use the account that received');
    expect(await screen.findByRole('alert')).toHaveTextContent('Use the account that received');
    expect(screen.getByRole('alert')).not.toHaveTextContent('INVITATION_EMAIL_MISMATCH');
    expect(screen.getByRole('button', { name: 'Switch account' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Open project' })).not.toBeInTheDocument();
  });
  it.each(['INVITATION_EXPIRED', 'INVITATION_INVALID_OR_USED'])(
    'offers recovery instead of repeating a terminal request: %s',
    async (code) => {
      server.use(
        http.post('http://localhost:8080/api/v1/project-invitations/:token/accept', () =>
          HttpResponse.json({ errorCode: code, correlationId: fixtureId(901) }, { status: 409 }),
        ),
      );
      mount();
      fireEvent.click(await screen.findByRole('button', { name: 'Accept invitation' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('new invitation');
      expect(screen.getByRole('alert')).not.toHaveTextContent(fixtureId(901));
      expect(screen.getByRole('alert')).not.toHaveTextContent(code);
      expect(screen.queryByRole('button', { name: 'Accept invitation' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Use another invitation' })).toBeVisible();
    },
  );
  it('disables both responses during an in-flight acceptance', async () => {
    let finish: () => void = () => {};
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    let requests = 0;
    server.use(
      http.post('http://localhost:8080/api/v1/project-invitations/:token/accept', async () => {
        requests++;
        await pending;
        return HttpResponse.json({ errorCode: 'PROJECT_MEMBERSHIP_LOCKED' }, { status: 409 });
      }),
    );
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Accept invitation' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Decline invitation' })).toBeDisabled(),
    );
    expect(screen.getByRole('button', { name: 'Switch account' })).toBeDisabled();
    finish();
    expect(await screen.findByRole('alert')).toHaveTextContent('Contact the Project Owner.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('PROJECT_MEMBERSHIP_LOCKED');
    expect(requests).toBe(1);
  });
  it('switches accounts in place and keeps the invitation open', async () => {
    mount();
    const oldToken = session.get();
    fireEvent.click(screen.getByRole('button', { name: 'Switch account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Switch account' });
    fireEvent.change(within(dialog).getByLabelText('Email'), {
      target: { value: demoUsers[2].email },
    });
    fireEvent.change(within(dialog).getByLabelText('Password'), {
      target: { value: 'Research123!' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Switch with email' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Switch account' })).not.toBeInTheDocument(),
    );
    expect(session.get()).not.toBeNull();
    expect(session.get()).not.toBe(oldToken);
    expect(screen.getByText(demoUsers[2].email)).toBeVisible();
    expect(screen.getByRole('heading', { name: /invited to collaborate/i })).toBeVisible();
  });
});
