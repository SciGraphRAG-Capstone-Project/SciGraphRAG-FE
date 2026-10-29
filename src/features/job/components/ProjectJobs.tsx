import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Progress,
  Select,
  Table,
  Tag,
} from 'antd';
import { usePreviewProjects } from '@/entities/project';
import { PreviewFeedback, PreviewPage } from '@/shared/components/PreviewPage';
import { sampleJobs } from '../model/demo';

export function ProjectJobs() {
  const { activeProject } = usePreviewProjects();
  const [status, setStatus] = useState('All');
  const [selected, setSelected] = useState<(typeof sampleJobs)[number]>();
  const [retrying, setRetrying] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [form] = Form.useForm();
  return (
    <PreviewPage
      title="Project jobs"
      description={`${activeProject.name} · Follow paper preparation, graph builds, and recoverable failures.`}
      actions={<Link to="/builds">Graph builds →</Link>}
    >
      <div className="preview-toolbar">
        <Select
          aria-label="Project job status"
          value={status}
          onChange={setStatus}
          options={['All', 'Queued', 'Running', 'Succeeded', 'Failed'].map((value) => ({
            value,
            label: value,
          }))}
        />
        <span className="muted small">Static sample progress</span>
      </div>
      <section className="surface preview-table">
        <Table
          rowKey="id"
          dataSource={
            activeProject.id === 'literature'
              ? sampleJobs.filter((job) => status === 'All' || status === job.status)
              : []
          }
          pagination={false}
          scroll={{ x: 750 }}
          columns={[
            {
              title: 'Operation',
              dataIndex: 'id',
              render: (id: string, job) => (
                <>
                  <button className="text-button record-title" onClick={() => setSelected(job)}>
                    {id} · {job.type}
                  </button>
                  <span className="record-subtitle">{job.target}</span>
                </>
              ),
            },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value: string) => (
                <Tag color={value === 'Failed' ? 'red' : value === 'Succeeded' ? 'green' : 'blue'}>
                  {value}
                </Tag>
              ),
            },
            {
              title: 'Progress',
              dataIndex: 'progress',
              render: (value: number, job) => (
                <Progress
                  percent={value}
                  status={job.status === 'Failed' ? 'exception' : 'normal'}
                  size="small"
                  style={{ width: 150 }}
                />
              ),
            },
            {
              title: 'Inspect',
              render: (_, job) => <Button onClick={() => setSelected(job)}>Details</Button>,
            },
          ]}
        />
      </section>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Drawer
        title="Project job details"
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={520}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {selected && (
          <div className="page-stack">
            <h2>{selected.id}</h2>
            <Descriptions
              column={1}
              items={[
                { key: 'type', label: 'Operation', children: selected.type },
                { key: 'target', label: 'Target', children: selected.target },
                { key: 'status', label: 'Status', children: selected.status },
              ]}
            />
            <Alert
              showIcon
              type={selected.status === 'Failed' ? 'warning' : 'info'}
              title={
                selected.status === 'Failed' ? 'Source needs attention' : 'Sample processing record'
              }
              description={selected.detail}
            />
            {selected.status === 'Failed' && (
              <Button
                disabled={activeProject.status !== 'Active'}
                onClick={() => {
                  form.resetFields();
                  setRetrying(true);
                }}
              >
                Preview retry
              </Button>
            )}
            <p className="muted small">Running job cancellation is unavailable in this preview.</p>
          </div>
        )}
      </Drawer>
      <Modal
        title="Preview job retry"
        open={retrying}
        onCancel={() => setRetrying(false)}
        onOk={() => form.submit()}
        okText="Preview retry request"
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={() => {
            if (activeProject.status !== 'Active') return;
            setFeedback(
              `Retry for ${selected?.id} previewed. No job was restarted and no credits were used.`,
            );
            setRetrying(false);
            setSelected(undefined);
          }}
        >
          <Form.Item
            label="Recovery reason"
            name="reason"
            rules={[
              { required: true, whitespace: true, message: 'Describe what is ready for retry.' },
            ]}
          >
            <Input.TextArea rows={3} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </PreviewPage>
  );
}
