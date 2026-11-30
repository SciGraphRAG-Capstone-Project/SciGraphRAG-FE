import { api, ApiError, commandHeaders } from '@/shared/api/client';
import type { Envelope, Page } from '@/shared/api/types';
import type { BuildInput, GraphBuild, Job } from './types';
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}/graph-builds`;
export const jobKeys = {
  builds: (id: string, page = 0) => ['project', id, 'builds', { page }] as const,
  active: (id: string) => ['project', id, 'builds', 'active'] as const,
  build: (id: string, buildId: string) => ['project', id, 'builds', buildId] as const,
  jobs: (projectId?: string, page = 0) =>
    projectId ? (['project', projectId, 'jobs', { page }] as const) : (['jobs', { page }] as const),
};
export const jobApi = {
  async active(id: string): Promise<GraphBuild | null> {
    try {
      return (await api.get<Envelope<GraphBuild>>(`${root(id)}/active`)).data.data;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && error.code === 'RESOURCE_NOT_FOUND')
        return null;
      throw error;
    }
  },
  async builds(id: string, page = 0) {
    return (await api.get<Envelope<Page<GraphBuild>>>(root(id), { params: { page, size: 20 } }))
      .data.data;
  },
  async build(id: string, buildId: string) {
    return (await api.get<Envelope<GraphBuild>>(`${root(id)}/${encodeURIComponent(buildId)}`)).data
      .data;
  },
  async start(id: string, input: BuildInput, key: string) {
    return (
      await api.post<Envelope<{ graphBuild: GraphBuild; job: Job }>>(
        root(id),
        input,
        commandHeaders(key),
      )
    ).data.data;
  },
  async activate(id: string, buildId: string) {
    return (
      await api.post<Envelope<GraphBuild>>(`${root(id)}/${encodeURIComponent(buildId)}/activate`)
    ).data.data;
  },
  async jobs(projectId?: string, page = 0) {
    return (
      await api.get<Envelope<Page<Job>>>('/api/v1/jobs', { params: { projectId, page, size: 20 } })
    ).data.data;
  },
};
