import { api, commandHeaders } from '@/shared/api/client';
import type { Envelope, Page } from '@/shared/api/types';
import type { Finding, SaveFindingInput } from './types';
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}/findings`;
export const findingKeys = {
  all: (id: string) => ['project', id, 'findings'] as const,
  list: (id: string, page = 0) => ['project', id, 'findings', { page }] as const,
  detail: (id: string, findingId: string) => ['project', id, 'findings', findingId] as const,
};
export const findingApi = {
  async save(id: string, input: SaveFindingInput, key: string) {
    return (await api.post<Envelope<Finding>>(root(id), input, commandHeaders(key))).data.data;
  },
  async list(id: string, page = 0) {
    return (await api.get<Envelope<Page<Finding>>>(root(id), { params: { page, size: 20 } })).data
      .data;
  },
  async get(id: string, findingId: string) {
    return (await api.get<Envelope<Finding>>(`${root(id)}/${encodeURIComponent(findingId)}`)).data
      .data;
  },
};
