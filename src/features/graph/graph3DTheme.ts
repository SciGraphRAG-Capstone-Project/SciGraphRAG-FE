import { Color } from 'three';

export function graph3DTheme(surfaceColor: string) {
  const surface = new Color(surfaceColor);
  const dark = surface.r * 0.2126 + surface.g * 0.7152 + surface.b * 0.0722 < 0.5;
  return dark
    ? {
        dark,
        background: '#102126',
        accepted: '#a5cdbf',
        warning: '#d3ad6c',
        inactive: '#92a09b',
        dimmed: '#284148',
        selected: '#ffffff',
      }
    : {
        dark,
        background: '#f4f7f8',
        accepted: '#27665a',
        warning: '#8c5c14',
        inactive: '#637773',
        dimmed: '#c8d5d1',
        selected: '#133f35',
      };
}
