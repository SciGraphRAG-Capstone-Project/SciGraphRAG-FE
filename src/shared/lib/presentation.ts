const labels: Record<string, string> = {
  UPLOAD_PDF: 'Uploaded PDF',
  DOI: 'DOI',
  ARXIV_ID: 'arXiv',
  SEMANTIC_SCHOLAR: 'Semantic Scholar',
  SEARCH_CANDIDATE: 'Paper search',
  QA: 'Question answering',
  GRAPH_QA: 'Question answering',
  UNKNOWN: 'Not confirmed',
};

export function displayLabel(value: string): string {
  return (
    labels[value] ??
    value
      .toLowerCase()
      .replaceAll('_', ' ')
      .replace(/^./, (c) => c.toUpperCase())
  );
}

export function displayDate(value?: string): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
