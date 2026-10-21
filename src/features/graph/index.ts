import { lazy } from 'react';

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
