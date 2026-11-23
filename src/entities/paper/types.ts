export type ContentAccess = 'METADATA_ONLY' | 'PREVIEW_ONLY' | 'DOWNLOAD_ALLOWED';
export type PaperDiscoverySource = 'SEMANTIC_SCHOLAR';
export interface PaperSearchInput {
  query: string;
  yearFrom?: number;
  yearTo?: number;
  sources?: [] | [PaperDiscoverySource];
}
export type PaperStatus = 'STAGED' | 'VALIDATING' | 'READY' | 'PARTIAL' | 'FAILED' | 'CANCELLED';
export interface Paper {
  id: string;
  projectId: string;
  sourceType: 'UPLOAD' | PaperDiscoverySource;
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
  method: string;
  status: PaperStatus;
}
export interface ProcessingVersion {
  id: string;
  paperId: string;
  versionNumber: number;
  jobId: string;
  status: 'QUEUED' | 'RUNNING' | 'READY' | 'PARTIAL' | 'FAILED';
  qualitySummary?: Record<string, unknown>;
  createdAt: string;
}
export const batchTerminal = (status: Batch['status']) =>
  !['QUEUED', 'RUNNING', 'CANCEL_REQUESTED'].includes(status);
