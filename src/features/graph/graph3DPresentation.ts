export interface SceneNode {
  id: string;
  label: string;
  nodeType: string;
  status?: string;
  size: number;
  x?: number;
  y?: number;
  z?: number;
  fx?: number;
  fy?: number;
  fz?: number;
  vx?: number;
  vy?: number;
  vz?: number;
}

export interface SceneLink {
  id: string;
  source: string | SceneNode;
  target: string | SceneNode;
  relationType: string;
  status: string;
  active: boolean;
  valid: boolean;
}

export interface ProjectedGraphLabel {
  id: string;
  x: number;
  y: number;
  radius: number;
  width: number;
  height: number;
  priority: number;
}

export function placeGraphLabels(labels: ProjectedGraphLabel[], width: number, height: number) {
  const placed: { id: string; x: number; y: number; width: number; height: number }[] = [];
  for (const label of [...labels].sort((a, b) => b.priority - a.priority)) {
    const gap = label.radius + 8;
    const positions = [
      { x: label.x + gap, y: label.y - label.height / 2 },
      { x: label.x - gap - label.width, y: label.y - label.height / 2 },
      { x: label.x - label.width / 2, y: label.y + gap },
      { x: label.x - label.width / 2, y: label.y - gap - label.height },
    ];
    const position = positions.find(
      ({ x, y }) =>
        x >= 12 &&
        y >= 44 &&
        x + label.width <= width - 12 &&
        y + label.height <= height - 76 &&
        !placed.some(
          (other) =>
            x < other.x + other.width + 6 &&
            x + label.width + 6 > other.x &&
            y < other.y + other.height + 6 &&
            y + label.height + 6 > other.y,
        ),
    );
    if (position)
      placed.push({ id: label.id, ...position, width: label.width, height: label.height });
  }
  return placed;
}

export function initialGraphPosition(index: number, count: number) {
  // Fibonacci sphere distributes entities evenly in all three dimensions.
  const angle = index * Math.PI * (3 - Math.sqrt(5));
  const latitude = 1 - (2 * (index + 0.5)) / count;
  const ring = Math.sqrt(1 - latitude * latitude);
  const radius = Math.max(90, 22 * Math.sqrt(count));
  return {
    x: Math.cos(angle) * ring * radius,
    y: latitude * radius,
    z: Math.sin(angle) * ring * radius,
  };
}

export function graphCameraFrame(
  nodes: SceneNode[],
  width: number,
  height: number,
  fieldOfView: number,
) {
  const positioned = nodes.filter(
    (node): node is SceneNode & { x: number; y: number; z: number } =>
      Number.isFinite(node.x) && Number.isFinite(node.y) && Number.isFinite(node.z),
  );
  if (!positioned.length || width <= 0 || height <= 0) return undefined;
  const bounds = (axis: 'x' | 'y' | 'z') => [
    Math.min(...positioned.map((node) => node[axis] - node.size)),
    Math.max(...positioned.map((node) => node[axis] + node.size)),
  ];
  const [minX, maxX] = bounds('x');
  const [minY, maxY] = bounds('y');
  const [minZ, maxZ] = bounds('z');
  const lookAt = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: (minZ + maxZ) / 2 };
  const tangent = Math.tan((fieldOfView * Math.PI) / 360);
  const horizontalRoom = Math.max(0.45, (width - 140) / width);
  const verticalRoom = Math.max(0.4, (height - 150) / height);
  const readableNodeDistance =
    (Math.max(...positioned.map((node) => node.size)) * height) / (2 * tangent * 22);
  const distance =
    Math.max(
      90,
      readableNodeDistance,
      (maxX - minX) / (2 * tangent * (width / height) * horizontalRoom),
      (maxY - minY) / (2 * tangent * verticalRoom),
    ) +
    (maxZ - minZ) / 2;
  return { lookAt, position: { x: lookAt.x, y: lookAt.y, z: lookAt.z + distance } };
}
