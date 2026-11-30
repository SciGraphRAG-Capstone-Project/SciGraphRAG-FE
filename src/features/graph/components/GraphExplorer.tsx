import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
const overviewQuery: GraphQuery = { queryType: 'SEARCH', maxDepth: 1, maxNodes: 500 };

export function GraphExplorer() {
  const project = useProject();
  return <ProjectGraphExplorer key={project.id} />;
}
function ProjectGraphExplorer() {
  const project = useProject();
  const [searchParams] = useSearchParams();
  const requestedBuildId = searchParams.get('buildId') || undefined;
  const screens = Grid.useBreakpoint();
  const compact = screens.lg === false;
  const workbench = useRef<HTMLDivElement>(null);
  const inspectorTrigger = useRef<HTMLElement | null>(null);
  const [form] = Form.useForm<{ text?: string }>();
  const [input, setInput] = useState<GraphQuery>(overviewQuery);
  const [resetKey, setResetKey] = useState(0);
  const [selection, setSelection] = useState<GraphSelection>();
  const [entityType, setEntityType] = useState('');
  const [relationStatus, setRelationStatus] = useState<RelationFilter>('ALL');
  const isOverview = input.queryType === 'SEARCH' && !input.text;
  const query = useQuery({
    queryKey: graphKeys.query(project.id, input, requestedBuildId),
    queryFn: ({ signal }) => graphApi.query(project.id, input, signal, requestedBuildId),
    enabled: can(project, 'GRAPH_VIEW'),
    staleTime: 0,
  });
  const choose = useCallback((kind: 'entities' | 'relations', id: string) => {
    inspectorTrigger.current = null;
    setSelection({ kind, id });
  }, []);
  const graph = useMemo(() => query.data && filterGraph(query.data, '', 'ALL'), [query.data]);
  const visible = useMemo(
    () => graph && filterGraph(graph, entityType, relationStatus),
    [graph, entityType, relationStatus],
  );
  const evidence = useQuery({
    queryKey: graphKeys.evidence(
      project.id,
      selection?.kind ?? 'entities',
      selection?.id ?? '',
      query.data?.buildId ?? '',
    ),
    queryFn: () => graphApi.evidence(project.id, selection!.kind, selection!.id, requestedBuildId),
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
  function clearSelectionAndFilters() {
    setSelection(undefined);
    setEntityType('');
    setRelationStatus('ALL');
  }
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
              {!query.data?.readOnly && (
                <Button
                  block
                  onClick={() => {
                    clearSelectionAndFilters();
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
              )}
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
        description={
          query.data?.readOnly
            ? `Viewing the immutable snapshot of graph build ${query.data.buildNumber ?? ''}.`
            : 'Explore your active graph, then follow a connection back to its scientific evidence.'
        }
        actions={
          <span className="graph-scope-badge">
            <NodeIndexOutlined /> Project knowledge graph
          </span>
        }
      />
      {requestedBuildId && (
        <Alert
          type="warning"
          showIcon
          title={`Viewing historical graph build ${query.data?.buildNumber ?? ''}`}
          description="Historical builds are read-only. Search, graph traversal, merge, delete and all curation actions are available only on the active build."
          action={<Link to={`/projects/${project.id}/graph`}>Switch to active build</Link>}
        />
      )}
      {!requestedBuildId && (
        <Form
          form={form}
          className="surface graph-search-bar"
          layout="vertical"
          onFinish={(values: { text?: string }) => {
            clearSelectionAndFilters();
            setInput({
              queryType: 'SEARCH',
              text: values.text!.trim(),
              maxDepth: 1,
              maxNodes: 100,
            });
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
          <Button type="primary" htmlType="submit" loading={!isOverview && query.isFetching}>
            Search graph
          </Button>
          <Button
            loading={isOverview && query.isFetching}
            onClick={() => {
              form.resetFields();
              clearSelectionAndFilters();
              setResetKey((key) => key + 1);
              if (isOverview) void query.refetch();
              else setInput(overviewQuery);
            }}
          >
            Reset view
          </Button>
        </Form>
      )}
      <ResearchState
        pending={query.isPending}
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      >
        {query.data && graph && visible && (
          <>
            {query.data.truncated && (
              <Alert
                type="info"
                title="Showing a bounded graph view"
                description="This view does not contain the whole graph. Search for an entity or explore its one-hop neighbors to see other connections."
              />
            )}
            {query.data.edges.length > graph.edges.length && (
              <Alert
                type="warning"
                title="Some connections could not be shown"
                description="Their entities are outside the returned view. Search for a specific entity to inspect its neighborhood."
              />
            )}
            <div
              className={`surface graph-workspace${!compact && selection ? ' has-inspector' : ''}`}
              ref={workbench}
            >
              <div className="graph-filter-bar">
                <div>
                  <span className="eyebrow">
                    {isOverview
                      ? 'PROJECT OVERVIEW'
                      : input.queryType === 'NEIGHBORHOOD'
                        ? 'ONE-HOP NEIGHBORHOOD'
                        : 'SEARCH VIEW'}
                  </span>
                  {!isOverview && input.queryType === 'SEARCH' && (
                    <strong className="graph-query-label">{input.text}</strong>
                  )}
                  <p className="small muted">
                    {graph.nodes.length} entities · {graph.edges.length} relations loaded
                    {entityType || relationStatus !== 'ALL' ? ' · Filters apply to this view' : ''}
                  </p>
                  {isOverview && (
                    <p className="small muted">
                      All entities from the active graph, up to the 500-entity safety limit. Select
                      one to explore its sources.
                    </p>
                  )}
                </div>
                {!query.data.readOnly && (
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
                          clearSelectionAndFilters();
                        }}
                      >
                        Clear filters
                      </Button>
                    )}
                  </Space>
                )}
              </div>
              <div className="graph-workbench" key={resetKey}>
                <GraphNavigator
                  key={`${query.data.buildId}:${JSON.stringify(input)}`}
                  data={visible}
                  selection={selection}
                  onSelect={selectFromList}
                  readOnly={query.data.readOnly}
                />
                <Suspense fallback={<RemoteState pending />}>
                  <GraphCanvas
                    data={visible}
                    selection={selection}
                    onSelect={choose}
                    emptyDescription={
                      isOverview && !graph.nodes.length
                        ? 'No entities were returned for the active graph. Refresh the overview or check graph builds.'
                        : entityType || relationStatus !== 'ALL'
                          ? 'No entities match these filters. Clear filters to return to this view.'
                          : undefined
                    }
                  />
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
