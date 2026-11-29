import type { EvidenceUnit } from '@/features/graph';
import { ApiError } from '@/shared/api/client';
import type { Page } from '@/shared/api/types';
import { isRecord, isUuid } from '@/shared/lib/response';
import type { ReviewAssertion } from './api';

function isEvidence(value: unknown): value is EvidenceUnit {
  if (!isRecord(value) || !isRecord(value.sourceLocation)) return false;
  const location = value.sourceLocation;
  return (
    isUuid(value.id) &&
    isUuid(value.paperId) &&
    isUuid(value.processingVersionId) &&
    typeof value.text === 'string' &&
    typeof value.checksum === 'string' &&
    ['page', 'paragraph', 'startOffset', 'endOffset'].every(
      (key) => location[key] === undefined || Number.isInteger(location[key]),
    ) &&
    (location.section === undefined || typeof location.section === 'string')
  );
}

function decodeAssertion(value: unknown): ReviewAssertion {
  const invalid = () => new ApiError('INVALID_ASSERTION_RESPONSE', 502);
  if (!isRecord(value)) throw invalid();
  // The current AI worklist uses the evidence DTO's names. Preserve its real claim ID;
  // never choose between conflicting identifiers for a curation command.
  const assertionId = value.assertionId ?? value.id;
  const predicate = value.predicate ?? value.relationType;
  if (
    !isUuid(assertionId) ||
    (value.assertionId !== undefined && value.assertionId !== assertionId) ||
    (value.id !== undefined && value.id !== assertionId) ||
    !isUuid(value.subjectEntityId) ||
    !isUuid(value.objectEntityId) ||
    typeof predicate !== 'string' ||
    !predicate.trim() ||
    (value.relationType !== undefined && value.relationType !== predicate) ||
    (value.status !== 'ACCEPTED' && value.status !== 'NEEDS_REVIEW') ||
    typeof value.valid !== 'boolean' ||
    typeof value.active !== 'boolean' ||
    (value.qualifiers !== undefined && !isRecord(value.qualifiers)) ||
    !Array.isArray(value.evidence) ||
    !value.evidence.length ||
    !value.evidence.every(isEvidence)
  )
    throw invalid();
  return {
    assertionId,
    subjectEntityId: value.subjectEntityId,
    predicate,
    objectEntityId: value.objectEntityId,
    status: value.status,
    valid: value.valid,
    active: value.active,
    ...(value.qualifiers ? { qualifiers: value.qualifiers } : {}),
    evidence: value.evidence,
  };
}

export function decodeAssertionPage(value: unknown): Page<ReviewAssertion> {
  if (!isRecord(value) || !Array.isArray(value.items) || !isRecord(value.page))
    throw new ApiError('INVALID_ASSERTION_RESPONSE', 502);
  const page = value.page;
  const nonNegativeInteger = (field: unknown): field is number =>
    typeof field === 'number' && Number.isInteger(field) && field >= 0;
  if (
    !nonNegativeInteger(page.page) ||
    !nonNegativeInteger(page.size) ||
    page.size === 0 ||
    !nonNegativeInteger(page.totalElements) ||
    !nonNegativeInteger(page.totalPages) ||
    typeof page.first !== 'boolean' ||
    typeof page.last !== 'boolean'
  )
    throw new ApiError('INVALID_ASSERTION_RESPONSE', 502);
  const items = value.items.map(decodeAssertion);
  if (new Set(items.map((item) => item.assertionId)).size !== items.length)
    throw new ApiError('INVALID_ASSERTION_RESPONSE', 502);
  return {
    items,
    page: {
      page: page.page,
      size: page.size,
      totalElements: page.totalElements,
      totalPages: page.totalPages,
      first: page.first,
      last: page.last,
    },
  };
}
