import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Descriptions, Drawer, Form, InputNumber, Select, Table, Tag } from 'antd';
import { usePreviewProjects } from '@/entities/project';
import { DownloadOutlined } from '@ant-design/icons';
import { PreviewFeedback, PreviewPage } from '@/shared/components/PreviewPage';
import { graphEdges, graphNodes } from '../model/explorer';

const exports = [
  {
    id: 'EXP-003',
    scope: 'Full graph',
    format: 'JSON',
    status: 'Ready',
    build: 'Build 03',
    note: 'Fictional sample artifact · 6 concepts, 5 relations',
  },
  {
    id: 'EXP-002',
    scope: 'Community',
    format: 'GRAPHML',
    status: 'Processing',
    build: 'Build 03',
    note: 'Static processing example. No artifact is available.',
  },
  {
    id: 'EXP-001',
    scope: 'Selected subgraph',
    format: 'CSV_ZIP',
    status: 'Failed',
    build: 'Build 03',
    note: 'Sample artifact preparation failed. No download is available.',
  },
];

function downloadSampleGraph() {
  const content = {
    preview: true,
    project: 'Connected literature',
    graphVersion: 'Build 03',
    scope: 'FULL_GRAPH',
    description: 'Fictional graph for interface review',
    nodes: graphNodes.map(({ id, label, kind, paper }) => ({
      id,
      label,
      type: kind,
      provenance: { paperId: paper },
    })),
    edges: graphEdges.map((edge) => ({ ...edge, provenance: { paperId: edge.paper } })),
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'scigraph-build-03-sample.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function GraphExports() {
  const { activeProject } = usePreviewProjects();
  const readOnly = activeProject.status !== 'Active';
  const [form] = Form.useForm();
  const scope = Form.useWatch<string>('scope', form) ?? 'FULL_GRAPH';
  const subgraphMode = Form.useWatch<string>('subgraphMode', form) ?? 'selection';
  const [feedback, setFeedback] = useState('');
  const [selected, setSelected] = useState<(typeof exports)[number]>();
  return (
    <PreviewPage
      title="Graph exports"
      description="Prepare a versioned research artifact with source provenance."
      actions={<Link to="/graph">Back to graph explorer</Link>}
    >
      <div className="split-grid">
        <section className="surface panel">
          <h2>New export preview</h2>
          <Form
            disabled={readOnly}
            form={form}
            layout="vertical"
            initialValues={{
              scope: 'FULL_GRAPH',
              format: 'JSON',
              community: 'grounding',
              hops: 1,
              subgraphMode: 'selection',
            }}
            onValuesChange={() => setFeedback('')}
            onFinish={(values) =>
              !readOnly &&
              setFeedback(
                `${values.format} export request for ${String(values.scope).replaceAll('_', ' ').toLowerCase()} previewed against Build 03. No export job or artifact was created. The ready sample JSON below can be downloaded separately.`,
              )
            }
          >
            <Form.Item label="Graph version">
              <Select
                aria-label="Graph version"
                value="build-03"
                options={[{ value: 'build-03', label: 'Build 03 · active and ready' }]}
              />
            </Form.Item>
            <Form.Item name="scope" label="Export scope" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 'FULL_GRAPH', label: 'Complete active graph' },
                  { value: 'SUBGRAPH', label: 'Selected or filtered subgraph' },
                  { value: 'COMMUNITY', label: 'Community' },
                  { value: 'ENTITY_NEIGHBORHOOD', label: 'Entity neighborhood' },
                ]}
              />
            </Form.Item>
            {scope === 'SUBGRAPH' && (
              <Form.Item name="subgraphMode" label="Define subgraph">
                <Select
                  options={[
                    { value: 'selection', label: 'Selected concepts' },
                    { value: 'filter', label: 'Filter by concept type' },
                  ]}
                />
              </Form.Item>
            )}
            {scope === 'SUBGRAPH' && subgraphMode === 'filter' && (
              <Form.Item
                name="kind"
                label="Concept type filter"
                rules={[{ required: true, message: 'Choose a concept type.' }]}
                preserve={false}
              >
                <Select
                  options={['Method', 'Concept', 'Outcome'].map((value) => ({
                    value,
                    label: value,
                  }))}
                />
              </Form.Item>
            )}
            {scope === 'SUBGRAPH' && subgraphMode === 'selection' && (
              <Form.Item
                name="entities"
                preserve={false}
                label="Selected concepts"
                rules={[
                  {
                    required: true,
                    type: 'array',
                    min: 1,
                    message: 'Select at least one concept.',
                  },
                ]}
              >
                <Select
                  mode="multiple"
                  options={graphNodes.map((node) => ({ value: node.id, label: node.label }))}
                />
              </Form.Item>
            )}
            {scope === 'COMMUNITY' && (
              <Form.Item name="community" label="Community" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'grounding', label: 'Grounded answers & evidence' },
                    { value: 'terminology', label: 'Terminology across papers' },
                  ]}
                />
              </Form.Item>
            )}
            {scope === 'ENTITY_NEIGHBORHOOD' && (
              <>
                <Form.Item
                  name="entity"
                  label="Center concept"
                  rules={[{ required: true, message: 'Choose a concept.' }]}
                >
                  <Select
                    options={graphNodes.map((node) => ({ value: node.id, label: node.label }))}
                  />
                </Form.Item>
                <Form.Item name="hops" label="Neighborhood depth in this example">
                  <InputNumber min={1} max={2} precision={0} />
                </Form.Item>
              </>
            )}
            <Form.Item name="format" label="Output format" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 'JSON', label: 'JSON' },
                  { value: 'GRAPHML', label: 'GraphML' },
                  { value: 'CSV_ZIP', label: 'CSV archive (.zip)' },
                ]}
              />
            </Form.Item>
            <Button type="primary" htmlType="submit">
              Preview export request
            </Button>
          </Form>
        </section>
        <aside className="surface panel">
          <h2>Artifact provenance</h2>
          <Descriptions
            column={1}
            items={[
              { key: 'project', label: 'Project', children: 'Connected literature' },
              { key: 'build', label: 'Graph', children: 'Build 03' },
              { key: 'requester', label: 'Requested by', children: 'Mira Chen · sample account' },
            ]}
          />
          <p className="muted small">
            Exported content keeps concept identifiers, relation types, and source references within
            the selected graph scope.
          </p>
          <Alert
            type="info"
            showIcon
            title="Sample download available"
            description="The ready JSON record below downloads a small fictional graph created in your browser."
          />
        </aside>
      </div>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <section className="surface preview-table">
        <div className="table-toolbar">
          <h2 style={{ margin: 0 }}>Export history</h2>
          <Tag>Sample artifacts</Tag>
        </div>
        <Table
          rowKey="id"
          dataSource={exports}
          pagination={false}
          scroll={{ x: 720 }}
          columns={[
            {
              title: 'Export',
              dataIndex: 'id',
              render: (id: string, item) => (
                <button className="text-button" onClick={() => setSelected(item)}>
                  {id}
                </button>
              ),
            },
            { title: 'Scope', dataIndex: 'scope' },
            { title: 'Format', dataIndex: 'format' },
            {
              title: 'State',
              dataIndex: 'status',
              render: (value: string) => (
                <Tag color={value === 'Ready' ? 'green' : value === 'Failed' ? 'red' : 'blue'}>
                  {value}
                </Tag>
              ),
            },
            {
              title: 'Artifact',
              render: (_, item) => (
                <Button
                  icon={<DownloadOutlined />}
                  disabled={item.status !== 'Ready'}
                  onClick={downloadSampleGraph}
                >
                  Download sample JSON
                </Button>
              ),
            },
          ]}
        />
      </section>
      <Drawer
        title="Export details"
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={480}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {selected && (
          <>
            <h2>{selected.id}</h2>
            <Descriptions
              column={1}
              items={[
                { key: 'build', label: 'Graph', children: selected.build },
                { key: 'scope', label: 'Scope', children: selected.scope },
                { key: 'format', label: 'Format', children: selected.format },
                { key: 'status', label: 'State', children: selected.status },
              ]}
            />
            <p className="muted">{selected.note}</p>
            {selected.status === 'Ready' && (
              <Button icon={<DownloadOutlined />} onClick={downloadSampleGraph}>
                Download sample JSON
              </Button>
            )}
          </>
        )}
      </Drawer>
    </PreviewPage>
  );
}
