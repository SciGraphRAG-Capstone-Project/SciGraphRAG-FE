import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Form, Input, Select, Space, Tag } from 'antd';
import { usePreviewProjects } from '@/entities/project';
import { PreviewFeedback, PreviewPage } from '@/shared/components/PreviewPage';

export function CreateReview() {
  const { activeProject } = usePreviewProjects();
  const readOnly = activeProject.status !== 'Active';
  const [feedback, setFeedback] = useState('');
  return (
    <PreviewPage
      title="Flag research for review"
      description="Give a reviewer the precise target, source evidence, and reason for concern."
    >
      <div className="split-grid">
        <section className="surface panel">
          <Form
            disabled={readOnly}
            layout="vertical"
            initialValues={{
              type: 'ENTITY',
              target: 'rag',
              priority: 'NORMAL',
              assignee: 'unassigned',
            }}
            onValuesChange={() => setFeedback('')}
            onFinish={() =>
              !readOnly &&
              setFeedback(
                'Review task request previewed. No task was submitted, assigned, or added to the review queue.',
              )
            }
          >
            <div className="form-grid">
              <Form.Item name="type" label="Target type" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'ENTITY', label: 'Entity' },
                    { value: 'RELATION', label: 'Relation' },
                    { value: 'ASSERTION', label: 'Assertion' },
                    { value: 'EVIDENCE_UNIT', label: 'Evidence passage' },
                  ]}
                />
              </Form.Item>
              <Form.Item
                name="target"
                label="Target reference"
                rules={[
                  { required: true, whitespace: true, message: 'Choose a target reference.' },
                ]}
              >
                <Input maxLength={200} placeholder="Sample concept, relation, or evidence ID" />
              </Form.Item>
            </div>
            <Form.Item
              name="reason"
              label="Review reason"
              rules={[{ required: true, whitespace: true, message: 'Explain what needs review.' }]}
            >
              <Input.TextArea
                rows={4}
                maxLength={2000}
                showCount
                placeholder="Describe the concern and what the source does or does not support."
              />
            </Form.Item>
            <Form.Item
              name="evidence"
              label="Supporting evidence reference"
              rules={[
                { required: true, whitespace: true, message: 'Add a source or passage reference.' },
              ]}
            >
              <Input maxLength={1000} placeholder="e.g. aliases · page 4 · processing v1" />
            </Form.Item>
            <div className="form-grid">
              <Form.Item name="priority" label="Priority">
                <Select
                  options={['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((value) => ({
                    value,
                    label: value.toLowerCase(),
                  }))}
                />
              </Form.Item>
              <Form.Item name="assignee" label="Assign reviewer">
                <Select
                  options={[
                    { value: 'unassigned', label: 'Leave unassigned' },
                    { value: 'linh', label: 'Linh Nguyen · Curator' },
                  ]}
                />
              </Form.Item>
            </div>
            <Space wrap>
              <Button type="primary" htmlType="submit">
                Preview review task
              </Button>
              <Link to="/graph">Back to graph</Link>
            </Space>
          </Form>
        </section>
        <aside className="surface panel">
          <Tag>Connected literature · Build 03</Tag>
          <h2 style={{ marginTop: 20 }}>Make the concern inspectable</h2>
          <p className="muted">
            Reviewers need a specific target and a source passage. A task keeps its graph version
            and evidence references throughout review.
          </p>
          <Alert
            showIcon
            type="info"
            title="Review does not immediately change the graph"
            description="A scientific decision must be applied successfully before a task can be resolved."
          />
          <Link to="/curation" style={{ display: 'inline-block', marginTop: 20 }}>
            Inspect the curator review queue →
          </Link>
        </aside>
      </div>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
    </PreviewPage>
  );
}
