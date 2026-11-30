import type { Domain } from '@/shared/api/types';

export interface DomainInput {
  code: string;
  name: string;
  parentId?: string;
  description?: string;
  displayOrder: number;
}
export interface CreateDomainInput extends DomainInput {
  status: Domain['status'];
}
export interface OntologyTypeInput {
  code: string;
  name: string;
  description?: string;
}
export interface OntologyType extends OntologyTypeInput {
  id: string;
  status: Domain['status'];
}
export interface OntologyInput {
  releaseVersion: string;
  entityTypes: OntologyTypeInput[];
  relationTypes: OntologyTypeInput[];
}
export interface OntologyImportInput {
  entityTypes: Pick<OntologyTypeInput, 'name' | 'description'>[];
  relationTypes: Pick<OntologyTypeInput, 'name' | 'description'>[];
}
export interface DomainOntology extends Omit<OntologyInput, 'entityTypes' | 'relationTypes'> {
  domainId: string;
  releaseStatus: 'DRAFT' | 'PUBLISHED' | 'INACTIVE';
  entityTypes: OntologyType[];
  relationTypes: OntologyType[];
}
export interface AuditEvent {
  id: string;
  action: string;
  createdAt: string;
  actorUserId?: string | null;
  actorMemberId?: string | null;
  projectId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  reason?: string | null;
}
export interface AuditFilters {
  action?: string;
  targetType?: string;
  targetId?: string;
}
// Audit pagination is flat in the contract; user pagination has a nested `page` object.
export interface AuditPage {
  items: AuditEvent[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}
