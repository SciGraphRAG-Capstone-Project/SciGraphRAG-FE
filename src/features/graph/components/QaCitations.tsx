import { Link } from 'react-router-dom';
import { Alert } from 'antd';
import { FileTextOutlined } from '@ant-design/icons';
import { isRecord, isUuid } from '@/shared/lib/response';

function citationDetails(value: unknown) {
  const citation = isRecord(value) ? value : {};
  const location = isRecord(citation.sourceLocation) ? citation.sourceLocation : {};
  const page =
    Number.isInteger(location.page) && Number(location.page) > 0 ? location.page : undefined;
  const section = typeof location.section === 'string' ? location.section.trim() : '';
  const paragraph =
    Number.isInteger(location.paragraph) && Number(location.paragraph) > 0
      ? location.paragraph
      : undefined;
  const hasOffsets =
    Number.isInteger(location.startOffset) &&
    Number(location.startOffset) >= 0 &&
    Number.isInteger(location.endOffset) &&
    Number(location.endOffset) > Number(location.startOffset);
  return {
    paperId: isUuid(citation.paperId) ? citation.paperId : undefined,
    evidenceAvailable: isUuid(citation.claimId) && isUuid(citation.evidenceUnitId),
    locationAvailable: Boolean(page || section || paragraph || hasOffsets),
    label: [
      page ? `Page ${page}` : '',
      section,
      paragraph ? `Paragraph ${paragraph}` : '',
      hasOffsets ? `Characters ${location.startOffset}–${location.endOffset}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

export function QaCitations({ projectId, citations }: { projectId: string; citations: unknown }) {
  const sources = Array.isArray(citations) ? citations.map(citationDetails) : [];
  const incomplete =
    !sources.length ||
    sources.some(
      (source) => !source.paperId || !source.evidenceAvailable || !source.locationAvailable,
    );
  return (
    <>
      {incomplete && (
        <Alert
          role="alert"
          showIcon
          type="warning"
          title="Some citation details are unavailable"
          description="The service did not return complete evidence references or source locations. Use the available source papers to check the answer."
        />
      )}
      <ol className="citation-list">
        {sources.map((source, index) => (
          <li key={index}>
            {source.paperId ? (
              <Link
                className="citation-link"
                to={`/projects/${projectId}/papers/${source.paperId}`}
              >
                <FileTextOutlined /> Source {index + 1} · Open source paper
              </Link>
            ) : (
              <span>Source {index + 1} · Source paper unavailable</span>
            )}
            {source.label && <span> · {source.label}</span>}
            {!source.evidenceAvailable && (
              <p className="muted small">Exact evidence reference unavailable.</p>
            )}
            {!source.locationAvailable && (
              <p className="muted small">Source location unavailable.</p>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}
