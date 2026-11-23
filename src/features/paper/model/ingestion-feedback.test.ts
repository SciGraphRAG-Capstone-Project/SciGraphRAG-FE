import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/client';
import { paperErrorTitle } from './ingestion-feedback';

describe('Paper ingestion recovery guidance', () => {
  it.each([
    ['UNSUPPORTED_SOURCE', 422, /no supported full text/],
    ['PDF_UNREADABLE', 422, /selectable text and a title/],
    ['SOURCE_RETRIEVAL_FAILED', 503, /temporarily unavailable/],
  ] as const)('explains %s without implying success', (code, status, message) => {
    expect(paperErrorTitle(new ApiError(code, status))).toMatch(message);
  });
  it('offers single ingestion when the batch operation is missing', () => {
    expect(paperErrorTitle(new ApiError('RESOURCE_NOT_FOUND', 404), true)).toMatch(
      /Add one paper at a time/,
    );
    expect(paperErrorTitle(new ApiError('RESOURCE_NOT_FOUND', 404))).toBeUndefined();
  });
  it('preserves shared permission and validation handling', () => {
    expect(paperErrorTitle(new ApiError('PERMISSION_DENIED', 403), true)).toBeUndefined();
    expect(paperErrorTitle(new ApiError('VALIDATION_ERROR', 422))).toBeUndefined();
    expect(paperErrorTitle(new Error('Network failure'))).toBeUndefined();
  });
});
