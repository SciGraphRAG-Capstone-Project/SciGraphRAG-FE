import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Descriptions, Form, Input, Space, Table, Tag } from 'antd';
import { can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState, Unavailable } from '@/shared/components/RemoteState';
import { graphApi, graphKeys } from '../api';
import type { GraphQuery } from '../types';
import { GraphCanvas } from './GraphCanvas';
import { SourceEvidence } from './SourceEvidence';
export function GraphExplorer() {
  const project = useProject();
  const [form] = Form.useForm<{ text?: string }>();
  const [input, setInput] = useState<GraphQuery>({
    queryType: 'SEARCH',
    text: '',
    maxDepth: 1,
    maxNodes: 100,
  });
  const [selection, setSelection] = useState<{ kind: 'entities' | 'relations'; id: string }>();
  const query = useQuery({
    queryKey: graphKeys.query(project.id, input),
    queryFn: () => graphApi.query(project.id, input),
    enabled: can(project, 'GRAPH_VIEW'),
  });
  const choose = useCallback(
    (kind: 'entities' | 'relations', id: string) => setSelection({ kind, id }),
    [],
  );
  const evidence = useQuery({
    queryKey: graphKeys.evidence(
      project.id,
      selection?.kind ?? 'entities',
      selection?.id ?? '',
      query.data?.buildId ?? '',
    ),
    queryFn: () => graphApi.evidence(project.id, selection!.kind, selection!.id),
    enabled: Boolean(selection) && can(project, 'GRAPH_EVIDENCE_VIEW'),
  });
  if (!can(project, 'GRAPH_VIEW'))
    return (
      <Unavailable
        title="Graph access unavailable"
        detail="Your current Project permissions do not include graph viewing."
      />
    );
  const node = query.data?.nodes.find((item) => item.id === selection?.id);
  return (
    <div className="page-stack">
      <PageHeading
        title="Graph explorer"
        description="Explore canonical entities and source-specific scientific assertions."
      />
      <Form
        form={form}
        layout="inline"
        onFinish={(values: { text?: string }) => {
          setSelection(undefined);
          setInput({ queryType: 'SEARCH', text: values.text, maxDepth: 1, maxNodes: 100 });
        }}
      >
        <Form.Item label="Find entity" name="text" rules={[{ max: 2000 }]}>
          <Input allowClear />
        </Form.Item>
        <Button htmlType="submit">Search graph</Button>
        <Button
          onClick={() => {
            form.resetFields();
            setSelection(undefined);
            setInput({ queryType: 'SEARCH', text: '', maxDepth: 1, maxNodes: 100 });
          }}
        >
          Reset view
        </Button>
      </Form>
      <RemoteState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        {query.data && (
          <>
            {query.data.truncated && (
              <Alert
                type="info"
                title="Showing a bounded graph view"
                description="Search a specific entity or explore its one-hop neighborhood to inspect more."
              />
            )}
            <GraphCanvas data={query.data} onSelect={choose} />
            <section className="surface panel">
              <h2>Entities</h2>
              <Space wrap>
                {query.data.nodes.map((item) => (
                  <Button key={item.id} onClick={() => choose('entities', item.id)}>
                    {item.label}
                  </Button>
                ))}
              </Space>
              <h2 style={{ marginTop: 24 }}>Relations</h2>
              <Table
                rowKey="id"
                dataSource={query.data.edges}
                pagination={false}
                scroll={{ x: 500 }}
                columns={[
                  {
                    title: 'Relation',
                    render: (_, item) => (
                      <Button type="link" onClick={() => choose('relations', item.id)}>
                        {item.relationType}
                      </Button>
                    ),
                  },
                  { title: 'Status', dataIndex: 'status', render: (value) => <Tag>{value}</Tag> },
                  { title: 'Evidence', dataIndex: 'evidenceCount' },
                ]}
              />
            </section>
            {node && (
              <section className="surface panel">
                <h2>{node.label}</h2>
                <p>Type: {node.nodeType}</p>
                <p>Aliases: {node.aliases?.join(', ') || 'None recorded'}</p>
                <Button
                  onClick={() => {
                    setSelection(undefined);
                    setInput({
                      queryType: 'NEIGHBORHOOD',
                      entityIds: [node.id],
                      maxDepth: 1,
                      maxNodes: 100,
                    });
                  }}
                >
                  Explore one-hop neighbors
                </Button>
              </section>
            )}
            {selection && can(project, 'GRAPH_EVIDENCE_VIEW') && (
              <section className="surface panel">
                <h2>Evidence and independent assertions</h2>
                <RemoteState
                  pending={evidence.isPending}
                  error={evidence.error}
                  retry={() => {
                    void evidence.refetch();
                  }}
                >
                  {evidence.data && evidence.data.buildId !== query.data.buildId ? (
                    <Alert
                      type="warning"
                      title="The active graph has changed"
                      description="Reset the graph view before inspecting this evidence."
                    />
                  ) : (
                    <>
                      {evidence.data?.assertions.map((assertion) => (
                        <article key={assertion.id}>
                          <Tag>{assertion.status}</Tag>
                          <p>{assertion.relationType}</p>
                          <Descriptions
                            column={1}
                            items={[
                              {
                                key: 'eligibility',
                                label: 'Current flags',
                                children: `${assertion.active ? 'Active' : 'Inactive'} · ${assertion.valid ? 'Valid' : 'Invalid'}`,
                              },
                              {
                                key: 'qualifiers',
                                label: 'Qualifiers',
                                children: JSON.stringify(assertion.qualifiers ?? {}),
                              },
                            ]}
                          />
                          <SourceEvidence items={assertion.evidence} />
                        </article>
                      ))}
                      {evidence.data && <SourceEvidence items={evidence.data.evidence} />}
                    </>
                  )}
                </RemoteState>
              </section>
            )}
          </>
        )}
      </RemoteState>
    </div>
  );
}
