export interface Finding {
  findingId: string;
  projectId: string;
  resultType: 'SCIENTIFIC_QA' | 'HIDDEN_PATH';
  title?: string;
  snapshot: Record<string, unknown>;
  currentValidity: 'STILL_SUPPORTED' | 'NO_LONGER_SUPPORTED' | 'UNABLE_TO_VERIFY';
  validityCheckedAt?: string;
  createdAt: string;
}
