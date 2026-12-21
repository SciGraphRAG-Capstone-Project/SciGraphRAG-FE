import { useState, type ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import { http, HttpResponse } from 'msw';
import { ProjectContext, type Project } from '@/entities/project';
import { authApi } from '@/features/auth/api';
import { Discovery } from '@/features/graph/components/Discovery';
import { GraphExplorer } from '@/features/graph/components/GraphExplorer';
import type { GraphNode, GraphQuery, GraphResult } from '@/features/graph/types';
import { buildFixture, demoUsers, fixtureId, fixtureProject, graphFixture } from '@/mocks/fixtures';
import { graphApi, graphKeys } from '@/features/graph/api';
import { explorationCache, graphViewCache, graph3DCache } from '@/features/graph/graphViewCache';
import { jobKeys } from '@/features/job/api';
import { server } from '@/mocks/server';
import { mockState, resetMockState } from '@/mocks/state';
import { session } from '@/shared/api/client';

vi.mock('cytoscape', () => ({
  default: () => ({
    on: vi.fn(),
    resize: vi.fn(),
    fit: vi.fn(),
    destroy: vi.fn(),
    zoom: () => 1,
    pan: () => ({ x: 0, y: 0 }),
    elements: () => ({ removeClass: vi.fn(), addClass: vi.fn() }),
    nodes: () => ({ addClass: vi.fn(), style: vi.fn(), forEach: vi.fn() }),
    edges: () => ({ style: vi.fn(), toggleClass: vi.fn() }),
    getElementById: () => ({ empty: () => true }),
  }),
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

const originalGetContext = HTMLCanvasElement.prototype.getContext;
beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof originalGetContext;
});
beforeEach(async () => {
  resetMockState();
  session.set(null);
  await authApi.login({ email: demoUsers[0].email, password: 'Research123!' });
});
afterEach(() => {
  cleanup();
  explorationCache.clear();
  graphViewCache.clear();
  graph3DCache.clear();
  server.resetHandlers();
  session.set(null);
});
afterAll(() => {
  server.close();
  HTMLCanvasElement.prototype.getContext = originalGetContext;
});

function mount(
  content: ReactNode,
  project = fixtureProject(),
  prepare?: (client: QueryClient) => void,
  initialEntry = '/',
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 300_000 }, mutations: { retry: false } },
  });
  const tree = (current: Project) => (
    <QueryClientProvider client={client}>
      <ConfigProvider virtual={false} theme={{ token: { motion: false } }}>
        <App>
          <ProjectContext.Provider value={current}>
            <MemoryRouter initialEntries={[initialEntry]}>{content}</MemoryRouter>
          </ProjectContext.Provider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>
  );
  prepare?.(client);
  const view = render(tree(project));
  return { ...view, client, changeProject: (next: Project) => view.rerender(tree(next)) };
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

describe('F14/F15 graph overview', () => {
  it('shows every entity and relation in both dimensions without refetching the graph', async () => {
    const graph = {
      ...graphFixture,
      nodes: Array.from({ length: 120 }, (_, index) =>
        node(3000 + index, `Entity ${String(index).padStart(3, '0')}`),
      ),
      edges: Array.from({ length: 119 }, (_, index) => ({
        ...graphFixture.edges[0],
        id: fixtureId(4000 + index),
        sourceId: fixtureId(3000),
        targetId: fixtureId(3001 + index),
      })),
    };
    const query = vi.fn(() => ok(graph));
    server.use(http.post(queryUrl, query));
    mount(<GraphExplorer />);
    expect(await screen.findByRole('button', { name: 'Entity 000' })).toBeVisible();
    expect(await screen.findByText('3D', { exact: true })).toBeVisible();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Number of graph entities' }));
    fireEvent.click(await screen.findByRole('option', { name: 'All entities' }));
    expect(screen.getByText(/All 120 entities and 119 relations in 3D/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Next graph page' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('2D', { exact: true }));
    expect(screen.getByText(/All 120 entities and 119 relations in 2D/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Next graph page' })).not.toBeInTheDocument();
    const allKey =
      graph.buildId +
      ':' +
      graph.nodes
        .map((item) => item.id)
        .sort()
        .join(',');
    expect(graphViewCache.get(allKey)?.layout).toBe('grid');
    expect(screen.getByRole('button', { name: 'Entity 000' })).toBeVisible();
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('retains the selection and cached overview when returning from another screen', async () => {
    const query = vi.fn(() => ok(graphFixture));
    server.use(http.post(queryUrl, query));
    function Navigation() {
      const [show, setShow] = useState(true);
      return (
        <>
          <button onClick={() => setShow(!show)}>Navigate</button>
          {show && <GraphExplorer />}
        </>
      );
    }
    mount(<Navigation />);
    fireEvent.click(await screen.findByRole('button', { name: 'Method A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Navigate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Navigate' }));
    expect(await screen.findByRole('button', { name: 'Method A' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('opens a historical build as a read-only snapshot without search or traversal', async () => {
    const historicalBuildId = fixtureId(777);
    server.use(
      http.post(queryUrl, async ({ request }) => {
        expect(new URL(request.url).searchParams.get('buildId')).toBe(historicalBuildId);
        expect(await request.json()).toEqual({
          queryType: 'SEARCH',
          maxDepth: 1,
          maxNodes: 500,
          offset: 0,
        });
        return ok({ ...graphFixture, buildId: historicalBuildId, buildNumber: 2, readOnly: true });
      }),
    );

    mount(<GraphExplorer />, fixtureProject(), undefined, `/?buildId=${historicalBuildId}`);

    expect(await screen.findByText('Viewing historical graph build 2')).toBeVisible();
    expect(screen.queryByLabelText('Find entity')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Filter graph items')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Search graph' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Method A' }));
    expect(
      screen.queryByRole('button', { name: 'Explore one-hop neighbors' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Switch to active build' })).toBeVisible();
  });

  it('opens the full overview, expands without reloading and returns from a neighborhood', async () => {
    const requests: GraphQuery[] = [];
    server.use(
      http.post(queryUrl, async ({ request }) => {
        const input = (await request.json()) as GraphQuery;
        requests.push(input);
        return ok({
          ...graphFixture,
          nodes: input.entityIds ? graphFixture.nodes.slice(0, 2) : graphFixture.nodes,
          edges: input.entityIds ? graphFixture.edges.slice(0, 1) : graphFixture.edges,
        });
      }),
    );
    mount(<GraphExplorer />);
    expect(await screen.findByText('PROJECT OVERVIEW')).toBeVisible();
    expect(screen.queryByLabelText('Find entity')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand graph' }));
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Expand graph' })).toBeVisible();
    expect(document.body.style.overflow).not.toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Method A' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Explore one-hop neighbors' }));
    expect(await screen.findByText('ONE-HOP NEIGHBORHOOD')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back to full graph' }));
    expect(await screen.findByRole('button', { name: 'Hypothesis C' })).toBeVisible();
    expect(requests).toHaveLength(2);
  });

  it('explains a missing active graph on entry and recovers without entering a search', async () => {
    mockState.builds = [];
    mount(<GraphExplorer />);
    expect(await screen.findByText('No active graph yet')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open graph builds' })).toHaveAttribute(
      'href',
      `/projects/${fixtureProject().id}/builds`,
    );
    mockState.builds = [structuredClone(buildFixture)];
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('PROJECT OVERVIEW')).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Method A' })).toBeVisible();
  });

  it('loads every overview page and retains relations crossing page boundaries', async () => {
    const nodes = Array.from({ length: 1371 }, (_, index) => node(4000 + index, `Entity ${index}`));
    const edge = {
      ...graphFixture.edges[0],
      id: fixtureId(9900),
      sourceId: nodes[0].id,
      targetId: nodes[500].id,
    };
    const offsets: number[] = [];
    server.use(
      http.post(queryUrl, async ({ request }) => {
        const input = (await request.json()) as GraphQuery;
        offsets.push(input.offset ?? -1);
        return ok({
          ...graphFixture,
          nodes: nodes.slice(input.offset ?? 0, (input.offset ?? 0) + 500),
          edges: input.offset === 0 ? [edge] : [],
          truncated: (input.offset ?? 0) + 500 < nodes.length,
        });
      }),
    );

    const result = await graphApi.fullOverview(fixtureProject().id);

    expect(offsets).toEqual([0, 500, 1000]);
    expect(result.nodes).toHaveLength(1371);
    expect(result.edges).toEqual([edge]);
    expect(result.truncated).toBe(false);
  });

  it('keeps a truncated neighborhood usable when connections point outside its returned nodes', async () => {
    server.use(
      http.post(queryUrl, async ({ request }) => {
        const input = (await request.json()) as GraphQuery;
        return ok(
          input.offset !== undefined
            ? graphFixture
            : { ...graphFixture, nodes: graphFixture.nodes.slice(0, 2), truncated: true },
        );
      }),
    );
    mount(<GraphExplorer />);
    fireEvent.click(await screen.findByRole('button', { name: 'Method A' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Explore one-hop neighbors' }));
    expect(await screen.findByText('Showing a bounded graph view')).toBeVisible();
    expect(screen.getByText('Some connections could not be shown')).toBeVisible();
    expect(screen.getByText(/2 entities · 1 relations loaded/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Requires review' })).not.toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Graph visualization' })).toBeVisible();
    expect(screen.queryByRole('combobox', { name: 'Relation status' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Method A' })).toBeVisible();
  });

  it('does not request an overview without permission or reuse selections from another Project', async () => {
    const query = vi.fn(({ params }: { params: { projectId?: string | readonly string[] } }) =>
      ok(
        params.projectId === fixtureProject().id
          ? graphFixture
          : { ...graphFixture, nodes: [], edges: [] },
      ),
    );
    server.use(http.post(queryUrl, query));
    const project = fixtureProject();
    const blocked = structuredClone(project);
    blocked.currentMembership.effectivePermissions = [];
    const view = mount(<GraphExplorer />, blocked);
    expect(screen.getByText('Graph access unavailable')).toBeVisible();
    expect(query).not.toHaveBeenCalled();
    view.changeProject(project);
    fireEvent.click(await screen.findByRole('button', { name: 'Method A' }));
    expect(await screen.findByRole('button', { name: 'Explore one-hop neighbors' })).toBeVisible();
    view.changeProject({ ...project, id: fixtureId(999) });
    expect(await screen.findByText(/No entities were returned for the active graph/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Method A' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(query).toHaveBeenCalledTimes(2);
  });
});

describe('F14/F15 entity paper mentions', () => {
  it('filters a loaded graph locally and clears evidence selection when its view changes', async () => {
    const graph = structuredClone(graphFixture);
    graph.nodes.push(node(9998, 'Isolated concept'));
    const query = vi.fn(() => ok(graph));
    server.use(http.post(queryUrl, query));
    mount(<GraphExplorer />);
    fireEvent.click(await screen.findByRole('button', { name: 'Method A' }));
    expect(await screen.findByText('Evidence and independent assertions')).toBeVisible();
    expect(screen.queryByRole('combobox', { name: 'Entity type' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Relation status' })).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Connected group' }));
    fireEvent.click(await screen.findByRole('option', { name: /Group 2: Isolated concept/ }));
    expect(screen.queryByText('Evidence and independent assertions')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Method A' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('button', { name: 'Requires review' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Requires review' }));
    const inspector = await screen.findByRole('dialog', { name: 'Source inspector' });
    expect(within(inspector).getByText('Hypothesis C → Unresolved concept')).toBeVisible();
    fireEvent.click(within(inspector).getByRole('button', { name: 'Close' }));
    const localSearch = screen.getByRole('textbox', { name: 'Filter graph items' });
    fireEvent.change(localSearch, { target: { value: 'Example 4' } });
    expect(screen.getByRole('button', { name: 'Unresolved concept' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Method A' })).not.toBeInTheDocument();
    fireEvent.change(localSearch, { target: { value: 'No matching item' } });
    expect(screen.getByText('No matching entities in this view.')).toBeVisible();
    expect(screen.getByText('No matching relations in this view.')).toBeVisible();
    fireEvent.click(screen.getByText('2D', { exact: true }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Graph layout' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Circle' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Graph labels' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Selected only' }));
    expect(query).toHaveBeenCalledTimes(1);
  });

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
  it('can retry a failed path overview without changing the hop selection', async () => {
    let requests = 0;
    server.use(
      http.post(
        'http://localhost:8080/api/v1/projects/:projectId/graph/hidden-paths/overview',
        async ({ request }) => {
          requests += 1;
          expect(await request.json()).toEqual({ maxHops: 3 });
          if (requests === 1)
            return HttpResponse.json({ errorCode: 'AI_TIMEOUT' }, { status: 504 });
          return ok({
            resultId: fixtureId(3901),
            buildId: graphFixture.buildId,
            outcome: 'NO_GROUNDED_PATH',
            paths: [],
            hasMore: false,
          });
        },
      ),
    );
    mount(<Discovery />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No grounded path found in this scope')).toBeVisible();
    expect(requests).toBe(2);
  });

  it('loads the path overview, paginates it and returns from pair search', async () => {
    const overviewRequests: Record<string, unknown>[] = [];
    server.use(
      http.post(
        'http://localhost:8080/api/v1/projects/:projectId/graph/hidden-paths/overview',
        async ({ request }) => {
          const input = (await request.json()) as Record<string, unknown>;
          overviewRequests.push(input);
          return ok({
            resultId: fixtureId(3900 + overviewRequests.length),
            buildId: graphFixture.buildId,
            outcome: 'PATHS_FOUND',
            paths: Array.from({ length: 100 }, (_, index) => ({
              rank: index + 1,
              score: 0.8,
              hops: [
                {
                  fromEntityId: graphFixture.nodes[0].id,
                  toEntityId: graphFixture.nodes[1].id,
                  relationType: 'supports',
                  assertionId: fixtureId(110),
                  evidence: [],
                },
              ],
            })),
            hasMore: false,
          });
        },
      ),
    );

    mount(<Discovery />);
    await waitFor(() => expect(overviewRequests).toEqual([{ maxHops: 3 }]));
    expect(await screen.findByText('Path overview')).toBeVisible();
    expect(screen.getByText(/up to 100 evidence-grounded paths/i)).toBeVisible();
    expect(screen.getByText('Up to 100 paths')).toBeVisible();
    expect(screen.queryByText(/^Score /)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear search & show overview' })).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'Save this path' })).toHaveLength(10);
    expect(screen.getAllByRole('heading', { name: '1 evidence-backed hops' })).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getAllByRole('heading', { name: '1 evidence-backed hops' })).toHaveLength(10);
    expect(overviewRequests).toEqual([{ maxHops: 3 }]);
    fireEvent.click(screen.getByRole('button', { name: 'Last page' }));
    expect(overviewRequests).toEqual([{ maxHops: 3 }]);
    expect(screen.getByRole('button', { name: 'Page 10' })).toHaveAttribute('aria-current', 'page');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Maximum hops' }), {
      target: { value: '2' },
    });
    await waitFor(() => expect(overviewRequests.at(-1)).toEqual({ maxHops: 2 }));

    await select('Source entity', 'Method A');
    await select('Target entity', 'Hypothesis C');
    fireEvent.submit(screen.getByRole('button', { name: 'Discover paths' }).closest('form')!);
    expect(await screen.findByText('Selected pair search')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Clear search & show overview' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Save this path' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search & show overview' }));
    expect(await screen.findByText('Path overview')).toBeVisible();
    await waitFor(() => expect(overviewRequests.at(-1)).toEqual({ maxHops: 2 }));
  }, 90000);

  it('shows no more than five page buttons and supports first and last navigation', async () => {
    server.use(
      http.post(
        'http://localhost:8080/api/v1/projects/:projectId/graph/hidden-paths/overview',
        () =>
          ok({
            resultId: fixtureId(3950),
            buildId: graphFixture.buildId,
            outcome: 'PATHS_FOUND',
            paths: Array.from({ length: 61 }, (_, index) => ({
              rank: index + 1,
              score: 1 - index / 100,
              hops: [
                {
                  fromEntityId: graphFixture.nodes[0].id,
                  toEntityId: graphFixture.nodes[1].id,
                  relationType: 'supports',
                  assertionId: fixtureId(4000 + index),
                  evidence: [],
                },
              ],
            })),
            hasMore: false,
          }),
      ),
    );

    mount(<Discovery />);
    expect(await screen.findByRole('button', { name: 'Page 1' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Page 5' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Page 6' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Last page' }));
    expect(screen.getByRole('button', { name: 'Page 7' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('button', { name: /^Page / })).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'First page' }));
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
  });

  it('offers known entities without typing and excludes other Projects and builds', async () => {
    const project = fixtureProject();
    const query = vi.fn(() => ok(initial));
    server.use(http.post(queryUrl, query));
    mount(<Discovery />, project, (client) => {
      client.setQueryDefaults(['project', project.id, 'graph'], { gcTime: 60_000 });
      client.setQueryData(graphKeys.query(project.id, { queryType: 'SEARCH', text: 'known' }), {
        ...initial,
        nodes: [source, target],
      });
      client.setQueryData(
        graphKeys.query(fixtureId(999), { queryType: 'SEARCH', text: 'foreign' }),
        { ...initial, nodes: [node(3001, 'Foreign entity')] },
      );
      client.setQueryData(graphKeys.query(project.id, { queryType: 'SEARCH', text: 'old' }), {
        ...initial,
        buildId: fixtureId(555),
        nodes: [{ ...node(3002, 'Old build entity'), buildId: fixtureId(555) }],
      });
    });
    await waitFor(() => expect(query).toHaveBeenCalled());
    query.mockClear();
    const input = await screen.findByRole('combobox', { name: 'Source entity' });
    fireEvent.mouseDown(input);
    fireEvent.click(await screen.findByRole('option', { name: source.label }));
    expect(screen.getByText(source.label, { selector: '.ant-select-content' })).toBeVisible();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Target entity' }));
    await waitFor(() => expect(screen.getByRole('option', { name: target.label })).toBeVisible());
    expect(screen.queryByRole('option', { name: 'Foreign entity' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Old build entity' })).not.toBeInTheDocument();
    expect(query).not.toHaveBeenCalled();
  });

  it('explains a fresh selector and only searches when the user enters a term', async () => {
    const query = vi.fn(() => ok(initial));
    server.use(http.post(queryUrl, query));
    mount(<Discovery />);
    await waitFor(() => expect(query).toHaveBeenCalled());
    query.mockClear();
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Source entity' }));
    await waitFor(() =>
      expect(
        screen.getByText('No entities loaded yet. Search by name or explore the graph first.'),
      ).toBeVisible(),
    );
    expect(screen.getByRole('link', { name: 'Explore graph entities' })).toHaveAttribute(
      'href',
      `/projects/${fixtureId(10)}/graph`,
    );
    expect(query).not.toHaveBeenCalled();
  });

  it.each(['OWNER', 'RESEARCHER'] as const)(
    'explains a missing graph before entity selection for %s',
    async (role) => {
      mockState.builds = [];
      const query = vi.fn(() => ok(initial));
      server.use(http.post(queryUrl, query));
      mount(<Discovery />, fixtureProject(demoUsers[role === 'OWNER' ? 0 : 1], role));
      expect(await screen.findByText('No active graph yet')).toBeVisible();
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(query).not.toHaveBeenCalled();
      if (role === 'OWNER')
        expect(screen.getByRole('link', { name: 'Open graph builds' })).toBeVisible();
      else {
        expect(screen.queryByRole('link', { name: 'Open graph builds' })).not.toBeInTheDocument();
        expect(screen.getByText(/Ask your Project Owner to prepare an active graph/)).toBeVisible();
      }
    },
  );

  it('clears the entity selections when the active build changes', async () => {
    const { client } = mount(<Discovery />);
    await select('Source entity', 'Method A');
    server.use(
      http.get('http://localhost:8080/api/v1/projects/:projectId/graph-builds/active', () =>
        ok({ ...buildFixture, id: fixtureId(999), buildNumber: 2 }),
      ),
    );
    await act(async () => {
      await client.invalidateQueries({ queryKey: jobKeys.active(fixtureId(10)) });
    });
    expect(await screen.findByText('Active build 2')).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Source entity' })).toHaveValue('');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Source entity' }));
    expect(screen.queryByRole('option', { name: 'Method A' })).not.toBeInTheDocument();
  });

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
    await waitFor(() => expect(queries.length).toBeGreaterThan(0));
    queries.length = 0;
    await select('Source entity', source.label);
    await search('Source entity', 'No matching entity');
    await waitFor(() => expect(screen.getByText('No matching entities')).toBeVisible());
    expect(screen.getByText(source.label, { selector: '.ant-select-content' })).toBeVisible();
    await select('Target entity', target.label);
    const submit = screen.getByRole('button', { name: 'Discover paths' });
    fireEvent.submit(submit.closest('form')!);
    await screen.findByRole('heading', { name: '1 evidence-backed hops' });
    expect(within(screen.getByLabelText('Candidate path')).getByText(source.label)).toBeVisible();
    expect(within(screen.getByLabelText('Candidate path')).getByText(target.label)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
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

  it('enforces the research-v1 hop limit before calling discovery', async () => {
    const paths: Record<string, unknown>[] = [];
    server.use(
      http.post(
        'http://localhost:8080/api/v1/projects/:projectId/graph/hidden-paths',
        async ({ request }) => {
          paths.push((await request.json()) as Record<string, unknown>);
          return ok({
            resultId: fixtureId(3100),
            buildId: graphFixture.buildId,
            outcome: 'NO_GROUNDED_PATH',
            paths: [],
            hasMore: false,
          });
        },
      ),
    );
    mount(<Discovery />);
    await select('Source entity', 'Method A');
    await select('Target entity', 'Hypothesis C');
    const hops = screen.getByRole('spinbutton', { name: 'Maximum hops' });
    fireEvent.change(hops, {
      target: { value: '5' },
    });
    fireEvent.blur(hops);
    expect(hops).toHaveDisplayValue('4');
    fireEvent.submit(screen.getByRole('button', { name: 'Discover paths' }).closest('form')!);
    await waitFor(() => expect(paths).toHaveLength(1));
    expect(paths[0].maxHops).toBe(4);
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
    expect(screen.getByRole('button', { name: 'Save this path' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('The active graph has changed')).toBeVisible();
    expect(screen.getAllByRole('heading', { name: '1 evidence-backed hops' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Save this path' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Path result pagination' }),
    ).not.toBeInTheDocument();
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
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The request could not be completed. Please try again.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('SERVICE_UNAVAILABLE');
    expect(screen.getByRole('alert')).not.toHaveTextContent(fixtureId(999));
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
    expect(await screen.findByRole('option', { name: source.label })).toBeVisible();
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
      http.get(`http://localhost:8080/api/v1/projects/${fixtureId(500)}/graph-builds/active`, () =>
        ok({ ...buildFixture, projectId: fixtureId(500) }),
      ),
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
