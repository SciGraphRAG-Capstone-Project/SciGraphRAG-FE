import type { GraphQuery } from './types';
import type { GraphNodeLimit, GraphSelection } from './graphPresentation';
import { session } from '@/shared/api/client/session';

// Browser-memory only: preserve exploration when routes unmount, without storing graph data on disk.
export const explorationCache = new Map<
  string,
  {
    input: GraphQuery;
    selection?: GraphSelection;
    nodeLimit?: GraphNodeLimit;
    viewMode?: '2d' | '3d';
    groupId?: string;
  }
>();
export const graphViewCache = new Map<
  string,
  {
    mode?: '2d' | '3d';
    navigatorText?: string;
    layout?: string;
    layoutVersion?: number;
    labels?: 'smart' | 'all' | 'selection';
    positions?: Record<string, { x: number; y: number }>;
    zoom?: number;
    pan?: { x: number; y: number };
  }
>();

export const graph3DCache = new Map<
  string,
  {
    group: string;
    labels: 'key' | 'all' | 'none';
    positions: Record<
      string,
      { x: number; y: number; z: number; fx?: number; fy?: number; fz?: number }
    >;
    camera?: { x: number; y: number; z: number };
    target?: { x: number; y: number; z: number };
  }
>();

let identityVersion = session.identityVersion();
session.subscribe(() => {
  if (identityVersion === session.identityVersion()) return;
  identityVersion = session.identityVersion();
  explorationCache.clear();
  graphViewCache.clear();
  graph3DCache.clear();
});
