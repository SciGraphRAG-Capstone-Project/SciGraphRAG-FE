import {
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
} from 'three';
import { entityColor, type GraphSelection } from './graphPresentation';
import type { SceneNode } from './graph3DPresentation';

function haloTexture(ring: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (ring) {
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(0.7, 'transparent');
    gradient.addColorStop(0.73, 'white');
    gradient.addColorStop(0.78, 'white');
    gradient.addColorStop(0.83, 'transparent');
  } else {
    gradient.addColorStop(0, 'white');
    gradient.addColorStop(0.35, '#ffffff60');
    gradient.addColorStop(1, 'transparent');
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

export function createGraphNodeObjects(nodes: SceneNode[]) {
  let dark = false;
  const geometry = new SphereGeometry(1, 28, 20);
  const glowTexture = haloTexture(false);
  const outlineTexture = haloTexture(true);
  const appearances = nodes.map((node) => {
    const color = node.status === 'NEEDS_REVIEW' ? '#e3b76a' : entityColor(node.nodeType);
    const material = new MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.12,
      roughness: 0.32,
      metalness: 0.12,
      transparent: true,
    });
    const sphere = new Mesh(geometry, material);
    sphere.scale.setScalar(node.size);
    const glow = new Sprite(
      new SpriteMaterial({ map: glowTexture, color, opacity: 0.2, depthWrite: false }),
    );
    glow.scale.setScalar(node.size * 5);
    const outline = new Sprite(
      new SpriteMaterial({ map: outlineTexture, opacity: 0, depthWrite: false }),
    );
    outline.scale.setScalar(node.size * 3.3);
    const object = new Group();
    object.add(sphere, glow, outline);
    return { node, object, material, glow, outline };
  });
  return {
    byId: new Map(appearances.map(({ node, object }) => [node.id, object])),
    applyTheme(nextDark: boolean) {
      dark = nextDark;
      for (const { node, material, outline } of appearances) {
        const color = new Color(
          node.status === 'NEEDS_REVIEW' ? '#e3b76a' : entityColor(node.nodeType),
        ).multiplyScalar(dark ? 1 : 0.58);
        material.color.copy(color);
        material.emissive.copy(color);
        material.roughness = dark ? 0.32 : 0.5;
        outline.material.color.set(dark ? '#ffffff' : '#27665a');
      }
    },
    highlight(selection?: GraphSelection, focusedIds?: Set<string>, hoveredId?: string) {
      for (const { node, object, material, glow, outline } of appearances) {
        const selected = selection?.kind === 'entities' && selection.id === node.id;
        const emphasized = selected || node.id === hoveredId;
        const faded = Boolean(focusedIds && !focusedIds.has(node.id));
        material.opacity = faded ? 0.45 : 1;
        material.emissiveIntensity = emphasized ? (dark ? 0.3 : 0.1) : dark ? 0.12 : 0.025;
        glow.material.opacity = faded
          ? 0.02
          : emphasized
            ? dark
              ? 0.38
              : 0.1
            : dark
              ? 0.16
              : 0.03;
        outline.material.opacity = emphasized ? 0.9 : 0;
        object.scale.setScalar(emphasized ? 1.16 : 1);
      }
    },
    dispose() {
      geometry.dispose();
      glowTexture.dispose();
      outlineTexture.dispose();
      for (const { material, glow, outline } of appearances) {
        material.dispose();
        glow.material.dispose();
        outline.material.dispose();
      }
    },
  };
}
