import { api, commandHeaders } from '@/shared/api/client';
import type { Domain, Envelope, Page, User } from '@/shared/api/types';
import type {
  AuditFilters,
  AuditPage,
  CreateDomainInput,
  DomainInput,
  DomainOntology,
  OntologyImportInput,
  OntologyInput,
} from './types';
const domainsPath = '/api/v1/admin/research-domains';
const domainPath = (id: string) => `${domainsPath}/${encodeURIComponent(id)}`;
const releasePath = (id: string, version: string) =>
  `${domainPath(id)}/ontology/${encodeURIComponent(version)}`;
export const adminKeys = {
  all: ['admin'] as const,
  overview: ['admin', 'overview'] as const,
  domains: ['admin', 'domains'] as const,
  ontology: (id: string) => ['admin', 'ontology', id] as const,
  audit: ['admin', 'audit'] as const,
};
export const adminApi = {
  async overview() {
    return (
      await api.get<
        Envelope<{
          accounts: number;
          activeAccounts: number;
          suspendedAccounts: number;
          projects: number;
          activeProjects: number;
          papers: number;
          papersWithoutAbstract: number;
          builds: number;
          activeBuilds: number;
          runningJobs: number;
          failedJobsLast7Days: number;
        }>
      >('/api/v1/admin/overview')
    ).data.data;
  },
  async domains() {
    return (await api.get<Envelope<Domain[]>>(domainsPath)).data.data;
  },
  async createDomain(input: CreateDomainInput, key: string) {
    return (await api.post<Envelope<Domain>>(domainsPath, input, commandHeaders(key))).data.data;
  },
  async updateDomain(id: string, input: DomainInput) {
    return (await api.patch<Envelope<Domain>>(domainPath(id), input)).data.data;
  },
  async domainStatus(id: string, status: Domain['status']) {
    return (await api.patch<Envelope<Domain>>(`${domainPath(id)}/status`, { status })).data.data;
  },
  async ontology(id: string, releaseVersion?: string) {
    return (
      await api.get<Envelope<DomainOntology>>(`${domainPath(id)}/ontology`, {
        params: { releaseVersion },
      })
    ).data.data;
  },
  async createRelease(id: string, input: OntologyInput, key: string) {
    return (
      await api.post<Envelope<DomainOntology>>(
        `${domainPath(id)}/ontology/releases`,
        input,
        commandHeaders(key),
      )
    ).data.data;
  },
  async releases(id: string) {
    return (await api.get<Envelope<DomainOntology[]>>(`${domainPath(id)}/ontology/releases`)).data
      .data;
  },
  async updateRelease(id: string, input: OntologyInput) {
    return (await api.put<Envelope<DomainOntology>>(releasePath(id, input.releaseVersion), input))
      .data.data;
  },
  async importTypes(id: string, version: string, input: OntologyImportInput, key: string) {
    return (
      await api.post<Envelope<DomainOntology>>(
        `${releasePath(id, version)}/import`,
        input,
        commandHeaders(key),
      )
    ).data.data;
  },
  async deleteRelease(id: string, version: string) {
    await api.delete(releasePath(id, version));
  },
  async publishRelease(id: string, version: string) {
    return (await api.post<Envelope<DomainOntology>>(`${releasePath(id, version)}/publish`)).data
      .data;
  },
  async releaseStatus(id: string, version: string, status: 'PUBLISHED' | 'INACTIVE') {
    return (
      await api.patch<Envelope<DomainOntology>>(`${releasePath(id, version)}/status`, { status })
    ).data.data;
  },
  async restore(id: string) {
    return (await api.post<Envelope<User>>(`/api/v1/admin/users/${encodeURIComponent(id)}/restore`))
      .data.data;
  },
  async audit(page = 0, filters: AuditFilters = {}) {
    return (
      await api.get<Envelope<AuditPage>>('/api/v1/admin/audit-events', {
        params: { page, size: 20, ...filters },
      })
    ).data.data;
  },
  async users(page = 0, status?: User['status']) {
    return (
      await api.get<Envelope<Page<User>>>('/api/v1/admin/users', {
        params: { page, size: 20, status },
      })
    ).data.data;
  },
  async deletedUsers(page = 0) {
    return (
      await api.get<Envelope<Page<User>>>('/api/v1/admin/users/deleted', {
        params: { page, size: 20 },
      })
    ).data.data;
  },
  async status(id: string, status: 'ACTIVE' | 'SUSPENDED', reason: string) {
    return (
      await api.patch<Envelope<User>>(`/api/v1/admin/users/${encodeURIComponent(id)}/status`, {
        status,
        reason,
      })
    ).data.data;
  },
  async remove(id: string) {
    await api.delete(`/api/v1/admin/users/${encodeURIComponent(id)}`);
  },
};
