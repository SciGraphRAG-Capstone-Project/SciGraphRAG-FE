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
  Progress,
  Select,
  Space,
  Table,
  Tag,
  Timeline,
} from 'antd';
import { usePreviewProjects } from '@/entities/project';
import { usePreviewCorpora } from '@/entities/corpus';
import { demoPapers } from '@/entities/paper/demo';
import { PreviewFeedback, PreviewPage, StatGrid } from '@/shared/components/PreviewPage';
import { sampleBuilds } from '../model/demo';

export function GraphBuilds() {
  const { activeProject } = usePreviewProjects();
  const { corpora } = usePreviewCorpora(activeProject.id);
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [form] = Form.useForm();
  const available = activeProject.id === 'literature';
  const conflictingBuild = available
    ? sampleBuilds.find((build) =>
        ['Queued', 'Running', 'Processing', 'Quality check'].includes(build.status),
      )
    : undefined;
  const corpusId = Form.useWatch('corpus', form);
  const selectedCorpus = corpora.find((corpus) => corpus.id === corpusId);
  const scopeValidated = available && activeProject.profileVersion === 3;
  const eligiblePapers = scopeValidated
    ? demoPapers.filter(
        (paper) => paper.status === 'Ready' && selectedCorpus?.paperIds.includes(paper.id),
      )
    : [];
  const eligibleCount = scopeValidated
    ? demoPapers.filter(
        (paper) =>
          paper.status === 'Ready' && corpora.some((corpus) => corpus.paperIds.includes(paper.id)),
      ).length
    : 0;
  return (
    <PreviewPage
      title="Graph builds"
      description={`${activeProject.name} · Keep each graph tied to a precise source snapshot.`}
      actions={
        <Button
          type="primary"
          disabled={!available || activeProject.status !== 'Active'}
          onClick={() => {
            form.resetFields();
            form.setFieldsValue({ corpus: corpora[0]?.id });
            setOpen(true);
          }}
        >
          New build preview
        </Button>
      }
    >
      <StatGrid
        items={[
          {
            label: 'Active graph',
            value: available ? 'Build 03' : 'None',
            note: available ? 'Ready · topic profile v3' : 'Prepare eligible papers first',
          },
          {
            label: 'Eligible sources',
            value: eligibleCount.toString(),
            note: 'Validated and prepared papers',
          },
          { label: 'Candidate', value: available ? '46%' : '—', note: 'Static preview progress' },
        ]}
      />
      <Alert
        showIcon
        type="info"
        title="A candidate does not replace the active graph"
        description="A new graph must complete preparation and pass readiness checks before activation. A failed build keeps the previous active graph available."
      />
      <section className="surface preview-table">
        <Table
          rowKey="id"
          pagination={false}
          scroll={{ x: 750 }}
          dataSource={available ? sampleBuilds : []}
          columns={[
            {
              title: 'Build',
              dataIndex: 'name',
              render: (value: string, build) => (
                <Link to={`/builds/${build.id}`}>
                  {value} {build.active && <Tag color="green">Active</Tag>}
                </Link>
              ),
            },
            {
              title: 'State',
              dataIndex: 'status',
              render: (value: string) => (
                <Tag color={value === 'Ready' ? 'green' : value === 'Failed' ? 'red' : 'blue'}>
                  {value}
                </Tag>
              ),
            },
            { title: 'Topic profile', dataIndex: 'profile' },
            {
              title: 'Snapshot',
              dataIndex: 'papers',
              render: (value: number) => `${value} papers`,
            },
            { title: 'Created', dataIndex: 'created' },
          ]}
        />
      </section>
      <Space wrap>
        <Link to="/corpora">Review paper collections →</Link>
        <Link to="/jobs">Open project jobs →</Link>
      </Space>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title="Prepare a graph build"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        okText="Preview build request"
        okButtonProps={{
          disabled:
            eligiblePapers.length === 0 ||
            Boolean(conflictingBuild) ||
            activeProject.status !== 'Active',
        }}
        width={640}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={() => {
            if (!eligiblePapers.length || conflictingBuild || activeProject.status !== 'Active')
              return;
            setFeedback(
              `Build request previewed with ${eligiblePapers.length} eligible sample papers and topic profile v${activeProject.profileVersion}. No snapshot was created, credits reserved, or job started.`,
            );
            setOpen(false);
          }}
        >
          {conflictingBuild && (
            <Alert
              showIcon
              type="warning"
              title="A build is already in progress"
              description={
                <>
                  <Link to={`/builds/${conflictingBuild.id}`}>Inspect {conflictingBuild.name}</Link>
                  . Only one build can run per project. Review the proposed snapshot below while
                  waiting.
                </>
              }
            />
          )}
          <Form.Item name="corpus" label="Source corpus" rules={[{ required: true }]}>
            <Select
              options={corpora.map((corpus) => ({
                value: corpus.id,
                label: `${corpus.name} · ${scopeValidated ? demoPapers.filter((paper) => paper.status === 'Ready' && corpus.paperIds.includes(paper.id)).length : 0} eligible papers`,
              }))}
            />
          </Form.Item>
          <h3>Snapshot preview</h3>
          {eligiblePapers.map((paper) => (
            <p className="small" key={paper.id}>
              ✓ {paper.title} · processing v1
            </p>
          ))}
          {!eligiblePapers.length && (
            <Alert
              type="warning"
              showIcon
              title={
                scopeValidated
                  ? 'No eligible sources in this collection'
                  : 'Current scope needs validation'
              }
              description={
                scopeValidated
                  ? 'Choose a collection containing prepared sources.'
                  : 'The sample source validations belong to topic profile v3. Preview new validation before building against the changed scope.'
              }
            />
          )}
          <Alert
            type="info"
            showIcon
            title="Captured research scope"
            description={`${activeProject.name} · topic profile v${activeProject.profileVersion}. Papers with unresolved relevance or unreadable documents are excluded.`}
          />
          <Form.Item name="reason" label="Build note" style={{ marginTop: 20 }}>
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </PreviewPage>
  );
}

export function BuildDetail() {
  const { buildId } = useParams();
  const { activeProject } = usePreviewProjects();
  const build =
    activeProject.id === 'literature'
      ? sampleBuilds.find((item) => item.id === buildId)
      : undefined;
  const [confirm, setConfirm] = useState(false);
  const [feedback, setFeedback] = useState('');
  if (!build)
    return (
      <PreviewPage
        title="Build unavailable"
        description="This sample graph build could not be found."
      >
        <Empty />
        <Link to="/builds">Back to builds</Link>
      </PreviewPage>
    );
  const stages = [
    'Validate & prepare sources',
    'Extract & resolve concepts',
    'Construct versioned graph',
    'Prepare graph artifacts',
    'Create retrieval index',
    'Ready for activation',
  ];
  return (
    <PreviewPage
      title={build.name}
      description={`${build.created} · Frozen sample snapshot · Topic profile ${build.profile}`}
      actions={<Link to="/builds">Back to builds</Link>}
    >
      <div className="split-grid">
        <section className="surface panel">
          <div className="panel-header">
            <h2>Build status</h2>
            <Space>
              <Tag
                color={
                  build.status === 'Failed' ? 'red' : build.status === 'Ready' ? 'green' : 'blue'
                }
              >
                {build.status}
              </Tag>
              {build.active && <Tag>Active graph</Tag>}
            </Space>
          </div>
          <Progress
            percent={build.progress}
            status={
              build.status === 'Failed'
                ? 'exception'
                : build.status === 'Ready'
                  ? 'success'
                  : 'normal'
            }
          />
          <p className="muted">{build.note}</p>
          <Timeline
            items={stages.map((stage, index) => ({
              color:
                build.status === 'Ready' || index === 0
                  ? 'green'
                  : build.status === 'Failed' && index === 1
                    ? 'red'
                    : 'gray',
              content: (
                <>
                  <strong>{stage}</strong>
                  <p className="muted small">
                    {build.status === 'Ready'
                      ? 'Completed sample stage'
                      : index === 0
                        ? 'Completed sample stage'
                        : index === 1
                          ? build.status === 'Failed'
                            ? 'Stopped · source preparation needs review'
                            : 'In progress · static example'
                          : 'Waiting'}
                  </p>
                </>
              ),
            }))}
          />
        </section>
        <aside className="page-stack">
          <section className="surface panel">
            <h2>Snapshot identity</h2>
            <Descriptions
              column={1}
              items={[
                { key: 'project', label: 'Project', children: 'Connected literature' },
                { key: 'scope', label: 'Topic profile', children: build.profile },
                { key: 'count', label: 'Source papers', children: build.papers },
                { key: 'snapshot', label: 'Snapshot', children: `${build.id}-snapshot` },
              ]}
            />
            <p className="muted small">
              Static example. Progress is not updated by a running process.
            </p>
          </section>
          <section className="surface panel">
            <h2>Next step</h2>
            {build.active ? (
              <Space orientation="vertical">
                <Link to="/graph">Explore active graph →</Link>
                <Link to="/workspace">Ask a question →</Link>
              </Space>
            ) : (
              <Button
                type="primary"
                disabled={build.status !== 'Ready' || activeProject.status !== 'Active'}
                onClick={() => setConfirm(true)}
              >
                Preview activation
              </Button>
            )}
            <p className="muted small" style={{ marginTop: 16 }}>
              Only a ready graph can be activated. Incomplete candidates remain unavailable for
              research.
            </p>
          </section>
        </aside>
      </div>
      <section className="surface panel">
        <h2>Captured sources</h2>
        {demoPapers
          .filter((paper) => paper.status === 'Ready')
          .slice(0, build.papers)
          .map((paper) => (
            <div className="summary-line" key={paper.id}>
              <Link to={`/papers/${paper.id}`}>{paper.title}</Link>
              <span className="muted small">Processing v1 · topic profile {build.profile}</span>
            </div>
          ))}
      </section>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title={`Activate ${build.name}?`}
        open={confirm}
        onCancel={() => setConfirm(false)}
        okText="Preview activation"
        onOk={() => {
          if (activeProject.status !== 'Active') return;
          setFeedback(
            `${build.name} activation previewed. The active sample graph remains Build 03.`,
          );
          setConfirm(false);
        }}
      >
        <p>
          Future graph research would use this ready build. Existing research and previous builds
          remain traceable.
        </p>
      </Modal>
    </PreviewPage>
  );
}
