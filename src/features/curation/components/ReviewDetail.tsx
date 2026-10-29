import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Button, Empty, Form, Input, Modal, Select, Space, Tag } from 'antd';
import { ArrowLeftOutlined, MergeCellsOutlined } from '@ant-design/icons';
import { PageHeading } from '@/shared/components/PageHeading';
import { usePreviewProjects } from '@/entities/project';
import { reviewIssues, sourcePaper, type ReviewIssue } from '../model/demo';
import '../curation.css';

interface Proposal {
  canonicalName: string;
  aliases: string;
  reason: string;
  splitNames?: string;
  source?: string;
  target?: string;
  relationType?: string;
  direction?: string;
}
type Action =
  | 'Merge entities'
  | 'Edit details'
  | 'Correct relation'
  | 'Approve'
  | 'Reject'
  | 'Split entity'
  | 'Request more evidence';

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
  const { activeProject } = usePreviewProjects();
  const readOnly = activeProject.status !== 'Active';
  const relation = issue.type === 'Relation review';
  const [form] = Form.useForm<Proposal>();
  const [proposal, setProposal] = useState<{ action: Action; values: Proposal }>();
  const [previewed, setPreviewed] = useState(false);
  const [assignee, setAssignee] = useState('Linh Nguyen');
  const [assignmentFeedback, setAssignmentFeedback] = useState('');

  async function previewAction(action: Action) {
    if (readOnly) return;
    const values = await form.validateFields().catch(() => undefined);
    if (
      values &&
      action === 'Split entity' &&
      new Set(
        (values.splitNames ?? '')
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean),
      ).size < 2
    ) {
      form.setFields([
        {
          name: 'splitNames',
          errors: ['Provide at least two distinct names for the proposed split.'],
        },
      ]);
      return;
    }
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
      <section className="surface panel">
        <div className="panel-header">
          <div>
            <h2>Review assignment</h2>
            <p>Assignment and claiming are specific to this project.</p>
          </div>
          <Link to="/reviews/new">Flag another target</Link>
        </div>
        <Space wrap>
          <Select
            disabled={readOnly}
            aria-label="Assigned reviewer"
            style={{ width: 200 }}
            value={assignee}
            onChange={(value) => {
              setAssignee(value);
              setAssignmentFeedback('');
            }}
            options={['Unassigned', 'Linh Nguyen', 'Mira Chen'].map((value) => ({
              value,
              label: value,
            }))}
          />
          <Button
            disabled={readOnly}
            onClick={() =>
              setAssignmentFeedback(
                `Assignment to ${assignee.toLowerCase() === 'unassigned' ? 'no reviewer' : assignee} previewed. No task was reassigned.`,
              )
            }
          >
            Preview assignment
          </Button>
          <Button
            disabled={readOnly}
            onClick={() => {
              setAssignee('Mira Chen');
              setAssignmentFeedback('Claim previewed for Mira Chen. No review status was changed.');
            }}
          >
            Preview claim
          </Button>
        </Space>
        {assignmentFeedback && (
          <p className="muted small" role="status" style={{ marginTop: 16 }}>
            {assignmentFeedback}
          </p>
        )}
      </section>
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
          disabled={readOnly}
          form={form}
          layout="vertical"
          initialValues={{
            canonicalName: issue.canonicalName,
            aliases: issue.aliases,
            reason: '',
            source: issue.sources[0]?.name,
            target: issue.sources[1]?.name,
            relationType: 'supports',
            direction: 'FORWARD',
          }}
          onValuesChange={() => setPreviewed(false)}
          requiredMark="optional"
        >
          {relation ? (
            <>
              <div className="curation-form-columns">
                <Form.Item
                  name="source"
                  label="Source concept"
                  rules={[{ required: true, whitespace: true }, { max: 200 }]}
                >
                  <Input maxLength={200} />
                </Form.Item>
                <Form.Item
                  name="target"
                  label="Target concept"
                  dependencies={['source']}
                  rules={[
                    { required: true, whitespace: true },
                    { max: 200 },
                    ({ getFieldValue }) => ({
                      validator(_, value: string) {
                        return value?.trim() && value.trim() === getFieldValue('source')?.trim()
                          ? Promise.reject(new Error('Choose two distinct concepts.'))
                          : Promise.resolve();
                      },
                    }),
                  ]}
                >
                  <Input maxLength={200} />
                </Form.Item>
                <Form.Item
                  name="relationType"
                  label="Relation type"
                  rules={[{ required: true, whitespace: true }, { max: 100 }]}
                >
                  <Input maxLength={100} />
                </Form.Item>
                <Form.Item name="direction" label="Relation direction" rules={[{ required: true }]}>
                  <Select
                    options={[
                      { value: 'FORWARD', label: 'Source → Target' },
                      { value: 'REVERSE', label: 'Target → Source' },
                    ]}
                  />
                </Form.Item>
              </div>
              <p className="muted small">
                Propose the endpoints, relation type, and direction supported by the passages.
              </p>
            </>
          ) : (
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
          )}
          {issue.type === 'Entity duplicate' && (
            <Form.Item
              name="splitNames"
              label="Proposed split names"
              extra="For a split proposal, provide at least two distinct names separated by commas."
            >
              <Input maxLength={500} />
            </Form.Item>
          )}
          <Form.Item
            name="reason"
            label="Decision reason"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Explain how the source passages support your decision.',
              },
              { max: 5000 },
            ]}
          >
            <Input.TextArea
              rows={3}
              maxLength={5000}
              placeholder="Describe what the evidence supports and why."
            />
          </Form.Item>
        </Form>
        <div className="curation-actions">
          <Button disabled={readOnly} danger onClick={() => void previewAction('Reject')}>
            Reject
          </Button>
          <Space wrap>
            <Button
              disabled={readOnly}
              onClick={() => void previewAction(relation ? 'Correct relation' : 'Edit details')}
            >
              {relation ? 'Correct relation' : 'Edit details'}
            </Button>
            <Button disabled={readOnly} onClick={() => void previewAction('Approve')}>
              Approve
            </Button>
            <Button disabled={readOnly} onClick={() => void previewAction('Request more evidence')}>
              Request more evidence
            </Button>
            {issue.type === 'Entity duplicate' && (
              <Button disabled={readOnly} onClick={() => void previewAction('Split entity')}>
                Split entity
              </Button>
            )}
            {issue.type === 'Entity duplicate' && (
              <Button
                disabled={readOnly}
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
          if (readOnly) return;
          setPreviewed(true);
          setProposal(undefined);
        }}
        okText="Preview decision"
        okButtonProps={{ danger: proposal?.action === 'Reject' }}
        destroyOnHidden
      >
        <p>Review this sample proposal before previewing the confirmation.</p>
        <dl className="curation-proposal-summary">
          {relation ? (
            <>
              <dt>Proposed relation</dt>
              <dd>
                {proposal?.values.direction === 'REVERSE'
                  ? proposal.values.target
                  : proposal?.values.source}{' '}
                →{' '}
                {proposal?.values.direction === 'REVERSE'
                  ? proposal.values.source
                  : proposal?.values.target}
              </dd>
              <dt>Relation type</dt>
              <dd>{proposal?.values.relationType}</dd>
            </>
          ) : (
            <>
              <dt>Canonical name</dt>
              <dd>{proposal?.values.canonicalName}</dd>
              <dt>Aliases</dt>
              <dd>{proposal?.values.aliases || 'None'}</dd>
            </>
          )}
          <dt>Reason</dt>
          <dd>{proposal?.values.reason}</dd>
        </dl>
        <p className="muted small">Preview only. No review will be submitted.</p>
        {proposal?.action === 'Split entity' && (
          <p>Proposed concepts: {proposal.values.splitNames}</p>
        )}
      </Modal>
    </div>
  );
}
