import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { ProjectContext, type Project } from '@/entities/project';
import { authApi } from '@/features/auth/api';
import { findingApi, findingKeys } from '@/features/findings/api';
import { SaveFindingButton } from '@/features/findings';
import type { SaveFindingInput } from '@/features/findings/types';
import { graphApi } from '@/features/graph/api';
import { ResearchState } from '@/features/graph/components/ResearchState';
import { BuildDetail } from '@/features/job/components/Builds';
import { jobKeys } from '@/features/job/api';
import { buildFixture, demoUsers, fixtureId, fixtureProject } from '@/mocks/fixtures';
import { server } from '@/mocks/server';
import { mockState, resetMockState } from '@/mocks/state';
import { ApiError, session } from '@/shared/api/client';

const projectId = fixtureId(10);
const findingsUrl = `http://localhost:8080/api/v1/projects/${projectId}/findings`;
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
  content: ReactNode,
  project = fixtureProject(),
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  }),
) {
  const tree = (node: ReactNode, current: Project) => (
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <ProjectContext.Provider value={current}>
            <MemoryRouter initialEntries={[`/builds/${buildFixture.id}`]}>
              <Routes>
                <Route path="/builds/:buildId" element={node} />
              </Routes>
            </MemoryRouter>
          </ProjectContext.Provider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>
  );
  const view = render(tree(content, project));
  return {
    client,
    change: (node: ReactNode, current = project) => view.rerender(tree(node, current)),
  };
}

function saveResult(resultReferenceId: string) {
  return <SaveFindingButton resultType="SCIENTIFIC_QA" resultReferenceId={resultReferenceId} />;
}
function submitSave() {
  fireEvent.submit(
    within(screen.getByRole('dialog'))
      .getByRole('button', { name: 'Save finding' })
      .closest('form')!,
  );
}

describe('server-backed research findings', () => {
  it('saves the server result reference, trims the title, refreshes the list and opens the saved record', async () => {
    const result = await graphApi.qa(
      projectId,
      'What supports observation B?',
      crypto.randomUUID(),
    );
    const requests: { input: unknown; key: string | null }[] = [];
    server.use(
      http.post(findingsUrl, async ({ request }) => {
        requests.push({
          input: await request.clone().json(),
          key: request.headers.get('Idempotency-Key'),
        });
      }),
    );
    const { client } = mount(saveResult(result.resultId));
    client.setQueryData(findingKeys.list(projectId), { items: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Save research finding' }));
    fireEvent.change(screen.getByLabelText('Finding title (optional)'), {
      target: { value: '  My evidence  ' },
    });
    submitSave();
    const link = await screen.findByRole('link', { name: 'Open saved finding' });
    expect(requests).toEqual([
      {
        input: {
          resultType: 'SCIENTIFIC_QA',
          resultReferenceId: result.resultId,
          title: 'My evidence',
        },
        key: expect.any(String),
      },
    ]);
    const saved = mockState.findings.find((item) => item.snapshot.resultId === result.resultId)!;
    expect(saved.snapshot).toEqual(result);
    expect(link).toHaveAttribute('href', `/projects/${projectId}/findings/${saved.findingId}`);
    expect(client.getQueryState(findingKeys.list(projectId))?.isInvalidated).toBe(true);
    expect(client.getQueryData(findingKeys.detail(projectId, saved.findingId))).toEqual(saved);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('retries an uncertain save with the same key and deduplicates a pending submission', async () => {
    const result = await graphApi.qa(
      projectId,
      'What supports observation B?',
      crypto.randomUUID(),
    );
    const attempts: { key: string | null; input: unknown }[] = [];
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(findingsUrl, async ({ request }) => {
        attempts.push({
          key: request.headers.get('Idempotency-Key'),
          input: await request.clone().json(),
        });
        if (attempts.length === 1)
          return HttpResponse.json({ errorCode: 'AI_SERVICE_UNAVAILABLE' }, { status: 503 });
        await pending;
      }),
    );
    mount(saveResult(result.resultId));
    fireEvent.click(screen.getByRole('button', { name: 'Save research finding' }));
    submitSave();
    await screen.findByText('The request could not be completed. Please try again.');
    submitSave();
    submitSave();
    await waitFor(() => expect(attempts).toHaveLength(2));
    expect(attempts[1]).toEqual(attempts[0]);
    expect(attempts[0].input).toEqual({
      resultType: 'SCIENTIFIC_QA',
      resultReferenceId: result.resultId,
    });
    expect(screen.getByLabelText('Finding title (optional)')).toBeDisabled();
    expect(
      within(screen.getByRole('dialog')).queryByRole('button', { name: 'Close' }),
    ).not.toBeInTheDocument();
    release();
    expect(await screen.findByText(/Finding saved/)).toBeVisible();
    expect(
      mockState.findings.filter((item) => item.snapshot.resultId === result.resultId),
    ).toHaveLength(1);
  });

  it('explains an expired result and starts fresh when the research result changes', async () => {
    const { change } = mount(saveResult(fixtureId(9999)));
    fireEvent.click(screen.getByRole('button', { name: 'Save research finding' }));
    submitSave();
    await waitFor(() =>
      expect(screen.getByText('This research result is no longer available to save')).toBeVisible(),
    );
    expect(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Save finding' }),
    ).toBeDisabled();
    const next = await graphApi.qa(projectId, 'What supports observation B?', crypto.randomUUID());
    change(saveResult(next.resultId));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save research finding' }));
    expect(screen.getByLabelText('Finding title (optional)')).toHaveValue('');
    submitSave();
    expect(await screen.findByRole('link', { name: 'Open saved finding' })).toBeVisible();
  });

  it.each(['permission', 'archived', 'left', 'missing-result'])(
    'does not render save controls for %s',
    (restriction) => {
      const project = fixtureProject();
      if (restriction === 'permission')
        project.currentMembership.effectivePermissions = ['FINDING_VIEW'];
      if (restriction === 'archived') project.status = 'ARCHIVED';
      if (restriction === 'left') project.currentMembership.status = 'LEFT';
      mount(saveResult(restriction === 'missing-result' ? '' : fixtureId(9999)), project);
      expect(
        screen.queryByRole('button', { name: 'Save research finding' }),
      ).not.toBeInTheDocument();
    },
  );

  it('does not expose a Finding link without viewing permission and clears saved state on project switch', async () => {
    const project = fixtureProject();
    project.currentMembership.effectivePermissions = ['FINDING_MANAGE'];
    const result = await graphApi.qa(
      projectId,
      'What supports observation B?',
      crypto.randomUUID(),
    );
    const { change } = mount(saveResult(result.resultId), project);
    fireEvent.click(screen.getByRole('button', { name: 'Save research finding' }));
    submitSave();
    expect(await screen.findByText(/Finding saved/)).toBeVisible();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    change(
      saveResult(result.resultId),
      fixtureProject(demoUsers[0], 'OWNER', 'ACTIVE', fixtureId(12)),
    );
    expect(screen.queryByText(/Finding saved/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save research finding' })).toBeVisible();
  });

  it('keeps a saved snapshot immutable while checking its current support and replays the same save', async () => {
    const qa = await graphApi.qa(projectId, 'What supports observation B?', crypto.randomUUID());
    const original = structuredClone(qa);
    const input: SaveFindingInput = { resultType: 'SCIENTIFIC_QA', resultReferenceId: qa.resultId };
    const key = crypto.randomUUID();
    const saved = await findingApi.save(projectId, input, key);
    expect(await findingApi.save(projectId, input, key)).toEqual(saved);
    qa.answer = 'Changed client answer';
    mockState.assertions[0].active = false;
    const reopened = await findingApi.get(projectId, saved.findingId);
    expect(reopened.snapshot).toEqual(original);
    expect(reopened.currentValidity).toBe('NO_LONGER_SUPPORTED');
    expect(reopened.validityCheckedAt).toEqual(expect.any(String));
    await expect(
      findingApi.save(projectId, { ...input, title: 'Changed command' }, key),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  });

  it('saves each hidden-path page by its own result ID and refuses a mismatched or stale result', async () => {
    const scope = { sourceEntityId: fixtureId(80), targetEntityId: fixtureId(82), maxHops: 3 };
    const first = await graphApi.paths(projectId, scope, crypto.randomUUID());
    const second = await graphApi.paths(
      projectId,
      { ...scope, cursor: first.nextCursor },
      crypto.randomUUID(),
    );
    expect(second.resultId).not.toBe(first.resultId);
    for (const result of [first, second]) {
      const saved = await findingApi.save(
        projectId,
        {
          resultType: 'HIDDEN_PATH',
          resultReferenceId: result.resultId,
          pathRank: result.paths[0].rank,
        },
        crypto.randomUUID(),
      );
      expect(saved.snapshot.paths).toEqual([result.paths[0]]);
      expect(saved.snapshot.selectedPathRank).toBe(result.paths[0].rank);
    }
    await expect(
      findingApi.save(
        projectId,
        { resultType: 'SCIENTIFIC_QA', resultReferenceId: first.resultId },
        crypto.randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
    mockState.graph.buildId = fixtureId(999);
    mockState.builds[0].active = false;
    mockState.builds.push({ ...buildFixture, id: fixtureId(999), active: true });
    await expect(
      findingApi.save(
        projectId,
        {
          resultType: 'HIDDEN_PATH',
          resultReferenceId: first.resultId,
          pathRank: first.paths[0].rank,
        },
        crypto.randomUUID(),
      ),
    ).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  });
});

describe('research availability and build quality', () => {
  it.each([
    ['ACTIVE_BUILD_NOT_FOUND', 'No active graph yet'],
    ['AI_TIMEOUT', 'Research request timed out'],
    ['AI_SERVICE_UNAVAILABLE', 'Could not search the graph'],
    ['BUILD_VERSION_CONFLICT', 'A newer graph build is now active'],
  ])('explains %s without technical metadata and keeps retry available', (code, title) => {
    let retried = false;
    mount(
      <ResearchState
        error={new ApiError(code, 503, 'research-reference')}
        retry={() => {
          retried = true;
        }}
      >
        Hidden result
      </ResearchState>,
    );
    expect(screen.getByText(title)).toBeVisible();
    expect(screen.getByRole('alert')).not.toHaveTextContent('research-reference');
    expect(screen.getByRole('alert')).not.toHaveTextContent(code);
    expect(screen.queryByText('Hidden result')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retried).toBe(true);
    if (code === 'ACTIVE_BUILD_NOT_FOUND')
      expect(screen.getByRole('link', { name: 'Open graph builds' })).toHaveAttribute(
        'href',
        `/projects/${projectId}/builds`,
      );
  });

  it('asks a researcher to contact the Owner and renders successful content normally', () => {
    const { change } = mount(
      <ResearchState error={new ApiError('ACTIVE_BUILD_NOT_FOUND', 404)} />,
      fixtureProject(demoUsers[0], 'RESEARCHER'),
    );
    expect(screen.getByText('Ask your Project Owner to prepare an active graph.')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Open graph builds' })).not.toBeInTheDocument();
    change(<ResearchState>Available research</ResearchState>);
    expect(screen.getByText('Available research')).toBeVisible();
  });

  it('shows server quality values and invalidates old graph, curation, Findings and active-build caches on activation', async () => {
    mockState.builds[0].qualitySummary = {
      entities: 4,
      eligibleClaims: 2,
      tripleContextEmbeddings: 2,
      pipelineConfigId: 'test-pipeline',
      extraCheck: 'passed',
    };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    const keys = [
      ['project', projectId, 'graph', 'old'],
      ['project', projectId, 'assertions'],
      findingKeys.list(projectId),
      jobKeys.active(projectId),
    ];
    keys.forEach((key) => client.setQueryData(key, { stale: true }));
    mount(<BuildDetail />, fixtureProject(), client);
    const quality = await screen.findByRole('region', { name: 'Build quality' });
    expect(within(quality).getByText('Eligible claims')).toBeVisible();
    expect(within(quality).getByText('4')).toBeVisible();
    expect(within(quality).getAllByText('2')).toHaveLength(2);
    expect(within(quality).queryByText('test-pipeline')).not.toBeInTheDocument();
    expect(within(quality).getByText('Extra check')).toBeVisible();
    await waitFor(() =>
      keys.forEach((key) => expect(client.getQueryState(key)?.isInvalidated).toBe(true)),
    );
  });
});
