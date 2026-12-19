export interface BuildInput {
  paperIds: string[];
  buildMode: 'BUILD' | 'REBUILD';
  reuseArtifactFromBuildId?: string;
}
export interface Job {
  id: string;
  projectId: string;
  requestedByMemberId: string;
  jobType: string;
  targetType: string;
  targetId: string;
  correlationId: string;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  requestedAt: string;
  failureCode?: string;
}
export interface GraphBuild {
  id: string;
  projectId: string;
  paperIds: string[];
  papers?: BuildPaper[];
  jobId: string;
  buildNumber: number;
  status: 'QUEUED' | 'RUNNING' | 'VALIDATING' | 'ACTIVE' | 'SUPERSEDED' | 'FAILED';
  active: boolean;
  createdAt: string;
  completedAt?: string;
  activatedAt?: string;
  graphSchemaVersion?: string;
  pipelineConfigId?: string;
  qualitySummary?: Record<string, unknown>;
  stageHistory?: {
    status: 'QUEUED' | 'RUNNING' | 'VALIDATING' | 'ACTIVE' | 'FAILED';
    enteredAt: string;
  }[];
}
export interface BuildPaper {
  paperId: string;
  title?: string;
  authors?: string[];
  publicationYear?: number;
  venue?: string;
  doi?: string;
  arxivId?: string;
  sourceId?: string;
  sourceSha256?: string;
  processingRunId?: string;
  processingConfigId?: string;
}
export const buildTerminal = (status: GraphBuild['status']) =>
  status === 'ACTIVE' || status === 'SUPERSEDED' || status === 'FAILED';
