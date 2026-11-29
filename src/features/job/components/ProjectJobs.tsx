import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Table } from 'antd';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { jobApi, jobKeys } from '../api';
import { StatusTag } from '@/shared/components/StatusTag';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
export function JobList({ projectId }: { projectId?: string }) {
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: jobKeys.jobs(projectId, page),
    queryFn: () => jobApi.jobs(projectId, page),
    refetchInterval: (q) =>
      q.state.data?.items.some((item) => ['QUEUED', 'RUNNING'].includes(item.status)) &&
      q.state.dataUpdateCount < 150
        ? 3000
        : false,
    refetchIntervalInBackground: false,
  });
  return (
    <div className="page-stack">
      <PageHeading
        title={projectId ? 'Project jobs' : 'Visible processing jobs'}
        description="Track processing progress and outcomes. Recovery actions are not available yet."
        actions={
          <Button
            onClick={() => {
              void query.refetch();
            }}
          >
            Refresh jobs
          </Button>
        }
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
          rowKey="id"
          dataSource={query.data?.items ?? []}
          scroll={{ x: 650 }}
          pagination={{
            current: page + 1,
            total: query.data?.page.totalElements ?? 0,
            pageSize: 20,
            showSizeChanger: false,
            onChange: (value) => setPage(value - 1),
          }}
          columns={[
            { title: 'Job type', dataIndex: 'jobType', render: displayLabel },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value) => <StatusTag value={value} />,
            },
            { title: 'Requested', dataIndex: 'requestedAt', render: displayDate },
            {
              title: 'Outcome',
              render: (_, job) =>
                job.status === 'FAILED' ? 'Processing could not be completed.' : '—',
            },
          ]}
        />
      </RemoteState>
    </div>
  );
}
export function ProjectJobs() {
  const project = useProject();
  return <JobList projectId={project.id} />;
}
