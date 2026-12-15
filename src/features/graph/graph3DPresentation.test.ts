import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import {
  graphCameraFrame,
  initialGraphPosition,
  placeGraphLabels,
  type ProjectedGraphLabel,
  type SceneNode,
} from './graph3DPresentation';

describe('3D graph labels', () => {
  it('prioritizes the selected label and places crowded labels without overlaps', () => {
    const labels: ProjectedGraphLabel[] = Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
      x: 180 + index * 3,
      y: 160,
      radius: 8,
      width: 100,
      height: 30,
      priority: index === 11 ? 1000 : 1,
    }));
    const placed = placeGraphLabels(labels, 500, 350);
    expect(placed[0].id).toBe('11');
    expect(placed.length).toBeGreaterThan(1);
    expect(placed.length).toBeLessThan(labels.length);
    for (const [index, label] of placed.entries()) {
      expect(label.x).toBeGreaterThanOrEqual(12);
      expect(label.y).toBeGreaterThanOrEqual(44);
      expect(label.x + label.width).toBeLessThanOrEqual(488);
      expect(label.y + label.height).toBeLessThanOrEqual(274);
      for (const other of placed.slice(index + 1)) {
        expect(
          label.x < other.x + other.width &&
            label.x + label.width > other.x &&
            label.y < other.y + other.height &&
            label.y + label.height > other.y,
        ).toBe(false);
      }
    }
  });

  it('leaves the controls and viewport edges clear', () => {
    expect(
      placeGraphLabels(
        [{ id: 'edge', x: -100, y: 5, radius: 8, width: 120, height: 30, priority: 1 }],
        300,
        200,
      ),
    ).toEqual([]);
  });

  it('distributes a dense graph over a sphere instead of a flat disk', () => {
    const positions = Array.from({ length: 500 }, (_, index) => initialGraphPosition(index, 500));
    expect(new Set(positions.map(({ x, y, z }) => `${x},${y},${z}`)).size).toBe(500);
    const radius = Math.hypot(...Object.values(positions[0]));
    expect(positions.every(({ x, y, z }) => Number.isFinite(x + y + z))).toBe(true);
    expect(positions.every(({ x, y, z }) => Math.abs(Math.hypot(x, y, z) - radius) < 0.001)).toBe(
      true,
    );
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(Math.min(...positions.map((point) => point[axis]))).toBeLessThan(-radius * 0.9);
      expect(Math.max(...positions.map((point) => point[axis]))).toBeGreaterThan(radius * 0.9);
    }
  });
});

describe('3D camera framing', () => {
  it.each([
    { width: 1100, height: 500 },
    { width: 360, height: 440 },
  ])('keeps offset nodes in view at $width x $height', ({ width, height }) => {
    const nodes: SceneNode[] = [
      { id: 'left', label: 'Left', nodeType: 'CONCEPT', size: 8, x: 250, y: -80, z: -30 },
      { id: 'right', label: 'Right', nodeType: 'CONCEPT', size: 10, x: 750, y: 180, z: 25 },
    ];
    const frame = graphCameraFrame(nodes, width, height, 50)!;
    const camera = new PerspectiveCamera(50, width / height, 0.1, 10000);
    camera.position.set(frame.position.x, frame.position.y, frame.position.z);
    camera.lookAt(new Vector3(frame.lookAt.x, frame.lookAt.y, frame.lookAt.z));
    camera.updateMatrixWorld();
    for (const node of nodes) {
      const point = new Vector3(node.x, node.y, node.z).project(camera);
      expect(Math.abs(point.x)).toBeLessThan(0.85);
      expect(Math.abs(point.y)).toBeLessThan(0.85);
      expect(point.z).toBeGreaterThan(-1);
      expect(point.z).toBeLessThan(1);
    }
  });

  it('handles empty or unpositioned graphs without moving the camera', () => {
    expect(graphCameraFrame([], 900, 500, 50)).toBeUndefined();
    expect(
      graphCameraFrame(
        [{ id: 'pending', label: 'Pending', nodeType: 'CONCEPT', size: 8 }],
        900,
        500,
        50,
      ),
    ).toBeUndefined();
  });

  it('keeps an isolated entity at a comfortable size when focused', () => {
    const node: SceneNode = {
      id: 'only',
      label: 'Only entity',
      nodeType: 'CONCEPT',
      size: 10,
      x: 50,
      y: 30,
      z: 10,
    };
    const frame = graphCameraFrame([node], 1100, 500, 50)!;
    const camera = new PerspectiveCamera(50, 1100 / 500, 0.1, 10000);
    camera.position.set(frame.position.x, frame.position.y, frame.position.z);
    camera.lookAt(new Vector3(frame.lookAt.x, frame.lookAt.y, frame.lookAt.z));
    camera.updateMatrixWorld();
    const center = new Vector3(node.x, node.y, node.z).project(camera);
    const edge = new Vector3(node.x! + node.size, node.y, node.z).project(camera);
    const radiusInPixels = (Math.abs(edge.x - center.x) * 1100) / 2;
    expect(radiusInPixels).toBeGreaterThan(14);
    expect(radiusInPixels).toBeLessThanOrEqual(22);
  });
});
