import { useConfirmMutation } from '@/shared/hooks/useConfirmMutation';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Descriptions, Space, Table, Tag } from 'antd';
import { canResearch } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { paperApi, paperKeys } from '../api';
import { PaperContent } from './PaperContent';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
export function PaperDetail() {
  const project = useProject();
  const { paperId = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const confirmMutation = useConfirmMutation();
  const paper = useQuery({
    queryKey: paperKeys.detail(project.id, paperId),
    queryFn: () => paperApi.detail(project.id, paperId),
  });
  const entry = useQuery({
    queryKey: paperKeys.libraryEntry(project.id, paperId),
    queryFn: ({ signal }) => paperApi.libraryEntry(project.id, paper.data!, signal),
    enabled: Boolean(paper.data),
  });
  const versions = useQuery({
    queryKey: paperKeys.versions(project.id, paperId),
    queryFn: () => paperApi.versions(project.id, paperId),
    enabled: Boolean(paper.data),
  });
  const reprocess = useCommand(
    (_input: void, key) => paperApi.reprocess(project.id, paperId, key),
    async () => {
      await client.invalidateQueries({ queryKey: paperKeys.versions(project.id, paperId) });
    },
  );
  const unlink = useMutation({
    mutationFn: () => paperApi.unlink(project.id, paperId),
    onSuccess: async () => {
      client.removeQueries({ queryKey: paperKeys.detail(project.id, paperId) });
      await client.invalidateQueries({ queryKey: ['project', project.id, 'papers'] });
      navigate(`/projects/${project.id}/papers`);
    },
  });
  const item = paper.data;
  const source = entry.data;
  return (
    <RemoteState
      pending={paper.isPending}
      error={paper.error}
      retry={() => {
        void paper.refetch();
      }}
    >
      {item && (
        <div className="page-stack">
          <PageHeading
            title={item.title}
            description={`${item.authors?.join(', ') || 'Authors not provided'} · ${item.publicationYear ?? 'Year not provided'}`}
            actions={<Link to={`/projects/${project.id}/papers`}>Back to Library</Link>}
          />
          <section className="surface panel">
            <h2>Paper metadata</h2>
            <Descriptions
              column={{ xs: 1, md: 2 }}
              items={[
                { key: 'doi', label: 'DOI', children: item.doi || 'Not provided' },
                { key: 'arxiv', label: 'arXiv ID', children: item.arxivId || 'Not provided' },
                { key: 'venue', label: 'Venue', children: item.venue || 'Not provided' },
                { key: 'created', label: 'Created', children: displayDate(item.createdAt) },
                {
                  key: 'abstract',
                  label: 'Abstract',
                  span: 'filled',
                  children: item.abstract || 'Not provided',
                },
              ]}
            />
          </section>
          <section className="surface panel">
            <h2>Source and provenance</h2>
            <RemoteState
              pending={entry.isPending}
              error={entry.error}
              retry={() => {
                void entry.refetch();
              }}
            >
              {source ? (
                <>
                  <StatusTag value={source.status} />
                  {source.domainSoftWarning && (
                    <Alert
                      type="warning"
                      title="Domain relevance warning"
                      description={source.domainSoftWarning}
                    />
                  )}
                  <Descriptions
                    column={{ xs: 1, md: 2 }}
                    items={[
                      {
                        key: 'method',
                        label: 'Ingestion method',
                        children: displayLabel(source.provenance.ingestionMethod),
                      },
                      {
                        key: 'source',
                        label: 'Full-text source',
                        children: source.provenance.fullTextSource,
                      },
                      {
                        key: 'metadata',
                        label: 'Metadata source',
                        children: source.provenance.metadataSource,
                      },
                      {
                        key: 'retrieved',
                        label: 'Retrieved',
                        children: displayDate(source.provenance.retrievedAt),
                      },
                      {
                        key: 'sha',
                        label: 'SHA-256',
                        children: (
                          <details>
                            <summary>View checksum</summary>
                            <code className="break-text">{source.provenance.sha256}</code>
                          </details>
                        ),
                      },
                      {
                        key: 'rights',
                        label: 'Access level',
                        children: (
                          <Tag>{displayLabel(source.provenance.accessLevel ?? 'UNKNOWN')}</Tag>
                        ),
                      },
                      {
                        key: 'basis',
                        label: 'Rights basis',
                        children: source.provenance.rightsBasis,
                      },
                      {
                        key: 'terms',
                        label: 'Policy checked',
                        children: displayDate(source.provenance.termsCheckedAt),
                      },
                    ]}
                  />
                  <PaperContent item={source} />
                </>
              ) : (
                <Alert type="info" title="This Paper is not linked in the current Library." />
              )}
            </RemoteState>
          </section>
          <section className="surface panel">
            <h2>Processing history</h2>
            <RemoteState pending={versions.isPending} error={versions.error}>
              <Table
                rowKey="id"
                dataSource={versions.data ?? []}
                pagination={false}
                columns={[
                  { title: 'Version', dataIndex: 'versionNumber' },
                  {
                    title: 'Status',
                    dataIndex: 'status',
                    render: (value) => <StatusTag value={value} />,
                  },
                  { title: 'Started', dataIndex: 'createdAt', render: displayDate },
                ]}
              />
            </RemoteState>
            <p className="muted">
              Reprocessing preserves canonical identity and does not rebuild the graph.
            </p>
            <Space wrap>
              {canResearch(project, 'PAPER_REPROCESS') && (
                <Button loading={reprocess.isPending} onClick={() => reprocess.mutate()}>
                  Reprocess paper
                </Button>
              )}
              {project.currentMembership.role === 'OWNER' &&
                canResearch(project, 'PAPER_UNLINK') && (
                  <Button
                    danger
                    loading={unlink.isPending}
                    onClick={() => {
                      void confirmMutation({
                        title: 'Unlink this Paper?',
                        content:
                          'The current Library link is removed. Historical builds, evidence and provenance remain. Re-adding requires fresh ingestion.',
                        onOk: () => unlink.mutateAsync(),
                      });
                    }}
                  >
                    Unlink paper
                  </Button>
                )}
            </Space>
            <MutationFeedback
              error={reprocess.error ?? unlink.error}
              success={reprocess.isSuccess && 'Reprocessing accepted.'}
            />
          </section>
        </div>
      )}
    </RemoteState>
  );
}
