import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Alert, Button, Form, InputNumber, Tag } from 'antd';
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
import { ArrowRightOutlined, CompassOutlined } from '@ant-design/icons';
import { displayLabel } from '@/shared/lib/presentation';
import { useActiveGraph } from '../hooks/useActiveGraph';
type PathInput = { sourceEntityId: string; targetEntityId: string; maxHops: number };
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
  const [selectedLabels, setSelectedLabels] = useState<Record<string, string>>({});
  const [scope, setScope] = useState<PathInput>();
  const [pages, setPages] = useState<HiddenResult[]>([]);
  const [buildChanged, setBuildChanged] = useState(false);
  const [cursor, setCursor] = useState<string>();
  const [hasMore, setHasMore] = useState(false);
  const resultBuildId = pages[0]?.buildId;
  const entityIds = [
    ...new Set(
      pages.flatMap((page) =>
        page.paths.flatMap((path) =>
          path.hops.flatMap((hop) => [hop.fromEntityId, hop.toEntityId]),
        ),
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
  const find = useCommand(
    (request: PathInput & { cursor?: string }, key) => graphApi.paths(project.id, request, key),
    (result, request) => {
      if (request.cursor && pages[0] && pages[0].buildId !== result.buildId) {
        setBuildChanged(true);
        setHasMore(false);
        setCursor(undefined);
        return;
      }
      setPages((previous) => (request.cursor ? [...previous, result] : [result]));
      setCursor(result.nextCursor);
      setHasMore(Boolean(result.hasMore && result.nextCursor));
    },
  );
  const rememberSelection = (entity: GraphNode) =>
    setSelectedLabels((previous) => ({ ...previous, [entity.id]: entity.label }));
  const label = (id: string) =>
    selectedLabels[id] || names.data?.find((node) => node.id === id)?.label || id;
  return (
    <div className="page-stack">
      <p className="inline-note">
        <CompassOutlined /> A candidate connection is a hypothesis. Ranking scores are not
        probabilities or scientific proof. No path means none was found within this search scope.
      </p>
      <section className="surface panel">
        <p className="muted">
          Choose from entities already explored in this graph, or type part of a name to search.{' '}
          <Link to={`/projects/${project.id}/graph`}>Explore graph entities</Link> to find a
          starting point.
        </p>
        <Tag>Active build {buildNumber}</Tag>
        <Form
          className="discovery-form"
          disabled={find.isPending}
          layout="vertical"
          initialValues={{ maxHops: 3 }}
          onFinish={(values: PathInput) => {
            setScope(values);
            setCursor(undefined);
            setHasMore(false);
            setPages([]);
            setBuildChanged(false);
            find.reset();
            find.mutate(values);
          }}
        >
          <Form.Item label="Source entity" name="sourceEntityId" rules={[{ required: true }]}>
            <GraphEntitySelect disabled={find.isPending} onEntitySelect={rememberSelection} />
          </Form.Item>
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
            <GraphEntitySelect disabled={find.isPending} onEntitySelect={rememberSelection} />
          </Form.Item>
          <Form.Item
            label="Maximum hops"
            name="maxHops"
            rules={[
              {
                required: true,
                type: 'integer',
                min: 1,
                max: 4,
                message: 'Choose between 1 and 4 hops.',
              },
            ]}
            extra="Number of steps between the two concepts, from 1 to 4."
          >
            <InputNumber min={1} max={4} precision={0} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={find.isPending}>
            Discover paths
          </Button>
        </Form>
      </section>
      <ResearchState error={find.error} />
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
      {find.isSuccess && !outdated && find.data.outcome === 'NO_GROUNDED_PATH' && (
        <Alert
          type="info"
          title={
            pages.some((page) => page.paths.length)
              ? 'No additional grounded paths found in this scope'
              : 'No grounded path found in this scope'
          }
        />
      )}
      {pages.map((page) => (
        <div className="page-stack" key={page.resultId}>
          {page.paths.map((path, index) => (
            <section className="surface panel path-result" key={`${path.rank}-${index}`}>
              <Tag>Rank {path.rank}</Tag>
              <Tag>Score {path.score.toFixed(3)}</Tag>
              <h2>{path.hops.length} evidence-backed hops</h2>
              <div className="path-chain" aria-label="Candidate path">
                {path.hops.map((hop, i) => (
                  <span className="path-chain-segment" key={`${hop.assertionId}-${i}`}>
                    {i === 0 && <span className="path-node">{label(hop.fromEntityId)}</span>}
                    <ArrowRightOutlined />
                    <span className="path-node">{label(hop.toEntityId)}</span>
                  </span>
                ))}
              </div>
              {path.explanation && <p>{path.explanation}</p>}
              {path.hops.map((hop, number) => (
                <article key={`${hop.assertionId}-${number}`}>
                  <h3>
                    Hop {number + 1}: {label(hop.fromEntityId)} → {displayLabel(hop.relationType)} →{' '}
                    {label(hop.toEntityId)}
                  </h3>
                  <SourceEvidence items={hop.evidence} />
                </article>
              ))}
            </section>
          ))}
          {page.paths.length > 0 && !outdated && (
            <div>
              <p className="muted small">Save this page of paths with its original evidence.</p>
              <SaveFindingButton resultType="HIDDEN_PATH" resultReferenceId={page.resultId} />
            </div>
          )}
        </div>
      ))}
      {hasMore && scope && !outdated && (
        <Button loading={find.isPending} onClick={() => find.mutate({ ...scope, cursor })}>
          Show more paths
        </Button>
      )}
    </div>
  );
}
