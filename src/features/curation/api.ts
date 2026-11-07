import { api, commandHeaders } from '@/shared/api/client';
import type { Envelope, Page } from '@/shared/api/types';
import type { EvidenceUnit } from '@/features/graph';
export const curationActions = [
  'MERGE_EXISTING_ENTITIES',
  'DELETE_EXISTING_ENTITY',
  'DELETE_EXISTING_RELATION',
  'ACCEPT_EXISTING_ASSERTION',
  'WITHDRAW_ACCEPTED_ASSERTION',
] as const;
export type CurationAction = (typeof curationActions)[number];
export interface ReviewAssertion {
  assertionId: string;
  subjectEntityId: string;
  predicate: string;
  objectEntityId: string;
  status: 'ACCEPTED' | 'NEEDS_REVIEW';
  valid: boolean;
  active: boolean;
  qualifiers?: Record<string, unknown>;
  evidence: EvidenceUnit[];
}
export interface CurationInput {
  actionType: CurationAction;
  targetId: string;
  mergeTargetEntityId?: string;
  reason: string;
}
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}/graph`;
export const curationKeys = {
  list: (id: string, status: string, query: string, page: number) =>
    ['project', id, 'assertions', { status, query, page }] as const,
};
export const curationApi = {
  async list(id: string, status: string, query: string, page: number) {
    return (
      await api.get<Envelope<Page<ReviewAssertion>>>(`${root(id)}/assertions`, {
        params: { status, query: query || undefined, page, size: 20 },
      })
    ).data.data;
  },
  async apply(id: string, input: CurationInput, key: string) {
    return (
      await api.post<
        Envelope<{
          actionId: string;
          status: 'APPLIED' | 'FAILED_VALIDATION' | 'FAILED_APPLICATION';
        }>
      >(`${root(id)}/curation-actions`, input, commandHeaders(key))
    ).data.data;
  },
};
