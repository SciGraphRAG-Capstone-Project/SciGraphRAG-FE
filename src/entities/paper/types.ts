export type ContentAccess = 'METADATA_ONLY' | 'PREVIEW_ONLY' | 'DOWNLOAD_ALLOWED';
export type PaperDiscoverySource = 'SEMANTIC_SCHOLAR';
export interface PaperSearchInput {
  query: string;
  yearFrom?: number;
  yearTo?: number;
  sources?: [] | [PaperDiscoverySource];
}
export type PaperStatus =
  'STAGED' | 'VALIDATING' | 'PROCESSING' | 'READY' | 'PARTIAL' | 'FAILED' | 'CANCELLED';
export interface Paper {
  id: string;
  projectId: string;
  sourceType: 'UPLOAD' | PaperDiscoverySource;
  externalSource?: string;
  externalId?: string;
  title: string;
  contentSha256: string;
  doi?: string;
  arxivId?: string;
  authors?: string[];
  publicationYear?: number;
  venue?: string;
  abstract?: string;
  createdAt: string;
}
export interface PaperLibraryFilters {
  query?: string;
  publicationYear?: number;
  source?: Paper['sourceType'];
  status?: Extract<PaperStatus, 'READY' | 'PARTIAL' | 'FAILED'>;
  hasWarning?: boolean;
  sortBy?: 'ADDED_AT' | 'TITLE' | 'PUBLICATION_YEAR' | 'SOURCE' | 'STATUS';
  sortDirection?: 'ASC' | 'DESC';
}
export interface PaperListOptions extends PaperLibraryFilters {
  size?: number;
}
export interface ProjectPaper {
  paper: Paper;
  status: PaperStatus;
  linked: boolean;
  domainSoftWarning?: string;
  provenance: {
    ingestionMethod: string;
    metadataSource: string;
    fullTextSource: string;
    retrievedAt: string;
    sourceVersion?: string;
    sha256: string;
    accessLevel: ContentAccess;
    rightsBasis: string;
    termsCheckedAt: string;
    licenseId?: string;
    licenseUrl?: string;
    providerPolicyVersion?: string;
    metadataSnapshot: Record<string, unknown>;
    validationSummary: Record<string, unknown>;
    ingestionRunId: string;
  };
  addedAt: string;
}
export type ImportMethod = 'DOI' | 'ARXIV_ID' | 'SEARCH_CANDIDATE';
export interface PaperImport {
  method: ImportMethod;
  reference: string;
}
export interface Candidate {
  candidateId: string;
  title: string;
  source: PaperDiscoverySource;
  sourceReference: string;
  doi?: string;
  arxivId?: string;
  publicationYear?: number;
  fullTextAvailability?: 'AVAILABLE' | 'UNAVAILABLE' | 'UNKNOWN';
}
export interface Batch {
  batchId: string;
  projectId: string;
  status:
    | 'QUEUED'
    | 'RUNNING'
    | 'CANCEL_REQUESTED'
    | 'SUCCEEDED'
    | 'PARTIAL'
    | 'FAILED'
    | 'CANCELLED'
    | 'PARTIALLY_CANCELLED';
  totalItems: number;
  completedItems: number;
  items: {
    itemId: string;
    method: string;
    reference: string;
    status: 'CANDIDATE' | 'FETCHING' | PaperStatus;
    paperId?: string;
    outcomeCode?: string;
    message?: string;
  }[];
  createdAt: string;
  completedAt?: string;
}
export interface IngestionAccepted {
  ingestionRunId: string;
  paperId: string;
  method: string;
  status: PaperStatus;
  outcome: 'CREATED' | 'REUSED' | 'REPLAYED';
}
export interface ProcessingVersion {
  id: string;
  projectId: string;
  paperId: string;
  sourceId: string;
  versionNumber: number;
  jobId: string;
  configurationId: string;
  inputSha256: string;
  status: 'QUEUED' | 'RUNNING' | 'READY' | 'PARTIAL' | 'FAILED';
  previousProcessingVersionId?: string;
  parseArtifact: { available: boolean; sha256?: string };
  chunkArtifact: { available: boolean; sha256?: string };
  language?: string;
  machineReadable?: boolean;
  issueCodes: string[];
  createdAt: string;
  completedAt?: string;
  durationSeconds?: number;
}
export const batchTerminal = (status: Batch['status']) =>
  !['QUEUED', 'RUNNING', 'CANCEL_REQUESTED'].includes(status);
export const paperProcessing = (status: PaperStatus) =>
  status === 'STAGED' || status === 'VALIDATING' || status === 'PROCESSING';
export const paperBuildReady = (status: PaperStatus) => status === 'READY' || status === 'PARTIAL';
