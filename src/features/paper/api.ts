import { api, commandHeaders, ApiError } from '@/shared/api/client';
import type { Envelope, Page } from '@/shared/api/types';
import type {
  Batch,
  Candidate,
  IngestionAccepted,
  PaperImport,
  PaperSearchInput,
  ProcessingVersion,
  Paper,
  PaperListOptions,
  ProjectPaper,
} from '@/entities/paper/types';
const root = (id: string) => `/api/v1/projects/${encodeURIComponent(id)}`;
export const paperKeys = {
  list: (id: string, page = 0, options: PaperListOptions = {}) =>
    ['project', id, 'papers', { page, size: 20, ...options }] as const,
  detail: (id: string, paperId: string) => ['project', id, 'papers', paperId] as const,
  libraryEntry: (id: string, paperId: string) =>
    ['project', id, 'papers', paperId, 'library-entry'] as const,
  batch: (id: string, batchId: string) => ['project', id, 'ingestion', batchId] as const,
  versions: (id: string, paperId: string) =>
    ['project', id, 'papers', paperId, 'versions'] as const,
};
export const paperApi = {
  async list(id: string, page = 0, options: PaperListOptions = {}, signal?: AbortSignal) {
    return (
      await api.get<Envelope<Page<ProjectPaper>>>(`${root(id)}/papers`, {
        params: { page, size: 20, ...options },
        signal,
      })
    ).data.data;
  },
  async detail(id: string, paperId: string) {
    return (await api.get<Envelope<Paper>>(`${root(id)}/papers/${encodeURIComponent(paperId)}`))
      .data.data;
  },
  async libraryEntry(id: string, paper: Paper, signal?: AbortSignal) {
    // Detail exposes canonical metadata; provenance belongs to the paginated Library contract.
    const query = (paper.doi || paper.arxivId || paper.externalId || paper.title).slice(0, 200);
    const options = { query, size: 100 };
    const first = await paperApi.list(id, 0, options, signal);
    const match = (items: ProjectPaper[]) =>
      items.find((item) => item.paper.id === paper.id && item.linked);
    const item = match(first.items);
    if (item) return item;
    for (let page = 1; page < first.page.totalPages; page++) {
      const next = await paperApi.list(id, page, options, signal);
      const found = match(next.items);
      if (found) return found;
      if (next.page.last) break;
    }
    return null;
  },
  async search(id: string, input: PaperSearchInput) {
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
  async upload(id: string, file: File, key: string) {
    const body = new FormData();
    body.append('file', file);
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
  async processingVersion(id: string, paperId: string, versionId: string) {
    return (
      await api.get<Envelope<ProcessingVersion>>(
        `${root(id)}/papers/${encodeURIComponent(paperId)}/processing-versions/${encodeURIComponent(versionId)}`,
      )
    ).data.data;
  },
  async reprocess(id: string, paperId: string, key: string) {
    return (
      await api.post<Envelope<ProcessingVersion>>(
        `${root(id)}/papers/${encodeURIComponent(paperId)}/processing-versions`,
        {},
        commandHeaders(key),
      )
    ).data.data;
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
