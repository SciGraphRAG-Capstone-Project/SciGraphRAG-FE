import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Table } from 'antd';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { findingApi, findingKeys } from '../api';
import { RecordedValue } from '@/shared/components/RecordedValue';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
export function SaveFindingButton() {
  return (
    <div className="save-finding-state">
      <Button disabled>Save research finding</Button>
      <span className="muted small">Saving new findings is not available yet.</span>
    </div>
  );
}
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
            description={`Saved ${displayDate(item.createdAt)} · Shared within this Project`}
            actions={<Link to={`/projects/${project.id}/findings`}>All Findings</Link>}
          />
          <Alert
            showIcon
            type={
              item.currentValidity === 'STILL_SUPPORTED'
                ? 'success'
                : item.currentValidity === 'NO_LONGER_SUPPORTED'
                  ? 'warning'
                  : 'info'
            }
            title={
              item.currentValidity === 'STILL_SUPPORTED'
                ? 'Still supported by current evidence'
                : item.currentValidity === 'NO_LONGER_SUPPORTED'
                  ? 'No longer supported by the current graph'
                  : 'Current support could not be verified'
            }
            description="This indicator describes current support. The original snapshot below has not been rerun or overwritten."
          />
          <section className="surface panel">
            <h2>Original saved snapshot</h2>
            <RecordedValue value={item.snapshot} />
          </section>
        </div>
      )}
    </RemoteState>
  );
}
