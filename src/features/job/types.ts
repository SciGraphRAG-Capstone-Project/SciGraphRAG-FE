export interface BuildInput {
  paperIds: string[];
  buildMode: 'BUILD' | 'REBUILD';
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
export const buildTerminal = (status: GraphBuild['status']) =>
  status === 'ACTIVE' || status === 'SUPERSEDED' || status === 'FAILED';
