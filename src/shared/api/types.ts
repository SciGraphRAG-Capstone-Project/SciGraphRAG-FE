// Manual wire types from Harness docs/06-api-contract.yaml, version 2.5.
export interface Envelope<T> {
  code: number;
  message: string;
  data: T;
}
export interface Page<T> {
  items: T[];
  page: {
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
    first: boolean;
    last: boolean;
  };
}
export interface User {
  id: string;
  email: string;
  displayName: string;
  systemRole: 'RESEARCHER' | 'ADMIN';
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
}
export interface Session {
  tokenType: 'Bearer';
  accessToken: string;
  expiresInSeconds: number;
  refreshExpiresAt: string;
  user: User;
}
export interface OtpChallenge {
  challengeId: string;
  emailMasked?: string;
  purpose?: 'REGISTER' | 'VERIFY_EMAIL';
  expiresAt: string;
  resendAvailableAt: string;
}
export interface Domain {
  id: string;
  parentId?: string | null;
  code: string;
  name: string;
  status: 'DRAFT' | 'ACTIVE' | 'INACTIVE';
  level: number;
  displayOrder: number;
  children: Domain[];
  description?: string;
}
export function flattenDomains(domains: Domain[]): Domain[] {
  return domains.flatMap((domain) => [domain, ...flattenDomains(domain.children)]);
}
