import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AimOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Select } from 'antd';
import ForceGraph3D, { type ForceGraphMethods } from 'react-force-graph-3d';
import { Group } from 'three';
import SpriteText from 'three-spritetext';
import type { GraphResult } from '../types';
import { entityColor, graphConnections, type GraphSelection } from '../graphPresentation';
import { displayLabel } from '@/shared/lib/presentation';

interface SceneNode {
  id: string;
  label: string;
  nodeType: string;
  status?: string;
  size: number;
  x?: number;
  y?: number;
  z?: number;
}

interface SceneLink {
  id: string;
  source: string | SceneNode;
  target: string | SceneNode;
  relationType: string;
  status: string;
  active: boolean;
  valid: boolean;
}

type LabelMode = 'key' | 'all' | 'none';

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function escapeTooltip(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

export function GraphCanvas3D({
  data,
  selection,
  onSelect,
  onReturnTo2D,
  emptyDescription,
}: {
  data: GraphResult;
  selection?: GraphSelection;
  onSelect: (kind: 'entities' | 'relations', id: string) => void;
  onReturnTo2D: () => void;
  emptyDescription: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const graph = useRef<ForceGraphMethods<SceneNode, SceneLink> | undefined>(undefined);
  const initiallyFitted = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [webglAvailable, setWebglAvailable] = useState<boolean | null>(null);
  const [labelMode, setLabelMode] = useState<LabelMode>('key');
  const connections = useMemo(() => graphConnections(data), [data]);
  const groups = useMemo(() => {
    const neighbors = new Map(data.nodes.map((node) => [node.id, new Set<string>()]));
    for (const edge of data.edges) {
      neighbors.get(edge.sourceId)?.add(edge.targetId);
      neighbors.get(edge.targetId)?.add(edge.sourceId);
    }
    const byNode = new Map<string, Set<string>>();
    const list: Set<string>[] = [];
    let isolated = 0;
    for (const node of data.nodes) {
      if (byNode.has(node.id)) continue;
      const group = new Set<string>();
      const pending = [node.id];
      while (pending.length) {
        const id = pending.pop()!;
        if (group.has(id)) continue;
        group.add(id);
        for (const neighbor of neighbors.get(id) ?? []) {
          if (!group.has(neighbor)) pending.push(neighbor);
        }
      }
      for (const id of group) byNode.set(id, group);
      list.push(group);
      if (group.size === 1) isolated += 1;
    }
    list.sort((a, b) => b.size - a.size);
    return { byNode, list, count: list.length, isolated };
  }, [data]);
  const initialGroupId =
    groups.count > 1
      ? groups.list
          .find((group) => group.size > 1)
          ?.values()
          .next().value
      : undefined;
  const [viewedGroupId, setViewedGroupId] = useState<string>(initialGroupId ?? 'all');
  const viewedGroup = viewedGroupId === 'all' ? undefined : groups.byNode.get(viewedGroupId);
  const groupOptions = useMemo(() => {
    const labels = new Map(data.nodes.map((node) => [node.id, node.label]));
    return [
      { value: 'all', label: `Full graph (${groups.count} groups)` },
      ...groups.list.map((group, index) => {
        const id = group.values().next().value!;
        const name = labels.get(id) ?? 'Unnamed entity';
        return {
          value: id,
          label: `Group ${index + 1}: ${name.length > 24 ? `${name.slice(0, 21)}…` : name} (${group.size})`,
        };
      }),
    ];
  }, [data.nodes, groups]);
  const scene = useMemo<{ nodes: SceneNode[]; links: SceneLink[] }>(
    () => ({
      nodes: data.nodes
        .filter((node) => !viewedGroup || viewedGroup.has(node.id))
        .map((node) => ({
          id: node.id,
          label: node.label,
          nodeType: node.nodeType,
          status: node.status,
          size: 3 + Math.min(5, Math.sqrt(connections.get(node.id) ?? 0) * 1.5),
        })),
      links: data.edges
        .filter(
          (edge) =>
            !viewedGroup || (viewedGroup.has(edge.sourceId) && viewedGroup.has(edge.targetId)),
        )
        .map((edge) => ({
          id: edge.id,
          source: edge.sourceId,
          target: edge.targetId,
          relationType: edge.relationType,
          status: edge.status,
          active: edge.active,
          valid: edge.valid,
        })),
    }),
    [data, connections, viewedGroup],
  );
  const labeledIds = useMemo(() => {
    const count = Math.min(8, data.nodes.length);
    return new Set(
      [...data.nodes]
        .sort(
          (a, b) =>
            (connections.get(b.id) ?? 0) - (connections.get(a.id) ?? 0) ||
            a.label.localeCompare(b.label),
        )
        .slice(0, count)
        .map((node) => node.id),
    );
  }, [data, connections]);
  const selectedGroup = useMemo(() => {
    if (!selection) return undefined;
    const id =
      selection.kind === 'entities'
        ? selection.id
        : data.edges.find((edge) => edge.id === selection.id)?.sourceId;
    return id ? groups.byNode.get(id) : undefined;
  }, [data.edges, groups, selection]);
  const visibleLabels = useMemo(() => {
    const ids =
      labelMode === 'all'
        ? new Set(data.nodes.map((node) => node.id))
        : labelMode === 'key'
          ? new Set(
              viewedGroup
                ? [...viewedGroup]
                    .sort(
                      (a, b) =>
                        (connections.get(b) ?? 0) - (connections.get(a) ?? 0) || a.localeCompare(b),
                    )
                    .slice(0, 2)
                : labeledIds,
            )
          : new Set<string>();
    if (selection?.kind === 'entities') ids.add(selection.id);
    if (selection?.kind === 'relations') {
      const edge = data.edges.find((item) => item.id === selection.id);
      if (edge) {
        ids.add(edge.sourceId);
        ids.add(edge.targetId);
      }
    }
    return ids;
  }, [connections, data.edges, data.nodes, labelMode, labeledIds, selection, viewedGroup]);

  useEffect(() => {
    setViewedGroupId(initialGroupId ?? 'all');
  }, [initialGroupId]);

  useEffect(() => {
    if (groups.count <= 1 || !selectedGroup) return;
    setViewedGroupId(selectedGroup.values().next().value!);
  }, [groups.count, selectedGroup]);

  useEffect(() => {
    initiallyFitted.current = false;
  }, [scene]);

  useEffect(() => {
    setWebglAvailable(supportsWebGL());
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      });
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    graph.current?.refresh();
    if (!selection || selection.kind !== 'entities') return;
    const node = scene.nodes.find((item) => item.id === selection.id);
    if (node?.x === undefined || node.y === undefined || node.z === undefined) return;
    graph.current?.cameraPosition(
      { x: node.x + 34, y: node.y + 22, z: node.z + 90 },
      { x: node.x, y: node.y, z: node.z },
      600,
    );
  }, [selection, scene]);

  const fitGraph = useCallback(
    (nodeIds?: Set<string>) => {
      const bounds = graph.current?.getGraphBbox(
        nodeIds ? (node) => nodeIds.has(node.id) : undefined,
      );
      if (!bounds) return;
      const center = {
        x: (bounds.x[0] + bounds.x[1]) / 2,
        y: (bounds.y[0] + bounds.y[1]) / 2,
        z: (bounds.z[0] + bounds.z[1]) / 2,
      };
      const aspect = size.width / Math.max(size.height, 1);
      const spread = Math.max(
        (bounds.x[1] - bounds.x[0]) / Math.max(aspect, 0.6),
        bounds.y[1] - bounds.y[0],
        bounds.z[1] - bounds.z[0],
      );
      const distance = nodeIds ? Math.max(110, spread * 2.2) : Math.max(65, spread * 1.75);
      graph.current?.cameraPosition(
        { x: center.x + distance * 0.18, y: center.y + distance * 0.12, z: center.z + distance },
        center,
        500,
      );
    },
    [size.height, size.width],
  );

  useEffect(() => {
    if (!webglAvailable || !size.width || !scene.nodes.length) return;
    const timer = window.setTimeout(() => {
      if (!graph.current) return;
      fitGraph(viewedGroup);
      initiallyFitted.current = true;
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [fitGraph, scene, size.width, viewedGroup, webglAvailable]);

  return (
    <div className="graph-map graph-map-3d">
      <div className="live-graph-canvas live-graph-canvas-3d" ref={container}>
        {!data.nodes.length ? (
          <Empty className="graph-empty" description={emptyDescription} />
        ) : webglAvailable === false ? (
          <Alert
            className="graph-3d-unavailable"
            type="info"
            title="3D view is unavailable in this browser"
            description="Use the 2D graph to explore the same entities and evidence."
            action={<Button onClick={onReturnTo2D}>Use 2D view</Button>}
          />
        ) : webglAvailable && size.width > 0 && size.height > 0 ? (
          <ForceGraph3D<SceneNode, SceneLink>
            ref={graph}
            graphData={scene}
            width={size.width}
            height={size.height}
            backgroundColor="#142522"
            showNavInfo={false}
            nodeRelSize={viewedGroup ? 1.8 : 3.2}
            nodeVal={(node) =>
              selection?.kind === 'entities' && selection.id === node.id
                ? node.size * 1.7
                : node.size
            }
            nodeColor={(node) =>
              (selection && !selectedGroup?.has(node.id)) ||
              (viewedGroup && !viewedGroup.has(node.id))
                ? '#52645f'
                : selection?.kind === 'entities' && selection.id === node.id
                  ? '#ffffff'
                  : node.status === 'NEEDS_REVIEW'
                    ? '#d3ad6c'
                    : entityColor(node.nodeType)
            }
            nodeLabel={(node) =>
              `${escapeTooltip(node.label)} (${escapeTooltip(displayLabel(node.nodeType))})`
            }
            nodeOpacity={0.95}
            nodeResolution={12}
            nodeThreeObject={(node) => {
              if (!visibleLabels.has(node.id)) return new Group();
              const label = new SpriteText(node.label, viewedGroup ? 4.5 : 10, '#f2fbf6');
              label.backgroundColor = 'rgba(20, 37, 34, 0.9)';
              label.padding = [2, 1];
              label.borderRadius = 2;
              label.material.depthWrite = false;
              label.center.y = -0.7;
              return label;
            }}
            nodeThreeObjectExtend
            linkColor={(link) =>
              (selection &&
                !(
                  selectedGroup?.has(
                    typeof link.source === 'string' ? link.source : link.source.id,
                  ) &&
                  selectedGroup?.has(typeof link.target === 'string' ? link.target : link.target.id)
                )) ||
              (viewedGroup &&
                !(
                  viewedGroup.has(typeof link.source === 'string' ? link.source : link.source.id) &&
                  viewedGroup.has(typeof link.target === 'string' ? link.target : link.target.id)
                ))
                ? '#394c49'
                : selection?.kind === 'relations' && selection.id === link.id
                  ? '#ffffff'
                  : !link.active || !link.valid
                    ? '#78837f'
                    : link.status === 'NEEDS_REVIEW'
                      ? '#d3ad6c'
                      : '#78b69e'
            }
            linkLabel={(link) => escapeTooltip(displayLabel(link.relationType))}
            linkWidth={(link) =>
              selection?.kind === 'relations' && selection.id === link.id ? 2 : 0.7
            }
            linkOpacity={0.85}
            linkDirectionalArrowLength={3.5}
            linkDirectionalArrowRelPos={0.78}
            onNodeClick={(node) => onSelect('entities', node.id)}
            onLinkClick={(link) => onSelect('relations', link.id)}
            onEngineStop={() => {
              if (initiallyFitted.current) return;
              initiallyFitted.current = true;
              fitGraph(viewedGroup);
            }}
          />
        ) : null}
      </div>
      {data.nodes.length > 0 && webglAvailable && (
        <>
          <p className="graph-map-hint graph-map-hint-3d">
            {viewedGroup
              ? `Viewing ${viewedGroup.size} of ${data.nodes.length} entities in one connected group.`
              : `${groups.count} connected ${groups.count === 1 ? 'group' : 'groups'}${groups.isolated > 0 ? `, including ${groups.isolated} isolated entities` : ''}.`}{' '}
            Select an entity to inspect its evidence.
          </p>
          <div className="graph-viewport-tools" aria-label="Graph viewport controls">
            {groups.count > 1 && (
              <Select
                className="graph-group-select"
                aria-label="3D connected group"
                value={viewedGroupId}
                options={groupOptions}
                onChange={(id: string) => {
                  setViewedGroupId(id);
                  fitGraph(id === 'all' ? undefined : groups.byNode.get(id));
                }}
              />
            )}
            <Select<LabelMode>
              aria-label="3D graph labels"
              value={labelMode}
              onChange={setLabelMode}
              options={[
                { value: 'key', label: 'Key labels' },
                { value: 'all', label: 'All labels' },
                { value: 'none', label: 'Selected labels' },
              ]}
            />
            <Button
              aria-label={viewedGroup ? 'Fit group' : 'Fit graph'}
              icon={<AimOutlined />}
              onClick={() => fitGraph(viewedGroup)}
            >
              Fit view
            </Button>
            {selectedGroup && selectedGroup.size > 1 && viewedGroup !== selectedGroup && (
              <Button aria-label="Focus connected group" onClick={() => fitGraph(selectedGroup)}>
                Focus group ({selectedGroup.size})
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
