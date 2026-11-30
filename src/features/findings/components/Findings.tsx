import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Table, Tag, Tooltip } from 'antd';
import { ArrowRightOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { findingApi, findingKeys } from '../api';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
import { hasSavedSnapshot } from '../snapshot';
import type { HiddenPath, QaResult } from '@/features/graph/types';
import { SourceEvidence } from '@/features/graph/components/SourceEvidence';
import {
  EvidencePaperPreview,
  type EvidencePaperPreviewValue,
} from '@/features/graph/components/EvidencePaperPreview';
export function FindingList() {
  const project = useProject();
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: findingKeys.list(project.id, page),
    queryFn: () => findingApi.list(project.id, page),
  });
  return (
    <div className="page-stack">
      <PageHeading
        title="Research findings"
        description="Project-shared historical results. Opening a Finding preserves its original snapshot."
      />
      <RemoteState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        <Table
          className="surface"
          scroll={{ x: 480 }}
          rowKey="findingId"
          dataSource={query.data?.items ?? []}
          pagination={{
            current: page + 1,
            pageSize: 20,
            total: query.data?.page.totalElements ?? 0,
            showSizeChanger: false,
            onChange: (value) => setPage(value - 1),
          }}
          columns={[
            {
              title: 'Finding',
              render: (_, item) => (
                <Link to={`/projects/${project.id}/findings/${item.findingId}`}>
                  {item.title || item.resultType}
                </Link>
              ),
            },
            { title: 'Result type', dataIndex: 'resultType', render: displayLabel },
            {
              title: 'Saved by',
              render: (_, item) => item.savedByName || item.savedByEmail || 'Project member',
            },
            { title: 'Saved', dataIndex: 'createdAt', render: displayDate },
          ]}
        />
      </RemoteState>
    </div>
  );
}
export function FindingDetail() {
  const project = useProject();
  const { findingId = '' } = useParams();
  const query = useQuery({
    queryKey: findingKeys.detail(project.id, findingId),
    queryFn: () => findingApi.get(project.id, findingId),
    staleTime: 0,
  });
  const item = query.data;
  return (
    <RemoteState
      pending={query.isPending}
      error={query.error}
      retry={() => {
        void query.refetch();
      }}
    >
      {item && (
        <div className="page-stack research-reading-page">
          <PageHeading
            title={item.title || 'Research finding'}
            description={`Saved ${displayDate(item.createdAt)}${item.savedByName ? ` by ${item.savedByName}` : ''} · Shared within this Project`}
            actions={<Link to={`/projects/${project.id}/findings`}>All Findings</Link>}
          />
          <section className="surface panel">
            <h2>Original saved snapshot</h2>
            {hasSavedSnapshot(item.snapshot) ? (
              <FindingSnapshot
                projectId={project.id}
                resultType={item.resultType}
                snapshot={item.snapshot}
              />
            ) : (
              <Alert
                role="alert"
                showIcon
                type="warning"
                title="Saved snapshot unavailable"
                description="The Finding record exists, but the service did not return its original research content. Try loading this record again."
                action={
                  <Button loading={query.isFetching} onClick={() => void query.refetch()}>
                    Reload finding
                  </Button>
                }
              />
            )}
          </section>
        </div>
      )}
    </RemoteState>
  );
}

function FindingSnapshot({
  projectId,
  resultType,
  snapshot,
}: {
  projectId: string;
  resultType: 'SCIENTIFIC_QA' | 'HIDDEN_PATH';
  snapshot: Record<string, unknown>;
}) {
  const [preview, setPreview] = useState<EvidencePaperPreviewValue>();
  if (resultType === 'HIDDEN_PATH') {
    const paths = Array.isArray(snapshot.paths) ? (snapshot.paths as HiddenPath[]) : [];
    if (!paths.length) return <Alert type="info" title="No saved path is available" />;
    return (
      <div className="finding-snapshot-view">
        {paths.map((path) => (
          <article className="path-result finding-path" key={path.rank}>
            <header className="path-result-header">
              <div className="path-result-title">
                <Tag color="green">Saved path {path.rank}</Tag>
                <h2>{path.hops.length} evidence-backed hops</h2>
              </div>
              <div className="finding-metric">
                <span>Ranking score {path.score.toFixed(3)}</span>
                <InfoHint text="Combined from 25% normalized flow, 50% semantic relevance and 25% evidence quality." />
              </div>
            </header>
            <FindingPathChain path={path} />
            {path.explanation && <p className="path-explanation">{path.explanation}</p>}
            <div className="path-details">
              {path.hops.map((hop, index) => (
                <section className="path-hop-detail" key={`${hop.assertionId}:${index}`}>
                  <div className="path-hop-heading">
                    <span className="path-hop-number">Hop {index + 1}</span>
                    <h3>
                      {hop.fromEntity ?? `Entity ${index + 1}`}
                      <span>{displayLabel(hop.relationType)}</span>
                      {hop.toEntity ?? `Entity ${index + 2}`}
                    </h3>
                  </div>
                  <SourceEvidence
                    items={hop.evidence}
                    paperFocus
                    onPaperPreview={(evidence) =>
                      setPreview({
                        evidence,
                        fromEntity: hop.fromEntity ?? `Entity ${index + 1}`,
                        relation: displayLabel(hop.relationType),
                        toEntity: hop.toEntity ?? `Entity ${index + 2}`,
                        hopNumber: index + 1,
                      })
                    }
                  />
                </section>
              ))}
            </div>
          </article>
        ))}
        <EvidencePaperPreview value={preview} onClose={() => setPreview(undefined)} />
      </div>
    );
  }

  const qa = snapshot as unknown as QaResult;
  return (
    <div className="finding-snapshot-view">
      {qa.question && (
        <section className="finding-question">
          <div className="finding-section-heading">
            <h2>Research question</h2>
            <InfoHint text="The exact user question recorded when this answer was generated." />
          </div>
          <p>{qa.question}</p>
          <div className="finding-context-meta">
            <Tag color={qa.mode === 'PROJECT' ? 'blue' : 'green'}>
              {qa.mode === 'PROJECT' ? 'Project information' : 'Graph exploration'}
            </Tag>
            {qa.generatedAt && <span>Answered {displayDate(qa.generatedAt)}</span>}
          </div>
        </section>
      )}
      <section className="finding-answer-summary">
        <div className="finding-section-heading">
          <h2>Evidence-grounded answer</h2>
          <InfoHint text="This answer is the immutable text saved when the finding was created." />
        </div>
        {qa.answer ? (
          <p className="answer-text">{removeInternalCitationIds(qa.answer)}</p>
        ) : (
          <p>No answer was recorded.</p>
        )}
        <FindingAnswerMetadata result={qa} />
      </section>
      {qa.projectSources?.length ? (
        <section className="finding-project-sources">
          <div className="finding-section-heading">
            <h2>Project sources used</h2>
            <InfoHint text="Papers in the graph build supplied as authoritative Project context." />
          </div>
          <div className="finding-source-grid">
            {qa.projectSources.map((source) => (
              <Link key={source.paperId} to={`/projects/${projectId}/papers/${source.paperId}`}>
                {source.title}
                {source.publicationYear ? ` (${source.publicationYear})` : ''}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {qa.evidencePaths?.map((path, index) => (
        <section className="path-hop-detail" key={`${path.claimId}:${index}`}>
          <div className="path-hop-heading">
            <span className="path-hop-number">Hop {index + 1}</span>
            <h3>
              {path.fromEntity}
              <span>{displayLabel(path.relation)}</span>
              {path.toEntity}
            </h3>
          </div>
          <SourceEvidence
            items={path.evidence}
            paperFocus
            onPaperPreview={(evidence) =>
              setPreview({
                evidence,
                fromEntity: path.fromEntity,
                relation: displayLabel(path.relation),
                toEntity: path.toEntity,
                hopNumber: index + 1,
              })
            }
          />
        </section>
      ))}
      {!qa.evidencePaths?.length && (
        <Alert
          type="info"
          title="This historical answer predates structured evidence paths"
          description="Its source references remain preserved, but entity and relation labels were not recorded in the original snapshot."
        />
      )}
      <EvidencePaperPreview value={preview} onClose={() => setPreview(undefined)} />
    </div>
  );
}

function FindingPathChain({ path }: { path: HiddenPath }) {
  return (
    <div className="path-chain" aria-label="Saved hidden connection path">
      {path.hops.map((hop, index) => (
        <span className="path-chain-segment" key={`${hop.assertionId}:chain:${index}`}>
          {index === 0 && (
            <span className="path-node">{hop.fromEntity ?? `Entity ${index + 1}`}</span>
          )}
          <span className="path-relation">
            <span>{displayLabel(hop.relationType)}</span>
            <ArrowRightOutlined />
          </span>
          <span className="path-node">{hop.toEntity ?? `Entity ${index + 2}`}</span>
        </span>
      ))}
    </div>
  );
}

function FindingAnswerMetadata({ result }: { result: QaResult }) {
  const groups = [
    ['Metrics', result.metrics],
    ['Datasets', result.datasets],
    ['Experimental conditions', result.experimentalConditions],
    ['Qualifiers', result.qualifiers],
  ] as const;
  const available = groups.filter(([, values]) => values?.length);
  if (!available.length) return null;
  return (
    <dl className="chat-answer-details">
      {available.map(([label, values]) => (
        <div key={label}>
          <dt>
            {label}{' '}
            <InfoHint text={`Recorded ${label.toLowerCase()} used to qualify the answer.`} />
          </dt>
          <dd>
            {values!.map((value) => (
              <Tag key={`${label}:${value}`}>{value}</Tag>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function InfoHint({ text }: { text: string }) {
  return (
    <Tooltip title={text}>
      <InfoCircleOutlined className="finding-info-icon" aria-label={text} />
    </Tooltip>
  );
}

function removeInternalCitationIds(value: string) {
  return value
    .replace(
      /\s*\[\s*[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\s*\]/gi,
      '',
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
}
