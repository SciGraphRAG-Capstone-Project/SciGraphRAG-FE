import { api, commandHeaders } from '@/shared/api/client';
import type { Domain, Envelope, Page } from '@/shared/api/types';
import type {
  Project,
  Invitation,
  InvitationPreview,
  Membership,
  PermissionDefinition,
  PermissionOverride,
  ProjectRole,
  ProjectStatus,
  OwnershipTransfer,
} from '@/entities/project/types';
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}`;
export const projectKeys = {
  all: ['projects'] as const,
  list: (status: ProjectStatus | undefined, page: number) =>
    ['projects', { status, page }] as const,
  detail: (id: string) => ['project', id] as const,
  members: (id: string, page = 0) => ['project', id, 'members', { page }] as const,
  invitations: (id: string, page = 0) => ['project', id, 'invitations', { page }] as const,
  invitationPreview: (token: string) => ['project-invitation', token, 'preview'] as const,
  permissions: (id: string) => ['project', id, 'permissions'] as const,
  pendingTransfer: (id: string) => ['project', id, 'ownership-transfer', 'pending'] as const,
};
export const projectApi = {
  async list(status?: ProjectStatus, page = 0) {
    return (
      await api.get<Envelope<Page<Project>>>('/api/v1/projects', {
        params: { status, page, size: 20 },
      })
    ).data.data;
  },
  async get(id: string) {
    return (await api.get<Envelope<Project>>(root(id))).data.data;
  },
  async domains() {
    return (await api.get<Envelope<Domain[]>>('/api/v1/research-domains')).data.data;
  },
  async create(
    input: { name: string; description?: string; researchDomainId?: string },
    key: string,
  ) {
    return (await api.post<Envelope<Project>>('/api/v1/projects', input, commandHeaders(key))).data
      .data;
  },
  async update(
    id: string,
    input: { name?: string; description?: string; researchDomainId?: string },
  ) {
    return (await api.patch<Envelope<Project>>(root(id), input)).data.data;
  },
  async lifecycle(
    id: string,
    action: 'activate' | 'archive' | 'unarchive' | 'restore' | 'recycle' | 'permanent-delete',
  ) {
    if (action === 'recycle' || action === 'permanent-delete')
      await api.delete(`${root(id)}${action === 'recycle' ? '' : '/permanent-delete'}`);
    else return (await api.post<Envelope<Project>>(`${root(id)}/${action}`)).data.data;
  },
  async members(id: string, page = 0) {
    return (
      await api.get<Envelope<Page<Membership>>>(`${root(id)}/members`, {
        params: { page, size: 20 },
      })
    ).data.data;
  },
  async permissions(id: string) {
    return (await api.get<Envelope<PermissionDefinition[]>>(`${root(id)}/permissions`)).data.data;
  },
  async invitations(id: string, page = 0) {
    return (
      await api.get<Envelope<Page<Invitation>>>(`${root(id)}/invitations`, {
        params: { page, size: 20 },
      })
    ).data.data;
  },
  async invite(
    id: string,
    input: { email: string; role: Exclude<ProjectRole, 'OWNER'> },
    key: string,
  ) {
    return (
      await api.post<Envelope<Invitation>>(`${root(id)}/invitations`, input, commandHeaders(key))
    ).data.data;
  },
  async revoke(id: string, invitationId: string) {
    await api.delete(`${root(id)}/invitations/${encodeURIComponent(invitationId)}`);
  },
  async invitationPreview(token: string) {
    return (
      await api.get<Envelope<InvitationPreview>>(
        `/api/v1/project-invitations/${encodeURIComponent(token)}`,
      )
    ).data.data;
  },
  async respond(token: string, accept: boolean) {
    const result = await api.post<Envelope<Membership | undefined>>(
      `/api/v1/project-invitations/${encodeURIComponent(token)}/${accept ? 'accept' : 'decline'}`,
    );
    return accept ? result.data.data : undefined;
  },
  async role(id: string, memberId: string, role: Exclude<ProjectRole, 'OWNER'>) {
    await api.patch(`${root(id)}/members/${encodeURIComponent(memberId)}`, { role });
  },
  async overrides(id: string, memberId: string, overrides: PermissionOverride[]) {
    await api.put(`${root(id)}/members/${encodeURIComponent(memberId)}/permission-overrides`, {
      overrides,
    });
  },
  async remove(id: string, memberId: string) {
    await api.delete(`${root(id)}/members/${encodeURIComponent(memberId)}`);
  },
  async leave(id: string) {
    await api.delete(`${root(id)}/members/me`);
  },
  async transfer(id: string, targetMemberId: string) {
    return (
      await api.post<Envelope<OwnershipTransfer>>(`${root(id)}/ownership-transfers`, {
        targetMemberId,
      })
    ).data.data;
  },
  async pendingTransfer(id: string) {
    const response = await api.get<Envelope<OwnershipTransfer | null>>(
      `${root(id)}/ownership-transfers/pending`,
    );
    return response.data.data ?? null;
  },
  async acceptTransfer(transferId: string) {
    return (
      await api.post<Envelope<OwnershipTransfer>>(
        `/api/v1/ownership-transfers/${encodeURIComponent(transferId)}/accept`,
      )
    ).data.data;
  },
  async declineTransfer(transferId: string) {
    return (
      await api.post<Envelope<OwnershipTransfer>>(
        `/api/v1/ownership-transfers/${encodeURIComponent(transferId)}/decline`,
      )
    ).data.data;
  },
  async cancelTransfer(transferId: string) {
    return (
      await api.post<Envelope<OwnershipTransfer>>(
        `/api/v1/ownership-transfers/${encodeURIComponent(transferId)}/cancel`,
      )
    ).data.data;
  },
};
