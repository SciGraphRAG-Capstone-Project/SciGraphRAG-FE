import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { graph3DTheme } from './graph3DTheme';

function luminance(hex: string) {
  const color = new Color(hex);
  return color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
}

describe('3D graph appearance', () => {
  it.each(['#ffffff', '#19241f'])('keeps meaningful connections visible on %s', (surface) => {
    const palette = graph3DTheme(surface);
    const background = luminance(palette.background);
    for (const color of [palette.accepted, palette.warning, palette.inactive, palette.selected]) {
      const foreground = luminance(color);
      const contrast =
        (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
      expect(contrast).toBeGreaterThanOrEqual(3);
    }
    expect(palette.dark).toBe(surface === '#19241f');
  });
});
