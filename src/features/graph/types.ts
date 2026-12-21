export type AssertionStatus = 'ACCEPTED' | 'NEEDS_REVIEW';
export interface EvidenceUnit {
  id: string;
  paperId: string;
  paperTitle?: string;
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
  target?: {
    id: string;
    name: string;
    type: string;
    aliases?: string[];
  };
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
  buildNumber?: number;
  readOnly?: boolean;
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
  offset?: number;
}
export interface QaResult {
  resultId: string;
  buildId: string;
  outcome: 'ANSWERED' | 'INSUFFICIENT_EVIDENCE';
  answer?: string;
  question?: string;
  mode?: 'PROJECT' | 'GRAPH';
  generatedAt?: string;
  metrics?: string[];
  datasets?: string[];
  experimentalConditions?: string[];
  qualifiers?: string[];
  uncertainty?: string;
  retrievalSummary?: Record<string, unknown>;
  evidencePaths?: QaEvidencePath[];
  retrievedPaths?: { hops: QaEvidencePath[] }[];
  projectSources?: {
    paperId: string;
    title: string;
    publicationYear?: number;
    doi?: string;
    arxivId?: string;
    excerpts?: { paperId: string; title: string; page?: number; section?: string; text: string }[];
  }[];
  citations: {
    claimId: string;
    evidenceUnitId: string;
    paperId: string;
    sourceLocation: EvidenceUnit['sourceLocation'];
  }[];
}
export interface QaEvidencePath {
  claimId: string;
  fromEntityId?: string;
  fromEntity: string;
  relation: string;
  toEntityId?: string;
  toEntity: string;
  evidence: EvidenceUnit[];
}
export interface ChatMessage {
  messageId: string;
  sequence: number;
  role: 'USER' | 'ASSISTANT';
  content: string;
  resultId?: string;
  result?: QaResult;
  inherited?: boolean;
  createdAt: string;
}
export interface ChatSession {
  sessionId: string;
  projectId: string;
  buildId: string;
  buildNumber: number;
  title: string;
  status: 'ACTIVE' | 'ARCHIVED';
  forkedFromSessionId?: string;
  busy: boolean;
  readOnly: boolean;
  messageCount: number;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}
export interface HiddenPath {
  rank: number;
  score: number;
  scoreMethod?: string;
  explanation?: string;
  hops: {
    fromEntityId: string;
    fromEntity?: string;
    relationType: string;
    toEntityId: string;
    toEntity?: string;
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
