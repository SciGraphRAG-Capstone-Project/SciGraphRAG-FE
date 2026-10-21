import { useState } from 'react';
import { Alert, Button, Descriptions, Drawer, Progress, Table, Tag } from 'antd';
import { PageHeading } from '@/shared/components/PageHeading';
import { demoJobs, statusColors, statusLabels, type DemoJob } from '../model/demo';
import '../admin.css';

export function SystemMonitor() {
  const [selected, setSelected] = useState<DemoJob | null>(null);
  return (
    <div className="page-stack admin-page">
      <PageHeading
        title="System monitor"
        description="Inspect processing progress and understand issues that need attention."
        actions={<Tag>Sample jobs</Tag>}
      />
      <Alert
        type="warning"
        title="One sample job needs attention"
        description="The survey PDF could not be read. Open its details to inspect the safe error summary."
        showIcon
      />
      <div className="surface">
        <div className="table-toolbar">
          <strong>Processing jobs</strong>
          <span className="muted small">Static preview · progress does not update</span>
        </div>
        <Table<DemoJob>
          rowKey="id"
          dataSource={demoJobs}
          pagination={false}
          scroll={{ x: 830 }}
          columns={[
            {
              title: 'Job',
              key: 'job',
              render: (_, job) => (
                <div className="admin-job">
                  <strong>{job.title}</strong>
                  <span>
                    {job.id} · {job.project}
                  </span>
                </div>
              ),
            },
            {
              title: 'Status',
              dataIndex: 'status',
              width: 130,
              render: (status: DemoJob['status']) => (
                <Tag color={statusColors[status]}>{statusLabels[status]}</Tag>
              ),
            },
            {
              title: 'Progress',
              key: 'progress',
              width: 210,
              render: (_, job) => (
                <Progress
                  percent={job.progress}
                  status={
                    job.status === 'FAILED'
                      ? 'exception'
                      : job.status === 'SUCCEEDED'
                        ? 'success'
                        : 'normal'
                  }
                  size="small"
                />
              ),
            },
            { title: 'Current step', dataIndex: 'stage' },
            {
              title: '',
              key: 'action',
              render: (_, job) => (
                <Button aria-label={`Details for ${job.id}`} onClick={() => setSelected(job)}>
                  Details
                </Button>
              ),
            },
          ]}
        />
        <p className="admin-table-note">
          Fictional operations. No processing, retries, or cancellations are sent from this preview.
        </p>
      </div>
      <Drawer
        title="Job details"
        size={500}
        styles={{ wrapper: { maxWidth: '100vw' } }}
        open={selected !== null}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="page-stack">
            <div>
              <Tag color={statusColors[selected.status]}>{statusLabels[selected.status]}</Tag>
              <h2 className="admin-drawer-title">{selected.title}</h2>
            </div>
            <Descriptions
              column={1}
              items={[
                { key: 'id', label: 'Job reference', children: selected.id },
                { key: 'project', label: 'Project', children: selected.project },
                { key: 'submitted', label: 'Submitted', children: selected.submitted },
                { key: 'stage', label: 'Current step', children: selected.stage },
              ]}
            />
            <Progress
              percent={selected.progress}
              status={
                selected.status === 'FAILED'
                  ? 'exception'
                  : selected.status === 'SUCCEEDED'
                    ? 'success'
                    : 'normal'
              }
            />
            {selected.error ? (
              <Alert
                type="error"
                title="PDF could not be read"
                description={selected.error}
                showIcon
              />
            ) : (
              <Alert
                type="info"
                title="Illustrative processing record"
                description="This record demonstrates the detail layout. It does not represent a live processing job."
                showIcon
              />
            )}
            <p className="muted small">
              Error summaries contain only information needed to inspect the issue.
            </p>
          </div>
        )}
      </Drawer>
    </div>
  );
}
