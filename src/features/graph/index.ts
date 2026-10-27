import { lazy } from 'react';
export const Discovery = lazy(() =>
  import('./components/Discovery').then((m) => ({ default: m.Discovery })),
);
export const Communities = lazy(() =>
  import('./components/Communities').then((m) => ({ default: m.Communities })),
);
export const GraphExports = lazy(() =>
  import('./components/GraphExports').then((m) => ({ default: m.GraphExports })),
);

export const ResearchWorkspace = lazy(() =>
  import('./components/ResearchWorkspace').then((module) => ({
    default: module.ResearchWorkspace,
  })),
);
export const SavedResearch = lazy(() =>
  import('./components/SavedResearch').then((module) => ({ default: module.SavedResearch })),
);
export const GraphExplorer = lazy(() =>
  import('./components/GraphExplorer').then((module) => ({ default: module.GraphExplorer })),
);
