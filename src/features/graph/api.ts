import { api, commandHeaders } from '@/shared/api/client';
import type { Envelope } from '@/shared/api/types';
import type { EvidenceResult, GraphQuery, GraphResult, HiddenResult, QaResult } from './types';
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}/graph`;
export const graphKeys = {
  query: (id: string, input?: GraphQuery) => ['project', id, 'graph', input ?? null] as const,
  evidence: (id: string, kind: 'entities' | 'relations', targetId: string, buildId: string) =>
    ['project', id, 'graph', buildId, kind, targetId, 'evidence'] as const,
};
export const graphApi = {
  async query(id: string, input: GraphQuery, signal?: AbortSignal) {
    return (await api.post<Envelope<GraphResult>>(`${root(id)}/query`, input, { signal })).data
      .data;
  },
  async evidence(id: string, kind: 'entities' | 'relations', targetId: string) {
    return (
      await api.get<Envelope<EvidenceResult>>(
        `${root(id)}/${kind}/${encodeURIComponent(targetId)}/evidence`,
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
