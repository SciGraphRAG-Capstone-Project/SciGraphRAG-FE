import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Form, InputNumber, Tag } from 'antd';
import { can, canResearch } from '@/entities/project/types';
import { useProject } from '@/entities/project';
import { SaveFindingButton } from '@/features/findings';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState, Unavailable } from '@/shared/components/RemoteState';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { graphApi, graphKeys } from '../api';
import type { GraphNode, HiddenPath } from '../types';
import { GraphEntitySelect } from './GraphEntitySelect';
import { SourceEvidence } from './SourceEvidence';
import { ArrowRightOutlined, CompassOutlined } from '@ant-design/icons';
import { displayLabel } from '@/shared/lib/presentation';
type PathInput = { sourceEntityId: string; targetEntityId: string; maxHops: number };
export function Discovery() {
  const project = useProject();
  return <ProjectDiscovery key={project.id} />;
}

function ProjectDiscovery() {
  const project = useProject();
  const [selectedLabels, setSelectedLabels] = useState<Record<string, string>>({});
  const [scope, setScope] = useState<PathInput>();
  const [paths, setPaths] = useState<HiddenPath[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [hasMore, setHasMore] = useState(false);
  const input = { queryType: 'SEARCH' as const, maxNodes: 100 };
  const nodes = useQuery({
    queryKey: graphKeys.query(project.id, input),
    queryFn: ({ signal }) => graphApi.query(project.id, input, signal),
    enabled: canResearch(project, 'GRAPH_HIDDEN_PATH_DISCOVER') && can(project, 'GRAPH_VIEW'),
  });
  const find = useCommand(
    (request: PathInput & { cursor?: string }, key) => graphApi.paths(project.id, request, key),
    (result, request) => {
      setPaths((previous) => (request.cursor ? [...previous, ...result.paths] : result.paths));
      setCursor(result.nextCursor);
      setHasMore(Boolean(result.hasMore && result.nextCursor));
    },
  );
  if (!canResearch(project, 'GRAPH_HIDDEN_PATH_DISCOVER'))
    return (
      <Unavailable
        title="Discovery unavailable"
        detail="An Active Project and hidden-path permission are required."
      />
    );
  if (!can(project, 'GRAPH_VIEW'))
    return (
      <Unavailable
        title="Entity selection unavailable"
        detail="Ask your Project Owner for graph viewing permission to select the source and target entities."
      />
    );
  const rememberSelection = (entity: GraphNode) =>
    setSelectedLabels((previous) => ({ ...previous, [entity.id]: entity.label }));
  const label = (id: string) =>
    selectedLabels[id] || nodes.data?.nodes.find((node) => node.id === id)?.label || id;
  return (
    <div className="page-stack">
      <PageHeading
        title="Hidden connections"
        description="Ranked candidate paths with source evidence for every hop."
      />
      <p className="inline-note">
        <CompassOutlined /> A candidate connection is a hypothesis. Ranking scores are not
        probabilities or scientific proof. No path means none was found within this search scope.
      </p>
      <RemoteState
        pending={nodes.isPending}
        error={nodes.error}
        retry={() => {
          void nodes.refetch();
        }}
      >
        <section className="surface panel">
          <Form
            className="discovery-form"
            disabled={find.isPending}
            layout="vertical"
            initialValues={{ maxHops: 3 }}
            onFinish={(values: PathInput) => {
              setScope(values);
              setCursor(undefined);
              setHasMore(false);
              setPaths([]);
              find.reset();
              find.mutate(values);
            }}
          >
            <Form.Item label="Source entity" name="sourceEntityId" rules={[{ required: true }]}>
              {nodes.data && (
                <GraphEntitySelect
                  initial={nodes.data}
                  disabled={find.isPending}
                  onEntitySelect={rememberSelection}
                />
              )}
            </Form.Item>
            <Form.Item label="Target entity" name="targetEntityId" rules={[{ required: true }]}>
              {nodes.data && (
                <GraphEntitySelect
                  initial={nodes.data}
                  disabled={find.isPending}
                  onEntitySelect={rememberSelection}
                />
              )}
            </Form.Item>
            <Form.Item
              label="Maximum hops"
              name="maxHops"
              rules={[{ required: true, type: 'integer', min: 1 }]}
              extra="Number of steps between the two concepts."
            >
              <InputNumber min={1} precision={0} />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={find.isPending}>
              Discover paths
            </Button>
          </Form>
        </section>
      </RemoteState>
      <MutationFeedback error={find.error} />
      {find.isSuccess && find.data.outcome === 'NO_GROUNDED_PATH' && (
        <Alert type="info" title="No grounded path found in this scope" />
      )}
      {paths.map((path, index) => (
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
          {can(project, 'FINDING_MANAGE') && <SaveFindingButton />}
        </section>
      ))}
      {hasMore && scope && (
        <Button loading={find.isPending} onClick={() => find.mutate({ ...scope, cursor })}>
          Show more paths
        </Button>
      )}
    </div>
  );
}
