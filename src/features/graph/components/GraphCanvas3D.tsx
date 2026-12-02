import { graph3DCache } from '../graphViewCache';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AimOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Select, theme } from 'antd';
import ForceGraph3D, { type ForceGraphMethods } from 'react-force-graph-3d';
import { AmbientLight, DirectionalLight, PerspectiveCamera } from 'three';
import type { GraphResult } from '../types';
import { graphConnections, type GraphSelection } from '../graphPresentation';
import { displayLabel } from '@/shared/lib/presentation';
import {
  graphCameraFrame,
  initialGraphPosition,
  type SceneNode,
  type SceneLink,
} from '../graph3DPresentation';
import { createGraphNodeObjects } from '../graph3DScene';
import { graph3DTheme } from '../graph3DTheme';
import { GraphLabels3D } from './GraphLabels3D';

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
  const cacheKey =
    data.buildId +
    ':' +
    data.nodes
      .map((node) => node.id)
      .sort()
      .join(',');
  const saved = graph3DCache.get(cacheKey);
  const { colorBgContainer } = theme.useToken().token;
  const presentation = useMemo(() => graph3DTheme(colorBgContainer), [colorBgContainer]);
  const container = useRef<HTMLDivElement>(null);
  const graph = useRef<ForceGraphMethods<SceneNode, SceneLink> | undefined>(undefined);
  const initiallyFitted = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const hasSize = size.width > 0 && size.height > 0;
  const [webglAvailable, setWebglAvailable] = useState<boolean | null>(null);
  const [labelMode, setLabelMode] = useState<LabelMode>(saved?.labels ?? 'key');
  const [hoveredId, setHoveredId] = useState<string>();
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
  const [viewedGroupId, setViewedGroupId] = useState<string>(saved?.group ?? 'all');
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
        .map((node, index, nodes) => ({
          id: node.id,
          label: node.label,
          nodeType: node.nodeType,
          status: node.status,
          size:
            (6 + Math.min(4, Math.sqrt(connections.get(node.id) ?? 0))) *
            (1 + Math.min(0.8, Math.sqrt(Math.max(0, nodes.length - 12)) / 10)),
          ...initialGraphPosition(index, nodes.length),
          ...(() => {
            const position = graph3DCache.get(cacheKey)?.positions[node.id];
            // Restored layouts stay where the user left them instead of running a new simulation.
            return position ? { ...position, fx: position.x, fy: position.y, fz: position.z } : {};
          })(),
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
    [cacheKey, data, connections, viewedGroup],
  );
  const labeledIds = useMemo(() => {
    const count = Math.min(10, data.nodes.length);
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
  const focusedNodes = useMemo(() => {
    if (!selection) return undefined;
    if (selection.kind === 'relations') {
      const edge = data.edges.find((item) => item.id === selection.id);
      return edge ? new Set([edge.sourceId, edge.targetId]) : undefined;
    }
    const ids = new Set([selection.id]);
    for (const edge of data.edges) {
      if (edge.sourceId === selection.id) ids.add(edge.targetId);
      if (edge.targetId === selection.id) ids.add(edge.sourceId);
    }
    return ids;
  }, [data.edges, selection]);
  const focusedLinks = useMemo(() => {
    if (!selection) return undefined;
    return new Set(
      data.edges
        .filter((edge) =>
          selection.kind === 'relations'
            ? edge.id === selection.id
            : edge.sourceId === selection.id || edge.targetId === selection.id,
        )
        .map((edge) => edge.id),
    );
  }, [data.edges, selection]);
  const hoverNeighborhood = useMemo(() => {
    if (!hoveredId || selection) return undefined;
    const ids = new Set([hoveredId]);
    for (const edge of data.edges) {
      if (edge.sourceId === hoveredId) ids.add(edge.targetId);
      if (edge.targetId === hoveredId) ids.add(edge.sourceId);
    }
    return ids;
  }, [data.edges, hoveredId, selection]);
  const emphasizedIds = useMemo(() => {
    const ids = new Set<string>();
    if (selection?.kind === 'entities') ids.add(selection.id);
    if (selection?.kind === 'relations') focusedNodes?.forEach((id) => ids.add(id));
    if (hoveredId) ids.add(hoveredId);
    return ids;
  }, [focusedNodes, hoveredId, selection]);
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
                    .slice(0, 10)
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
    if (hoveredId) ids.add(hoveredId);
    return ids;
  }, [
    connections,
    data.edges,
    data.nodes,
    hoveredId,
    labelMode,
    labeledIds,
    selection,
    viewedGroup,
  ]);
  const nodeObjects = useMemo(
    () => (webglAvailable ? createGraphNodeObjects(scene.nodes) : undefined),
    [scene.nodes, webglAvailable],
  );
  const nodeObject = useCallback(
    (node: SceneNode) => nodeObjects!.byId.get(node.id)!,
    [nodeObjects],
  );

  useEffect(() => () => nodeObjects?.dispose(), [nodeObjects]);
  useEffect(() => {
    nodeObjects?.applyTheme(presentation.dark);
    nodeObjects?.highlight(selection, focusedNodes ?? hoverNeighborhood, hoveredId);
  }, [nodeObjects, selection, focusedNodes, hoverNeighborhood, hoveredId, presentation.dark]);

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
    const instance = graph.current;
    if (!instance || !webglAvailable) return;
    const key = new DirectionalLight(presentation.dark ? '#ecf5ff' : '#ffffff', 2.5);
    key.position.set(-100, 150, 200);
    const rim = new DirectionalLight('#79d4c0', presentation.dark ? 1.2 : 0.5);
    rim.position.set(120, -80, -100);
    const ambient = new AmbientLight(presentation.dark ? '#d5e7f5' : '#ffffff', 1.6);
    instance.lights([ambient, key, rim]);
    return () => {
      key.dispose();
      rim.dispose();
      ambient.dispose();
    };
  }, [presentation.dark, webglAvailable, hasSize]);

  useEffect(() => {
    const instance = graph.current;
    if (!instance || !webglAvailable) return;
    const extent = Math.max(100, Math.sqrt(scene.nodes.length) * 45);
    const cached = graph3DCache.get(cacheKey);
    if (cached?.camera) {
      instance.cameraPosition(cached.camera, cached.target);
      initiallyFitted.current = true;
    } else instance.cameraPosition({ x: extent * 0.5, y: extent * 0.25, z: extent * 2.4 });
    instance.d3Force('charge')?.strength(-100);
    instance.d3Force('link')?.distance(90);
    instance.d3Force('depth', (alpha: number) => {
      const depthLimit = Math.min(40, 8 + Math.sqrt(scene.nodes.length) * 4);
      for (const node of scene.nodes) {
        node.vx = (node.vx ?? 0) - (node.x ?? 0) * alpha * 0.012;
        node.vy = (node.vy ?? 0) - (node.y ?? 0) * alpha * 0.012;
        node.vz = (node.vz ?? 0) - (node.z ?? 0) * alpha * 0.12;
        if (node.fz == null && Math.abs(node.z ?? 0) > depthLimit) {
          node.z = Math.sign(node.z!) * depthLimit;
          node.vz = 0;
        }
      }
    });
    instance.d3ReheatSimulation();
  }, [cacheKey, scene, webglAvailable, hasSize]);

  const fitGraph = useCallback(
    (nodeIds?: Set<string>) => {
      const instance = graph.current;
      if (!instance) return;
      const camera = instance.camera();
      const frame = graphCameraFrame(
        nodeIds ? scene.nodes.filter((node) => nodeIds.has(node.id)) : scene.nodes,
        size.width,
        size.height,
        camera instanceof PerspectiveCamera ? camera.fov : 50,
      );
      if (frame) instance.cameraPosition(frame.position, frame.lookAt, 500);
    },
    [scene.nodes, size.width, size.height],
  );

  useEffect(() => {
    const instance = graph.current;
    return () => {
      const camera = instance?.camera().position;
      const target = (
        instance?.controls() as { target?: { x: number; y: number; z: number } } | undefined
      )?.target;
      const positions = { ...graph3DCache.get(cacheKey)?.positions };
      for (const node of scene.nodes)
        positions[node.id] = {
          x: node.x ?? 0,
          y: node.y ?? 0,
          z: node.z ?? 0,
          fx: node.fx,
          fy: node.fy,
          fz: node.fz,
        };
      graph3DCache.set(cacheKey, {
        group: viewedGroupId,
        labels: labelMode,
        positions,
        camera: camera && { x: camera.x, y: camera.y, z: camera.z },
        target: target && { x: target.x, y: target.y, z: target.z },
      });
    };
  }, [cacheKey, scene, viewedGroupId, labelMode, hasSize, webglAvailable]);

  const groupSummary = viewedGroup
    ? `Viewing ${viewedGroup.size} of ${data.nodes.length} entities in one connected group`
    : `${groups.count} connected ${groups.count === 1 ? 'group' : 'groups'}${groups.isolated > 0 ? `, including ${groups.isolated} isolated entities` : ''}`;
  const viewHint = selection
    ? selection.kind === 'entities'
      ? 'Bright nodes and links show the selected entity and its one-hop connections.'
      : 'Bright endpoints and link show the selected relation.'
    : `${groupSummary}. Select an entity to inspect its evidence.`;

  return (
    <div
      className="graph-map graph-map-3d"
      style={
        {
          '--graph-3d-background': presentation.background,
          '--graph-3d-accepted': presentation.accepted,
          '--graph-3d-warning': presentation.warning,
          '--graph-3d-inactive': presentation.inactive,
        } as CSSProperties
      }
    >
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
            backgroundColor={presentation.background}
            showNavInfo={false}
            controlType="orbit"
            warmupTicks={80}
            cooldownTicks={120}
            d3VelocityDecay={0.4}
            d3AlphaDecay={0.045}
            nodeLabel={(node) =>
              `${escapeTooltip(node.label)} (${escapeTooltip(displayLabel(node.nodeType))})`
            }
            nodeThreeObject={nodeObject}
            linkColor={(link) =>
              (selection && !focusedLinks?.has(link.id)) ||
              (hoveredId &&
                !selection &&
                (typeof link.source === 'string' ? link.source : link.source.id) !== hoveredId &&
                (typeof link.target === 'string' ? link.target : link.target.id) !== hoveredId)
                ? presentation.dimmed
                : selection?.kind === 'relations' && selection.id === link.id
                  ? presentation.selected
                  : !link.active || !link.valid
                    ? presentation.inactive
                    : link.status === 'NEEDS_REVIEW'
                      ? presentation.warning
                      : presentation.accepted
            }
            linkLabel={(link) =>
              `${escapeTooltip(displayLabel(link.relationType))} · ${escapeTooltip(displayLabel(link.status))}`
            }
            linkWidth={(link) =>
              selection?.kind === 'relations' && selection.id === link.id
                ? 2.8
                : focusedLinks?.has(link.id)
                  ? 2.2
                  : 1.25
            }
            linkOpacity={1}
            linkResolution={6}
            linkDirectionalArrowLength={(link) => (focusedLinks?.has(link.id) ? 4.5 : 3)}
            linkDirectionalArrowRelPos={0.78}
            linkDirectionalParticles={(link) =>
              focusedLinks && focusedLinks.size <= 12 && focusedLinks.has(link.id) ? 1 : 0
            }
            linkDirectionalParticleWidth={1.5}
            linkDirectionalParticleSpeed={0.004}
            linkDirectionalParticleColor={presentation.accepted}
            onNodeDragEnd={(node) => {
              node.fx = node.x;
              node.fy = node.y;
              node.fz = node.z;
              const previous = graph3DCache.get(cacheKey);
              graph3DCache.set(cacheKey, {
                ...previous,
                group: viewedGroupId,
                labels: labelMode,
                positions: {
                  ...previous?.positions,
                  [node.id]: {
                    x: node.x ?? 0,
                    y: node.y ?? 0,
                    z: node.z ?? 0,
                    fx: node.fx,
                    fy: node.fy,
                    fz: node.fz,
                  },
                },
              });
            }}
            onNodeClick={(node) => onSelect('entities', node.id)}
            onNodeHover={(node) => setHoveredId(node?.id)}
            onLinkClick={(link) => onSelect('relations', link.id)}
            onEngineStop={() => {
              if (initiallyFitted.current) return;
              initiallyFitted.current = true;
              fitGraph(viewedGroup);
            }}
          />
        ) : null}
        {webglAvailable && size.width > 0 && nodeObjects && (
          <GraphLabels3D
            graph={graph}
            nodes={scene.nodes}
            visibleIds={visibleLabels}
            highlightedIds={emphasizedIds}
            focusedIds={focusedNodes ?? hoverNeighborhood}
            width={size.width}
            height={size.height}
          />
        )}
      </div>
      {data.nodes.length > 0 && webglAvailable && (
        <>
          <p className="graph-map-hint graph-map-hint-3d">{viewHint}</p>
          <div className="graph-3d-status-key" aria-label="3D relation status">
            <span>
              <i className="graph-3d-status-line accepted" />
              Accepted
            </span>
            <span>
              <i className="graph-3d-status-line needs-review" />
              Needs review
            </span>
            <span>
              <i className="graph-3d-status-line inactive" />
              Inactive / invalid
            </span>
          </div>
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
              aria-description="Labels avoid overlaps. Zoom in to reveal more labels."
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
