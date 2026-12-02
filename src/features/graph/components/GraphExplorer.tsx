import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Drawer, Empty, Grid, Select, Space } from 'antd';
import {
  CloseOutlined,
  NodeIndexOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
} from '@ant-design/icons';
import { can } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState, Unavailable } from '@/shared/components/RemoteState';
import { graphApi, graphKeys } from '../api';
import { explorationCache } from '../graphViewCache';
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
  const [params] = useSearchParams();
  return <ProjectGraphExplorer key={`${project.id}:${params.get('buildId') ?? 'active'}`} />;
}
function ProjectGraphExplorer() {
  const project = useProject();
  const [searchParams] = useSearchParams();
  const requestedBuildId = searchParams.get('buildId') || undefined;
  const explorationKey = `${project.id}:${requestedBuildId ?? 'active'}`;
  const saved = explorationCache.get(explorationKey);
  const screens = Grid.useBreakpoint();
  const compact = screens.xl === false;
  const workbench = useRef<HTMLDivElement>(null);
  const inspectorTrigger = useRef<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', close);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', close);
    };
  }, [expanded]);
  const [input, setInput] = useState<GraphQuery>(saved?.input ?? overviewQuery);
  const [selection, setSelection] = useState<GraphSelection | undefined>(saved?.selection);
  const [entityType, setEntityType] = useState(saved?.entityType ?? '');
  const [relationStatus, setRelationStatus] = useState<RelationFilter>(
    saved?.relationStatus ?? 'ALL',
  );
  useEffect(() => {
    explorationCache.set(explorationKey, { input, selection, entityType, relationStatus });
  }, [explorationKey, input, selection, entityType, relationStatus]);
  const isOverview = input.queryType === 'SEARCH' && !input.text;
  const query = useQuery({
    queryKey: graphKeys.query(project.id, input, requestedBuildId),
    queryFn: ({ signal }) => graphApi.query(project.id, input, signal, requestedBuildId),
    enabled: can(project, 'GRAPH_VIEW'),
    staleTime: 60_000,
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
  const selectionExists = Boolean(
    selection &&
    query.data &&
    (selection.kind === 'entities'
      ? query.data.nodes.some((node) => node.id === selection.id)
      : query.data.edges.some((edge) => edge.id === selection.id)),
  );
  useEffect(() => {
    if (query.data && selection && !selectionExists) setSelection(undefined);
  }, [query.data, selection, selectionExists]);
  const evidence = useQuery({
    queryKey: graphKeys.evidence(
      project.id,
      selection?.kind ?? 'entities',
      selection?.id ?? '',
      query.data?.buildId ?? '',
    ),
    queryFn: () => graphApi.evidence(project.id, selection!.kind, selection!.id, requestedBuildId),
    enabled: selectionExists && can(project, 'GRAPH_EVIDENCE_VIEW'),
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
    if (!compact && !window.matchMedia('(min-width: 1280px) and (min-height: 900px)').matches)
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
      {!isOverview && !query.data && (
        <Button
          onClick={() => {
            clearSelectionAndFilters();
            setInput(overviewQuery);
          }}
        >
          Back to full graph
        </Button>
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
                description="This overview contains up to 500 entities. Select an entity and explore its one-hop neighbors to see more connections."
              />
            )}
            {query.data.edges.length > graph.edges.length && (
              <Alert
                type="warning"
                title="Some connections could not be shown"
                description="Their entities are outside the returned view. Select an entity and explore its neighborhood to inspect more connections."
              />
            )}
            <div
              className={`surface graph-workspace${!compact && selection ? ' has-inspector' : ''}${expanded ? ' graph-expanded' : ''}`}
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
                    {isOverview ? ' · Up to 500 entities shown' : ''}
                    {entityType || relationStatus !== 'ALL' ? ' · Filters apply to this view' : ''}
                  </p>
                </div>
                <Button
                  aria-label={expanded ? 'Exit expanded view' : 'Expand graph'}
                  icon={expanded ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? 'Exit expanded view' : 'Expand graph'}
                </Button>
                {!isOverview && (
                  <Button
                    onClick={() => {
                      clearSelectionAndFilters();
                      setInput(overviewQuery);
                    }}
                  >
                    Back to full graph
                  </Button>
                )}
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
              <div className="graph-workbench">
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
