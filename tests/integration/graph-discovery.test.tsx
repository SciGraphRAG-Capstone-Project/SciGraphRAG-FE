import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { ProjectContext, type Project } from '@/entities/project';
import { authApi } from '@/features/auth/api';
import { Discovery } from '@/features/graph/components/Discovery';
import { GraphExplorer } from '@/features/graph/components/GraphExplorer';
import type { GraphNode, GraphQuery, GraphResult } from '@/features/graph/types';
import { demoUsers, fixtureId, fixtureProject, graphFixture } from '@/mocks/fixtures';
import { server } from '@/mocks/server';
import { mockState, resetMockState } from '@/mocks/state';
import { session } from '@/shared/api/client';

vi.mock('cytoscape', () => ({
  default: () => ({ on: vi.fn(), resize: vi.fn(), fit: vi.fn(), destroy: vi.fn(), zoom: () => 1 }),
}));

const queryUrl = 'http://localhost:8080/api/v1/projects/:projectId/graph/query';
const ok = (data: unknown) => HttpResponse.json({ code: 200, message: 'Success', data });
const node = (id: number, label: string): GraphNode => ({
  ...graphFixture.nodes[0],
  id: fixtureId(id),
  label,
});
const initial: GraphResult = {
  ...graphFixture,
  nodes: Array.from({ length: 100 }, (_, index) => node(1000 + index, `Initial entity ${index}`)),
  edges: [],
  truncated: true,
};
const source = node(2000, 'Outside initial hundred');
const target = node(2001, 'Rare target entity');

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

function mount(content: ReactNode, project = fixtureProject()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const tree = (current: Project) => (
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <ProjectContext.Provider value={current}>
            <MemoryRouter>{content}</MemoryRouter>
          </ProjectContext.Provider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>
  );
  const view = render(tree(project));
  return { ...view, changeProject: (next: Project) => view.rerender(tree(next)) };
}

async function search(label: string, text: string) {
  const input = await screen.findByRole('combobox', { name: label });
  fireEvent.mouseDown(input);
  fireEvent.change(input, { target: { value: text } });
  return input;
}

async function select(label: string, text: string) {
  const input = await search(label, text);
  const option = await waitFor(() => {
    const list = document.getElementById(input.getAttribute('aria-controls')!);
    expect(list).not.toBeNull();
    return within(list!).getByRole('option', { name: text });
  });
  fireEvent.click(option);
  return input;
}

describe('F14/F15 entity paper mentions', () => {
  it('shows mention-only papers in the current Project without requiring evidence access', async () => {
    const paperId = fixtureId(32);
    mockState.graph.nodes[0].paperMentions = [paperId, paperId];
    const project = fixtureProject();
    project.currentMembership.effectivePermissions = ['PROJECT_VIEW', 'GRAPH_VIEW'];
    const evidenceRequest = vi.fn();
    server.use(
      http.get(
        'http://localhost:8080/api/v1/projects/:projectId/graph/entities/:id/evidence',
        () => {
          evidenceRequest();
          return ok({});
        },
      ),
    );
    mount(<GraphExplorer />, project);
    fireEvent.change(screen.getByLabelText('Find entity'), { target: { value: 'Method' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search graph' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Method A' }));
    const mentions = screen.getByRole('region', { name: 'Paper mentions' });
    expect(within(mentions).getAllByRole('link')).toHaveLength(1);
    expect(within(mentions).getByRole('link', { name: 'Open mentioning paper 1' })).toHaveAttribute(
      'href',
      `/projects/${project.id}/papers/${paperId}`,
    );
    expect(within(mentions).getByText(/mention alone does not establish/)).toBeVisible();
    expect(
      screen.getByText(/Source inspection requires evidence-viewing permission/),
    ).toBeVisible();
    expect(evidenceRequest).not.toHaveBeenCalled();
  });

  it.each([{ mentions: undefined }, { mentions: [] }])(
    'shows the empty state for $mentions',
    async ({ mentions }) => {
      mockState.graph.nodes[0].paperMentions = mentions;
      mount(<GraphExplorer />);
      fireEvent.change(screen.getByLabelText('Find entity'), { target: { value: 'Method' } });
      fireEvent.click(screen.getByRole('button', { name: 'Search graph' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Method A' }));
      expect(
        within(screen.getByRole('region', { name: 'Paper mentions' })).getByText(
          'No paper mentions recorded.',
        ),
      ).toBeVisible();
    },
  );
});

describe('F18 remote entity selection', () => {
  it('finds entities beyond the initial 100 and preserves IDs and labels through continuation', async () => {
    const queries: GraphQuery[] = [];
    const paths: Record<string, unknown>[] = [];
    server.use(
      http.post(queryUrl, async ({ request }) => {
        const input = (await request.json()) as GraphQuery;
        queries.push(input);
        return ok(
          input.text
            ? {
                ...initial,
                nodes: [source, target].filter((item) => item.label === input.text),
                truncated: false,
              }
            : initial,
        );
      }),
      http.post(
        'http://localhost:8080/api/v1/projects/:projectId/graph/hidden-paths',
        async ({ request }) => {
          const input = (await request.json()) as Record<string, unknown>;
          paths.push(input);
          return ok({
            resultId: fixtureId(3000 + paths.length),
            buildId: initial.buildId,
            outcome: 'PATHS_FOUND',
            paths: [
              {
                rank: paths.length,
                score: 0.7,
                hops: [
                  {
                    fromEntityId: source.id,
                    toEntityId: target.id,
                    relationType: 'supports',
                    assertionId: fixtureId(110),
                    evidence: [],
                  },
                ],
              },
            ],
            hasMore: !input.cursor,
            nextCursor: input.cursor ? undefined : 'next-same-scope',
          });
        },
      ),
    );
    mount(<Discovery />);
    expect(queries).toHaveLength(0);
    await select('Source entity', source.label);
    await search('Source entity', 'No matching entity');
    expect(await screen.findByText('No matching entities')).toBeVisible();
    expect(screen.getByText(source.label, { selector: '.ant-select-content' })).toBeVisible();
    await select('Target entity', target.label);
    const submit = screen.getByRole('button', { name: 'Discover paths' });
    fireEvent.submit(submit.closest('form')!);
    await screen.findByRole('heading', { name: '1 evidence-backed hops' });
    expect(within(screen.getByLabelText('Candidate path')).getByText(source.label)).toBeVisible();
    expect(within(screen.getByLabelText('Candidate path')).getByText(target.label)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Show more paths' }));
    await waitFor(() => expect(paths).toHaveLength(2));
    expect(paths).toEqual([
      { sourceEntityId: source.id, targetEntityId: target.id, maxHops: 3 },
      {
        sourceEntityId: source.id,
        targetEntityId: target.id,
        maxHops: 3,
        cursor: 'next-same-scope',
      },
    ]);
    expect(queries).toContainEqual({ queryType: 'SEARCH', text: source.label, maxNodes: 100 });
    expect(queries).toContainEqual({ queryType: 'SEARCH', text: target.label, maxNodes: 100 });
    expect(queries.every((query) => Boolean(query.text?.trim()))).toBe(true);
  });

  it('debounces typing, trims searches and ignores an older response', async () => {
    const queries: string[] = [];
    const slowCompleted = vi.fn();
    let releaseSlow!: () => void;
    const slow = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
    server.use(
      http.post(queryUrl, async ({ request }) => {
        const input = (await request.json()) as GraphQuery;
        if (!input.text) return ok(initial);
        queries.push(input.text);
        if (input.text === 'Slow') {
          await slow;
          slowCompleted();
          return ok({ ...initial, nodes: [node(2002, 'Stale entity')], truncated: false });
        }
        return ok({ ...initial, nodes: [source], truncated: false });
      }),
    );
    mount(<Discovery />);
    const input = await search('Source entity', 'S');
    fireEvent.change(input, { target: { value: 'Slow' } });
    await waitFor(() => expect(queries).toContain('Slow'));
    try {
      fireEvent.change(input, { target: { value: `  ${source.label}  ` } });
      expect(await screen.findByRole('option', { name: source.label })).toBeVisible();
      releaseSlow();
      await waitFor(() => expect(slowCompleted).toHaveBeenCalled());
      expect(screen.queryByRole('option', { name: 'Stale entity' })).not.toBeInTheDocument();
      expect(queries).toEqual(['Slow', source.label]);
    } finally {
      releaseSlow();
    }
  });

  it('requires different endpoints before submitting a discovery request', async () => {
    const request = vi.fn();
    server.use(
      http.post('http://localhost:8080/api/v1/projects/:projectId/graph/hidden-paths', () => {
        request();
        return ok({});
      }),
    );
    mount(<Discovery />);
    await select('Source entity', 'Method A');
    await select('Target entity', 'Method A');
    fireEvent.submit(screen.getByRole('button', { name: 'Discover paths' }).closest('form')!);
    expect(
      await screen.findByText('Choose a target different from the source entity.'),
    ).toBeVisible();
    expect(request).not.toHaveBeenCalled();
  });

  it('keeps pages on one build and stops loading or saving after the active graph changes', async () => {
    let requests = 0;
    server.use(
      http.post('http://localhost:8080/api/v1/projects/:projectId/graph/hidden-paths', () => {
        requests++;
        return ok({
          resultId: fixtureId(4000 + requests),
          buildId: requests === 1 ? graphFixture.buildId : fixtureId(999),
          outcome: 'PATHS_FOUND',
          paths: [
            {
              rank: requests,
              score: 0.7,
              hops: [
                {
                  fromEntityId: fixtureId(80),
                  toEntityId: fixtureId(82),
                  relationType: 'supports',
                  assertionId: fixtureId(110),
                  evidence: [],
                },
              ],
            },
          ],
          hasMore: true,
          nextCursor: 'next-build-page',
        });
      }),
    );
    mount(<Discovery />);
    await select('Source entity', 'Method A');
    await select('Target entity', 'Hypothesis C');
    fireEvent.submit(screen.getByRole('button', { name: 'Discover paths' }).closest('form')!);
    await screen.findByRole('heading', { name: '1 evidence-backed hops' });
    expect(screen.getByRole('button', { name: 'Save research finding' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Show more paths' }));
    expect(await screen.findByText('The active graph has changed')).toBeVisible();
    expect(screen.getAllByRole('heading', { name: '1 evidence-backed hops' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Save research finding' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more paths' })).not.toBeInTheDocument();
  });

  it('exposes a safe error and retry, then allows clearing a remote selection', async () => {
    let failed = false;
    server.use(
      http.post(queryUrl, async ({ request }) => {
        const input = (await request.json()) as GraphQuery;
        if (!input.text) return ok(initial);
        if (!failed) {
          failed = true;
          return HttpResponse.json(
            {
              code: 503,
              errorCode: 'SERVICE_UNAVAILABLE',
              message: 'Search unavailable',
              correlationId: fixtureId(999),
            },
            { status: 503 },
          );
        }
        return ok({ ...initial, nodes: [source], truncated: false });
      }),
    );
    mount(<Discovery />);
    const input = await search('Source entity', source.label);
    expect(await screen.findByRole('alert')).toHaveTextContent('SERVICE_UNAVAILABLE');
    expect(screen.getByRole('alert')).toHaveTextContent(fixtureId(999));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    fireEvent.mouseDown(input);
    fireEvent.click(await screen.findByRole('option', { name: source.label }));
    const clear = input.closest('.ant-select')!.querySelector('.ant-select-clear')!;
    fireEvent.click(clear);
    expect(
      screen.queryByText(source.label, { selector: '.ant-select-content' }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 });
    expect(screen.queryByRole('option', { name: source.label })).not.toBeInTheDocument();
    expect(await screen.findByText('Type an entity name to search')).toBeVisible();
  });

  it.each(['GRAPH_VIEW', 'GRAPH_HIDDEN_PATH_DISCOVER'] as const)(
    'does not load entities without %s',
    async (permission) => {
      const project = fixtureProject();
      project.currentMembership.effectivePermissions =
        project.currentMembership.effectivePermissions.filter((item) => item !== permission);
      const request = vi.fn(() => ok(initial));
      server.use(http.post(queryUrl, request));
      mount(<Discovery />, project);
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(request).not.toHaveBeenCalled();
    },
  );

  it('clears selected entities and searches when switching Project', async () => {
    const queries: string[] = [];
    server.use(
      http.post(queryUrl, async ({ request, params }) => {
        queries.push(String(params.projectId));
        const input = (await request.json()) as GraphQuery;
        return ok(input.text ? { ...initial, nodes: [source], truncated: false } : initial);
      }),
    );
    const view = mount(<Discovery />);
    await select('Source entity', source.label);
    expect(screen.getByText(source.label, { selector: '.ant-select-content' })).toBeVisible();
    view.changeProject(fixtureProject(demoUsers[0], 'OWNER', 'ACTIVE', fixtureId(500)));
    expect(
      screen.queryByText(source.label, { selector: '.ant-select-content' }),
    ).not.toBeInTheDocument();
    expect(await screen.findByRole('combobox', { name: 'Source entity' })).toHaveValue('');
    expect(queries).not.toContain(fixtureId(500));
    await select('Source entity', source.label);
    expect(queries).toContain(fixtureId(500));
  });
});
