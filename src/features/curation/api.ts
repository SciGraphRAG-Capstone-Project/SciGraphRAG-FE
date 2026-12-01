import { api, commandHeaders } from '@/shared/api/client';
import type { Envelope } from '@/shared/api/types';
import type { Page } from '@/shared/api/types';
import type { EvidenceUnit } from '@/features/graph';
import { decodeAssertionPage } from './assertionResponse';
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
  context?: CurationContext;
}
export interface CurationContext {
  entityName?: string;
  mergeTargetEntityName?: string;
  relationName?: string;
  assertion?: string;
  evidence?: {
    paperTitle?: string;
    text: string;
    page?: number;
    section?: string;
  }[];
}
export type CurationApprovalStatus =
  | 'PENDING_CURATOR'
  | 'PENDING_OWNER'
  | 'APPROVED'
  | 'REJECTED';
export interface CurationRequest {
  requestId: string;
  buildId: string;
  requestedByMemberId: string;
  requestedByName: string;
  requestedByEmail: string;
  requestedByRole: 'RESEARCHER' | 'CURATOR';
  actionType: CurationAction;
  targetId: string;
  mergeTargetEntityId?: string;
  reason: string;
  context: CurationContext;
  approvalStatus: CurationApprovalStatus;
  applicationStatus:
    'RECORDED' | 'VALIDATING' | 'APPLIED' | 'FAILED_VALIDATION' | 'FAILED_APPLICATION';
  createdAt: string;
  curatorReviewedByMemberId?: string;
  curatorReviewedByName?: string;
  curatorReviewedAt?: string;
  curatorReviewReason?: string;
  reviewedByMemberId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewReason?: string;
}
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}/graph`;
export const curationKeys = {
  list: (id: string, status: string, query: string, page: number) =>
    ['project', id, 'assertions', { status, query, page }] as const,
  requests: (id: string, status: string, page: number) =>
    ['project', id, 'curation-requests', { status, page }] as const,
  myRequests: (id: string, status: string, page: number) =>
    ['project', id, 'my-curation-requests', { status, page }] as const,
};
export const curationApi = {
  async list(id: string, status: string, query: string, page: number) {
    const response = await api.get<Envelope<unknown>>(`${root(id)}/assertions`, {
      params: { status, query: query || undefined, page, size: 20 },
    });
    return decodeAssertionPage(response.data.data);
  },
  async apply(id: string, input: CurationInput, key: string) {
    return (
      await api.post<
        Envelope<{
          actionId: string;
          status:
            | 'PENDING_CURATOR_REVIEW'
            | 'PENDING_OWNER_APPROVAL'
            | 'APPLIED'
            | 'FAILED_VALIDATION'
            | 'FAILED_APPLICATION';
        }>
      >(`${root(id)}/curation-actions`, input, commandHeaders(key))
    ).data.data;
  },
  async requests(id: string, status: string, page: number) {
    return (
      await api.get<Envelope<Page<CurationRequest>>>(`${root(id)}/curation-requests`, {
        params: { status, page, size: 20 },
      })
    ).data.data;
  },
  async request(id: string, requestId: string) {
    return (
      await api.get<Envelope<CurationRequest>>(
        `${root(id)}/curation-requests/${encodeURIComponent(requestId)}`,
      )
    ).data.data;
  },
  async myRequests(id: string, status: string, page: number) {
    return (
      await api.get<Envelope<Page<CurationRequest>>>(`${root(id)}/my-curation-requests`, {
        params: { status, page, size: 20 },
      })
    ).data.data;
  },
  async myRequest(id: string, requestId: string) {
    return (
      await api.get<Envelope<CurationRequest>>(
        `${root(id)}/my-curation-requests/${encodeURIComponent(requestId)}`,
      )
    ).data.data;
  },
  async decide(
    id: string,
    requestId: string,
    input: { decision: 'APPROVE' | 'REJECT'; reason?: string },
    key: string,
  ) {
    return (
      await api.post<Envelope<{ actionId: string; status: string }>>(
        `${root(id)}/curation-requests/${encodeURIComponent(requestId)}/decision`,
        input,
        commandHeaders(key),
      )
    ).data.data;
  },
};
