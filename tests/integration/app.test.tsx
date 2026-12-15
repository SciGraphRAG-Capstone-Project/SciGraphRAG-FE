import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeAll, beforeEach, afterEach, afterAll, describe, it, expect, vi } from 'vitest';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { ConfigProvider } from 'antd';
import { AppProviders } from '@/app/providers/AppProviders';
import { AppRouter } from '@/app/router/AppRouter';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { server } from '@/mocks/server';
import { resetMockState, mockState } from '@/mocks/state';
import { fixtureId, fixtureTime, demoUsers, domain, member } from '@/mocks/fixtures';
import { session } from '@/shared/api/client';
import { paperApi } from '@/features/paper/api';
vi.mock('@/shared/lib/client-config', () => ({
  uploadLimitBytes: 1000,
}));
vi.mock('cytoscape', () => ({
  default: () => ({
    on: vi.fn(),
    resize: vi.fn(),
    fit: vi.fn(),
    destroy: vi.fn(),
    zoom: vi.fn(() => 1),
    pan: vi.fn(() => ({ x: 0, y: 0 })),
    elements: () => ({ removeClass: vi.fn(), addClass: vi.fn() }),
    nodes: () => ({ addClass: vi.fn(), style: vi.fn(), forEach: vi.fn() }),
    edges: () => ({ style: vi.fn() }),
    getElementById: () => ({ empty: () => true }),
  }),
}));
const project = `/projects/${fixtureId(10)}`;
let go: ReturnType<typeof useNavigate>;
let queryClient: QueryClient;
function Navigation() {
  go = useNavigate();
  queryClient = useQueryClient();
  return null;
}
beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
  // Full-shell rerenders under V8 can exceed the component suite's five-second wait.
  configure({ asyncUtilTimeout: 30000 });
});
beforeEach(() => {
  resetMockState();
  session.set(null);
});
afterEach(() => {
  cleanup();
  queryClient?.clear();
  server.resetHandlers();
  session.set(null);
  vi.restoreAllMocks();
});
afterAll(() => {
  server.close();
  configure({ asyncUtilTimeout: 5000 });
});
async function mount(role = 'owner') {
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders>
        <MemoryRouter initialEntries={['/login']}>
          <Navigation />
          <AppRouter />
        </MemoryRouter>
      </AppProviders>
    </ConfigProvider>,
  );
  await login(role);
}
async function login(role: string, heading = 'Research projects') {
  await screen.findByRole('heading', { name: 'Sign in to SciGraph' });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Email', { exact: true }), {
    target: { value: `${role}@demo.scigraph.test` },
  });
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), {
    target: { value: 'Research123!' },
  });
  fireEvent.submit(screen.getByRole('button', { name: 'Sign in' }).closest('form')!);
  expect(await screen.findByRole('heading', { name: heading })).toBeVisible();
}
async function route(path: string, heading?: string) {
  await act(async () => {
    await go(path);
  });
  if (heading) expect(await screen.findByRole('heading', { name: heading })).toBeVisible();
}
async function choose(label: string, option: string) {
  const input = await screen.findByLabelText(label, { exact: true });
  fireEvent.mouseDown(input);
  const item = await waitFor(() => {
    const list = document.getElementById(input.getAttribute('aria-controls')!);
    expect(list).not.toBeNull();
    return within(list!).getByRole('option', { name: option });
  });
  fireEvent.click(item);
}
async function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
}
async function submit(label: string) {
  const dialog = screen.queryByRole('dialog');
  const button = (dialog ? within(dialog) : screen).getByRole('button', { name: label });
  fireEvent.submit(button.closest('form')!);
}
// Complete provider/router journeys take longer under V8 coverage in Windows JSDOM.
// Browser journeys retain their separate deadlines and verify rendered interaction.
describe('application wiring and session isolation', { timeout: 180000 }, () => {
  it.each([0, 1, 2])(
    'loads confirmed Project screen group %i through the real providers and router',
    async (group) => {
      await mount();
      const screens = [
        [project, 'Connected literature'],
        [`${project}/members`, 'Members & permissions'],
        [`${project}/papers`, 'Project paper library'],
        [`${project}/papers/${fixtureId(31)}`, 'Synthetic scientific source 1'],
        [`${project}/builds`, 'Graph builds'],
        [`${project}/builds/${fixtureId(70)}`, 'Graph build 1'],
        [`${project}/graph`, 'Graph explorer'],
        [`${project}/workspace`, 'Research workspace'],
        [`${project}/discovery`, 'Hidden connections'],
        [`${project}/curation`, 'Scientific review'],
        [`${project}/findings`, 'Research findings'],
        [`${project}/findings/${fixtureId(130)}`, 'Evidence-supported result'],
        ['/profile', 'Your profile'],
        ['/invitations', 'Project invitation'],
      ];
      for (const [path, heading] of screens.slice(group * 5, (group + 1) * 5))
        await route(path, heading);
      if (group !== 2) return;
      for (const path of ['/communities', `${project}/communities`]) {
        await route(path);
        expect(await within(screen.getByRole('main')).findByText('Page not found')).toBeVisible();
        expect(screen.queryByText('This feature is not available yet')).not.toBeInTheDocument();
      }
      await route(`${project}/exports`);
      expect(await screen.findByText('This feature is not available yet')).toBeVisible();
      await route('/billing');
      expect(await within(screen.getByRole('main')).findByText('Page not found')).toBeVisible();
      fireEvent.click(await screen.findByRole('link', { name: 'Back to projects' }));
      expect(await screen.findByRole('heading', { name: 'Research projects' })).toBeVisible();
      await route('/profile', 'Your profile');
      fireEvent.click(screen.getByRole('button', { name: 'Sign out here' }));
      expect(await screen.findByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
      await route('/register', 'Create your account');
      await route('/verify-email', 'Verify your email');
    },
  );
  it('handles Project lifecycle confirmations, metadata changes and deletion failures', async () => {
    await mount();
    await route(project, 'Connected literature');
    fireEvent.click(screen.getByText('Project settings'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit project' }));
    await fill('Project name', 'Renamed project');
    await submit('Save changes');
    expect(await screen.findByRole('heading', { name: 'Renamed project' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Archive project' }));
    expect(await screen.findByRole('button', { name: 'Unarchive project' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive project' }));
    expect(await screen.findByRole('button', { name: 'Archive project' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Move to Recycle Bin' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));
    expect(await screen.findByRole('heading', { name: 'Trash' })).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Restore' })).toBeEnabled();
    queryClient.setQueryData(['project', fixtureId(10), 'papers'], { privateData: true });
    server.use(
      http.delete(`http://localhost:8080/api/v1/projects/${fixtureId(10)}/permanent-delete`, () =>
        HttpResponse.json({ errorCode: 'INTERNAL_ERROR' }, { status: 500 }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Permanently delete' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Permanently delete',
      }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole('dialog')).getByText(
          'The request could not be completed. Please try again.',
        ),
      ).toBeVisible(),
    );
    expect(screen.getByRole('heading', { name: 'Trash' })).toBeVisible();
    expect(queryClient.getQueryData(['project', fixtureId(10), 'papers'])).toBeDefined();
    server.resetHandlers();
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Permanently delete' }),
    );
    expect(await screen.findByRole('heading', { name: 'Trash' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Renamed project' })).not.toBeInTheDocument();
    expect(
      queryClient
        .getQueriesData({ queryKey: ['project', fixtureId(10)] })
        .every(([, data]) => data === undefined),
    ).toBe(true);
  });
  it('updates a member role, overrides with reason, and removes access', async () => {
    await mount();
    await route(`${project}/members`, 'Members & permissions');
    await choose('Role for Demo Researcher', 'Curator');
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    await waitFor(() => expect(mockState.projects[0].members[1].role).toBe('CURATOR'));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Permissions' }))[0]);
    await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible());
    const select = await screen.findByLabelText(/graph qa permission/i);
    fireEvent.mouseDown(select);
    fireEvent.click(await screen.findByRole('option', { name: 'Allow' }));
    await fill('Reason for override (optional)', 'Research collaboration approved');
    await submit('Save permission overrides');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mockState.projects[0].members[1].effectivePermissions).toContain('GRAPH_QA');
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    await waitFor(() => expect(mockState.projects[0].members[1].status).toBe('REMOVED'));
    await waitFor(() => expect(screen.queryByText('Demo Researcher')).not.toBeInTheDocument());
  });
  it('accepts a verified invitation and can then leave the Project', async () => {
    const invitedName = mockState.projects.find((item) => item.project.id === fixtureId(11))!
      .project.name;
    mockState.invitations.push({
      id: fixtureId(300),
      token: 'synthetic-invitation',
      projectId: fixtureId(11),
      email: demoUsers[1].email,
      role: 'RESEARCHER',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      createdAt: fixtureTime,
    });
    await mount('researcher');
    expect(screen.queryByRole('link', { name: invitedName })).not.toBeInTheDocument();
    await route('/project-invitations/synthetic-invitation', 'Project invitation');
    fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));
    expect(await screen.findByRole('heading', { name: 'You’ve joined the Project' })).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'View your projects' }));
    expect(
      await within(screen.getByRole('main')).findByRole('link', {
        name: invitedName,
      }),
    ).toBeVisible();
    await route(`/projects/${fixtureId(11)}/members`, 'Members & permissions');
    fireEvent.click(screen.getByRole('button', { name: 'Leave project' }));
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    expect(await screen.findByRole('heading', { name: 'Research projects' })).toBeVisible();
    expect(
      mockState.projects[1].members.find((member) => member.userId === demoUsers[1].id)?.status,
    ).toBe('LEFT');
  });
  it('uploads a PDF without attestation or access-level selection', async () => {
    // Chromium verifies real multipart serialization. This test verifies the form-to-client boundary.
    const upload = vi.spyOn(paperApi, 'upload').mockResolvedValueOnce({
      ingestionRunId: fixtureId(400),
      paperId: fixtureId(401),
      method: 'UPLOAD_PDF',
      status: 'STAGED',
      outcome: 'CREATED',
    });
    await mount();
    await route(`${project}/papers`, 'Project paper library');
    fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible());
    const fileInput = screen.getByRole('dialog').querySelector('input[type=file]')!;
    fireEvent.change(fileInput, {
      target: { files: [new File(['%PDF fake'], 'sample.pdf', { type: 'application/pdf' })] },
    });
    await screen.findByText('sample.pdf');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Requested content access')).not.toBeInTheDocument();
    await submit('Upload selected PDFs (1)');
    expect(await screen.findByRole('status')).toHaveTextContent('1 created');
    expect(upload).toHaveBeenCalledWith(
      fixtureId(10),
      expect.objectContaining({ name: 'sample.pdf' }),
      expect.any(String),
    );
  });
  it('ingests single/reference batches and cancels progress', async () => {
    // Keep work in flight until cancellation, independently of JSDOM rendering speed.
    server.use(
      http.get(
        `http://localhost:8080/api/v1/projects/${fixtureId(10)}/paper-ingestion-batches/:batchId`,
        ({ params }) => {
          const current = mockState.batches.find((batch) => batch.batchId === params.batchId);
          if (!current)
            return HttpResponse.json({ errorCode: 'RESOURCE_NOT_FOUND' }, { status: 404 });
          const cancelled = current.status === 'CANCEL_REQUESTED';
          return HttpResponse.json({
            code: 200,
            message: 'Success',
            data: {
              ...current,
              status: cancelled ? 'PARTIALLY_CANCELLED' : 'RUNNING',
              completedItems: cancelled ? current.totalItems : 1,
              items: current.items.map((item, index) => ({
                ...item,
                status: index === 0 ? 'READY' : cancelled ? 'CANCELLED' : 'CANDIDATE',
              })),
            },
          });
        },
      ),
    );
    await mount();
    await route(`${project}/papers`, 'Project paper library');
    fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible());
    await choose('Ingestion method', 'DOI');
    await fill('DOI references — one per line', '10.1234/single');
    await submit('Ingest single paper');
    expect(await screen.findByText(/Paper added successfully/)).toBeVisible();
    await fill(
      'DOI references — one per line',
      Array.from({ length: 6 }, (_, index) => `10.1234/${index}`).join('\n'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start reference batch' }));
    expect(
      await screen.findByText('Batch accepted. Progress is available in the Library.'),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Request cancellation' }));
    await waitFor(() => expect(mockState.batches[0].status).toBe('CANCEL_REQUESTED'));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh progress' }));
    expect(await screen.findByText('Partially cancelled')).toBeVisible();
  });
  it('previews, downloads and unlinks a paper through the full application', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:synthetic');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await mount();
    await route(`${project}/papers/${fixtureId(31)}`, 'Synthetic scientific source 1');
    fireEvent.click(await screen.findByRole('button', { name: 'Preview full text' }));
    await waitFor(() =>
      expect(screen.getByTitle('Paper PDF preview')).toHaveAttribute('src', 'blob:synthetic'),
    );
    const preview = screen.getByTitle('Paper PDF preview');
    fireEvent.click(screen.getByRole('button', { name: 'Maximize preview' }));
    expect(screen.getByTitle('Paper PDF preview')).toBe(preview);
    expect(preview).toHaveAttribute('src', 'blob:synthetic');
    fireEvent.click(screen.getByRole('button', { name: 'Restore preview size' }));
    expect(screen.getByTitle('Paper PDF preview')).toBe(preview);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Unlink paper' }));
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    expect(await screen.findByRole('heading', { name: 'Project paper library' })).toBeVisible();
  });
  it('guides Draft tabs to setup without calling their APIs and resumes after activation', async () => {
    const draft = mockState.projects[1];
    draft.project.researchDomainId = domain.id;
    const base = `/projects/${draft.project.id}`;
    const requests: string[] = [];
    const record = ({ request }: { request: Request }) => {
      requests.push(new URL(request.url).pathname);
    };
    server.events.on('request:start', record);
    try {
      await mount();
      for (const path of [
        'papers',
        `papers/${fixtureId(31)}`,
        'builds',
        `builds/${fixtureId(70)}`,
        'graph',
        'workspace',
        'discovery',
        'curation',
        'findings',
        `findings/${fixtureId(140)}`,
      ]) {
        await route(`${base}/${path}`, 'Project setup required');
        expect(screen.getByText('This Project is still a draft')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Open Project setup' })).toHaveAttribute(
          'href',
          base,
        );
        expect(screen.getByRole('alert')).not.toHaveClass('ant-alert-error');
        expect(screen.getByRole('alert')).not.toHaveTextContent('Ask your Project Owner');
      }
      expect(
        requests.filter((path) => path.startsWith(`/api/v1/projects/${draft.project.id}/`)),
      ).toEqual([]);
      expect(requests).not.toContain('/api/v1/jobs');

      await route(`${base}/members`, 'Members & permissions');
      expect(await screen.findByRole('button', { name: 'Send invitation' })).toBeEnabled();
      await route(base, 'DRAFT research');
      expect(await screen.findByRole('heading', { name: 'Finish Project setup' })).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'Activate project' }));
      fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'Activate project',
        }),
      );
      await waitFor(() => expect(draft.project.status).toBe('ACTIVE'));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await route(`${base}/papers`, 'Project paper library');
      await waitFor(() =>
        expect(requests).toContain(`/api/v1/projects/${draft.project.id}/papers`),
      );
      expect(screen.queryByText('Project setup required')).not.toBeInTheDocument();
    } finally {
      server.events.removeListener('request:start', record);
    }
  });
  it.each(['researcher', 'curator'])(
    'directs a Draft %s to the Owner while keeping collaboration accessible',
    async (role) => {
      const user = demoUsers[role === 'researcher' ? 1 : 2];
      const draft = mockState.projects[1];
      draft.members.push(
        member(user, role === 'researcher' ? 'RESEARCHER' : 'CURATOR', draft.project.id),
      );
      await mount(role);
      await route(`/projects/${draft.project.id}/papers`, 'Project setup required');
      expect(screen.getByRole('alert')).toHaveTextContent('Ask your Project Owner');
      expect(screen.queryByRole('button', { name: 'Activate project' })).not.toBeInTheDocument();
      await route(`/projects/${draft.project.id}/members`, 'Members & permissions');
      expect(await screen.findByRole('button', { name: 'Leave project' })).toBeVisible();
    },
  );
  it('switches shell controls, themes, Project selection and signs out all sessions', async () => {
    await mount();
    await route(project, 'Connected literature');
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Toggle theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible());
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('link', { name: 'Paper library' }),
    );
    expect(await screen.findByRole('heading', { name: 'Project paper library' })).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await choose('Selected project', 'DRAFT research');
    expect(await screen.findByRole('heading', { name: 'DRAFT research' })).toBeVisible();
    await route('/profile', 'Your profile');
    fireEvent.click(screen.getByRole('button', { name: 'Sign out everywhere' }));
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    expect(await screen.findByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
    expect(session.get()).toBeNull();
    await login('admin', 'Your profile');
    await route(project);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The request could not be completed. Please try again.',
    );
    expect(screen.queryByRole('button', { name: 'Edit project' })).not.toBeInTheDocument();
  });
  it('loads Admin routes, soft-deletes an account and renders the Domain catalog', async () => {
    await mount('admin');
    await route('/admin/users', 'Account administration');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Soft delete' }))[2]);
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    await waitFor(() =>
      expect(mockState.users.some((user) => user.id === demoUsers[2].id)).toBe(false),
    );
    await route('/admin/domains', 'Scientific domain catalog');
    expect(await screen.findByText('Computer Science')).toBeVisible();
    await route('/admin', 'Platform overview');
    expect(await screen.findByText('Research catalog')).toBeVisible();
  });
  it('denies direct permission and session escalation when the server rejects access', async () => {
    await mount('researcher');
    await route('/admin/users');
    expect(await screen.findByText('Administrator access required')).toBeVisible();
    await route(`${project}/curation`);
    expect(await screen.findByRole('heading', { name: 'Scientific review' })).toBeVisible();
    server.use(
      http.get('http://localhost:8080/api/v1/projects/:id', () =>
        HttpResponse.json({ errorCode: 'PERMISSION_DENIED' }, { status: 403 }),
      ),
    );
    await route(`/projects/${fixtureId(99)}`);
    expect(await screen.findByText('You do not have access to this operation.')).toBeVisible();
    await route('/profile', 'Your profile');
    fireEvent.click(screen.getByRole('button', { name: 'Sign out here' }));
    expect(await screen.findByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
    await route(project);
    expect(await screen.findByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
  });
});
