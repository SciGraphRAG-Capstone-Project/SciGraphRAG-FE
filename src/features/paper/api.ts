import { api, commandHeaders, ApiError } from '@/shared/api/client';
import type { Envelope, Page } from '@/shared/api/types';
import type {
  Batch,
  Candidate,
  ContentAccess,
  IngestionAccepted,
  PaperImport,
  ProcessingVersion,
  ProjectPaper,
} from '@/entities/paper/types';
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}`;
export const paperKeys = {
  list: (id: string, page = 0) => ['project', id, 'papers', { page }] as const,
  detail: (id: string, paperId: string) => ['project', id, 'papers', paperId] as const,
  batch: (id: string, batchId: string) => ['project', id, 'ingestion', batchId] as const,
  versions: (id: string, paperId: string) =>
    ['project', id, 'papers', paperId, 'versions'] as const,
};
export const paperApi = {
  async list(id: string, page = 0) {
    return (
      await api.get<Envelope<Page<ProjectPaper>>>(`${root(id)}/papers`, {
        params: { page, size: 20 },
      })
    ).data.data;
  },
  async detail(id: string, paperId: string) {
    return (
      await api.get<Envelope<ProjectPaper>>(`${root(id)}/papers/${encodeURIComponent(paperId)}`)
    ).data.data;
  },
  async search(
    id: string,
    input: { query: string; yearFrom?: number; yearTo?: number; sources?: string[] },
  ) {
    return (await api.post<Envelope<Candidate[]>>(`${root(id)}/paper-searches`, input)).data.data;
  },
  async ingest(id: string, input: PaperImport, key: string) {
    return (
      await api.post<Envelope<IngestionAccepted>>(
        `${root(id)}/papers/import`,
        input,
        commandHeaders(key),
      )
    ).data.data;
  },
  async upload(
    id: string,
    file: File,
    attestation: {
      statementVersion: string;
      accepted: true;
      requestedAccessLevel: Exclude<ContentAccess, 'METADATA_ONLY'>;
    },
    key: string,
  ) {
    const body = new FormData();
    body.append('file', file);
    body.append(
      'rightsAttestation',
      new Blob([JSON.stringify(attestation)], { type: 'application/json' }),
    );
    return (
      await api.post<Envelope<IngestionAccepted>>(
        `${root(id)}/papers/upload`,
        body,
        commandHeaders(key),
      )
    ).data.data;
  },
  async startBatch(id: string, items: PaperImport[], key: string) {
    return (
      await api.post<Envelope<Batch>>(
        `${root(id)}/paper-ingestion-batches`,
        { items },
        commandHeaders(key),
      )
    ).data.data;
  },
  async batch(id: string, batchId: string) {
    return (
      await api.get<Envelope<Batch>>(
        `${root(id)}/paper-ingestion-batches/${encodeURIComponent(batchId)}`,
      )
    ).data.data;
  },
  async cancel(id: string, batchId: string) {
    return (
      await api.post<Envelope<Batch>>(
        `${root(id)}/paper-ingestion-batches/${encodeURIComponent(batchId)}/cancel`,
      )
    ).data.data;
  },
  async unlink(id: string, paperId: string) {
    await api.delete(`${root(id)}/papers/${encodeURIComponent(paperId)}`);
  },
  async versions(id: string, paperId: string) {
    return (
      await api.get<Envelope<ProcessingVersion[]>>(
        `${root(id)}/papers/${encodeURIComponent(paperId)}/processing-versions`,
      )
    ).data.data;
  },
  async reprocess(id: string, paperId: string, key: string) {
    await api.post(
      `${root(id)}/papers/${encodeURIComponent(paperId)}/processing-versions`,
      {},
      commandHeaders(key),
    );
  },
  async content(id: string, paperId: string, download: boolean) {
    const blob = (
      await api.get<Blob>(
        `${root(id)}/papers/${encodeURIComponent(paperId)}/content/${download ? 'download' : 'preview'}`,
        { responseType: 'blob' },
      )
    ).data;
    if (blob.type.split(';')[0].toLowerCase() !== 'application/pdf')
      throw new ApiError('INVALID_CONTENT_RESPONSE', 502);
    return blob;
  },
};
