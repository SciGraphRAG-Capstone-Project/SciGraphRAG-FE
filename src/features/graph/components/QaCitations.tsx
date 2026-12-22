import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Spin } from 'antd';
import { FileTextOutlined } from '@ant-design/icons';
import { can, useProject } from '@/entities/project';
import { isRecord, isUuid } from '@/shared/lib/response';
import { graphApi, graphKeys } from '../api';
import { SourceEvidence } from './SourceEvidence';

interface Citation {
  claimId?: string;
  evidenceUnitId?: string;
  paperId?: string;
  paperTitle?: string;
}

function citationDetails(value: unknown): Citation {
  const citation = isRecord(value) ? value : {};
  return {
    claimId: isUuid(citation.claimId) ? citation.claimId : undefined,
    evidenceUnitId: isUuid(citation.evidenceUnitId) ? citation.evidenceUnitId : undefined,
    paperId: isUuid(citation.paperId) ? citation.paperId : undefined,
    paperTitle: typeof citation.paperTitle === 'string' ? citation.paperTitle.trim() : undefined,
  };
}

function CitationItem({
  citation,
  index,
  projectId,
  buildId,
  canViewEvidence,
}: {
  citation: Citation;
  index: number;
  projectId: string;
  buildId: string;
  canViewEvidence: boolean;
}) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: citation.claimId
      ? graphKeys.evidence(projectId, 'relations', citation.claimId, buildId)
      : ['citation', projectId, buildId, index],
    queryFn: () => graphApi.evidence(projectId, 'relations', citation.claimId!, buildId),
    enabled: open && canViewEvidence && Boolean(citation.claimId),
    retry: false,
  });
  const evidence = query.data?.evidence.find(
    (item) => item.id === citation.evidenceUnitId && item.paperId === citation.paperId,
  );
  const paperLink = citation.paperId
    ? `/projects/${projectId}/papers/${citation.paperId}`
    : undefined;

  return (
    <li>
      <button
        type="button"
        className="citation-summary"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <FileTextOutlined />
        <span>
          <strong>Source {index + 1}</strong>
          <span className="citation-paper-name">{citation.paperTitle || 'Source paper'}</span>
        </span>
        <span className="citation-expand-label">{open ? 'Hide excerpt' : 'View excerpt'}</span>
      </button>
      {open && (
        <div className="citation-excerpt">
          {!canViewEvidence ? (
            <p className="muted small">You do not have permission to view graph evidence.</p>
          ) : !citation.claimId || !citation.evidenceUnitId ? (
            <p className="muted small">An exact excerpt is not available for this source.</p>
          ) : query.isPending ? (
            <p className="muted small">
              <Spin size="small" /> Loading source excerpt…
            </p>
          ) : query.isError || !evidence ? (
            <p className="muted small">This source excerpt could not be loaded.</p>
          ) : (
            <SourceEvidence items={[evidence]} />
          )}
          {paperLink && !evidence && (
            <Link className="citation-paper-link" to={paperLink}>
              Open full paper
            </Link>
          )}
        </div>
      )}
    </li>
  );
}

export function QaCitations({
  projectId,
  buildId,
  citations,
}: {
  projectId: string;
  buildId: string;
  citations: unknown;
}) {
  const project = useProject();
  const sources = Array.isArray(citations) ? citations.map(citationDetails) : [];
  const unique = sources.filter(
    (source, index) =>
      sources.findIndex(
        (candidate) =>
          candidate.paperId === source.paperId &&
          candidate.evidenceUnitId === source.evidenceUnitId,
      ) === index,
  );
  const incomplete =
    !unique.length || unique.some((source) => !source.paperId || !source.evidenceUnitId);

  return (
    <>
      {incomplete && (
        <Alert
          role="alert"
          showIcon
          type="warning"
          title="Some source excerpts are unavailable"
          description="The service did not return complete evidence references for every source."
        />
      )}
      <ol className="citation-list">
        {unique.map((source, index) => (
          <CitationItem
            key={`${source.claimId ?? 'unknown'}:${source.evidenceUnitId ?? index}`}
            citation={source}
            index={index}
            projectId={projectId}
            buildId={buildId}
            canViewEvidence={can(project, 'GRAPH_EVIDENCE_VIEW')}
          />
        ))}
      </ol>
    </>
  );
}
