import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Drawer, Empty, Form, Grid, Input, Space, Table } from 'antd';
import { CloseOutlined, NodeIndexOutlined } from '@ant-design/icons';
import { can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState, Unavailable } from '@/shared/components/RemoteState';
import { graphApi, graphKeys } from '../api';
import type { GraphQuery } from '../types';
import { SourceEvidence } from './SourceEvidence';
import { ResearchState } from './ResearchState';
import { StatusTag } from '@/shared/components/StatusTag';
import { RecordedValue } from '@/shared/components/RecordedValue';
import { displayLabel } from '@/shared/lib/presentation';
const GraphCanvas = lazy(() => import('./GraphCanvas').then((m) => ({ default: m.GraphCanvas })));
export function GraphExplorer() {
  const project = useProject();
  return <ProjectGraphExplorer key={project.id} />;
}
function ProjectGraphExplorer() {
  const project = useProject();
  const screens = Grid.useBreakpoint();
  const compact = screens.lg === false;
  const workbench = useRef<HTMLDivElement>(null);
  const inspectorTrigger = useRef<HTMLElement | null>(null);
  const [form] = Form.useForm<{ text?: string }>();
  const [input, setInput] = useState<GraphQuery>();
  const [selection, setSelection] = useState<{ kind: 'entities' | 'relations'; id: string }>();
  const query = useQuery({
    queryKey: graphKeys.query(project.id, input),
    queryFn: ({ signal }) => graphApi.query(project.id, input!, signal),
    enabled: Boolean(input) && can(project, 'GRAPH_VIEW'),
  });
  const choose = useCallback((kind: 'entities' | 'relations', id: string) => {
    inspectorTrigger.current = null;
    setSelection({ kind, id });
  }, []);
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
  function selectFromList(kind: 'entities' | 'relations', id: string, trigger: HTMLElement) {
    inspectorTrigger.current = trigger;
    setSelection({ kind, id });
    if (!compact)
      workbench.current?.scrollIntoView?.({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  }
  function closeInspector() {
    setSelection(undefined);
    // Wait for the closing render to release its focus trap, including interrupted opening.
    const trigger = inspectorTrigger.current;
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    });
  }
  const edge = query.data?.edges.find((item) => item.id === selection?.id);
  const inspector = (
    <>
      <div className="inspector-heading">
        <span className="eyebrow">SOURCE INSPECTOR</span>
        {!compact && selection && (
          <Button
            type="text"
            aria-label="Close inspector"
            icon={<CloseOutlined />}
            onClick={closeInspector}
          />
        )}
      </div>
      {!selection ? (
        <div className="inspector-empty">
          <NodeIndexOutlined />
          <h2>Follow a connection</h2>
          <p>
            Select an entity or relation to inspect its sources, qualifiers, and independent
            assertions.
          </p>
          <p className="small muted">
            You can also select an item from the accessible lists below the graph.
          </p>
        </div>
      ) : (
        <>
          <h2 aria-live="polite">
            {node?.label || displayLabel(edge?.relationType || 'Selected relation')}
          </h2>
          {edge && (
            <p className="connection-title">
              {query.data?.nodes.find((item) => item.id === edge.sourceId)?.label ||
                'Source entity'}{' '}
              →{' '}
              {query.data?.nodes.find((item) => item.id === edge.targetId)?.label ||
                'Target entity'}
            </p>
          )}
          {node && (
            <>
              <p className="muted small">
                {displayLabel(node.nodeType)} · Aliases:{' '}
                {node.aliases?.join(', ') || 'None recorded'}
              </p>
              <section aria-label="Paper mentions">
                <h3>Paper mentions</h3>
                {node.paperMentions?.length ? (
                  <>
                    <p className="muted small">
                      A mention alone does not establish a scientific relation.
                    </p>
                    <ul>
                      {[...new Set(node.paperMentions)].map((paperId, index) => (
                        <li key={paperId}>
                          <Link
                            className="source-link"
                            to={`/projects/${project.id}/papers/${encodeURIComponent(paperId)}`}
                          >
                            Open mentioning paper {index + 1}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="muted small">No paper mentions recorded.</p>
                )}
              </section>
              <Button
                block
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
            </>
          )}
          {can(project, 'GRAPH_EVIDENCE_VIEW') ? (
            <section className="inspector-evidence">
              <h3>Evidence and independent assertions</h3>
              <ResearchState
                pending={evidence.isPending}
                error={evidence.error}
                retry={() => {
                  void evidence.refetch();
                }}
              >
                {evidence.data && evidence.data.buildId !== query.data?.buildId ? (
                  <Alert
                    type="warning"
                    title="The active graph has changed"
                    description="Reset the graph view before inspecting this evidence."
                  />
                ) : (
                  <>
                    {evidence.data?.assertions.map((assertion) => (
                      <article className="assertion-card" key={assertion.id}>
                        <StatusTag value={assertion.status} />
                        <h3>{displayLabel(assertion.relationType)}</h3>
                        <p className="small muted">
                          {assertion.active ? 'Active' : 'Inactive'} ·{' '}
                          {assertion.valid ? 'Valid' : 'Invalid'}
                        </p>
                        <details className="qualifier-details">
                          <summary>Experimental qualifiers</summary>
                          <RecordedValue value={assertion.qualifiers ?? {}} />
                        </details>
                        <SourceEvidence items={assertion.evidence} />
                      </article>
                    ))}
                    {evidence.data && (
                      <SourceEvidence
                        items={evidence.data.evidence.filter(
                          (item) =>
                            !evidence.data.assertions.some((assertion) =>
                              assertion.evidence.some((unit) => unit.id === item.id),
                            ),
                        )}
                      />
                    )}
                    {evidence.data &&
                      !evidence.data.assertions.length &&
                      !evidence.data.evidence.length && (
                        <Empty description="No source evidence recorded for this selection" />
                      )}
                  </>
                )}
              </ResearchState>
            </section>
          ) : (
            <p className="inline-note">
              Source inspection requires evidence-viewing permission. Ask your Project Owner for
              access.
            </p>
          )}
        </>
      )}
    </>
  );
  return (
    <div className="page-stack">
      <PageHeading
        title="Graph explorer"
        description="Explore the connections between concepts. Select a connection to trace its source evidence."
      />
      <Form
        form={form}
        layout="inline"
        onFinish={(values: { text?: string }) => {
          setSelection(undefined);
          setInput({ queryType: 'SEARCH', text: values.text!.trim(), maxDepth: 1, maxNodes: 100 });
        }}
      >
        <Form.Item
          label="Find entity"
          name="text"
          rules={[{ required: true, whitespace: true, max: 2000 }]}
        >
          <Input allowClear />
        </Form.Item>
        <Button htmlType="submit">Search graph</Button>
        <Button
          onClick={() => {
            form.resetFields();
            setSelection(undefined);
            setInput(undefined);
          }}
        >
          Reset view
        </Button>
      </Form>
      {!input && (
        <Empty description="Search for an entity by name to explore its graph and sources." />
      )}
      <ResearchState
        pending={Boolean(input) && query.isPending}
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
            <div className="graph-workbench" ref={workbench}>
              <Suspense fallback={<RemoteState pending />}>
                <GraphCanvas data={query.data} onSelect={choose} />
              </Suspense>
              {!compact && (
                <aside className="surface graph-inspector" aria-label="Source inspector">
                  {inspector}
                </aside>
              )}
            </div>
            <Drawer
              title="Source inspector"
              open={compact && Boolean(selection)}
              placement="right"
              size="large"
              onClose={closeInspector}
              destroyOnHidden
              focusable={{ focusTriggerAfterClose: false }}
              afterOpenChange={(open) => {
                if (!open && inspectorTrigger.current?.isConnected)
                  inspectorTrigger.current.focus();
              }}
            >
              {compact && inspector}
            </Drawer>
            <section className="surface panel graph-accessible-lists">
              <h2>Entities</h2>
              <Space wrap>
                {query.data.nodes.map((item) => (
                  <Button
                    key={item.id}
                    aria-pressed={selection?.id === item.id}
                    onClick={(event) => selectFromList('entities', item.id, event.currentTarget)}
                  >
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
                      <Button
                        type="link"
                        aria-pressed={selection?.id === item.id}
                        onClick={(event) =>
                          selectFromList('relations', item.id, event.currentTarget)
                        }
                      >
                        {displayLabel(item.relationType)}
                      </Button>
                    ),
                  },
                  {
                    title: 'Status',
                    dataIndex: 'status',
                    render: (value) => <StatusTag value={value} />,
                  },
                  { title: 'Evidence', dataIndex: 'evidenceCount' },
                ]}
              />
            </section>
          </>
        )}
      </ResearchState>
    </div>
  );
}
