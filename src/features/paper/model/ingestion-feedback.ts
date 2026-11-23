import { ApiError } from '@/shared/api/client';

export function paperErrorTitle(error: unknown, batch = false): string | undefined {
  if (!(error instanceof ApiError)) return;
  if (batch && error.status === 404)
    return 'Batch ingestion is unavailable. Add one paper at a time.';
  switch (error.code) {
    case 'UNSUPPORTED_SOURCE':
      return 'This paper has no supported full text. Try an eligible arXiv paper or upload a PDF you may share.';
    case 'PDF_UNREADABLE':
      return 'The PDF could not be read. Choose a valid PDF with selectable text and a title.';
    case 'SOURCE_RETRIEVAL_FAILED':
      return 'The paper source is temporarily unavailable. Try again later.';
  }
}
