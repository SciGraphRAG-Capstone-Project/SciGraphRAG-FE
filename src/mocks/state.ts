import type { Batch, ProcessingVersion, ProjectPaper } from '@/entities/paper/types';
import type { Invitation, Membership, OwnershipTransfer, Project } from '@/entities/project/types';
import type { User } from '@/shared/api/types';
import type { GraphBuild } from '@/features/job/types';
import type { FindingResultType } from '@/features/findings/types';
import type { ChatSession } from '@/features/graph/types';
import type { CurationRequest } from '@/features/curation/api';
import type { AuditEvent, DomainOntologyData } from '@/features/admin';
import {
  assertionFixtures,
  buildFixture,
  domain,
  demoUsers,
  fixtureId,
  fixtureProject,
  graphFixture,
  findingFixtures,
  member,
  paperFixtures,
} from './fixtures';
export interface MockProject {
  project: Project;
  members: Membership[];
  preDeleteStatus?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
}
function initial() {
  return {
    user: undefined as User | undefined,
    tokens: new Set<string>(),
    users: structuredClone(demoUsers),
    domains: [structuredClone(domain)],
    deletedUsers: new Map<string, User>(),
    auditEvents: [] as AuditEvent[],
    ontologies: new Map<string, DomainOntologyData[]>(),
    ontologyIds: new Map<string, string>(),
    // Explicit provider doubles only; no real Google credentials or JWT validation in MSW.
    googleCredentials: new Map(
      demoUsers.map((user, i) => [
        `synthetic-google-credential-${i}`,
        { subject: `synthetic-subject-${i}`, email: user.email },
      ]),
    ),
    googleLinks: new Map<string, string>(),
    projects: [
      {
        project: fixtureProject(),
        members: [
          member(demoUsers[0], 'OWNER'),
          member(demoUsers[1], 'RESEARCHER'),
          member(demoUsers[2], 'CURATOR'),
        ],
      },
      {
        project: fixtureProject(demoUsers[0], 'OWNER', 'DRAFT', fixtureId(11)),
        members: [member(demoUsers[0], 'OWNER', fixtureId(11))],
      },
      {
        project: fixtureProject(demoUsers[0], 'OWNER', 'ARCHIVED', fixtureId(12)),
        members: [member(demoUsers[0], 'OWNER', fixtureId(12))],
      },
    ] as MockProject[],
    papers: structuredClone(paperFixtures) as ProjectPaper[],
    processingVersions: [
      {
        id: fixtureId(61),
        projectId: fixtureId(10),
        paperId: fixtureId(31),
        sourceId: fixtureId(51),
        versionNumber: 1,
        jobId: fixtureId(120),
        configurationId: 'paper-pipeline-v1',
        inputSha256: 'a'.repeat(64),
        status: 'READY',
        parseArtifact: { available: true, sha256: 'b'.repeat(64) },
        chunkArtifact: { available: true, sha256: 'c'.repeat(64) },
        language: 'en',
        machineReadable: true,
        issueCodes: [],
        createdAt: '2026-11-07T07:58:30Z',
        completedAt: '2026-11-07T08:00:00Z',
        durationSeconds: 90,
      },
    ] as ProcessingVersion[],
    graph: structuredClone(graphFixture),
    assertions: structuredClone(assertionFixtures),
    findings: structuredClone(findingFixtures),
    researchResults: new Map<
      string,
      {
        projectId: string;
        resultType: FindingResultType;
        snapshot: Record<string, unknown>;
      }
    >(),
    chatSessions: [] as ChatSession[],
    curationRequests: [] as CurationRequest[],
    builds: [structuredClone(buildFixture)] as GraphBuild[],
    invitations: [] as (Invitation & { token: string })[],
    ownershipTransfers: [] as OwnershipTransfer[],
    batches: [] as Batch[],
    idempotency: new Map<string, { fingerprint: string; body: unknown; status: number }>(),
    verified: new Set(demoUsers.map((user) => user.email)),
    passwords: new Map(demoUsers.map((user) => [user.email, 'Research123!'])),
    otpExpires: new Map<string, number>(),
    passwordResetExpires: new Map<string, number>(),
  };
}
export let mockState = initial();
export function resetMockState() {
  mockState = initial();
}
