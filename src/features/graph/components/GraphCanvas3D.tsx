import { graph3DCache } from '../graphViewCache';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AimOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, theme } from 'antd';
import ForceGraph3D, { type ForceGraphMethods } from 'react-force-graph-3d';
import { AmbientLight, DirectionalLight, PerspectiveCamera } from 'three';
import type { GraphResult } from '../types';
import { graphComponents, graphConnections, type GraphSelection } from '../graphPresentation';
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
  labelMode,
  emptyDescription,
}: {
  data: GraphResult;
  selection?: GraphSelection;
  onSelect: (kind: 'entities' | 'relations', id: string) => void;
  onReturnTo2D: () => void;
  labelMode: LabelMode;
  emptyDescription: string;
}) {
  const cacheKey =
    data.buildId +
    ':sphere-v1:' +
    data.nodes
      .map((node) => node.id)
      .sort()
      .join(',');
  const { colorBgContainer } = theme.useToken().token;
  const presentation = useMemo(() => graph3DTheme(colorBgContainer), [colorBgContainer]);
  const container = useRef<HTMLDivElement>(null);
  const graph = useRef<ForceGraphMethods<SceneNode, SceneLink> | undefined>(undefined);
  const initiallyFitted = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const hasSize = size.width > 0 && size.height > 0;
  const [webglAvailable, setWebglAvailable] = useState<boolean | null>(null);
  const [hoveredId, setHoveredId] = useState<string>();
  const connections = useMemo(() => graphConnections(data), [data]);
  const groups = useMemo(() => graphComponents(data), [data]);
  const scene = useMemo<{ nodes: SceneNode[]; links: SceneLink[] }>(
    () => ({
      nodes: data.nodes.map((node, index, nodes) => ({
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
      links: data.edges.map((edge) => ({
        id: edge.id,
        source: edge.sourceId,
        target: edge.targetId,
        relationType: edge.relationType,
        status: edge.status,
        active: edge.active,
        valid: edge.valid,
      })),
    }),
    [cacheKey, data, connections],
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
          ? new Set(labeledIds)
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
  }, [data.edges, data.nodes, hoveredId, labelMode, labeledIds, selection]);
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
    instance.d3Force('sphere', (alpha: number) => {
      const radius = Math.max(90, 22 * Math.sqrt(scene.nodes.length));
      for (const node of scene.nodes) {
        if (node.fx != null || node.fy != null || node.fz != null) continue;
        const x = node.x ?? 0;
        const y = node.y ?? 0;
        const z = node.z ?? 0;
        const distance = Math.hypot(x, y, z) || 1;
        const pull = ((radius - distance) * alpha * 0.3) / distance;
        node.vx = (node.vx ?? 0) + x * pull;
        node.vy = (node.vy ?? 0) + y * pull;
        node.vz = (node.vz ?? 0) + z * pull;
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
        group: 'all',
        labels: labelMode,
        positions,
        camera: camera && { x: camera.x, y: camera.y, z: camera.z },
        target: target && { x: target.x, y: target.y, z: target.z },
      });
    };
  }, [cacheKey, scene, labelMode, hasSize, webglAvailable]);

  const groupSummary = `${groups.groups.length} connected ${groups.groups.length === 1 ? 'group' : 'groups'}${groups.isolated > 0 ? `, including ${groups.isolated} isolated entities` : ''}`;
  const viewHint = selection
    ? selection.kind === 'entities'
      ? 'Bright nodes and links show the selected entity and its one-hop connections.'
      : 'Bright endpoints and link show the selected relation.'
    : `${groupSummary}. Select an entity to inspect its evidence.`;
  const linkIsEmphasized = (link: SceneLink) =>
    Boolean(
      focusedLinks?.has(link.id) ||
      (hoveredId &&
        ((typeof link.source === 'string' ? link.source : link.source.id) === hoveredId ||
          (typeof link.target === 'string' ? link.target : link.target.id) === hoveredId)),
    );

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
              selection?.kind === 'relations' && selection.id === link.id
                ? presentation.selected
                : !linkIsEmphasized(link)
                  ? presentation.dimmed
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
                : linkIsEmphasized(link)
                  ? 2.2
                  : 0.7
            }
            linkOpacity={1}
            linkResolution={6}
            linkDirectionalArrowLength={(link) => (linkIsEmphasized(link) ? 4.5 : 0)}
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
                group: 'all',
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
              fitGraph();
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
            <Button aria-label="Fit graph" icon={<AimOutlined />} onClick={() => fitGraph()}>
              Fit view
            </Button>
            {selectedGroup && selectedGroup.size > 1 && groups.groups.length > 1 && (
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
