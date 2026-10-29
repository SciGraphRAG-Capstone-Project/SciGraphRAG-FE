export type PreviewPermissionEffect = 'ALLOW' | 'DENY';
export interface PreviewPermissionOverride {
  effect: PreviewPermissionEffect;
  reason: string;
}
export type PreviewOverrides = Record<string, PreviewPermissionOverride>;
export type PermissionDraft = Record<
  string,
  { effect?: PreviewPermissionEffect | 'INHERIT'; reason?: string }
>;

// Fictional catalog for the offline UI. Live integration supplies the project's
// permission catalog and role defaults; these fixtures never authorize a request.
export const previewPermissionCatalog = [
  { code: 'PROJECT_VIEW', label: 'View research', defaults: ['Researcher', 'Curator'] },
  { code: 'PROJECT_EDIT', label: 'Edit project details', defaults: [] },
  { code: 'PROJECT_TOPIC_PROFILE_MANAGE', label: 'Manage topic profile', defaults: [] },
  { code: 'CORPUS_MANAGE', label: 'Manage corpora', defaults: ['Researcher'] },
  {
    code: 'PAPER_VALIDATION_DECIDE',
    label: 'Decide paper inclusion',
    defaults: ['Researcher', 'Curator'],
  },
  { code: 'GRAPH_BUILD_START', label: 'Build graph', defaults: ['Researcher'] },
  { code: 'GRAPH_VIEW', label: 'Explore graph and evidence', defaults: ['Researcher', 'Curator'] },
  { code: 'GRAPH_QA', label: 'Ask questions', defaults: ['Researcher'] },
  { code: 'GRAPH_DISCOVER', label: 'Discover connections', defaults: ['Researcher'] },
  { code: 'REVIEW_CREATE', label: 'Flag research for review', defaults: ['Researcher', 'Curator'] },
  { code: 'CURATION_APPLY', label: 'Review scientific content', defaults: ['Curator'] },
  { code: 'GRAPH_EXPORT', label: 'Export graph', defaults: ['Researcher'] },
];

export function permissionDraft(overrides: PreviewOverrides): PermissionDraft {
  return Object.fromEntries(
    previewPermissionCatalog.map(({ code }) => [
      code,
      overrides[code] ? { ...overrides[code] } : { effect: 'INHERIT', reason: '' },
    ]),
  );
}

export function explicitOverrides(draft: PermissionDraft = {}): PreviewOverrides {
  return Object.fromEntries(
    Object.entries(draft).flatMap(([code, value]) =>
      value.effect === 'ALLOW' || value.effect === 'DENY'
        ? [[code, { effect: value.effect, reason: value.reason?.trim() ?? '' }]]
        : [],
    ),
  );
}
