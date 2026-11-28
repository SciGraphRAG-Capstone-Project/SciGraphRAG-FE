export type AssertionStatus = 'ACCEPTED' | 'NEEDS_REVIEW';
export interface EvidenceUnit {
  id: string;
  paperId: string;
  processingVersionId: string;
  sourceLocation: {
    page?: number;
    section?: string;
    paragraph?: number;
    startOffset?: number;
    endOffset?: number;
  };
  text: string;
  checksum: string;
}
export interface ScientificAssertion {
  id: string;
  buildId: string;
  subjectEntityId: string;
  relationType: string;
  objectEntityId: string;
  status: AssertionStatus;
  valid: boolean;
  active: boolean;
  qualifiers?: Record<string, unknown>;
  evidence: EvidenceUnit[];
}
export interface EvidenceResult {
  buildId: string;
  targetType: string;
  targetId: string;
  evidence: EvidenceUnit[];
  assertions: ScientificAssertion[];
}
export interface GraphNode {
  id: string;
  buildId: string;
  nodeType: string;
  label: string;
  aliases?: string[];
  status?: 'ACTIVE' | 'NEEDS_REVIEW';
  paperMentions?: string[];
  properties?: Record<string, unknown>;
}
export interface GraphEdge {
  id: string;
  buildId: string;
  sourceId: string;
  targetId: string;
  relationType: string;
  status: AssertionStatus;
  valid: boolean;
  active: boolean;
  evidenceCount: number;
  rankingScore?: number;
}
export interface GraphResult {
  buildId: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  truncated: boolean;
}
export interface GraphQuery {
  queryType: 'SEARCH' | 'NEIGHBORHOOD';
  text?: string;
  entityIds?: string[];
  maxDepth?: number;
  maxNodes?: number;
}
export interface QaResult {
  resultId: string;
  buildId: string;
  outcome: 'ANSWERED' | 'INSUFFICIENT_EVIDENCE';
  answer?: string;
  metrics?: string[];
  datasets?: string[];
  experimentalConditions?: string[];
  qualifiers?: string[];
  uncertainty?: string;
  retrievalSummary?: Record<string, unknown>;
  citations: {
    claimId: string;
    evidenceUnitId: string;
    paperId: string;
    sourceLocation: EvidenceUnit['sourceLocation'];
  }[];
}
export interface HiddenPath {
  rank: number;
  score: number;
  explanation?: string;
  hops: {
    fromEntityId: string;
    relationType: string;
    toEntityId: string;
    assertionId: string;
    evidence: EvidenceUnit[];
  }[];
}
export interface HiddenResult {
  resultId: string;
  buildId: string;
  outcome: 'PATHS_FOUND' | 'NO_GROUNDED_PATH';
  paths: HiddenPath[];
  nextCursor?: string;
  hasMore?: boolean;
  methodId?: string;
}
