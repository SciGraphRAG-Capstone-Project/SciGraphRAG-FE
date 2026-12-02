import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Form, ConfigProvider } from 'antd';
import type { ReactNode } from 'react';
import { http, HttpResponse } from 'msw';
import { useCommand } from '@/shared/hooks/useCommand';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { ApiError, session } from '@/shared/api/client';
import { GraphCanvas } from '@/features/graph/components/GraphCanvas';
import { GoogleSignIn } from '@/features/auth/components/GoogleSignIn';
import { Profile } from '@/features/profile';
import { AuthContext } from '@/features/auth/model/auth-context';
import { RequireAuth } from '@/app/router/Access';
import { server } from '@/mocks/server';
import { demoUsers, graphFixture } from '@/mocks/fixtures';
const core = vi.hoisted(() => ({
  on: vi.fn(),
  resize: vi.fn(),
  fit: vi.fn(),
  destroy: vi.fn(),
  zoom: vi.fn(() => 1),
  pan: vi.fn(() => ({ x: 0, y: 0 })),
  elements: () => ({ removeClass: vi.fn(), addClass: vi.fn(), toggleClass: vi.fn() }),
  nodes: () => ({ addClass: vi.fn(), style: vi.fn(), forEach: vi.fn() }),
  edges: () => ({ style: vi.fn() }),
  getElementById: () => ({ empty: () => true }),
}));
vi.mock('cytoscape', () => ({ default: () => core }));
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());
afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  session.set(null);
  delete window.google;
});
function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      {children}
    </QueryClientProvider>
  );
}
describe('commands, validation and graph interaction', () => {
  it('shares concurrent duplicate submissions and retains an uncertain attempt key', async () => {
    let reject!: (error: Error) => void;
    const run = vi
      .fn<(input: string, key: string) => Promise<string>>()
      .mockImplementationOnce(
        () =>
          new Promise((_, fail) => {
            reject = fail;
          }),
      )
      .mockResolvedValue('accepted');
    const { result } = renderHook(() => useCommand(run), { wrapper });
    let first!: Promise<unknown>, second!: Promise<unknown>;
    act(() => {
      first = result.current.mutateAsync('same').catch((error) => error);
      second = result.current.mutateAsync('same').catch((error) => error);
    });
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    const attempt = run.mock.calls[0][1];
    await act(async () => {
      reject(new Error('Network outcome unknown'));
      await Promise.all([first, second]);
    });
    await act(async () => {
      await result.current.mutateAsync('same');
    });
    expect(run.mock.calls[1][1]).toBe(attempt);
    await act(async () => {
      await result.current.mutateAsync('changed');
    });
    expect(run.mock.calls[2][1]).not.toBe(attempt);
  });
  it('maps only declared 422 fields and renders reasons as plain text', async () => {
    const form = { setFields: vi.fn() };
    const error = new ApiError('VALIDATION_ERROR', 422, undefined, [
      { field: 'name', reason: '<b>Invalid name</b>' },
      { field: 'internal.secret', reason: 'Do not render' },
    ]);
    renderHook(() => useServerValidation(form, error, ['name']));
    await waitFor(() =>
      expect(form.setFields).toHaveBeenCalledWith([
        { name: 'name', errors: ['<b>Invalid name</b>'] },
      ]),
    );
    function Fields() {
      const [instance] = Form.useForm();
      useServerValidation(instance, error, ['name']);
      return (
        <Form form={instance}>
          <Form.Item name="name" label="Name">
            <input />
          </Form.Item>
        </Form>
      );
    }
    render(<Fields />);
    expect(await screen.findByText('<b>Invalid name</b>')).toBeInTheDocument();
    expect(document.querySelector('b')).toBeNull();
  });
  it('supports canvas node/edge selection, zoom, resizing and cleanup', () => {
    let resize!: () => void;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {
          disconnect();
        }
      },
    );
    const select = vi.fn();
    const view = render(
      <ConfigProvider>
        <GraphCanvas data={graphFixture} onSelect={select} />
      </ConfigProvider>,
    );
    const tap = core.on.mock.calls[0][2] as (event: {
      target: { isNode: () => boolean; id: () => string };
    }) => void;
    tap({ target: { isNode: () => true, id: () => 'entity' } });
    tap({ target: { isNode: () => false, id: () => 'relation' } });
    expect(select.mock.calls).toEqual([
      ['entities', 'entity'],
      ['relations', 'relation'],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(core.zoom).toHaveBeenCalledWith(1.2);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(core.zoom).toHaveBeenCalledWith(1 / 1.2);
    fireEvent.click(screen.getByRole('button', { name: 'Fit graph' }));
    resize();
    expect(core.resize).toHaveBeenCalled();
    expect(core.fit).toHaveBeenCalledTimes(1);
    expect(core.pan).toHaveBeenCalled();
    view.unmount();
    expect(disconnect).toHaveBeenCalled();
    expect(core.destroy).toHaveBeenCalled();
  });
  it('keeps ordinary canvas resizes centered and reframes a shrinking mobile viewport', () => {
    vi.useFakeTimers();
    let resize!: () => void;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const view = render(
      <ConfigProvider>
        <GraphCanvas data={graphFixture} onSelect={vi.fn()} />
      </ConfigProvider>,
    );
    try {
      const canvas = screen.getByRole('img', { name: /Project graph/ });
      let width = 800;
      Object.defineProperty(canvas, 'clientWidth', { get: () => width });
      Object.defineProperty(canvas, 'clientHeight', { get: () => 480 });
      act(resize);
      expect(core.fit).not.toHaveBeenCalled();
      width = 380;
      act(() => {
        resize();
        vi.runOnlyPendingTimers();
      });
      expect(core.pan).toHaveBeenCalledWith({ x: -210, y: 0 });
      expect(core.fit).toHaveBeenCalledTimes(1);
      act(resize);
      expect(core.fit).toHaveBeenCalledTimes(1);
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });
  it('keeps loading and inactive-account access gates closed', () => {
    const context = { loading: true, signedIn: vi.fn(), refresh: vi.fn() };
    const view = render(
      <MemoryRouter>
        <AuthContext.Provider value={context}>
          <RequireAuth>
            <p>Protected</p>
          </RequireAuth>
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('status', { name: 'Loading data' })).toBeInTheDocument();
    view.rerender(
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            ...context,
            loading: false,
            user: { ...demoUsers[0], status: 'PENDING_VERIFICATION' },
          }}
        >
          <RequireAuth>
            <p>Protected</p>
          </RequireAuth>
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    expect(screen.getByText('Account access unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Protected')).not.toBeInTheDocument();
  });
});
describe('configured Google access', () => {
  it('links from Profile without replacing the session or clearing Project caches, and shows rejection', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'synthetic-client.apps.googleusercontent.com');
    session.set('synthetic-existing-session');
    const signedIn = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['projects'], { retained: true });
    client.setQueryData(['account'], demoUsers[0]);
    let callback!: (response: { credential: string; state: string }) => void;
    window.google = {
      accounts: {
        id: {
          initialize: (input) => {
            callback = input.callback;
          },
          renderButton: (element, options) => {
            const button = document.createElement('button');
            button.textContent = 'Synthetic Google link provider';
            button.onclick = () =>
              callback({ credential: 'synthetic-provider-credential', state: options.state });
            element.replaceChildren(button);
          },
        },
      },
    };
    let calls = 0;
    let outcome: 'denied' | 'other-account' | 'linked' = 'denied';
    server.use(
      http.post('http://localhost:8080/api/v1/auth/google/link', async ({ request }) => {
        calls++;
        expect(request.headers.get('authorization')).toBe('Bearer synthetic-existing-session');
        expect(await request.json()).toEqual({ idToken: 'synthetic-provider-credential' });
        return outcome === 'denied'
          ? HttpResponse.json({ errorCode: 'ACCESS_DENIED' }, { status: 403 })
          : HttpResponse.json({
              code: 200,
              message: 'Success',
              data: outcome === 'other-account' ? demoUsers[1] : demoUsers[0],
            });
      }),
    );
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AuthContext.Provider
            value={{ user: demoUsers[0], loading: false, signedIn, refresh: vi.fn() }}
          >
            <Profile />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add Google sign-in' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Synthetic Google link provider' }));
    expect(await screen.findByText('You do not have access to this operation.')).toBeVisible();
    expect(client.getQueryData(['account'])).toEqual(demoUsers[0]);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    outcome = 'other-account';
    fireEvent.click(screen.getByRole('button', { name: 'Synthetic Google link provider' }));
    expect(await screen.findByText('Please sign in to continue.')).toBeVisible();
    expect(screen.queryByText('SESSION_CHANGED')).not.toBeInTheDocument();
    expect(client.getQueryData(['account'])).toEqual(demoUsers[0]);
    expect(session.get()).toBe('synthetic-existing-session');
    expect(signedIn).not.toHaveBeenCalled();
    outcome = 'linked';
    fireEvent.click(screen.getByRole('button', { name: 'Synthetic Google link provider' }));
    fireEvent.click(screen.getByRole('button', { name: 'Synthetic Google link provider' }));
    expect(await screen.findByText('Google connected')).toBeVisible();
    expect(client.getQueryData(['account'])).toEqual(demoUsers[0]);
    expect(client.getQueryData(['projects'])).toEqual({ retained: true });
    expect(signedIn).not.toHaveBeenCalled();
    expect(session.get()).toBe('synthetic-existing-session');
    expect(calls).toBe(3);
    expect(screen.queryByRole('button', { name: 'Synthetic Google link provider' })).toBeNull();
  });
  it('handles provider load failure and submits the provider credential only to the Gateway', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'synthetic-client.apps.googleusercontent.com');
    const signedIn = vi.fn();
    const context = { loading: false, signedIn, refresh: vi.fn() };
    const mount = () =>
      render(
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter>
            <AuthContext.Provider value={context}>
              <GoogleSignIn />
            </AuthContext.Provider>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    const failed = mount();
    const script = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    )!;
    fireEvent.error(script);
    expect(
      await screen.findByText('Google could not be reached. Try email sign-in.'),
    ).toBeInTheDocument();
    let callback!: (response: { credential: string; state: string }) => void;
    let state = '';
    window.google = {
      accounts: {
        id: {
          initialize: (input) => {
            callback = input.callback;
          },
          renderButton: (element, options) => {
            state = options.state;
            const button = document.createElement('button');
            button.textContent = 'Synthetic Google provider';
            button.onclick = () => callback({ credential: 'synthetic-provider-token', state });
            element.append(button);
          },
        },
      },
    };
    const bodies: unknown[] = [];
    server.use(
      http.post('http://localhost:8080/api/v1/auth/google', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({
          code: 200,
          message: 'Success',
          data: {
            accessToken: 'synthetic.access',
            tokenType: 'Bearer',
            expiresInSeconds: 900,
            refreshExpiresAt: new Date().toISOString(),
            user: demoUsers[0],
          },
        });
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry Google' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Synthetic Google provider' }));
    await waitFor(() => expect(signedIn).toHaveBeenCalledWith(demoUsers[0]));
    expect(bodies).toEqual([{ idToken: 'synthetic-provider-token' }]);
    expect(session.get()).toBe('synthetic.access');
    server.use(
      http.post('http://localhost:8080/api/v1/auth/google', () =>
        HttpResponse.json({ errorCode: 'ACCESS_DENIED' }, { status: 403 }),
      ),
    );
    act(() => callback({ credential: 'rejected-token', state }));
    expect(
      await screen.findByText('You do not have access to this operation.'),
    ).toBeInTheDocument();
    expect(signedIn).toHaveBeenCalledTimes(1);
    failed.unmount();
  });
});
