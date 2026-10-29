import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Descriptions,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Steps,
  Table,
  Tag,
} from 'antd';
import { demoPapers } from '@/entities/paper/demo';
import { usePreviewProjects } from '@/entities/project';
import { PreviewFeedback, PreviewPage } from '@/shared/components/PreviewPage';

export function PaperDetail() {
  const { activeProject } = usePreviewProjects();
  const readOnly = activeProject.status !== 'Active';
  const { paperId } = useParams();
  const paper = demoPapers.find((item) => item.id === paperId);
  const [outcome, setOutcome] = useState(
    paper?.status === 'Ready'
      ? 'Relevant'
      : paper?.status === 'Processing'
        ? 'Insufficient evidence'
        : 'Warning',
  );
  const [action, setAction] = useState<'include' | 'exclude' | 'validate' | 'reprocess'>();
  const [feedback, setFeedback] = useState('');
  const [form] = Form.useForm<{ reason: string }>();
  if (!paper)
    return (
      <PreviewPage title="Paper unavailable" description="This sample paper could not be found.">
        <Empty description="Choose a paper from the sample collection" />
        <Link to="/papers">Back to paper library</Link>
      </PreviewPage>
    );
  return (
    <PreviewPage
      title={paper.title}
      description={`${paper.authors} · ${paper.year} · Fictional paper record`}
      actions={<Link to="/papers">Back to library</Link>}
    >
      <div className="split-grid">
        <section className="surface panel">
          <h2>Source & metadata</h2>
          <Descriptions
            column={1}
            items={[
              { key: 'collection', label: 'Corpus', children: paper.topic },
              { key: 'document', label: 'Document state', children: <Tag>{paper.status}</Tag> },
              {
                key: 'version',
                label: 'Processing version',
                children: 'Version 1 · sample record',
              },
              {
                key: 'topic',
                label: 'Validation scope',
                children: 'Connected literature · topic profile v3',
              },
            ]}
          />
          <h3 style={{ marginTop: 24 }}>Abstract</h3>
          <p className="muted">{paper.abstract}</p>
          {paper.status === 'Ready' ? (
            <>
              <h3>Source passage · page {paper.page}</h3>
              <blockquote className="source-quote">{paper.passage}</blockquote>
              <span className="muted small">Fictional source text for interface review.</span>
            </>
          ) : (
            <Alert
              showIcon
              type="warning"
              title="Readable evidence is not available"
              description="This paper cannot support graph answers until readable evidence has been prepared."
            />
          )}
        </section>
        <aside className="surface panel">
          <h2>Topic relevance</h2>
          <Form layout="vertical">
            <Form.Item label="Validation preview outcome">
              <Select
                aria-label="Validation preview outcome"
                value={outcome}
                onChange={(value) => {
                  setOutcome(value);
                  setFeedback('');
                }}
                options={['Relevant', 'Warning', 'Insufficient evidence', 'Validation failed'].map(
                  (value) => ({ value, label: value }),
                )}
              />
            </Form.Item>
          </Form>
          <Alert
            showIcon
            type={outcome === 'Relevant' ? 'info' : 'warning'}
            title={
              outcome === 'Relevant'
                ? 'Relevant to the sample scope'
                : outcome === 'Warning'
                  ? 'Possible topic mismatch'
                  : outcome
            }
            description={
              outcome === 'Relevant'
                ? 'The example discusses retrieval and evidence-grounded scientific reasoning.'
                : outcome === 'Warning'
                  ? 'This sample spans document understanding beyond the selected research topic. Review before including.'
                  : 'There is not enough validated content for an inclusion recommendation. Request validation or review the source.'
            }
          />
          <p className="muted small" style={{ marginTop: 16 }}>
            {outcome === 'Relevant' && paper.status === 'Ready'
              ? 'Sample inclusion: eligible for a future build snapshot.'
              : 'Inclusion and processing are separate. An inclusion decision can precede preparation; graph eligibility still requires readable evidence and compatible validation.'}
          </p>
          <Space wrap>
            <Button
              disabled={
                readOnly || outcome === 'Validation failed' || outcome === 'Insufficient evidence'
              }
              onClick={() => {
                form.resetFields();
                setAction('include');
              }}
            >
              Preview inclusion
            </Button>
            <Button
              disabled={readOnly}
              onClick={() => {
                form.resetFields();
                setAction('exclude');
              }}
            >
              Preview exclusion
            </Button>
            <Button
              disabled={readOnly}
              onClick={() => {
                form.resetFields();
                setAction('validate');
              }}
            >
              Request validation preview
            </Button>
          </Space>
        </aside>
      </div>
      <section className="surface panel">
        <div className="panel-header">
          <div>
            <h2>Processing & lineage</h2>
            <p>Inspect document preparation without changing existing research evidence.</p>
          </div>
          <Button
            disabled={readOnly}
            onClick={() => {
              form.resetFields();
              setAction('reprocess');
            }}
          >
            Preview reprocessing
          </Button>
        </div>
        <Steps
          size="small"
          current={paper.status === 'Ready' ? 3 : 1}
          status={paper.status === 'Needs attention' ? 'error' : 'process'}
          items={[
            { title: 'Intake' },
            { title: 'Topic validation' },
            { title: 'Document preparation' },
            { title: 'Ready for graph' },
          ]}
        />
        <Table
          style={{ marginTop: 24 }}
          rowKey="id"
          pagination={false}
          scroll={{ x: 500 }}
          dataSource={[
            {
              id: 'v1',
              version: 'Version 1',
              scope: 'Topic profile v3',
              status: paper.status,
              note: 'Original sample processing record',
            },
          ]}
          columns={[
            { title: 'Version', dataIndex: 'version' },
            { title: 'Scope', dataIndex: 'scope' },
            { title: 'State', dataIndex: 'status' },
            { title: 'Lineage', dataIndex: 'note' },
          ]}
        />
      </section>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title={
          action === 'include'
            ? 'Review paper inclusion'
            : action === 'exclude'
              ? 'Review paper exclusion'
              : action === 'reprocess'
                ? 'Request a new processing version'
                : 'Request topic validation'
        }
        open={Boolean(action)}
        onCancel={() => setAction(undefined)}
        onOk={() => form.submit()}
        okText="Preview request"
        destroyOnHidden
      >
        <p className="muted">
          {action === 'reprocess'
            ? 'A new version would retain the original processing record and existing build references.'
            : 'The decision applies to this corpus and topic-profile version. Existing graph snapshots remain unchanged.'}
        </p>
        <Form
          form={form}
          layout="vertical"
          onFinish={() => {
            if (readOnly) return;
            setFeedback(
              `${action === 'include' ? 'Inclusion decision' : action === 'exclude' ? 'Exclusion decision' : action === 'reprocess' ? 'Reprocessing request' : 'Validation request'} previewed. No paper state, processing job, or graph was changed.`,
            );
            setAction(undefined);
          }}
        >
          <Form.Item
            name="reason"
            label="Reason"
            rules={[
              { required: true, whitespace: true, message: 'Add a reason for this request.' },
            ]}
          >
            <Input.TextArea maxLength={1000} rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </PreviewPage>
  );
}
