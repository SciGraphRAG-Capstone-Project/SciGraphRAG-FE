import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Empty, Form, InputNumber, Select, Space, Tag } from 'antd';
import { ArrowRightOutlined, SwapOutlined } from '@ant-design/icons';
import { demoPapers } from '@/entities/paper/demo';
import { PreviewPage } from '@/shared/components/PreviewPage';
import { graphEdges, graphNodes } from '../model/explorer';
import { findPreviewPaths, type PreviewPath } from '../model/discovery';

interface DiscoveryInput {
  source: string;
  target: string;
  hops: number;
  relation: string;
}

export function Discovery() {
  const [form] = Form.useForm<DiscoveryInput>();
  const [paths, setPaths] = useState<PreviewPath[]>();
  const [query, setQuery] = useState<DiscoveryInput>();
  const [expanded, setExpanded] = useState<string>();
  const options = [
    ...graphNodes.map((node) => ({ value: node.id, label: node.label })),
    { value: 'unlinked', label: 'Unlinked concept · no-path example' },
  ];
  return (
    <PreviewPage
      title="Discover hidden connections"
      description="Follow a source-backed path between two scientific concepts."
      actions={<Link to="/graph">Open graph explorer →</Link>}
    >
      <Alert
        showIcon
        type="info"
        title="Build 03 · Fictional graph"
        description="This explorer follows the small sample graph. Result order and the 2–5 hop controls illustrate the interface; they do not define a scientific ranking method or production limit."
      />
      <section className="surface panel">
        <Form
          form={form}
          layout="vertical"
          initialValues={{ source: 'aliases', target: 'traceability', hops: 5, relation: 'All' }}
          onValuesChange={() => {
            setPaths(undefined);
            setQuery(undefined);
            setExpanded(undefined);
          }}
          onFinish={(values) => {
            setPaths(findPreviewPaths(values.source, values.target, values.hops, values.relation));
            setQuery(values);
            setExpanded(undefined);
          }}
        >
          <div className="form-grid">
            <Form.Item name="source" label="Source concept" rules={[{ required: true }]}>
              <Select showSearch optionFilterProp="label" options={options} />
            </Form.Item>
            <Form.Item
              name="target"
              label="Target concept"
              dependencies={['source']}
              rules={[
                { required: true },
                ({ getFieldValue }) => ({
                  validator(_, value: string) {
                    return value !== getFieldValue('source')
                      ? Promise.resolve()
                      : Promise.reject(new Error('Choose a different target concept.'));
                  },
                }),
              ]}
            >
              <Select showSearch optionFilterProp="label" options={options} />
            </Form.Item>
            <Form.Item
              name="hops"
              label="Maximum hops in this example"
              rules={[{ required: true, type: 'number', min: 2, max: 5 }]}
            >
              <InputNumber min={2} max={5} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="relation" label="Relation filter">
              <Select
                options={['All', ...graphEdges.map((edge) => edge.label)].map((value) => ({
                  value,
                  label: value,
                }))}
              />
            </Form.Item>
          </div>
          <Space wrap>
            <Button type="primary" htmlType="submit">
              Explore sample paths
            </Button>
            <Button
              icon={<SwapOutlined />}
              onClick={() => {
                const values = form.getFieldsValue();
                form.setFieldsValue({ source: values.target, target: values.source });
                setPaths(undefined);
                setQuery(undefined);
              }}
            >
              Swap concepts
            </Button>
          </Space>
        </Form>
      </section>
      {paths === undefined ? (
        <section className="surface panel">
          <Empty description="Choose two concepts to inspect their possible connection" />
        </section>
      ) : !paths.length ? (
        <section className="surface panel">
          <Empty description="No grounded path in this sample graph" />
          <p className="muted small">
            Try increasing the example hop limit, clearing the relation filter, or choosing
            connected concepts. No unsupported connection was generated.
          </p>
        </section>
      ) : (
        paths.map((path, index) => (
          <article className="surface panel" key={path.map((edge) => edge.id).join('-')}>
            <div className="panel-header">
              <div>
                <Tag color="green">Sample rank {index + 1}</Tag>
                <Tag>{path.length} hops</Tag>
                <h2 style={{ marginTop: 14 }}>
                  From {graphNodes.find((node) => node.id === query?.source)?.label} to{' '}
                  {graphNodes.find((node) => node.id === query?.target)?.label}
                </h2>
              </div>
              <Link to="/reviews/new">Flag for review</Link>
            </div>
            <div className="path-chain">
              {path.map((edge, hop) => (
                <Space key={edge.id} wrap>
                  <span className="path-node">
                    {graphNodes.find((node) => node.id === edge.source)?.label}
                  </span>
                  <ArrowRightOutlined />
                  {hop === path.length - 1 && (
                    <span className="path-node">
                      {graphNodes.find((node) => node.id === edge.target)?.label}
                    </span>
                  )}
                </Space>
              ))}
            </div>
            <p className="muted">
              This candidate path links concepts through their source contexts. It does not
              establish a new scientific fact or a causal effect.
            </p>
            {path.map((edge, hop) => {
              const paper = demoPapers.find((item) => item.id === edge.paper);
              return (
                <section key={edge.id} style={{ marginTop: 18 }}>
                  <button
                    className="text-button"
                    aria-expanded={expanded === edge.id}
                    onClick={() => setExpanded(expanded === edge.id ? undefined : edge.id)}
                  >
                    Hop {hop + 1}: {graphNodes.find((node) => node.id === edge.source)?.label} →{' '}
                    {edge.label} → {graphNodes.find((node) => node.id === edge.target)?.label}
                  </button>
                  {expanded === edge.id && paper && (
                    <div>
                      <blockquote className="source-quote">{paper.passage}</blockquote>
                      <Link to={`/papers/${paper.id}`}>
                        {paper.title} · page {paper.page}
                      </Link>
                      <p className="muted small">Fictional supporting passage.</p>
                    </div>
                  )}
                </section>
              );
            })}
          </article>
        ))
      )}
    </PreviewPage>
  );
}
