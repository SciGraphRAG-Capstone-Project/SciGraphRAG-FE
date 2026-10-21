import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Button, Empty, Form, Input, Modal, Space, Tag } from 'antd';
import { ArrowLeftOutlined, MergeCellsOutlined } from '@ant-design/icons';
import { PageHeading } from '@/shared/components/PageHeading';
import { reviewIssues, sourcePaper, type ReviewIssue } from '../model/demo';
import '../curation.css';

interface Proposal {
  canonicalName: string;
  aliases: string;
  reason: string;
}
type Action = 'Merge entities' | 'Edit details' | 'Approve' | 'Reject';

export function ReviewDetail() {
  const { id } = useParams();
  const issue = reviewIssues.find((item) => item.id === id);
  if (!issue)
    return (
      <Empty description="Review issue not found">
        <Link to="/curation">Back to review queue</Link>
      </Empty>
    );
  return <ReviewIssueDetail key={issue.id} issue={issue} />;
}

function ReviewIssueDetail({ issue }: { issue: ReviewIssue }) {
  const [form] = Form.useForm<Proposal>();
  const [proposal, setProposal] = useState<{ action: Action; values: Proposal }>();
  const [previewed, setPreviewed] = useState(false);

  async function previewAction(action: Action) {
    const values = await form.validateFields().catch(() => undefined);
    if (values) setProposal({ action, values });
  }

  return (
    <div className="page-stack curation-page">
      <Link className="curation-back-link" to="/curation">
        <ArrowLeftOutlined /> Review queue
      </Link>
      <PageHeading
        title="Review detail"
        description={issue.title}
        actions={<Tag>Project role · Curator</Tag>}
      />
      <div className="curation-context">
        <Space wrap>
          <Tag>{issue.type}</Tag>
          <Tag color={issue.status === 'Open' ? 'gold' : 'blue'}>{issue.status}</Tag>
          <span>{issue.corpus} · Build 03</span>
        </Space>
      </div>
      <p className="curation-review-reason">{issue.reason}</p>
      <div className="curation-comparison">
        {issue.sources.map((source, index) => {
          const paper = sourcePaper(source.paperId);
          return (
            <section className="surface curation-source" key={source.name}>
              <span className="eyebrow">{index === 0 ? 'SOURCE A' : 'SOURCE B'}</span>
              <h2>{source.name}</h2>
              <p className="muted small">{source.description}</p>
              <div className="curation-source-passage">
                <span className="eyebrow">SUPPORTING PASSAGE · DEMO</span>
                <blockquote>{paper?.passage}</blockquote>
                <h3>{paper?.title}</h3>
                <span className="muted small">
                  {paper?.authors} · Page {paper?.page}
                </span>
              </div>
            </section>
          );
        })}
      </div>
      <section className="surface curation-form-surface" aria-label="Curation proposal">
        <h2>Proposed decision</h2>
        <p className="muted small">
          Inspect the sources, then explain the change you would propose.
        </p>
        <Form
          form={form}
          layout="vertical"
          initialValues={{ canonicalName: issue.canonicalName, aliases: issue.aliases, reason: '' }}
          onValuesChange={() => setPreviewed(false)}
          requiredMark="optional"
        >
          <div className="curation-form-columns">
            <Form.Item
              name="canonicalName"
              label="Canonical name"
              rules={[
                { required: true, whitespace: true, message: 'Enter a canonical name.' },
                { max: 200 },
              ]}
            >
              <Input />
            </Form.Item>
            <Form.Item name="aliases" label="Aliases" help="Separate aliases with commas.">
              <Input />
            </Form.Item>
          </div>
          <Form.Item
            name="reason"
            label="Decision reason"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Explain how the source passages support your decision.',
              },
              { max: 2000 },
            ]}
          >
            <Input.TextArea rows={3} placeholder="Describe what the evidence supports and why." />
          </Form.Item>
        </Form>
        <div className="curation-actions">
          <Button danger onClick={() => void previewAction('Reject')}>
            Reject
          </Button>
          <Space wrap>
            <Button onClick={() => void previewAction('Edit details')}>Edit details</Button>
            <Button onClick={() => void previewAction('Approve')}>Approve</Button>
            {issue.type === 'Entity duplicate' && (
              <Button
                type="primary"
                icon={<MergeCellsOutlined />}
                onClick={() => void previewAction('Merge entities')}
              >
                Merge entities
              </Button>
            )}
          </Space>
        </div>
        {previewed && (
          <Alert
            type="info"
            showIcon
            title="Preview only. No review was submitted."
            style={{ marginTop: 22 }}
          />
        )}
        <p className="curation-preview-note">
          Fictional sources. Previewing a decision does not change the review status or graph.
        </p>
      </section>
      <Modal
        title={proposal ? `Confirm ${proposal.action.toLowerCase()}` : 'Confirm decision'}
        open={Boolean(proposal)}
        onCancel={() => setProposal(undefined)}
        onOk={() => {
          setPreviewed(true);
          setProposal(undefined);
        }}
        okText="Preview decision"
        okButtonProps={{ danger: proposal?.action === 'Reject' }}
        destroyOnHidden
      >
        <p>Review this sample proposal before previewing the confirmation.</p>
        <dl className="curation-proposal-summary">
          <dt>Canonical name</dt>
          <dd>{proposal?.values.canonicalName}</dd>
          <dt>Aliases</dt>
          <dd>{proposal?.values.aliases || 'None'}</dd>
          <dt>Reason</dt>
          <dd>{proposal?.values.reason}</dd>
        </dl>
        <p className="muted small">Preview only. No review will be submitted.</p>
      </Modal>
    </div>
  );
}
