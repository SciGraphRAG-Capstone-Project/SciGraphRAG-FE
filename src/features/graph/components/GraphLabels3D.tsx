import { useEffect, useRef, type RefObject } from 'react';
import type { ForceGraphMethods } from 'react-force-graph-3d';
import { Vector3 } from 'three';
import {
  placeGraphLabels,
  type ProjectedGraphLabel,
  type SceneNode,
  type SceneLink,
} from '../graph3DPresentation';
import { entityColor } from '../graphPresentation';

export function GraphLabels3D({
  graph,
  nodes,
  visibleIds,
  highlightedIds,
  focusedIds,
  width,
  height,
}: {
  graph: RefObject<ForceGraphMethods<SceneNode, SceneLink> | undefined>;
  nodes: SceneNode[];
  visibleIds: Set<string>;
  highlightedIds?: Set<string>;
  focusedIds?: Set<string>;
  width: number;
  height: number;
}) {
  const elements = useRef(new Map<string, HTMLSpanElement>());
  const visibleNodes = nodes.filter((node) => visibleIds.has(node.id));
  useEffect(() => {
    const point = new Vector3();
    const dimensions = new Map<string, { width: number; height: number }>();
    let frame = 0;
    let lastUpdate = 0;
    function update(now: number) {
      frame = requestAnimationFrame(update);
      const instance = graph.current;
      if (!instance || now - lastUpdate < 32) return;
      lastUpdate = now;
      const camera = instance.camera();
      const projected: ProjectedGraphLabel[] = [];
      for (const node of nodes) {
        const element = elements.current.get(node.id);
        if (!element) continue;
        element.style.visibility = 'hidden';
        if (node.x === undefined || node.y === undefined || node.z === undefined) continue;
        point.set(node.x, node.y, node.z).project(camera);
        if (point.z < -1 || point.z > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1) continue;
        const x = ((point.x + 1) * width) / 2;
        const y = ((1 - point.y) * height) / 2;
        point.set(node.x + node.size, node.y, node.z).project(camera);
        let measured = dimensions.get(node.id);
        if (!measured) {
          measured = { width: element.offsetWidth, height: element.offsetHeight };
          dimensions.set(node.id, measured);
        }
        projected.push({
          id: node.id,
          x,
          y,
          radius: Math.max(5, Math.abs(((point.x + 1) * width) / 2 - x)),
          ...measured,
          priority: highlightedIds?.has(node.id)
            ? 1000
            : focusedIds?.has(node.id)
              ? 100
              : node.size,
        });
      }
      for (const label of placeGraphLabels(projected, width, height)) {
        const element = elements.current.get(label.id)!;
        element.style.transform = `translate(${Math.round(label.x)}px, ${Math.round(label.y)}px)`;
        element.style.visibility = 'visible';
      }
    }
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [graph, nodes, visibleIds, highlightedIds, focusedIds, width, height]);

  return (
    <div className="graph-3d-labels" aria-hidden="true">
      {visibleNodes.map((node) => (
        <span
          key={node.id}
          ref={(element) => {
            if (element) elements.current.set(node.id, element);
            else elements.current.delete(node.id);
          }}
          className={`graph-3d-node-label${highlightedIds?.has(node.id) ? ' is-highlighted' : ''}${focusedIds && !focusedIds.has(node.id) ? ' is-dimmed' : ''}`}
        >
          <i style={{ background: entityColor(node.nodeType) }} />
          <span>{node.label}</span>
        </span>
      ))}
    </div>
  );
}
