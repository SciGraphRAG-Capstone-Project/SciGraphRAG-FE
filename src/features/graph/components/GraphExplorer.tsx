import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Drawer, Empty, Form, Grid, Input, Select, Space } from 'antd';
import { CloseOutlined, NodeIndexOutlined, SearchOutlined } from '@ant-design/icons';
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
import { GraphNavigator } from './GraphNavigator';
import {
  entityColor,
  filterGraph,
  type GraphSelection,
  type RelationFilter,
} from '../graphPresentation';
import './graph-explorer.css';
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
  const [selection, setSelection] = useState<GraphSelection>();
  const [entityType, setEntityType] = useState('');
  const [relationStatus, setRelationStatus] = useState<RelationFilter>('ALL');
  const query = useQuery({
    queryKey: graphKeys.query(project.id, input),
    queryFn: ({ signal }) => graphApi.query(project.id, input!, signal),
    enabled: Boolean(input) && can(project, 'GRAPH_VIEW'),
  });
  const choose = useCallback((kind: 'entities' | 'relations', id: string) => {
    inspectorTrigger.current = null;
    setSelection({ kind, id });
  }, []);
  const visible = useMemo(
    () => query.data && filterGraph(query.data, entityType, relationStatus),
    [query.data, entityType, relationStatus],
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
            Use the entity and relation lists to inspect the graph with a keyboard.
          </p>
        </div>
      ) : (
        <>
          <h2 aria-live="polite">
            {node?.label || displayLabel(edge?.relationType || 'Selected relation')}
          </h2>
          {edge && (
            <>
              <p className="connection-title">
                {query.data?.nodes.find((item) => item.id === edge.sourceId)?.label ||
                  'Source entity'}{' '}
                →{' '}
                {query.data?.nodes.find((item) => item.id === edge.targetId)?.label ||
                  'Target entity'}
              </p>
              <StatusTag value={edge.status} />
              <p className="small muted">
                {edge.evidenceCount} evidence {edge.evidenceCount === 1 ? 'unit' : 'units'} ·{' '}
                {edge.active ? 'Active' : 'Inactive'} · {edge.valid ? 'Valid' : 'Invalid'}
              </p>
            </>
          )}
          {node && (
            <>
              <p className="muted small">
                <i className="entity-swatch" style={{ background: entityColor(node.nodeType) }} />{' '}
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
                  setEntityType('');
                  setRelationStatus('ALL');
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
    <div className="page-stack graph-explorer">
      <PageHeading
        title="Graph explorer"
        description="Start with a concept. Follow its connections back to the scientific evidence."
        actions={
          <span className="graph-scope-badge">
            <NodeIndexOutlined /> Project knowledge graph
          </span>
        }
      />
      <Form
        form={form}
        className="surface graph-search-bar"
        layout="vertical"
        onFinish={(values: { text?: string }) => {
          setSelection(undefined);
          setEntityType('');
          setRelationStatus('ALL');
          setInput({ queryType: 'SEARCH', text: values.text!.trim(), maxDepth: 1, maxNodes: 100 });
        }}
      >
        <Form.Item
          label="Find entity"
          name="text"
          extra="Use a concept or method name from your papers. Partial names work."
          rules={[{ required: true, whitespace: true, max: 2000 }]}
        >
          <Input
            prefix={<SearchOutlined />}
            placeholder="Search a method, dataset, concept…"
            allowClear
          />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={query.isFetching}>
          Search graph
        </Button>
        <Button
          onClick={() => {
            form.resetFields();
            setSelection(undefined);
            setEntityType('');
            setRelationStatus('ALL');
            setInput(undefined);
          }}
        >
          Reset view
        </Button>
      </Form>
      {!input && (
        <section className="surface graph-start">
          <div className="graph-start-icon">
            <NodeIndexOutlined />
          </div>
          <span className="eyebrow">EXPLORE THROUGH EVIDENCE</span>
          <h2>Your research, connected.</h2>
          <p>Search for an entity by name to explore its graph and sources.</p>
          <ol className="graph-start-steps">
            <li>
              <span>01</span>Find a scientific concept
            </li>
            <li>
              <span>02</span>Follow a direct connection
            </li>
            <li>
              <span>03</span>Read the source evidence
            </li>
          </ol>
          <p className="small muted">
            An active graph build is required. Searches return a bounded view of this Project.
          </p>
        </section>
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
            <div
              className={`surface graph-workspace${!compact && selection ? ' has-inspector' : ''}`}
              ref={workbench}
            >
              <div className="graph-filter-bar">
                <div>
                  <span className="eyebrow">
                    {input?.queryType === 'NEIGHBORHOOD' ? 'ONE-HOP NEIGHBORHOOD' : 'SEARCH VIEW'}
                  </span>
                  {input?.queryType === 'SEARCH' && (
                    <strong className="graph-query-label">{input.text}</strong>
                  )}
                  <p className="small muted">
                    {query.data.nodes.length} entities · {query.data.edges.length} relations
                    returned
                    {entityType || relationStatus !== 'ALL' ? ' · Filters apply to this view' : ''}
                  </p>
                </div>
                <Space wrap>
                  <Select
                    aria-label="Entity type"
                    value={entityType}
                    options={[
                      { value: '', label: 'All entity types' },
                      ...[...new Set(query.data.nodes.map((item) => item.nodeType))]
                        .sort()
                        .map((type) => ({ value: type, label: displayLabel(type) })),
                    ]}
                    onChange={(value) => {
                      setEntityType(value);
                      setSelection(undefined);
                    }}
                  />
                  <Select
                    aria-label="Relation status"
                    value={relationStatus}
                    options={[
                      { value: 'ALL', label: 'All relation statuses' },
                      { value: 'ACCEPTED', label: 'Accepted relations' },
                      { value: 'NEEDS_REVIEW', label: 'Needs review relations' },
                    ]}
                    onChange={(value) => {
                      setRelationStatus(value);
                      setSelection(undefined);
                    }}
                  />
                  {(entityType || relationStatus !== 'ALL') && (
                    <Button
                      type="text"
                      onClick={() => {
                        setEntityType('');
                        setRelationStatus('ALL');
                        setSelection(undefined);
                      }}
                    >
                      Clear filters
                    </Button>
                  )}
                </Space>
              </div>
              <div className="graph-workbench">
                <GraphNavigator
                  key={`${query.data.buildId}:${JSON.stringify(input)}`}
                  data={visible!}
                  selection={selection}
                  onSelect={selectFromList}
                />
                <Suspense fallback={<RemoteState pending />}>
                  <GraphCanvas data={visible!} selection={selection} onSelect={choose} />
                </Suspense>
                {!compact && selection && (
                  <aside className="graph-inspector" aria-label="Source inspector">
                    {inspector}
                  </aside>
                )}
              </div>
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
          </>
        )}
      </ResearchState>
    </div>
  );
}
