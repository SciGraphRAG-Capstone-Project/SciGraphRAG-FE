export type FindingResultType = 'SCIENTIFIC_QA' | 'HIDDEN_PATH';
export interface SaveFindingInput {
  resultType: FindingResultType;
  resultReferenceId: string;
  title?: string;
  pathRank?: number;
}
export interface Finding {
  findingId: string;
  projectId: string;
  resultType: FindingResultType;
  title?: string;
  snapshot: Record<string, unknown>;
  currentValidity: 'STILL_SUPPORTED' | 'NO_LONGER_SUPPORTED' | 'UNABLE_TO_VERIFY';
  validityCheckedAt?: string;
  createdAt: string;
  savedByName?: string;
  savedByEmail?: string;
}
