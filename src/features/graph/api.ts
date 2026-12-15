import { api, commandHeaders } from '@/shared/api/client';
import type { Envelope } from '@/shared/api/types';
import type {
  ChatSession,
  EvidenceResult,
  GraphQuery,
  GraphResult,
  HiddenResult,
  QaResult,
} from './types';
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}/graph`;
export const graphKeys = {
  query: (id: string, input?: GraphQuery, buildId?: string) =>
    ['project', id, 'graph', buildId ?? 'active', input ?? null] as const,
  evidence: (id: string, kind: 'entities' | 'relations', targetId: string, buildId: string) =>
    ['project', id, 'graph', buildId, kind, targetId, 'evidence'] as const,
};
const chatRoot = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}/chat-sessions`;
export const chatKeys = {
  all: (id: string) => ['project', id, 'chat-sessions'] as const,
  detail: (id: string, sessionId: string) => ['project', id, 'chat-sessions', sessionId] as const,
};
export const chatApi = {
  async list(id: string) {
    return (await api.get<Envelope<ChatSession[]>>(chatRoot(id))).data.data;
  },
  async create(id: string, title?: string) {
    return (await api.post<Envelope<ChatSession>>(chatRoot(id), { title })).data.data;
  },
  async get(id: string, sessionId: string) {
    return (
      await api.get<Envelope<ChatSession>>(`${chatRoot(id)}/${encodeURIComponent(sessionId)}`)
    ).data.data;
  },
  async send(
    id: string,
    sessionId: string,
    content: string,
    mode: 'PROJECT' | 'GRAPH',
    key: string,
  ) {
    return (
      await api.post<Envelope<ChatSession>>(
        `${chatRoot(id)}/${encodeURIComponent(sessionId)}/messages`,
        { content, mode },
        commandHeaders(key),
      )
    ).data.data;
  },
  async fork(id: string, sessionId: string) {
    return (
      await api.post<Envelope<ChatSession>>(`${chatRoot(id)}/${encodeURIComponent(sessionId)}/fork`)
    ).data.data;
  },
  async archive(id: string, sessionId: string) {
    return (
      await api.patch<Envelope<ChatSession>>(`${chatRoot(id)}/${encodeURIComponent(sessionId)}`, {
        status: 'ARCHIVED',
      })
    ).data.data;
  },
};
export const graphApi = {
  async query(id: string, input: GraphQuery, signal?: AbortSignal, buildId?: string) {
    return (
      await api.post<Envelope<GraphResult>>(`${root(id)}/query`, input, {
        signal,
        params: buildId ? { buildId } : undefined,
      })
    ).data.data;
  },
  async fullOverview(id: string, signal?: AbortSignal, buildId?: string): Promise<GraphResult> {
    const nodes = new Map<string, GraphResult['nodes'][number]>();
    const edges = new Map<string, GraphResult['edges'][number]>();
    const first = await graphApi.query(
      id,
      { queryType: 'SEARCH', maxDepth: 1, maxNodes: 500, offset: 0 },
      signal,
      buildId,
    );
    const append = (page: GraphResult) => {
      if (page.buildId !== first.buildId)
        throw new Error('The graph build changed while loading its overview. Refresh the graph.');
      const countBefore = nodes.size;
      for (const node of page.nodes) nodes.set(node.id, node);
      for (const edge of page.edges) edges.set(edge.id, edge);
      if (page.truncated && nodes.size === countBefore)
        throw new Error('The graph overview did not advance to the next page. Refresh the graph.');
    };
    const complete = (): GraphResult => ({
      ...first,
      nodes: [...nodes.values()],
      edges: [...edges.values()],
      truncated: false,
    });
    append(first);
    if (!first.truncated) return complete();
    let offset = 500;
    while (true) {
      // Bound concurrent requests to two pages so one browser cannot flood Neo4j.
      const pages = await Promise.allSettled(
        [offset, offset + 500].map((pageOffset) =>
          graphApi.query(
            id,
            { queryType: 'SEARCH', maxDepth: 1, maxNodes: 500, offset: pageOffset },
            signal,
            buildId,
          ),
        ),
      );
      for (const page of pages) {
        if (page.status === 'rejected') throw page.reason;
        append(page.value);
        if (!page.value.truncated) return complete();
      }
      offset += 1000;
    }
  },
  async evidence(id: string, kind: 'entities' | 'relations', targetId: string, buildId?: string) {
    return (
      await api.get<Envelope<EvidenceResult>>(
        `${root(id)}/${kind}/${encodeURIComponent(targetId)}/evidence`,
        { params: buildId ? { buildId } : undefined },
      )
    ).data.data;
  },
  async qa(id: string, question: string, key: string) {
    return (await api.post<Envelope<QaResult>>(`${root(id)}/qa`, { question }, commandHeaders(key)))
      .data.data;
  },
  async paths(
    id: string,
    input: { sourceEntityId: string; targetEntityId: string; maxHops: number; cursor?: string },
    key: string,
  ) {
    return (
      await api.post<Envelope<HiddenResult>>(`${root(id)}/hidden-paths`, input, commandHeaders(key))
    ).data.data;
  },
  async pathOverview(id: string, input: { maxHops: number; cursor?: string }, key: string) {
    return (
      await api.post<Envelope<HiddenResult>>(
        `${root(id)}/hidden-paths/overview`,
        input,
        commandHeaders(key),
      )
    ).data.data;
  },
};
