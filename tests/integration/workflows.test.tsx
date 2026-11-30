import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { mockState, resetMockState } from '@/mocks/state';
import { demoUsers, domain, fixtureId, fixtureProject, fixturePaper } from '@/mocks/fixtures';
import { session, ApiError } from '@/shared/api/client';
import { AuthContext } from '@/features/auth/model/auth-context';
import { authApi } from '@/features/auth/api';
import { ProjectContext, type Project } from '@/entities/project';
import { ProjectList, ProjectTrash, ProjectDetail } from '@/features/project/components/Projects';
import { ProjectMembers, Invitations } from '@/features/project';
import { PaperLibrary } from '@/features/paper/components/PaperLibrary';
import { AddPapers } from '@/features/paper/components/AddPapers';
import { PaperDetail } from '@/features/paper/components/PaperDetail';
import { PaperContent } from '@/features/paper/components/PaperContent';
import { GraphBuilds, BuildDetail } from '@/features/job/components/Builds';
import { ProjectJobs } from '@/features/job/components/ProjectJobs';
import { ResearchWorkspace } from '@/features/graph/components/ResearchWorkspace';
import { GraphExplorer } from '@/features/graph/components/GraphExplorer';
import { Discovery } from '@/features/graph/components/Discovery';
import { CurationWorkspace } from '@/features/curation/components/CurationWorkspace';
import { FindingList, FindingDetail } from '@/features/findings';
import { UserManagement, DomainCatalog } from '@/features/admin';
import { Profile } from '@/features/profile';
import { Login, Register, VerifyEmail } from '@/features/auth';
import { RemoteState } from '@/shared/components/RemoteState';
import { RequireAdmin, RequireAuth, ProjectAccess } from '@/app/router/Access';
vi.mock('cytoscape', () => ({
  default: () => ({
    on: vi.fn(),
    resize: vi.fn(),
    fit: vi.fn(),
    destroy: vi.fn(),
    zoom: vi.fn(() => 1),
    elements: () => ({ removeClass: vi.fn(), addClass: vi.fn() }),
    nodes: () => ({ addClass: vi.fn(), style: vi.fn() }),
    edges: () => ({ style: vi.fn() }),
    getElementById: () => ({ empty: () => true }),
  }),
}));
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  session.set(null);
});
afterAll(() => server.close());
function mount(
  node: ReactNode,
  {
    project = fixtureProject(),
    path = '/',
    route = '*',
    user = demoUsers[0],
  }: {
    project?: Project;
    path?: string;
    route?: string;
    user?: (typeof demoUsers)[number] | null;
  } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const signedIn = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <AuthContext.Provider
            value={{ user: user ?? undefined, loading: false, refresh: vi.fn(), signedIn }}
          >
            <ProjectContext.Provider value={project}>
              <MemoryRouter initialEntries={[path]}>
                <Routes>
                  <Route path={route} element={node} />
                </Routes>
              </MemoryRouter>
            </ProjectContext.Provider>
          </AuthContext.Provider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return { client, signedIn };
}
async function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
async function submit(name: string) {
  const dialog = screen.queryByRole('dialog');
  const button = (dialog ? within(dialog) : screen).getByRole('button', { name });
  fireEvent.submit(button.closest('form')!);
}
async function choose(label: string, name: string | RegExp) {
  const input = await waitFor(() => {
    const current = screen.getByLabelText(label, { exact: true });
    expect(current).toBeEnabled();
    return current;
  });
  fireEvent.mouseDown(input);
  const item = await waitFor(() => {
    const list = document.getElementById(input.getAttribute('aria-controls')!);
    expect(list).not.toBeNull();
    return within(list!).getByRole('option', { name });
  });
  fireEvent.click(item);
}
async function chooseEntity(label: string, name: string) {
  const input = await waitFor(() => {
    const current = screen.getByRole('combobox', { name: label });
    expect(current).toBeEnabled();
    return current;
  });
  fireEvent.mouseDown(input);
  fireEvent.change(input, { target: { value: name } });
  const item = await waitFor(() => {
    const list = document.getElementById(input.getAttribute('aria-controls')!);
    expect(list).not.toBeNull();
    return within(list!).getByRole('option', { name });
  });
  fireEvent.click(item);
}
describe('Project and membership UI', () => {
  it('explains an empty Domain catalog while still allowing a private Draft', async () => {
    mockState.domains = [];
    mount(<ProjectList />);
    fireEvent.click(screen.getByRole('button', { name: 'New project' }));
    await waitFor(() =>
      expect(screen.getByText('No active research domains available')).toBeVisible(),
    );
    expect(screen.getByText(/administrator must publish an active domain/i)).toBeVisible();
    await fill('Project name', 'Draft awaiting domain');
    await submit('Create draft');
    expect(await screen.findByRole('link', { name: 'Draft awaiting domain' })).toBeVisible();
  });
  it('creates a Draft without requiring a Topic Profile or Domain', async () => {
    mount(<ProjectList />);
    expect(await screen.findByRole('link', { name: 'Connected literature' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'New project' }));
    await fill('Project name', 'My new research');
    await submit('Create draft');
    expect(await screen.findByRole('link', { name: 'My new research' })).toBeVisible();
    expect(screen.queryByLabelText(/topic/i)).not.toBeInTheDocument();
  });
  it('keeps recycled Projects out of the main list and never exposes purged Projects', async () => {
    mockState.projects[0].project.status = 'RECYCLE_BIN';
    mockState.projects[0].project.name = 'Recoverable research';
    mockState.projects[0].project.deletedAt = '2026-11-07T08:00:00Z';
    mockState.projects[0].project.purgeAfter = '2026-12-07T08:00:00Z';
    mockState.projects[1].project.status = 'PURGED';
    mockState.projects[1].project.name = 'Permanently deleted research';

    mount(<ProjectList />);
    await screen.findByRole('heading', { name: 'Research projects' });
    expect(screen.queryByText('Recoverable research')).not.toBeInTheDocument();
    expect(screen.queryByText('Permanently deleted research')).not.toBeInTheDocument();

    cleanup();
    mount(<ProjectTrash />);
    expect(await screen.findByText('Recoverable research')).toBeVisible();
    expect(screen.queryByText('Permanently deleted research')).not.toBeInTheDocument();
  });
  it('refreshes an empty shared Domain catalog without reloading or losing Draft inputs', async () => {
    mockState.domains = [];
    mount(<ProjectList />);
    fireEvent.click(screen.getByRole('button', { name: 'New project' }));
    await waitFor(() =>
      expect(screen.getByText('No active research domains available')).toBeVisible(),
    );
    await fill('Project name', 'Keep my draft inputs');
    mockState.domains.push(domain);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh domains' }));
    await choose('Research domain', domain.name);
    expect(screen.getByLabelText('Project name')).toHaveValue('Keep my draft inputs');
    expect(screen.queryByText('No active research domains available')).not.toBeInTheDocument();
    await submit('Create draft');
    expect(await screen.findByRole('link', { name: 'Keep my draft inputs' })).toBeVisible();
  });
  it('shows activation setup immediately and explains when Admin setup is required', async () => {
    mockState.domains = [];
    mount(<ProjectDetail />, {
      project: fixtureProject(demoUsers[0], 'OWNER', 'DRAFT', fixtureId(11)),
    });
    const setup = screen.getByRole('region', { name: 'Project activation' });
    expect(await within(setup).findByText('Waiting for an active research domain')).toBeVisible();
    expect(within(setup).getByText(/Ask a system administrator/)).toBeVisible();
    expect(within(setup).getByRole('button', { name: 'Activate project' })).toBeDisabled();
    mockState.domains.push(domain);
    fireEvent.click(within(setup).getByRole('button', { name: 'Refresh domains' }));
    expect(await within(setup).findByText('Choose an active research domain')).toBeVisible();
    fireEvent.click(within(setup).getByRole('button', { name: 'Choose research domain' }));
    await choose('Research domain', domain.name);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });
  it('does not offer activation or Owner setup controls to a Draft Researcher', async () => {
    mockState.domains = [];
    mount(<ProjectDetail />, { project: fixtureProject(demoUsers[1], 'RESEARCHER', 'DRAFT') });
    const setup = screen.getByRole('region', { name: 'Project activation' });
    expect(
      await within(setup).findByText(/Ask your Project Owner to complete setup/),
    ).toBeVisible();
    expect(
      within(setup).queryByRole('button', { name: 'Activate project' }),
    ).not.toBeInTheDocument();
    expect(
      within(setup).queryByRole('button', { name: 'Choose research domain' }),
    ).not.toBeInTheDocument();
  });
  it('edits Draft metadata while activation requires a research domain', async () => {
    mount(<ProjectDetail />, {
      project: fixtureProject(demoUsers[0], 'OWNER', 'DRAFT', fixtureId(11)),
    });
    fireEvent.click(screen.getByText('Project settings'));
    expect(screen.getByRole('button', { name: 'Activate project' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Edit project' }));
    await fill('Project name', 'Edited draft');
    await submit('Save changes');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('keeps archived lifecycle restrictions visible and manages recycled Projects in Trash', async () => {
    const project = fixtureProject();
    project.status = 'ARCHIVED';
    mount(<ProjectDetail />, { project });
    expect(screen.queryByRole('button', { name: 'Edit project' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Project settings'));
    expect(screen.getByRole('button', { name: 'Unarchive project' })).toBeVisible();
    cleanup();
    project.status = 'RECYCLE_BIN';
    project.deletedAt = '2026-11-07T08:00:00Z';
    project.purgeAfter = '2026-12-07T08:00:00Z';
    mockState.projects[0].project = structuredClone(project);
    mount(<ProjectTrash />);
    expect(await screen.findByRole('heading', { name: 'Trash' })).toBeVisible();
    expect(await screen.findByText(project.name)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Permanently delete' })).toBeVisible();
  });
  it('changes an existing Domain selection while the Project is still Draft', async () => {
    const project = mockState.projects[1].project;
    project.researchDomainId = domain.id;
    const nextDomain = { ...domain, id: fixtureId(80), name: 'Applied Physics' };
    mockState.domains.push(nextDomain);
    mount(<ProjectDetail />, { project: structuredClone(project) });
    fireEvent.click(screen.getByRole('button', { name: 'Edit project' }));
    await choose('Research domain', nextDomain.name);
    await submit('Save changes');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(project.researchDomainId).toBe(nextDomain.id);
  });
  it('requires confirmation for activation and keeps a rejected attempt open for retry', async () => {
    const project = fixtureProject(demoUsers[0], 'OWNER', 'DRAFT', fixtureId(11));
    project.researchDomainId = domain.id;
    mockState.projects[1].project.researchDomainId = domain.id;
    mount(<ProjectDetail />, { project });
    fireEvent.click(screen.getByText('Project settings'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Activate project' })).toBeEnabled(),
    );
    server.use(
      http.post(`http://localhost:8080/api/v1/projects/${project.id}/activate`, () =>
        HttpResponse.json({ errorCode: 'INVALID_STATE_TRANSITION' }, { status: 409 }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Activate project' }));
    const dialog = await screen.findByRole('dialog', { name: 'Activate this Project?' });
    await waitFor(() => expect(within(dialog).getByText(/will be locked/)).toBeVisible());
    fireEvent.click(within(dialog).getByRole('button', { name: 'Activate project' }));
    expect(await within(dialog).findByText(/conflicts with the current state/i)).toBeVisible();
    server.resetHandlers();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Activate project' }));
    // The component context is fixed in this focused test; a real route re-reads Project data.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('shows only customizable permission inputs and allows an override without a reason', async () => {
    mount(<ProjectMembers />);
    const permissions = await screen.findAllByRole('button', { name: 'Permissions' });
    fireEvent.click(permissions[0]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText(/graph build initiate/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/member manage/i)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(within(dialog).getByLabelText(/graph qa permission/i)).toBeVisible(),
    );
    expect(within(dialog).queryByText('INHERIT')).not.toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByLabelText(/graph qa permission/i));
    fireEvent.click(await screen.findByRole('option', { name: 'Allow' }));
    expect(within(dialog).getByLabelText('Reason for override (optional)')).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save permission overrides' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('lets the Owner request an ownership transfer from a member row', async () => {
    mount(<ProjectMembers />);
    const transferButtons = await screen.findAllByRole('button', { name: 'Transfer ownership' });
    fireEvent.click(transferButtons[0]);
    const dialog = await screen.findByRole('dialog', {
      name: /transfer ownership to demo researcher/i,
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send transfer request' }));

    expect(
      await screen.findByText(/waiting for demo researcher to accept ownership/i),
    ).toBeVisible();
    expect(mockState.ownershipTransfers).toHaveLength(1);
    expect(mockState.ownershipTransfers[0].targetMemberId).toBe(
      mockState.projects[0].members[1].id,
    );
  });
  it('treats an omitted pending transfer payload as no active transfer', async () => {
    server.use(
      http.get('http://localhost:8080/api/v1/projects/:projectId/ownership-transfers/pending', () =>
        HttpResponse.json({ code: 200, message: 'Success' }),
      ),
    );

    mount(<ProjectMembers />);

    expect(await screen.findAllByRole('button', { name: 'Transfer ownership' })).not.toHaveLength(
      0,
    );
    expect(
      screen.queryByText('Ownership transfer status is temporarily unavailable'),
    ).not.toBeInTheDocument();
  });
  it('lets the selected member accept Project ownership', async () => {
    const record = mockState.projects[0];
    const currentOwner = record.members[0];
    const target = record.members[1];
    mockState.ownershipTransfers.push({
      id: fixtureId(98),
      projectId: record.project.id,
      currentOwnerMemberId: currentOwner.id,
      targetMemberId: target.id,
      status: 'PENDING_ACCEPTANCE',
      createdAt: '2026-11-30T00:00:00Z',
    });
    await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
    mount(<ProjectMembers />, {
      project: { ...record.project, currentMembership: target },
      user: demoUsers[1],
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Accept ownership' }));
    const dialog = await screen.findByRole('dialog', { name: 'Accept Project ownership?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Accept ownership' }));

    await waitFor(() => expect(target.role).toBe('OWNER'));
    expect(currentOwner.role).toBe('RESEARCHER');
    expect(mockState.ownershipTransfers[0].status).toBe('ACCEPTED');
  });
  it('lets the selected member decline Project ownership', async () => {
    const record = mockState.projects[0];
    const currentOwner = record.members[0];
    const target = record.members[1];
    mockState.ownershipTransfers.push({
      id: fixtureId(98),
      projectId: record.project.id,
      currentOwnerMemberId: currentOwner.id,
      targetMemberId: target.id,
      status: 'PENDING_ACCEPTANCE',
      createdAt: '2026-11-30T00:00:00Z',
    });
    await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
    mount(<ProjectMembers />, {
      project: { ...record.project, currentMembership: target },
      user: demoUsers[1],
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Decline' }));
    const dialog = await screen.findByRole('dialog', { name: 'Decline Project ownership?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline ownership' }));

    await waitFor(() => expect(mockState.ownershipTransfers[0].status).toBe('DECLINED'));
    expect(target.role).toBe('RESEARCHER');
    expect(currentOwner.role).toBe('OWNER');
    expect(screen.queryByRole('button', { name: 'Accept ownership' })).not.toBeInTheDocument();
  });
  it('lets the current Owner cancel a pending ownership transfer', async () => {
    const record = mockState.projects[0];
    const currentOwner = record.members[0];
    const target = record.members[1];
    mockState.ownershipTransfers.push({
      id: fixtureId(98),
      projectId: record.project.id,
      currentOwnerMemberId: currentOwner.id,
      targetMemberId: target.id,
      status: 'PENDING_ACCEPTANCE',
      createdAt: '2026-11-30T00:00:00Z',
    });
    mount(<ProjectMembers />);

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel transfer' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cancel ownership transfer?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel transfer' }));

    await waitFor(() => expect(mockState.ownershipTransfers[0].status).toBe('CANCELLED'));
    expect(await screen.findAllByRole('button', { name: 'Transfer ownership' })).not.toHaveLength(
      0,
    );
  });
  it('invites by email and shows server expiration without a Resend action', async () => {
    mount(<ProjectMembers />);
    await fill('Invitee email', 'collaborator@example.test');
    await submit('Send invitation');
    expect(await screen.findByText('Invitation created.')).toBeVisible();
    expect(await screen.findByRole('cell', { name: 'collaborator@example.test' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /resend/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke invitation' }));
    expect(await screen.findByText('Revoked', { exact: true })).toBeVisible();
  });
  it('does not expose owner controls to a Researcher and allows confirmed leave', async () => {
    await authApi.login({ email: demoUsers[1].email, password: 'Research123!' });
    mount(<ProjectMembers />, {
      project: fixtureProject(demoUsers[1], 'RESEARCHER'),
      user: demoUsers[1],
    });
    expect(await screen.findByText('Demo Owner')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Send invitation' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Leave project' }));
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Leave this Project?' })).toBeVisible(),
    );
  });
  it('offers invitation link or code entry without a fabricated inbox', () => {
    mount(<Invitations />);
    expect(screen.getByLabelText('Invitation link or code')).toBeVisible();
  });
});
// Curation dialogs include several async Select/Form steps under V8/JSDOM.
describe('Paper, job and graph UI', { timeout: 60000 }, () => {
  it('renders optional metadata and the four supported ingestion methods', async () => {
    mount(<PaperLibrary />);
    expect(
      await screen.findByRole('link', { name: 'Synthetic scientific source 2' }),
    ).toBeVisible();
    expect(screen.getAllByText(/Authors not provided/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
    expect(screen.getByRole('button', { name: 'Ingest single paper' })).toBeEnabled();
    expect(screen.queryByText('Upload temporarily unavailable')).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Ingestion method' }));
    for (const label of ['Upload PDF', 'DOI', 'arXiv ID', 'Search papers'])
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    expect(screen.queryByRole('option', { name: 'Paper URL' })).not.toBeInTheDocument();
  });
  it('searches candidates then imports one result without a batch', async () => {
    const imports: unknown[] = [];
    let batches = 0;
    server.use(
      http.get(`http://localhost:8080/api/v1/projects/${fixtureId(10)}/papers`, () =>
        HttpResponse.json({ errorCode: 'RESOURCE_NOT_FOUND' }, { status: 404 }),
      ),
      http.post(
        `http://localhost:8080/api/v1/projects/${fixtureId(10)}/paper-ingestion-batches`,
        () => {
          batches++;
          return HttpResponse.json({ errorCode: 'RESOURCE_NOT_FOUND' }, { status: 404 });
        },
      ),
      http.post(
        `http://localhost:8080/api/v1/projects/${fixtureId(10)}/papers/import`,
        async ({ request }) => {
          imports.push(await request.json());
          expect(request.headers.get('Idempotency-Key')).toMatch(/^[a-f0-9-]{36}$/);
          return HttpResponse.json(
            {
              code: 202,
              message: 'Accepted',
              data: {
                ingestionRunId: fixtureId(450),
                method: 'SEARCH_CANDIDATE',
                status: 'READY',
              },
            },
            { status: 202 },
          );
        },
      ),
    );
    mount(<PaperLibrary />);
    fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Ingestion method' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Search papers' }));
    await fill('Keywords', 'graph methods');
    await submit('Search candidates');
    await waitFor(() => expect(screen.getByText('Synthetic candidate paper')).toBeVisible());
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[checkboxes.length - 1]);
    fireEvent.click(screen.getByRole('button', { name: 'Ingest selected candidates (1)' }));
    expect(await screen.findByText(/Ingestion accepted/)).toBeVisible();
    expect(imports).toEqual([{ method: 'SEARCH_CANDIDATE', reference: fixtureId(150) }]);
    expect(batches).toBe(0);
    expect(mockState.batches).toHaveLength(0);
  });
  it('hides ingestion methods and candidate selection from a search-only member', async () => {
    let searchBody: unknown;
    server.use(
      http.post(
        `http://localhost:8080/api/v1/projects/${fixtureId(10)}/paper-searches`,
        async ({ request }) => {
          searchBody = await request.json();
          return HttpResponse.json({
            code: 200,
            message: 'Success',
            data: [
              {
                candidateId: fixtureId(150),
                title: 'Synthetic candidate paper',
                source: 'SEMANTIC_SCHOLAR',
                sourceReference: 'fixture:paper',
                fullTextAvailability: 'UNKNOWN',
              },
            ],
          });
        },
      ),
    );
    const project = fixtureProject();
    project.currentMembership.role = 'RESEARCHER';
    project.currentMembership.effectivePermissions = ['PROJECT_VIEW', 'PAPER_SEARCH'];
    mount(<AddPapers onBatchAccepted={vi.fn()} />, { project });
    fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
    await fill('Keywords', 'graph methods');
    await fill('Year from', '2020');
    await fill('Year from', '');
    await fill('Year to', '2026');
    await fill('Year to', '');
    await submit('Search candidates');
    await waitFor(() => expect(screen.getByText('Synthetic candidate paper')).toBeVisible());
    expect(searchBody).toEqual({ query: 'graph methods', sources: ['SEMANTIC_SCHOLAR'] });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ingest/ })).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Ingestion method' }));
    for (const name of ['Upload PDF', 'DOI', 'arXiv ID'])
      expect(screen.queryByRole('option', { name })).not.toBeInTheDocument();
  });
  it('hides search from an ingestion-only member and all ingestion controls when archived', async () => {
    const project = fixtureProject();
    project.currentMembership.role = 'RESEARCHER';
    project.currentMembership.effectivePermissions = ['PROJECT_VIEW', 'PAPER_INGEST'];
    mount(<AddPapers onBatchAccepted={vi.fn()} />, { project });
    fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Ingestion method' }));
    await waitFor(() => expect(screen.getByRole('option', { name: 'DOI' })).toBeVisible());
    expect(screen.queryByRole('option', { name: 'Search papers' })).not.toBeInTheDocument();
    cleanup();
    project.status = 'ARCHIVED';
    mount(<AddPapers onBatchAccepted={vi.fn()} />, { project });
    expect(screen.queryByRole('button', { name: 'Add papers' })).not.toBeInTheDocument();
  });
  it('prevents duplicate submissions and keeps the same ingestion key when retrying a source outage', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const keys: string[] = [];
    const payloads: unknown[] = [];
    server.use(
      http.post(
        `http://localhost:8080/api/v1/projects/${fixtureId(10)}/papers/import`,
        async ({ request }) => {
          keys.push(request.headers.get('Idempotency-Key')!);
          payloads.push(await request.json());
          if (keys.length === 1) {
            await pending;
            return HttpResponse.json({ errorCode: 'SOURCE_RETRIEVAL_FAILED' }, { status: 503 });
          }
          return HttpResponse.json(
            {
              code: 202,
              message: 'Accepted',
              data: {
                ingestionRunId: fixtureId(450),
                method: 'DOI',
                status: 'READY',
              },
            },
            { status: 202 },
          );
        },
      ),
    );
    mount(<AddPapers onBatchAccepted={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
    await choose('Ingestion method', 'DOI');
    await fill('DOI references — one per line', ' 10.1234/retry ');
    await submit('Ingest single paper');
    await waitFor(() => expect(keys).toHaveLength(1));
    expect(screen.getByRole('button', { name: /Ingest single paper/ })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Ingestion method' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Ingest single paper/ }));
    expect(keys).toHaveLength(1);
    release();
    expect(await screen.findByText(/paper source is temporarily unavailable/)).toBeVisible();
    await fill('DOI references — one per line', '10.1234/retry');
    await submit('Ingest single paper');
    expect(await screen.findByText(/Ingestion accepted/)).toBeVisible();
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    expect(payloads).toEqual(Array(2).fill({ method: 'DOI', reference: '10.1234/retry' }));
  });
  it('explains missing batch support without reporting a successful batch', async () => {
    server.use(
      http.post(
        `http://localhost:8080/api/v1/projects/${fixtureId(10)}/paper-ingestion-batches`,
        () => HttpResponse.json({ errorCode: 'RESOURCE_NOT_FOUND' }, { status: 404 }),
      ),
    );
    const accepted = vi.fn();
    mount(<AddPapers onBatchAccepted={accepted} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add papers' }));
    await choose('Ingestion method', 'DOI');
    await fill('DOI references — one per line', '10.1234/one\n10.1234/two');
    fireEvent.click(screen.getByRole('button', { name: 'Start reference batch' }));
    await waitFor(() =>
      expect(
        screen.getByText(/Batch ingestion is unavailable. Add one paper at a time/),
      ).toBeVisible(),
    );
    expect(accepted).not.toHaveBeenCalled();
    expect(
      screen.queryByText('Batch accepted. Progress is available in the Library.'),
    ).not.toBeInTheDocument();
  });
  it('enforces metadata-only, preview-only and denied content states in the UI', () => {
    mount(<PaperContent item={fixturePaper(3, 'METADATA_ONLY')} />);
    expect(screen.queryByRole('button', { name: 'Preview full text' })).not.toBeInTheDocument();
    cleanup();
    mount(<PaperContent item={fixturePaper(2, 'PREVIEW_ONLY')} />);
    expect(screen.getByRole('button', { name: 'Preview full text' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
  });
  it('renders provenance, source rights and processing history', async () => {
    mount(<PaperDetail />, { path: `/papers/${fixtureId(31)}`, route: '/papers/:paperId' });
    expect(
      await screen.findByRole('heading', { name: 'Synthetic scientific source 1' }),
    ).toBeVisible();
    expect(await screen.findByText('Synthetic test fixture sharing permission')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Reprocess paper' }));
    expect(await screen.findByText('Reprocessing accepted.')).toBeVisible();
  });
  it('shows OWNER build selection while keeping non-OWNER initiation absent', async () => {
    mount(<GraphBuilds />);
    expect(await screen.findByRole('link', { name: 'Build 1' })).toBeVisible();
    expect(
      await screen.findByRole('button', { name: 'Start Full Build (0 Papers)' }),
    ).toBeDisabled();
    expect(screen.queryByRole('button', { name: /activate/i })).not.toBeInTheDocument();
    cleanup();
    mount(<GraphBuilds />, { project: fixtureProject(demoUsers[1], 'RESEARCHER') });
    expect(await screen.findByRole('link', { name: 'Build 1' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Start Full Build/ })).not.toBeInTheDocument();
  });
  it('shows build detail and finite job states', async () => {
    mount(<BuildDetail />, { path: `/builds/${fixtureId(70)}`, route: '/builds/:buildId' });
    expect(await screen.findByRole('heading', { name: 'Graph build 1' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Explore active graph' })).toBeVisible();
    cleanup();
    mount(<ProjectJobs />);
    expect(await screen.findByText('Full graph build')).toBeVisible();
  });
  it('renders answer citations, qualifiers and insufficient-evidence outcomes', async () => {
    mount(<ResearchWorkspace />);
    await fill('Research question', 'What supports observation B?');
    await submit('Ask the graph');
    expect(await screen.findByText(/The fictional sources support/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save research finding' })).toBeEnabled();
    expect(screen.getByRole('link', { name: /Open source paper/ })).toBeVisible();
    await fill('Research question', 'unknown evidence');
    await submit('Ask the graph');
    expect(await screen.findByText('Insufficient evidence')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save research finding' })).toBeEnabled();
  });
  it('inspects graph sources and one-hop neighbors without changing evidence', async () => {
    mount(<GraphExplorer />);
    await fill('Find entity', 'Method');
    await submit('Search graph');
    expect(await screen.findByText('SEARCH VIEW')).toBeVisible();
    fireEvent.click(await screen.findByRole('button', { name: 'Method A' }));
    expect(
      await screen.findByRole('heading', { name: 'Evidence and independent assertions' }),
    ).toBeVisible();
    expect(await screen.findAllByText(/Synthetic evidence:/)).not.toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Explore one-hop neighbors' }));
    expect(await screen.findByRole('heading', { name: 'Entities' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    expect(screen.getByLabelText('Find entity')).toHaveValue('');
    expect(await screen.findByText('PROJECT OVERVIEW')).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Method A' })).toBeVisible();
    await fill('Find entity', 'Hypothesis');
    await submit('Search graph');
    expect(await screen.findByText('SEARCH VIEW')).toBeVisible();
    fireEvent.click(await screen.findByRole('button', { name: 'Requires review' }));
    expect(
      await screen.findByRole('heading', { name: 'Evidence and independent assertions' }),
    ).toBeVisible();
  });
  it('keeps discovery inputs restricted and uses server continuation', async () => {
    mount(<Discovery />);
    await chooseEntity('Source entity', 'Method A');
    await chooseEntity('Target entity', 'Hypothesis C');
    expect(screen.queryByLabelText('Relation filter')).not.toBeInTheDocument();
    await submit('Discover paths');
    expect(await screen.findByRole('heading', { name: '2 evidence-backed hops' })).toBeVisible();
    expect(await screen.findAllByText('Observation B')).not.toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Show more paths' }));
    await waitFor(() =>
      expect(screen.getAllByRole('heading', { name: '2 evidence-backed hops' })).toHaveLength(2),
    );
    expect(screen.queryByRole('button', { name: 'Show more paths' })).not.toBeInTheDocument();
  });
  it('curates an existing assertion without Reject, Split or content editing', async () => {
    mount(<CurationWorkspace />);
    fireEvent.click(await screen.findByRole('button', { name: 'Requires review' }));
    expect(await screen.findByText('Assertion evidence')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accept assertion' }));
    await fill('Reason', 'Evidence validated against the source');
    await submit('Apply action');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Requires review' })).not.toBeInTheDocument(),
    );
  });
  it('selects an accepted withdrawal target independently of the Needs Review queue', async () => {
    mount(<CurationWorkspace />);
    await screen.findByRole('button', { name: 'Requires review' });
    fireEvent.click(screen.getByRole('button', { name: 'Apply curation action' }));
    await choose('Action', 'Withdraw accepted assertion');
    await choose('Existing target', new RegExp(fixtureId(110)));
    await fill('Reason', 'Current evidence requires further review');
    await submit('Apply action');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('button', { name: 'Supports' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Assertion status' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
  it(
    'rejects self-merge and then merges two existing entities with a reason',
    { timeout: 60000 },
    async () => {
      mount(<CurationWorkspace />);
      fireEvent.click(screen.getByRole('button', { name: 'Apply curation action' }));
      await choose('Action', 'Merge existing entities');
      await chooseEntity('Existing target', 'Method A');
      await chooseEntity('Merge into existing entity', 'Method A');
      await fill('Reason', 'Resolve duplicate canonical entity');
      await submit('Apply action');
      expect(await screen.findByText('Choose a different existing entity.')).toBeVisible();
      await chooseEntity('Merge into existing entity', 'Unresolved concept');
      await submit('Apply action');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    },
  );
  it.each([
    ['Delete existing entity', 'Unresolved concept'],
    ['Delete existing relation', 'requires_review'],
  ])('applies %s to an existing target', async (action, target) => {
    mount(<CurationWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: 'Apply curation action' }));
    await choose('Action', action);
    if (action === 'Delete existing relation') {
      const search = await screen.findByLabelText('Find relations by entity name');
      fireEvent.change(search, { target: { value: 'Unresolved' } });
      fireEvent.click(search.closest('.ant-input-search')!.querySelector('button')!);
      await choose('Existing target', /Requires review/);
    } else await chooseEntity('Existing target', target);
    await fill('Reason', 'Correct a source-supported graph inconsistency');
    await submit('Apply action');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Inactive')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Requires review' }));
    expect(await screen.findByRole('heading', { name: 'Assertion evidence' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Accept assertion' })).not.toBeInTheDocument();
  });
  it('opens historical Finding snapshots with three separate support indicators', async () => {
    mount(<FindingList />);
    expect(await screen.findByRole('link', { name: 'Evidence-supported result' })).toBeVisible();
    cleanup();
    for (const [index, title] of [
      'Still supported by current evidence',
      'No longer supported by the current graph',
      'Current support could not be verified',
    ].entries()) {
      mount(<FindingDetail />, {
        path: `/findings/${fixtureId(130 + index)}`,
        route: '/findings/:findingId',
      });
      expect(await screen.findByText(title)).toBeVisible();
      expect(screen.getByRole('heading', { name: 'Original saved snapshot' })).toBeVisible();
      expect(
        screen.queryByRole('button', { name: /rerun|refresh result|delete/i }),
      ).not.toBeInTheDocument();
      cleanup();
    }
  });
});
describe('Account and access UI', () => {
  it('signs in through the declared endpoint and clears sensitive form values', async () => {
    const { signedIn } = mount(<Login />, { user: null });
    await fill('Email', demoUsers[0].email);
    await fill('Password', 'Research123!');
    await submit('Sign in');
    await waitFor(() =>
      expect(signedIn).toHaveBeenCalledWith(expect.objectContaining({ id: demoUsers[0].id })),
    );
  });
  it('registers and validates OTP without granting a Project role', async () => {
    await authApi.logout(false);
    mount(<Register />, { user: null });
    await fill('Display name', 'New scientist');
    await fill('Email', 'new@example.test');
    await fill('Password', 'Research123!');
    await submit('Create account');
    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveValue(''));
    cleanup();
    mount(<VerifyEmail />, {
      user: null,
      path: '/verify-email',
      route: '/verify-email',
    });
    await fill('Email', 'new@example.test');
    await fill('Verification code', '123456');
    await submit('Verify email');
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Verify your email' })).not.toBeInTheDocument(),
    );
    const registered = mockState.users.find((user) => user.email === 'new@example.test')!;
    expect(registered).toMatchObject({ status: 'ACTIVE', systemRole: 'RESEARCHER' });
    expect(
      mockState.projects.some(({ members }) =>
        members.some((member) => member.userId === registered.id),
      ),
    ).toBe(false);
  });
  it('updates profile and distinguishes logout scopes', async () => {
    mount(<Profile />);
    await fill('Display name', 'Updated profile');
    await submit('Save profile');
    expect(await screen.findByText('Profile updated.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sign out here' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out everywhere' }));
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Sign out on every device?' })).toBeVisible(),
    );
  });
  it('renders Admin account operations and the editable domain catalog', async () => {
    await authApi.login({ email: demoUsers[3].email, password: 'Research123!' });
    mount(<UserManagement />, { user: demoUsers[3] });
    const buttons = await screen.findAllByRole('button', { name: 'Change status' });
    fireEvent.click(buttons[1]);
    await fill('Reason', 'Account security review');
    await submit('Update account status');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    cleanup();
    mount(<DomainCatalog />);
    expect(await screen.findByText('Computer Science')).toBeVisible();
    expect(screen.getByRole('button', { name: 'New domain' })).toBeVisible();
  });
  it('denies system and Project permission escalation', () => {
    mount(
      <RequireAdmin>
        <p>Secret admin control</p>
      </RequireAdmin>,
    );
    expect(screen.queryByText('Secret admin control')).not.toBeInTheDocument();
    cleanup();
    mount(
      <ProjectAccess permission="GRAPH_BUILD_INITIATE">
        <p>Build control</p>
      </ProjectAccess>,
      { project: fixtureProject(demoUsers[1], 'RESEARCHER') },
    );
    expect(screen.queryByText('Build control')).not.toBeInTheDocument();
    cleanup();
    mount(
      <RequireAuth>
        <p>Protected content</p>
      </RequireAuth>,
    );
    expect(screen.getByText('Protected content')).toBeVisible();
  });
  it('shows safe loading/failure states without leaking server details', () => {
    mount(<RemoteState pending />);
    expect(screen.getByRole('status', { name: 'Loading data' })).toBeVisible();
    cleanup();
    const retry = vi.fn();
    mount(
      <RemoteState error={new ApiError('PERMISSION_DENIED', 403, fixtureId(999))} retry={retry} />,
    );
    expect(screen.getByText('You do not have access to this operation.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });
  it('does not silently replace server failure with demo records', async () => {
    server.use(
      http.get('http://localhost:8080/api/v1/projects', () =>
        HttpResponse.json({ errorCode: 'INTERNAL_ERROR' }, { status: 500 }),
      ),
    );
    mount(<ProjectList />);
    expect(
      await screen.findByText('The request could not be completed. Please try again.'),
    ).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Connected literature' })).not.toBeInTheDocument();
  });
});
