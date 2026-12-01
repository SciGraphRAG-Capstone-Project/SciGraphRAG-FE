export type ProjectRole = 'OWNER' | 'RESEARCHER' | 'CURATOR';
export type ProjectStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED' | 'RECYCLE_BIN' | 'PURGED';
export const permissionCodes = [
  'PROJECT_VIEW',
  'PROJECT_METADATA_EDIT',
  'PROJECT_LIFECYCLE_MANAGE',
  'MEMBER_MANAGE',
  'OWNERSHIP_TRANSFER',
  'PAPER_SEARCH',
  'PAPER_INGEST',
  'PAPER_REPROCESS',
  'PAPER_INGEST_CANCEL',
  'PAPER_UNLINK',
  'PAPER_CONTENT_VIEW',
  'PAPER_CONTENT_DOWNLOAD',
  'GRAPH_BUILD_INITIATE',
  'GRAPH_VIEW',
  'GRAPH_EVIDENCE_VIEW',
  'GRAPH_QA',
  'GRAPH_HIDDEN_PATH_DISCOVER',
  'GRAPH_REVIEW',
  'GRAPH_CURATION_REQUEST',
  'GRAPH_CURATE',
  'FINDING_VIEW',
  'FINDING_MANAGE',
] as const;
export type PermissionCode = (typeof permissionCodes)[number];
export interface PermissionOverride {
  permissionCode: PermissionCode;
  effect: 'ALLOW' | 'DENY';
  reason?: string;
}
export interface PermissionDefinition {
  code: PermissionCode;
  name: string;
  description?: string;
  resourceScope: string;
  active: boolean;
  protected: boolean;
  customizable: boolean;
  roleDefaults: Record<ProjectRole, 'ALLOW' | 'DENY'>;
}
export interface Membership {
  id: string;
  projectId: string;
  userId: string;
  userDisplayName?: string;
  userEmail?: string;
  role: ProjectRole;
  status: 'ACTIVE' | 'LEFT' | 'REMOVED';
  effectivePermissions: PermissionCode[];
  permissionOverrides?: PermissionOverride[];
  joinedAt: string;
}
export interface Project {
  id: string;
  name: string;
  description?: string;
  researchDomainId?: string;
  status: ProjectStatus;
  currentMembership: Membership;
  deletedAt?: string;
  purgeAfter?: string;
  createdAt: string;
}
export interface Invitation {
  id: string;
  projectId: string;
  email: string;
  role: Exclude<ProjectRole, 'OWNER'>;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REVOKED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
}
export interface InvitationPreview {
  projectId: string;
  projectName: string;
  role: Exclude<ProjectRole, 'OWNER'>;
  status: Invitation['status'];
  expiresAt: string;
}
export interface OwnershipTransfer {
  id: string;
  projectId: string;
  currentOwnerMemberId: string;
  targetMemberId: string;
  status: 'PENDING_ACCEPTANCE' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';
  createdAt: string;
  acceptedAt?: string;
}
export function can(project: Project, permission: PermissionCode): boolean {
  return (
    project.currentMembership.status === 'ACTIVE' &&
    project.currentMembership.effectivePermissions.includes(permission)
  );
}
export function writable(project: Project): boolean {
  return project.status === 'DRAFT' || project.status === 'ACTIVE';
}
export function canResearch(project: Project, permission: PermissionCode): boolean {
  return project.status === 'ACTIVE' && can(project, permission);
}
