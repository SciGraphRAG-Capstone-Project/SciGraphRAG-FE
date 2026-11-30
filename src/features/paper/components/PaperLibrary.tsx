import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Grid, Space, Table, Tag } from 'antd';
import { canResearch } from '@/entities/project/types';
import {
  batchTerminal,
  paperProcessing,
  type Batch,
  type PaperLibraryFilters,
  type ProjectPaper,
} from '@/entities/paper/types';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { paperApi, paperKeys } from '../api';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayLabel } from '@/shared/lib/presentation';
import { AddPapers } from './AddPapers';
import { paperErrorTitle } from '../model/ingestion-feedback';
import { ApiError } from '@/shared/api/client';
import { LibraryFilters } from './LibraryFilters';
import { PaperReadiness } from './PaperReadiness';

export function PaperLibrary() {
  const screens = Grid.useBreakpoint();
  const project = useProject();
  const client = useQueryClient();
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<PaperLibraryFilters>({});
  const [batchId, setBatchId] = useState<string>();
  const query = useQuery({
    queryKey: paperKeys.list(project.id, page, filters),
    queryFn: ({ signal }) => paperApi.list(project.id, page, filters, signal),
    refetchInterval: (q) =>
      q.state.dataUpdateCount < 150 &&
      q.state.data?.items.some((item) => paperProcessing(item.status))
        ? 2000
        : false,
    refetchIntervalInBackground: false,
  });
  const batchQuery = useQuery({
    queryKey: paperKeys.batch(project.id, batchId ?? ''),
    queryFn: () => paperApi.batch(project.id, batchId!),
    enabled: Boolean(batchId),
    refetchInterval: (q) =>
      q.state.data && !batchTerminal(q.state.data.status) && q.state.dataUpdateCount < 150
        ? 2000
        : false,
    refetchIntervalInBackground: false,
  });
  const cancel = useMutation({
    mutationFn: () => paperApi.cancel(project.id, batchId!),
    onSuccess: (result) => client.setQueryData(paperKeys.batch(project.id, result.batchId), result),
  });
  const batchStatus = batchQuery.data?.status;
  useEffect(() => {
    if (batchStatus && batchTerminal(batchStatus))
      void client.invalidateQueries({ queryKey: ['project', project.id, 'papers'] });
  }, [batchStatus, client, project.id]);

  return (
    <div className="page-stack paper-library-page">
      <PageHeading
        title="Project paper library"
        description="Validated full-text sources and provenance, directly within your Project."
        actions={<AddPapers onBatchAccepted={(batch) => setBatchId(batch.batchId)} />}
      />
      <LibraryFilters
        onApply={(next) => {
          setFilters(next);
          setPage(0);
        }}
      />
      <div className="collection-summary">
        <span>
          <strong>{query.data?.page.totalElements ?? '—'}</strong> source papers
        </span>
        <p className="muted small">Search and combine filters to find sources in this Project.</p>
      </div>
      <RemoteState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        <Table<ProjectPaper>
          className="surface mobile-friendly-table"
          rowKey={(item) => item.paper.id}
          dataSource={query.data?.items ?? []}
          scroll={screens.md ? { x: 650 } : undefined}
          pagination={{
            current: page + 1,
            pageSize: 20,
            total: query.data?.page.totalElements ?? 0,
            showSizeChanger: false,
            onChange: (next) => setPage(next - 1),
          }}
          columns={[
            {
              title: 'Paper',
              render: (_, item) => (
                <>
                  <Link
                    className="record-title"
                    to={`/projects/${project.id}/papers/${item.paper.id}`}
                  >
                    {item.paper.title}
                  </Link>
                  <p className="muted small">
                    {item.paper.authors?.join(', ') || 'Authors not provided'} ·{' '}
                    {item.paper.publicationYear ?? 'Year not provided'}
                  </p>
                  <div className="mobile-row-meta">
                    <PaperReadiness status={item.status} />
                    {item.domainSoftWarning && <Tag color="warning">Domain warning</Tag>}
                    <span>
                      {displayLabel(item.provenance.accessLevel ?? 'UNKNOWN')} ·{' '}
                      {displayLabel(item.provenance.ingestionMethod)}
                    </span>
                  </div>
                </>
              ),
            },
            {
              title: 'Status',
              responsive: ['md'],
              dataIndex: 'status',
              render: (_, item) => (
                <>
                  <PaperReadiness status={item.status} />
                  {item.domainSoftWarning && <Tag color="warning">Domain warning</Tag>}
                </>
              ),
            },
            {
              title: 'Content access',
              responsive: ['md'],
              render: (_, item) => (
                <Tag>{displayLabel(item.provenance.accessLevel ?? 'UNKNOWN')}</Tag>
              ),
            },
            {
              title: 'Source',
              responsive: ['md'],
              render: (_, item) => displayLabel(item.provenance.ingestionMethod),
            },
          ]}
        />
      </RemoteState>
      {batchId && (
        <section className="surface panel">
          <h2>Ingestion progress</h2>
          <RemoteState
            pending={batchQuery.isPending}
            error={batchQuery.error}
            retry={() => {
              void batchQuery.refetch();
            }}
          >
            {batchQuery.data && <BatchProgress batch={batchQuery.data} />}
          </RemoteState>
          <Space wrap>
            <Button
              onClick={() => {
                void batchQuery.refetch();
              }}
            >
              Refresh progress
            </Button>
            {batchQuery.data &&
              !batchTerminal(batchQuery.data.status) &&
              canResearch(project, 'PAPER_INGEST_CANCEL') && (
                <Button
                  loading={cancel.isPending}
                  disabled={batchQuery.data.status === 'CANCEL_REQUESTED'}
                  onClick={() => cancel.mutate()}
                >
                  Request cancellation
                </Button>
              )}
          </Space>
          <MutationFeedback error={cancel.error} />
        </section>
      )}
    </div>
  );
}
function BatchProgress({ batch }: { batch: Batch }) {
  return (
    <>
      <p>
        <StatusTag value={batch.status} /> {batch.completedItems} of {batch.totalItems} complete
      </p>
      {batch.status === 'CANCEL_REQUESTED' && (
        <p>Cancellation is pending. Items already finalizing may complete safely.</p>
      )}
      <Table
        rowKey="itemId"
        dataSource={batch.items}
        pagination={false}
        scroll={{ x: 500 }}
        columns={[
          { title: 'Reference', dataIndex: 'reference' },
          { title: 'Status', dataIndex: 'status' },
          {
            title: 'Outcome',
            render: (_, item) =>
              item.outcomeCode
                ? (paperErrorTitle(new ApiError(item.outcomeCode)) ??
                  'No additional details available.')
                : '—',
          },
        ]}
      />
    </>
  );
}
export { PaperContent } from './PaperContent';
