import { api, commandHeaders } from '@/shared/api/client';
import type { Envelope, Page } from '@/shared/api/types';
import type { GraphBuild, Job } from './types';
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}/graph-builds`;
export const jobKeys = {
  builds: (id: string, page = 0) => ['project', id, 'builds', { page }] as const,
  build: (id: string, buildId: string) => ['project', id, 'builds', buildId] as const,
  jobs: (projectId?: string, page = 0) =>
    projectId ? (['project', projectId, 'jobs', { page }] as const) : (['jobs', { page }] as const),
};
export const jobApi = {
  async builds(id: string, page = 0) {
    return (await api.get<Envelope<Page<GraphBuild>>>(root(id), { params: { page, size: 20 } }))
      .data.data;
  },
  async build(id: string, buildId: string) {
    return (await api.get<Envelope<GraphBuild>>(`${root(id)}/${encodeURIComponent(buildId)}`)).data
      .data;
  },
  async start(
    id: string,
    input: { paperIds: string[]; buildMode: 'BUILD' | 'REBUILD' },
    key: string,
  ) {
    return (
      await api.post<Envelope<{ graphBuild: GraphBuild; job: Job }>>(
        root(id),
        input,
        commandHeaders(key),
      )
    ).data.data;
  },
  async jobs(projectId?: string, page = 0) {
    return (
      await api.get<Envelope<Page<Job>>>('/api/v1/jobs', { params: { projectId, page, size: 20 } })
    ).data.data;
  },
};
