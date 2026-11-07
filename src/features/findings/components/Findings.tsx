import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Descriptions, Table, Tooltip } from 'antd';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { findingApi, findingKeys } from '../api';
export function SaveFindingButton() {
  return (
    <Tooltip title="Saving this result is not available yet.">
      <span>
        <Button disabled>Save research finding</Button>
      </span>
    </Tooltip>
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
            { title: 'Result type', dataIndex: 'resultType' },
            { title: 'Saved', dataIndex: 'createdAt' },
          ]}
        />
      </RemoteState>
    </div>
  );
}
function SnapshotValue({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) return <span>Not recorded</span>;
  if (typeof value !== 'object') return <span className="break-text">{String(value)}</span>;
  if (depth >= 4) return <pre className="snapshot-text">{JSON.stringify(value, null, 2)}</pre>;
  if (Array.isArray(value))
    return (
      <ol>
        {value.map((item, index) => (
          <li key={index}>
            <SnapshotValue value={item} depth={depth + 1} />
          </li>
        ))}
      </ol>
    );
  return (
    <Descriptions
      column={1}
      items={Object.entries(value).map(([key, item]) => ({
        key,
        label: key.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' '),
        children: <SnapshotValue value={item} depth={depth + 1} />,
      }))}
    />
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
        <div className="page-stack">
          <PageHeading
            title={item.title || 'Research finding'}
            description={`Saved ${new Date(item.createdAt).toLocaleString()} · Shared within this Project`}
            actions={<Link to={`/projects/${project.id}/findings`}>All Findings</Link>}
          />
          <Alert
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
            <SnapshotValue value={item.snapshot} />
          </section>
        </div>
      )}
    </RemoteState>
  );
}
