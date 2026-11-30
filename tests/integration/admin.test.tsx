import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { server } from '@/mocks/server';
import { mockState, resetMockState } from '@/mocks/state';
import { demoUsers, domain, fixtureId, fixtureTime } from '@/mocks/fixtures';
import { session } from '@/shared/api/client';
import { authApi } from '@/features/auth/api';
import { adminApi } from '@/features/admin/api';
import { AuditLog, DomainCatalog, DomainOntology, UserManagement } from '@/features/admin';
import type { DomainOntologyData } from '@/features/admin';

const origin = 'http://localhost:8080';
const catalog = `${origin}/api/v1/admin/research-domains`;
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[3].email, password: 'Research123!' });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  session.set(null);
});
afterAll(() => server.close());
function mount(node: ReactNode, path = '/', route = '*') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path={route} element={node} />
            </Routes>
          </MemoryRouter>
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return client;
}
function fill(label: string, value: string) {
  const dialog = screen.queryByRole('dialog');
  fireEvent.change((dialog ? within(dialog) : screen).getByLabelText(label, { exact: true }), {
    target: { value },
  });
}
function submit(name: string) {
  const root = screen.queryByRole('dialog');
  fireEvent.submit((root ? within(root) : screen).getByRole('button', { name }).closest('form')!);
}
async function confirm() {
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
}
async function choose(label: string, option: string) {
  const input = screen.getByRole('combobox', { name: label });
  fireEvent.mouseDown(input);
  fireEvent.click(await screen.findByRole('option', { name: option }));
}
function seedRelease(status: DomainOntologyData['releaseStatus'] = 'DRAFT') {
  const release: DomainOntologyData = {
    domainId: domain.id,
    releaseVersion: '1.0',
    releaseStatus: status,
    entityTypes: [
      {
        id: fixtureId(60),
        code: 'METHOD',
        name: 'Method',
        status: 'ACTIVE',
        description: 'Research method',
      },
    ],
    relationTypes: [{ id: fixtureId(61), code: 'USES', name: 'Uses', status: 'ACTIVE' }],
  };
  mockState.ontologies.set(domain.id, [release]);
  return release;
}
function ontologyPage() {
  mount(
    <DomainOntology />,
    `/admin/domains/${domain.id}/ontology`,
    '/admin/domains/:domainId/ontology',
  );
}
describe('Admin Domain catalog', () => {
  it('preserves the server display order when editing metadata', async () => {
    mockState.domains[0].displayOrder = 42;
    mount(<DomainCatalog />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Computer Science' }));
    expect(screen.getByLabelText('Display order')).toHaveValue('42');
  });
  it('creates a draft, filters it, and explicitly edits metadata and display order', async () => {
    mount(<DomainCatalog />);
    expect(await screen.findByText('Computer Science')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'New domain' }));
    fill('Domain name', 'Life Sciences');
    expect(screen.queryByLabelText('Domain code')).not.toBeInTheDocument();
    submit('Create domain');
    expect(await screen.findByText('Life Sciences')).toBeVisible();
    expect(mockState.domains.find((item) => item.code === 'life-sciences')?.status).toBe('DRAFT');
    await choose('Domain status filter', 'Draft');
    expect(screen.queryByText('Computer Science')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Life Sciences' }));
    expect(screen.getByRole('spinbutton', { name: 'Display order' })).toHaveValue('0');
    fill('Display order', '');
    submit('Save domain');
    await waitFor(() =>
      expect(screen.getByText('Enter the intended display order.')).toBeVisible(),
    );
    expect(mockState.auditEvents.some((event) => event.action === 'DOMAIN_UPDATED')).toBe(false);
    fill('Display order', '4');
    fill('Domain name', 'Life Science');
    submit('Save domain');
    expect(await screen.findByText('Life Science')).toBeVisible();
    expect(mockState.domains.find((item) => item.name === 'Life Science')?.code).toBe(
      'life-sciences',
    );
    expect(mockState.auditEvents.some((event) => event.action === 'DOMAIN_UPDATED')).toBe(true);
    fill('Search domains', 'unmatched');
    expect(await screen.findByText('No domains match these filters.')).toBeVisible();
  }, 90000);
  it('generates distinct codes for domains with the same name', async () => {
    mount(<DomainCatalog />);
    await screen.findByText('Computer Science');
    for (const code of ['a', 'a-2']) {
      fireEvent.click(screen.getByRole('button', { name: 'New domain' }));
      fill('Domain name', 'A');
      submit('Create domain');
      await waitFor(() => expect(mockState.domains.some((item) => item.code === code)).toBe(true));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await screen.findByText(code);
    }
    expect(mockState.domains.filter((item) => item.name === 'A')).toHaveLength(2);
  });
  it.each([
    { status: 'DRAFT', action: 'Activate', nextAction: 'Deactivate', nextStatus: 'ACTIVE' },
    { status: 'ACTIVE', action: 'Deactivate', nextAction: 'Reactivate', nextStatus: 'INACTIVE' },
    { status: 'INACTIVE', action: 'Reactivate', nextAction: 'Deactivate', nextStatus: 'ACTIVE' },
  ] as const)(
    '$action a $status domain without offering deletion',
    async ({ status, action, nextAction, nextStatus }) => {
      mockState.domains[0].status = status;
      mount(<DomainCatalog />);
      fireEvent.click(await screen.findByRole('button', { name: action }));
      await confirm();
      expect(await screen.findByRole('button', { name: nextAction })).toBeVisible();
      expect(mockState.domains[0].status).toBe(nextStatus);
      expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    },
  );
  it('retains create input and the idempotency key after an uncertain failure', async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post(catalog, ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return keys.length === 1
          ? HttpResponse.json(
              { message: 'Try the command again.', errorCode: 'SERVICE_UNAVAILABLE' },
              { status: 503 },
            )
          : HttpResponse.json({
              code: 200,
              message: 'Success',
              data: { ...domain, code: 'BIO', name: 'Biology' },
            });
      }),
    );
    mount(<DomainCatalog />);
    fireEvent.click(await screen.findByRole('button', { name: 'New domain' }));
    fill('Domain name', 'Biology');
    submit('Create domain');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The request could not be completed. Please try again.',
    );
    expect(screen.getByLabelText('Domain name')).toHaveValue('Biology');
    submit('Create domain');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });
  it('shows an empty catalog and recovers from a read failure', async () => {
    mockState.domains = [];
    server.use(
      http.get(
        catalog,
        () =>
          HttpResponse.json({ errorCode: 'READ_FAILED', message: 'Read failed.' }, { status: 500 }),
        { once: true },
      ),
    );
    mount(<DomainCatalog />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The request could not be completed. Please try again.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Create a domain to start organizing research.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'New domain' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('New administration lists', () => {
  it('lists deleted users and restores a selected account as suspended', async () => {
    await adminApi.remove(demoUsers[1].id);
    mount(<UserManagement />);
    fireEvent.click(screen.getByRole('tab', { name: 'Deleted accounts' }));
    const cell = await screen.findByText(demoUsers[1].email);
    const row = cell.closest('tr')!;
    expect(within(row).queryByRole('button', { name: 'Change status' })).not.toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'Soft delete' })).not.toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'Restore account' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Account ID')).toHaveValue(demoUsers[1].id);
    fireEvent.submit(
      within(dialog).getByRole('button', { name: 'Restore as suspended' }).closest('form')!,
    );
    await waitFor(() => expect(mockState.deletedUsers.has(demoUsers[1].id)).toBe(false));
    fireEvent.click(screen.getByRole('tab', { name: 'Current accounts' }));
    const restored = await screen.findByText(demoUsers[1].email);
    expect(restored.closest('tr')).toHaveTextContent('Suspended');
  });
  it('selects historical versions from the API without making published definitions editable', async () => {
    const published = seedRelease('PUBLISHED');
    mockState.ontologies
      .get(domain.id)!
      .push({ ...published, releaseVersion: '2.0', releaseStatus: 'DRAFT' });
    ontologyPage();
    fireEvent.click(await screen.findByRole('button', { name: '1.0' }));
    expect(await screen.findByText('Release 1.0')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Edit draft' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '2.0' }));
    expect(await screen.findByRole('button', { name: 'Edit draft' })).toBeVisible();
  });
});
describe('Admin ontology lifecycle', () => {
  it('keeps only the newly published release active', async () => {
    const previous = seedRelease('PUBLISHED');
    const draft = {
      ...previous,
      releaseVersion: '2.0',
      releaseStatus: 'DRAFT' as const,
      entityTypes: [{ ...previous.entityTypes[0], id: fixtureId(62) }],
    };
    mockState.ontologies.set(domain.id, [previous, draft]);
    ontologyPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Publish release' }));
    await confirm();
    await waitFor(() => expect(draft.releaseStatus).toBe('PUBLISHED'));
    expect(previous.releaseStatus).toBe('INACTIVE');
  });
  it('previews CSV and appends imported types without removing existing types', async () => {
    seedRelease();
    ontologyPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Import CSV' }));
    const dialog = screen.getByRole('dialog');
    const csv =
      'type,name,description\nENTITY,Method,Another method\nRELATION,Measures,Measurement';
    const file = new File([csv], 'types.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'text', { value: async () => csv });
    fireEvent.change(within(dialog).getByLabelText('Choose CSV file'), {
      target: { files: [file] },
    });
    await waitFor(() =>
      expect(
        within(dialog).getByText('types.csv: 1 entity types and 1 relation types'),
      ).toBeVisible(),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import 2 types' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const release = mockState.ontologies.get(domain.id)![0];
    expect(release.entityTypes.map((item) => item.code)).toEqual(['METHOD', 'METHOD_2']);
    expect(release.relationTypes.map((item) => item.code)).toEqual(['USES', 'MEASURES']);
  });
  it('creates a versioned draft with entity/relation fields and can cancel changes', async () => {
    ontologyPage();
    expect(
      await screen.findByText('No ontology release is available for this domain.'),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'New draft' }));
    fill('Release version', '2.0');
    fireEvent.click(screen.getByRole('button', { name: 'Add entity type' }));
    fill('Entity 1 name', 'Method');
    fill('Entity 1 description', 'Research method');
    fireEvent.click(screen.getByRole('button', { name: 'Add entity type' }));
    fill('Entity 2 name', 'Method');
    fireEvent.click(screen.getByRole('button', { name: 'Add relation type' }));
    fill('Relation 1 name', 'Uses');
    fireEvent.click(screen.getByRole('button', { name: 'Remove relation type 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add relation type' }));
    fill('Relation 1 name', 'Uses');
    submit('Create draft');
    expect(await screen.findByRole('button', { name: 'Edit draft' })).toBeVisible();
    expect(await screen.findByText('Research method')).toBeVisible();
    expect(mockState.ontologies.get(domain.id)?.[0].releaseVersion).toBe('2.0');
    expect(mockState.ontologies.get(domain.id)?.[0].entityTypes.map((item) => item.code)).toEqual([
      'METHOD',
      'METHOD_2',
    ]);
    expect(mockState.ontologies.get(domain.id)?.[0].relationTypes[0].code).toBe('USES');
    fireEvent.click(screen.getByRole('button', { name: 'Edit draft' }));
    expect(within(screen.getByRole('dialog')).getByLabelText('Release version')).toBeDisabled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }, 90000);
  it('edits a draft, publishes immutable definitions, and deactivates/reactivates the release', async () => {
    seedRelease();
    ontologyPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit draft' }));
    fill('Entity 1 name', 'Research method');
    submit('Save draft');
    await waitFor(() =>
      expect(screen.getAllByText('Research method', { selector: 'td' })[0]).toBeVisible(),
    );
    expect(mockState.ontologies.get(domain.id)?.[0].entityTypes[0].code).toBe('METHOD');
    fireEvent.click(screen.getByRole('button', { name: 'Publish release' }));
    await confirm();
    fireEvent.click(await screen.findByRole('button', { name: 'Deactivate release' }));
    await confirm();
    fireEvent.click(await screen.findByRole('button', { name: 'Reactivate release' }));
    await confirm();
    expect(await screen.findByRole('button', { name: 'Deactivate release' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Edit draft' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete draft' })).not.toBeInTheDocument();
    expect(screen.getByText(/Published type definitions are read-only/)).toBeVisible();
  }, 90000);
  it('selects a release from the list and deletes only an unpublished draft', async () => {
    seedRelease();
    ontologyPage();
    const initialRelease = (await screen.findByText('Release 1.0')).closest<HTMLElement>(
      '.ant-card',
    )!;
    expect(within(initialRelease).getByRole('button', { name: 'Edit draft' })).toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'Release version' })).not.toBeInTheDocument();
    const releaseRow = screen.getByRole('button', { name: 'View release 1.0' });
    expect(releaseRow).toHaveAttribute('aria-current', 'true');
    fireEvent.click(releaseRow);
    const selectedRelease = (await screen.findByText('Release 1.0')).closest<HTMLElement>(
      '.ant-card',
    )!;
    fireEvent.click(within(selectedRelease).getByRole('button', { name: 'Delete draft' }));
    await confirm();
    expect(
      await screen.findByText('No ontology release is available for this domain.'),
    ).toBeVisible();
  });
  it('keeps the edit dialog and values when a concurrent publication rejects saving', async () => {
    const release = seedRelease();
    ontologyPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit draft' }));
    release.releaseStatus = 'PUBLISHED';
    fill('Entity 1 name', 'Attempted edit');
    submit('Save draft');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This operation conflicts with the current state. Refresh and try again.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('INVALID_STATE_TRANSITION');
    expect(screen.getByLabelText('Entity 1 name')).toHaveValue('Attempted edit');
    await waitFor(() => expect(screen.getByRole('dialog')).toBeVisible());
  });
  it('handles read failure with retry and accepts an empty draft without inventing type requirements', async () => {
    server.use(
      http.get(
        `${catalog}/${domain.id}/ontology/releases`,
        () => HttpResponse.json({ errorCode: 'READ_FAILED' }, { status: 500 }),
        { once: true },
      ),
    );
    ontologyPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The request could not be completed. Please try again.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('No ontology release is available for this domain.');
    fireEvent.click(screen.getByRole('button', { name: 'New draft' }));
    fill('Release version', 'empty');
    submit('Create draft');
    expect(await screen.findByRole('button', { name: 'Edit draft' })).toBeVisible();
  });
});
describe('Admin audit and restoration', () => {
  it('restores a deleted account from its audit event as suspended and filters audit results', async () => {
    await adminApi.remove(demoUsers[1].id);
    mount(<AuditLog />);
    expect(await screen.findByText('User soft deleted')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Restore account' }));
    expect(screen.getByLabelText('Account ID')).toHaveValue(demoUsers[1].id);
    expect(screen.getByLabelText('Account ID')).toHaveAttribute('readonly');
    submit('Restore as suspended');
    await waitFor(() => expect(screen.getByText('Demo Researcher was restored.')).toBeVisible());
    expect(mockState.users.find((user) => user.id === demoUsers[1].id)?.status).toBe('SUSPENDED');
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fill('Action', 'USER_RESTORED');
    fill('Target type', 'USER');
    fill('Target ID', demoUsers[1].id);
    submit('Apply filters');
    expect(await screen.findByText('User restored')).toBeVisible();
    await waitFor(() => expect(screen.queryByText('User soft deleted')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Refresh audit log' })).not.toHaveClass(
        'ant-btn-loading',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refresh audit log' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('User soft deleted')).toBeVisible();
  }, 90000);
  it('supports manual restoration, validates UUID, and shows state conflicts without closing the dialog', async () => {
    mount(<UserManagement />);
    fireEvent.click(screen.getByRole('button', { name: 'Restore account' }));
    fill('Account ID', 'bad');
    submit('Restore as suspended');
    await waitFor(() => expect(screen.getByText('Enter a valid account UUID.')).toBeVisible());
    fill('Account ID', demoUsers[1].id);
    submit('Restore as suspended');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This operation conflicts with the current state. Refresh and try again.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('INVALID_STATE_TRANSITION');
    expect(screen.getByLabelText('Account ID')).toHaveValue(demoUsers[1].id);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('does not send an invalid URL target and can clear the filter', async () => {
    mount(<AuditLog />, '/admin/audit?targetId=invalid');
    expect(screen.getByRole('alert')).toHaveTextContent('target ID in this URL is invalid');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('No audit events match these filters.')).toBeVisible();
  });
  it('paginates the flat audit response and displays missing actor/target/reason safely', async () => {
    mockState.auditEvents = Array.from({ length: 21 }, (_, index) => ({
      id: fixtureId(200 + index),
      action: index === 20 ? 'LAST_EVENT' : 'DOMAIN_UPDATED',
      createdAt: fixtureTime,
    }));
    mount(<AuditLog />);
    await screen.findAllByText('Domain updated');
    expect(screen.getAllByText('System / not recorded').length).toBe(20);
    fireEvent.click(screen.getByTitle('2'));
    expect(await screen.findByText('Last event')).toBeVisible();
    expect(screen.queryByText('Domain updated')).not.toBeInTheDocument();
  });
});
