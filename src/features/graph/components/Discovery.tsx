import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Alert, Button, FloatButton, Form, InputNumber, Tag, Tooltip } from 'antd';
import { can, canResearch } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { SaveFindingButton } from '@/features/findings';
import { PageHeading } from '@/shared/components/PageHeading';
import { Unavailable } from '@/shared/components/RemoteState';
import { useCommand } from '@/shared/hooks/useCommand';
import { ApiError } from '@/shared/api/client';
import { graphApi } from '../api';
import type { GraphNode, HiddenResult } from '../types';
import { GraphEntitySelect } from './GraphEntitySelect';
import { SourceEvidence } from './SourceEvidence';
import { ResearchState } from './ResearchState';
import {
  ArrowRightOutlined,
  CompassOutlined,
  DoubleLeftOutlined,
  DoubleRightOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  LeftOutlined,
  RightOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { displayLabel } from '@/shared/lib/presentation';
import { useActiveGraph } from '../hooks/useActiveGraph';
import { EvidencePaperPreview, type EvidencePaperPreviewValue } from './EvidencePaperPreview';
type PathInput = { sourceEntityId: string; targetEntityId: string; maxHops: number };
type DiscoveryMode = 'OVERVIEW' | 'PAIR_SEARCH';
type DiscoveryPage = HiddenResult & { pageKey: string };
const PATHS_PER_PAGE = 10;
const MAX_VISIBLE_PAGES = 5;
const OVERVIEW_CANDIDATE_LIMIT = 100;

function visiblePageIndexes(total: number, current: number) {
  const count = Math.min(total, MAX_VISIBLE_PAGES);
  const start = Math.min(Math.max(current - Math.floor(count / 2), 0), total - count);
  return Array.from({ length: count }, (_, index) => start + index);
}

function toDiscoveryPages(result: HiddenResult): DiscoveryPage[] {
  if (result.paths.length === 0) return [{ ...result, pageKey: `${result.resultId}:0` }];
  const pageCount = Math.ceil(result.paths.length / PATHS_PER_PAGE);
  return Array.from({ length: pageCount }, (_, index) => {
    const isLastPage = index === pageCount - 1;
    return {
      ...result,
      pageKey: `${result.resultId}:${index}`,
      paths: result.paths.slice(index * PATHS_PER_PAGE, (index + 1) * PATHS_PER_PAGE),
      hasMore: isLastPage ? result.hasMore : false,
      nextCursor: isLastPage ? result.nextCursor : undefined,
    };
  });
}
export function Discovery() {
  const project = useProject();
  const allowed = canResearch(project, 'GRAPH_HIDDEN_PATH_DISCOVER') && can(project, 'GRAPH_VIEW');
  const active = useActiveGraph(allowed);
  let content: ReactNode;
  if (!canResearch(project, 'GRAPH_HIDDEN_PATH_DISCOVER')) {
    content = (
      <Unavailable
        title="Discovery unavailable"
        detail="An Active Project and hidden-path permission are required."
      />
    );
  } else if (!can(project, 'GRAPH_VIEW')) {
    content = (
      <Unavailable
        title="Entity selection unavailable"
        detail="Ask your Project Owner for graph viewing permission to select the source and target entities."
      />
    );
  } else if (active.isPending || active.error || !active.data) {
    content = (
      <ResearchState
        pending={active.isPending}
        error={
          active.error ??
          (active.isSuccess && !active.data
            ? new ApiError('ACTIVE_BUILD_NOT_FOUND', 404)
            : undefined)
        }
        retry={() => {
          void active.refetch();
        }}
      />
    );
  } else {
    content = (
      <ProjectDiscovery
        key={`${project.id}:${active.data.id}`}
        buildNumber={active.data.buildNumber}
      />
    );
  }
  return (
    <div className="page-stack">
      <PageHeading
        title="Hidden connections"
        description="Ranked candidate paths with source evidence for every hop."
      />
      {content}
    </div>
  );
}

function ProjectDiscovery({ buildNumber }: { buildNumber: number }) {
  const project = useProject();
  const [form] = Form.useForm<Omit<PathInput, 'maxHops'>>();
  const [mode, setMode] = useState<DiscoveryMode>('OVERVIEW');
  const [maxHops, setMaxHops] = useState(3);
  const [selectedLabels, setSelectedLabels] = useState<Record<string, string>>({});
  const [scope, setScope] = useState<PathInput>();
  const [pages, setPages] = useState<DiscoveryPage[]>([]);
  const [currentPage, setCurrentPage] = useState(0);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set());
  const [paperPreview, setPaperPreview] = useState<EvidencePaperPreviewValue>();
  const [buildChanged, setBuildChanged] = useState(false);
  const activePage = pages[currentPage];
  const resultBuildId = pages[0]?.buildId;
  const entityIds = [
    ...new Set(
      (activePage?.paths ?? []).flatMap((path) =>
        path.hops.flatMap((hop) => [hop.fromEntityId, hop.toEntityId]),
      ),
    ),
  ]
    .filter((id) => !selectedLabels[id])
    .sort();
  const names = useQuery({
    queryKey: ['project', project.id, 'graph', resultBuildId, 'path-labels', entityIds],
    enabled:
      Boolean(entityIds.length) &&
      !buildChanged &&
      canResearch(project, 'GRAPH_HIDDEN_PATH_DISCOVER') &&
      can(project, 'GRAPH_VIEW'),
    queryFn: async ({ signal }) => {
      const nodes: GraphNode[] = [];
      for (let offset = 0; offset < entityIds.length; offset += 20) {
        const result = await graphApi.query(
          project.id,
          {
            queryType: 'NEIGHBORHOOD',
            entityIds: entityIds.slice(offset, offset + 20),
            maxDepth: 1,
            maxNodes: 100,
          },
          signal,
        );
        if (result.buildId !== resultBuildId) throw new ApiError('BUILD_VERSION_CONFLICT', 409);
        nodes.push(...result.nodes);
      }
      return nodes;
    },
  });
  const outdated =
    buildChanged ||
    (names.error instanceof ApiError && names.error.code === 'BUILD_VERSION_CONFLICT');
  const applyResult = (result: HiddenResult, hasCursor: boolean) => {
    if (hasCursor && pages[0] && pages[0].buildId !== result.buildId) {
      setBuildChanged(true);
      return;
    }
    const resultPages = toDiscoveryPages(result);
    if (hasCursor) {
      setPages((previous) => [...previous, ...resultPages]);
      setCurrentPage((page) => page + 1);
    } else {
      setPages(resultPages);
      setCurrentPage(0);
    }
  };
  const find = useCommand(
    (request: PathInput & { cursor?: string }, key) => graphApi.paths(project.id, request, key),
    (result, request) => {
      applyResult(result, Boolean(request.cursor));
    },
  );
  const overview = useCommand(
    (request: { maxHops: number; cursor?: string }, key) =>
      graphApi.pathOverview(project.id, request, key),
    (result, request) => applyResult(result, Boolean(request.cursor)),
  );
  const lastPage = useCommand(
    async (
      request: {
        cursor: string;
        mode: DiscoveryMode;
        maxHops: number;
        scope?: PathInput;
        loadedPageCount: number;
      },
      key,
    ) => {
      const results: HiddenResult[] = [];
      let cursor: string | undefined = request.cursor;
      let requestNumber = 0;
      const seenCursors = new Set<string>();
      while (cursor && !seenCursors.has(cursor)) {
        seenCursors.add(cursor);
        const result: HiddenResult =
          request.mode === 'OVERVIEW'
            ? await graphApi.pathOverview(
                project.id,
                { maxHops: request.maxHops, cursor },
                `${key}:${requestNumber}`,
              )
            : await graphApi.paths(
                project.id,
                { ...request.scope!, cursor },
                `${key}:${requestNumber}`,
              );
        results.push(result);
        cursor = result.hasMore ? result.nextCursor : undefined;
        requestNumber += 1;
      }
      return results;
    },
    (results, request) => {
      if (results.some((result) => pages[0] && result.buildId !== pages[0].buildId)) {
        setBuildChanged(true);
        return;
      }
      const resultPages = results.flatMap(toDiscoveryPages);
      setPages((previous) => [...previous, ...resultPages]);
      setCurrentPage(request.loadedPageCount + resultPages.length - 1);
    },
  );
  useEffect(() => {
    if (mode !== 'OVERVIEW') return;
    setPages([]);
    setCurrentPage(0);
    setBuildChanged(false);
    overview.reset();
    lastPage.reset();
    overview.mutate({ maxHops });
    // The mutation object is intentionally excluded: only mode and traversal scope trigger reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxHops, mode]);
  const requestPending = find.isPending || overview.isPending;
  const pending = requestPending || lastPage.isPending;
  const paginationPending = pending;
  const activeError = (mode === 'OVERVIEW' ? overview.error : find.error) ?? lastPage.error;
  const rememberSelection = (entity: GraphNode) =>
    setSelectedLabels((previous) => ({ ...previous, [entity.id]: entity.label }));
  const label = (id: string) =>
    selectedLabels[id] || names.data?.find((node) => node.id === id)?.label || id;
  const canLoadNext = Boolean(activePage?.hasMore && activePage.nextCursor);
  const hasNextPage = currentPage < pages.length - 1 || canLoadNext;
  const goToNextPage = () => {
    if (currentPage < pages.length - 1) {
      setCurrentPage((page) => page + 1);
      return;
    }
    const nextCursor = activePage?.nextCursor;
    if (!nextCursor) return;
    if (mode === 'OVERVIEW') overview.mutate({ maxHops, cursor: nextCursor });
    else if (scope) find.mutate({ ...scope, cursor: nextCursor });
  };
  const goToLastPage = () => {
    const lastLoadedPage = pages.at(-1);
    const nextCursor = lastLoadedPage?.nextCursor;
    if (!lastLoadedPage?.hasMore || !nextCursor) {
      setCurrentPage(Math.max(pages.length - 1, 0));
      return;
    }
    lastPage.mutate({
      cursor: nextCursor,
      mode,
      maxHops,
      scope,
      loadedPageCount: pages.length,
    });
  };
  const visiblePages = visiblePageIndexes(pages.length, currentPage);
  const firstVisiblePage = visiblePages[0] ?? 0;
  const lastVisiblePage = visiblePages.at(-1) ?? 0;
  const morePagesRemain = Boolean(pages.at(-1)?.hasMore && pages.at(-1)?.nextCursor);
  const togglePath = (key: string) => {
    setExpandedPaths((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  return (
    <div className="page-stack">
      <p className="inline-note">
        <CompassOutlined /> A candidate connection is a hypothesis. Ranking scores are not
        probabilities or scientific proof. No path means none was found within this search scope.
      </p>
      <section className="surface panel discovery-search-panel">
        <div className="discovery-search-header">
          <div>
            <strong>{mode === 'OVERVIEW' ? 'Ranked overview' : 'Selected pair search'}</strong>
            <p className="muted small">
              {mode === 'OVERVIEW'
                ? `Showing up to the top ${OVERVIEW_CANDIDATE_LIMIT} evidence-grounded paths in the active graph, ranked by score. This bounded overview is not an exhaustive list of every possible connection.`
                : 'Showing paths for the selected source and target.'}
            </p>
          </div>
          <div className="discovery-search-meta">
            <Tag>Active build {buildNumber}</Tag>
            <label className="discovery-hop-control">
              <span className="muted small">Maximum hops</span>
              <InputNumber
                aria-label="Maximum hops"
                min={1}
                max={4}
                precision={0}
                value={maxHops}
                disabled={pending}
                onChange={(value) => value && setMaxHops(value)}
              />
            </label>
          </div>
        </div>
        <p className="muted small discovery-search-help">
          Choose from entities already explored in this graph, or type part of a name to search.{' '}
          <Link to={`/projects/${project.id}/graph`}>Explore graph entities</Link> to find a
          starting point.
        </p>
        <details className="discovery-scoring-note">
          <summary>How are paths ranked?</summary>
          <p className="muted small">
            Only accepted connections with source evidence are eligible. The score combines
            semantic relevance to a hidden-connection query (50%), the weakest connection quality
            along the path (25%), and normalized resource flow (25%). The overview ranks a bounded
            candidate set, so a higher score indicates search priority, not scientific certainty.
          </p>
        </details>
        <Form
          form={form}
          className="discovery-form"
          disabled={pending}
          layout="vertical"
          onFinish={(values: Omit<PathInput, 'maxHops'>) => {
            const request = { ...values, maxHops };
            setMode('PAIR_SEARCH');
            setScope(request);
            setPages([]);
            setCurrentPage(0);
            setBuildChanged(false);
            find.reset();
            lastPage.reset();
            find.mutate(request);
          }}
        >
          <Form.Item label="Source entity" name="sourceEntityId" rules={[{ required: true }]}>
            <GraphEntitySelect disabled={pending} onEntitySelect={rememberSelection} />
          </Form.Item>
          <Button
            className="discovery-swap-button"
            aria-label="Swap source and target"
            icon={<SwapOutlined />}
            disabled={pending}
            onClick={() => {
              const sourceEntityId = form.getFieldValue('sourceEntityId');
              const targetEntityId = form.getFieldValue('targetEntityId');
              form.setFieldsValue({
                sourceEntityId: targetEntityId,
                targetEntityId: sourceEntityId,
              });
            }}
          />
          <Form.Item
            label="Target entity"
            name="targetEntityId"
            dependencies={['sourceEntityId']}
            rules={[
              { required: true },
              ({ getFieldValue }) => ({
                validator: (_, value: string) =>
                  value && value === getFieldValue('sourceEntityId')
                    ? Promise.reject(new Error('Choose a target different from the source entity.'))
                    : Promise.resolve(),
              }),
            ]}
          >
            <GraphEntitySelect disabled={pending} onEntitySelect={rememberSelection} />
          </Form.Item>
          <div className="discovery-form-actions">
            <Button type="primary" htmlType="submit" loading={find.isPending}>
              Discover paths
            </Button>
            <Button
              disabled={mode === 'OVERVIEW'}
              onClick={() => {
                form.resetFields();
                setScope(undefined);
                setExpandedPaths(new Set());
                setPaperPreview(undefined);
                setMode('OVERVIEW');
              }}
            >
              Clear search &amp; show overview
            </Button>
          </div>
        </Form>
      </section>
      <ResearchState
        pending={pending && pages.length === 0}
        error={activeError}
        retry={() => {
          if (mode === 'OVERVIEW') overview.mutate({ maxHops });
          else if (scope) find.mutate(scope);
        }}
      />
      <ResearchState
        error={names.error}
        retry={() => {
          void names.refetch();
        }}
      />
      {buildChanged && (
        <Alert
          role="alert"
          type="warning"
          title="The active graph has changed"
          description="Run a new discovery search before loading or saving more paths."
        />
      )}
      {!pending &&
        pages.length > 0 &&
        !outdated &&
        pages.at(-1)?.outcome === 'NO_GROUNDED_PATH' && (
          <Alert
            type="info"
            title={
              pages.some((page) => page.paths.length)
                ? 'No additional grounded paths found in this scope'
                : 'No grounded path found in this scope'
            }
          />
        )}
      {activePage && (
        <section className="surface discovery-results" key={activePage.pageKey}>
          <div className="discovery-results-toolbar">
            <div className="discovery-results-summary" aria-live="polite">
              <div>
                <strong>Candidate paths</strong>
                <span className="muted small">
                  Page {currentPage + 1} · {activePage.paths.length}{' '}
                  {activePage.paths.length === 1 ? 'path' : 'paths'} · Up to {PATHS_PER_PAGE} per
                  page
                </span>
              </div>
              <Tag color="green">
                {mode === 'OVERVIEW'
                  ? `Top ${OVERVIEW_CANDIDATE_LIMIT} scope · Ranked by score`
                  : 'Ranked by score'}
              </Tag>
            </div>
            {!outdated && (pages.length > 1 || hasNextPage) && (
              <nav className="discovery-pagination" aria-label="Path result pagination">
                <span className="muted small">Page {currentPage + 1}</span>
                <div className="discovery-pagination-controls">
                  <Button
                    aria-label="First page"
                    title="First page"
                    icon={<DoubleLeftOutlined />}
                    disabled={currentPage === 0 || paginationPending}
                    onClick={() => setCurrentPage(0)}
                  />
                  <Button
                    aria-label="Previous page"
                    title="Previous page"
                    icon={<LeftOutlined />}
                    disabled={currentPage === 0 || paginationPending}
                    onClick={() => setCurrentPage((page) => page - 1)}
                  />
                  {firstVisiblePage > 0 && (
                    <span className="pagination-ellipsis" aria-hidden="true">
                      …
                    </span>
                  )}
                  {visiblePages.map((index) => (
                    <Button
                      key={pages[index].pageKey}
                      type={index === currentPage ? 'primary' : 'default'}
                      aria-label={`Page ${index + 1}`}
                      aria-current={index === currentPage ? 'page' : undefined}
                      disabled={paginationPending}
                      onClick={() => setCurrentPage(index)}
                    >
                      {index + 1}
                    </Button>
                  ))}
                  {(lastVisiblePage < pages.length - 1 || morePagesRemain) && (
                    <span className="pagination-ellipsis" aria-hidden="true">
                      …
                    </span>
                  )}
                  <Button
                    aria-label="Next page"
                    title="Next page"
                    loading={requestPending}
                    icon={<RightOutlined />}
                    disabled={!hasNextPage || buildChanged}
                    onClick={goToNextPage}
                  />
                  <Button
                    aria-label="Last page"
                    title="Last page"
                    loading={lastPage.isPending}
                    icon={<DoubleRightOutlined />}
                    disabled={
                      buildChanged ||
                      paginationPending ||
                      (currentPage === pages.length - 1 && !morePagesRemain)
                    }
                    onClick={goToLastPage}
                  />
                </div>
              </nav>
            )}
          </div>
          <div className="discovery-results-list">
            {activePage.paths.map((path, index) => {
              const pathKey = `${activePage.pageKey}:${path.rank}:${index}`;
              const expanded = expandedPaths.has(pathKey);
              const evidenceCount = path.hops.reduce(
                (total, hop) => total + hop.evidence.length,
                0,
              );
              return (
                <article className="path-result" key={pathKey}>
                  <header className="path-result-header">
                    <div className="path-result-title">
                      <div className="path-result-tags">
                        <Tag color="green">Rank {path.rank}</Tag>
                        <Tag
                          title={
                            'Score: 25% normalized flow + 50% semantic relevance + 25% quality.'
                          }
                        >
                          Score {path.score.toFixed(3)}
                        </Tag>
                      </div>
                      <h2>{path.hops.length} evidence-backed hops</h2>
                    </div>
                    <div className="path-result-actions">
                      <span className="muted small">
                        {evidenceCount} source {evidenceCount === 1 ? 'excerpt' : 'excerpts'}
                      </span>
                      <Tooltip title={expanded ? 'Hide evidence' : 'View evidence'}>
                        <Button
                          type="text"
                          shape="circle"
                          className="path-icon-action"
                          aria-label={expanded ? 'Hide evidence' : 'View evidence'}
                          aria-expanded={expanded}
                          aria-controls={`${pathKey}-details`}
                          icon={expanded ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                          onClick={() => togglePath(pathKey)}
                        />
                      </Tooltip>
                      {!outdated && (
                        <SaveFindingButton
                          resultType="HIDDEN_PATH"
                          resultReferenceId={activePage.resultId}
                          pathRank={path.rank}
                        />
                      )}
                    </div>
                  </header>
                  <div className="path-chain" aria-label="Candidate path">
                    {path.hops.map((hop, i) => (
                      <span className="path-chain-segment" key={`${hop.assertionId}-${i}`}>
                        {i === 0 && (
                          <span className="path-node">
                            {hop.fromEntity ?? label(hop.fromEntityId)}
                          </span>
                        )}
                        <span className="path-relation">
                          <span>{displayLabel(hop.relationType)}</span>
                          <ArrowRightOutlined />
                        </span>
                        <span className="path-node">{hop.toEntity ?? label(hop.toEntityId)}</span>
                      </span>
                    ))}
                  </div>
                  {expanded && (
                    <div className="path-details" id={`${pathKey}-details`}>
                      {path.explanation && <p className="path-explanation">{path.explanation}</p>}
                      {path.hops.map((hop, number) => (
                        <section className="path-hop-detail" key={`${hop.assertionId}-${number}`}>
                          <div className="path-hop-heading">
                            <span className="path-hop-number">Hop {number + 1}</span>
                            <h3>
                              {hop.fromEntity ?? label(hop.fromEntityId)}
                              <span>{displayLabel(hop.relationType)}</span>
                              {hop.toEntity ?? label(hop.toEntityId)}
                            </h3>
                          </div>
                          {hop.evidence.length ? (
                            <SourceEvidence
                              items={hop.evidence}
                              paperFocus
                              onPaperPreview={(evidence) =>
                                setPaperPreview({
                                  evidence,
                                  fromEntity: hop.fromEntity ?? label(hop.fromEntityId),
                                  relation: displayLabel(hop.relationType),
                                  toEntity: hop.toEntity ?? label(hop.toEntityId),
                                  hopNumber: number + 1,
                                })
                              }
                            />
                          ) : (
                            <p className="muted small path-hop-empty">
                              No source excerpt is available for this hop.
                            </p>
                          )}
                        </section>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
      <EvidencePaperPreview value={paperPreview} onClose={() => setPaperPreview(undefined)} />
      <FloatButton.BackTop aria-label="Back to top" tooltip="Back to top" visibilityHeight={320} />
    </div>
  );
}
