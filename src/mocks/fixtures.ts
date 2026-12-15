import type {
  Membership,
  PermissionCode,
  PermissionDefinition,
  Project,
  ProjectRole,
} from '@/entities/project/types';
import { permissionCodes } from '@/entities/project/types';
import type { ProjectPaper } from '@/entities/paper/types';
import type { Domain, Page, User } from '@/shared/api/types';
import type { GraphResult, EvidenceUnit, ScientificAssertion } from '@/features/graph/types';
import type { GraphBuild, Job } from '@/features/job/types';
import type { Finding } from '@/features/findings/types';
export const fixtureId = (value: number) =>
  `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
export const fixtureTime = '2026-11-07T08:00:00Z';
export const demoUsers: User[] = ['Owner', 'Researcher', 'Curator', 'Admin'].map((name, index) => ({
  id: fixtureId(index + 1),
  email: `${name.toLowerCase()}@demo.scigraph.test`,
  displayName: `Demo ${name}`,
  systemRole: index === 3 ? 'ADMIN' : 'RESEARCHER',
  status: 'ACTIVE',
  createdAt: fixtureTime,
}));
const protectedCodes: PermissionCode[] = [
  'PROJECT_VIEW',
  'PAPER_CONTENT_DOWNLOAD',
  'PROJECT_LIFECYCLE_MANAGE',
  'MEMBER_MANAGE',
  'OWNERSHIP_TRANSFER',
  'PAPER_UNLINK',
  'GRAPH_BUILD_INITIATE',
];
const researcher: PermissionCode[] = [
  'PROJECT_VIEW',
  'PAPER_SEARCH',
  'PAPER_INGEST',
  'PAPER_REPROCESS',
  'PAPER_INGEST_CANCEL',
  'PAPER_CONTENT_VIEW',
  'PAPER_CONTENT_DOWNLOAD',
  'GRAPH_VIEW',
  'GRAPH_EVIDENCE_VIEW',
  'GRAPH_QA',
  'GRAPH_HIDDEN_PATH_DISCOVER',
  'GRAPH_REVIEW',
  'GRAPH_CURATION_REQUEST',
  'FINDING_VIEW',
  'FINDING_MANAGE',
];
const curator: PermissionCode[] = [
  'PROJECT_VIEW',
  'PAPER_CONTENT_VIEW',
  'PAPER_CONTENT_DOWNLOAD',
  'GRAPH_VIEW',
  'GRAPH_EVIDENCE_VIEW',
  'GRAPH_REVIEW',
  'GRAPH_CURATION_REQUEST',
  'GRAPH_CURATE',
  'FINDING_VIEW',
];
export const permissionCatalog: PermissionDefinition[] = permissionCodes.map((code) => ({
  code,
  name: code.toLowerCase().replaceAll('_', ' '),
  resourceScope: 'PROJECT',
  active: true,
  protected: protectedCodes.includes(code),
  customizable: !protectedCodes.includes(code),
  roleDefaults: {
    OWNER: 'ALLOW',
    RESEARCHER: researcher.includes(code) ? 'ALLOW' : 'DENY',
    CURATOR: curator.includes(code) ? 'ALLOW' : 'DENY',
  },
}));
export const defaults = (role: ProjectRole) =>
  permissionCatalog.filter((item) => item.roleDefaults[role] === 'ALLOW').map((item) => item.code);
export function member(user: User, role: ProjectRole, projectId = fixtureId(10)): Membership {
  return {
    id: fixtureId(Number(user.id.slice(-2)) + 100),
    projectId,
    userId: user.id,
    userDisplayName: user.displayName,
    userEmail: user.email,
    role,
    status: 'ACTIVE',
    effectivePermissions: defaults(role),
    permissionOverrides: [],
    joinedAt: fixtureTime,
  };
}
export const domain: Domain = {
  id: fixtureId(20),
  code: 'COMPUTER_SCIENCE',
  name: 'Computer Science',
  status: 'ACTIVE',
  level: 0,
  displayOrder: 0,
  children: [],
  description: 'Synthetic catalog entry for frontend development.',
};
export function fixtureProject(
  user = demoUsers[0],
  role: ProjectRole = 'OWNER',
  status: Project['status'] = 'ACTIVE',
  id = fixtureId(10),
): Project {
  return {
    id,
    name: status === 'ACTIVE' ? 'Connected literature' : `${status.replaceAll('_', ' ')} research`,
    description: 'A fictional Project for testing evidence-first research workflows.',
    researchDomainId: status === 'DRAFT' ? undefined : domain.id,
    status,
    currentMembership: member(user, role, id),
    createdAt: fixtureTime,
  };
}
export const fixturePaper = (
  number: number,
  access: ProjectPaper['provenance']['accessLevel'] = 'DOWNLOAD_ALLOWED',
): ProjectPaper => ({
  paper: {
    id: fixtureId(30 + number),
    projectId: fixtureId(10),
    sourceType: access === 'DOWNLOAD_ALLOWED' ? 'UPLOAD' : 'SEMANTIC_SCHOLAR',
    title: `Synthetic scientific source ${number}`,
    contentSha256: 'a'.repeat(64),
    authors: number === 2 ? undefined : ['Example Researcher'],
    publicationYear: number === 2 ? undefined : 2026,
    abstract: 'Fictional source text for frontend testing.',
    createdAt: fixtureTime,
  },
  status: 'READY',
  linked: true,
  provenance: {
    ingestionMethod: access === 'DOWNLOAD_ALLOWED' ? 'UPLOAD_PDF' : 'DOI',
    metadataSource:
      access === 'DOWNLOAD_ALLOWED' ? 'User-provided fixture' : 'Synthetic provider metadata',
    fullTextSource: 'Synthetic licensed test document',
    retrievedAt: fixtureTime,
    sha256: 'a'.repeat(64),
    accessLevel: access,
    rightsBasis:
      access === 'METADATA_ONLY'
        ? 'Provider terms unknown'
        : 'Synthetic test fixture sharing permission',
    termsCheckedAt: fixtureTime,
    metadataSnapshot: { title: `Synthetic scientific source ${number}` },
    validationSummary: { machineReadable: true },
    ingestionRunId: fixtureId(50 + number),
  },
  addedAt: fixtureTime,
});
export const paperFixtures = [
  fixturePaper(1),
  fixturePaper(2, 'PREVIEW_ONLY'),
  fixturePaper(3, 'METADATA_ONLY'),
];
export const evidence: EvidenceUnit = {
  id: fixtureId(60),
  paperId: fixtureId(31),
  processingVersionId: fixtureId(61),
  text: 'Synthetic evidence: method A supports observation B under the stated experimental conditions.',
  checksum: 'b'.repeat(64),
  sourceLocation: { page: 2, section: 'Results', startOffset: 120, endOffset: 234 },
};
export const graphFixture: GraphResult = {
  buildId: fixtureId(70),
  truncated: false,
  nodes: ['Method A', 'Observation B', 'Hypothesis C', 'Unresolved concept'].map(
    (label, index) => ({
      id: fixtureId(80 + index),
      buildId: fixtureId(70),
      nodeType: 'CONCEPT',
      label,
      aliases: [`Example ${index + 1}`],
      status: index === 3 ? 'NEEDS_REVIEW' : 'ACTIVE',
      paperMentions: [evidence.paperId],
    }),
  ),
  edges: [0, 1, 2].map((index) => ({
    id: fixtureId(90 + index),
    buildId: fixtureId(70),
    sourceId: fixtureId(80 + index),
    targetId: fixtureId(81 + index),
    relationType: index === 2 ? 'requires_review' : 'supports',
    status: index === 2 ? 'NEEDS_REVIEW' : 'ACCEPTED',
    valid: true,
    active: true,
    evidenceCount: 1,
  })),
};
export const assertionFixtures: ScientificAssertion[] = graphFixture.edges.map((edge, index) => ({
  id: fixtureId(110 + index),
  buildId: graphFixture.buildId,
  subjectEntityId: edge.sourceId,
  relationType: edge.relationType,
  objectEntityId: edge.targetId,
  status: edge.status,
  valid: true,
  active: true,
  qualifiers: { conditions: 'Synthetic evaluation only' },
  evidence: [evidence],
}));
export const buildFixture: GraphBuild = {
  id: graphFixture.buildId,
  projectId: fixtureId(10),
  paperIds: [fixtureId(31), fixtureId(32)],
  papers: paperFixtures.slice(0, 2).map(({ paper, provenance }, index) => ({
    paperId: paper.id,
    title: paper.title,
    authors: paper.authors,
    publicationYear: paper.publicationYear,
    venue: paper.venue,
    doi: paper.doi,
    arxivId: paper.arxivId,
    sourceId: fixtureId(41 + index),
    sourceSha256: paper.contentSha256,
    processingRunId: provenance.ingestionRunId,
    processingConfigId: 'synthetic-processing-v1',
  })),
  jobId: fixtureId(120),
  buildNumber: 1,
  status: 'ACTIVE',
  active: true,
  createdAt: fixtureTime,
  pipelineConfigId: 'synthetic-fixture-v1',
};
export const jobFixture: Job = {
  id: fixtureId(120),
  projectId: fixtureId(10),
  requestedByMemberId: fixtureId(101),
  jobType: 'FULL_GRAPH_BUILD',
  targetType: 'GRAPH_BUILD',
  targetId: buildFixture.id,
  correlationId: fixtureId(121),
  status: 'SUCCEEDED',
  requestedAt: fixtureTime,
};
export const findingFixtures: Finding[] = [
  'STILL_SUPPORTED',
  'NO_LONGER_SUPPORTED',
  'UNABLE_TO_VERIFY',
].map((validity, index) => ({
  findingId: fixtureId(130 + index),
  projectId: fixtureId(10),
  resultType: index === 1 ? 'HIDDEN_PATH' : 'SCIENTIFIC_QA',
  title: ['Evidence-supported result', 'Historical candidate path', 'Archived result'][index],
  snapshot: {
    answer: 'This is an immutable fictional historical result.',
    evidence: [{ quote: evidence.text, paperTitle: 'Synthetic scientific source 1', page: 2 }],
    qualifiers: ['Synthetic evaluation only'],
    savedGraph: graphFixture.buildId,
  },
  currentValidity: validity as Finding['currentValidity'],
  validityCheckedAt: fixtureTime,
  createdAt: fixtureTime,
}));
export function pageOf<T>(items: T[], page = 0, size = 20): Page<T> {
  return {
    items: items.slice(page * size, (page + 1) * size),
    page: {
      page,
      size,
      totalElements: items.length,
      totalPages: Math.ceil(items.length / size),
      first: page === 0,
      last: (page + 1) * size >= items.length,
    },
  };
}
// Valid, intentionally synthetic one-page PDF for the preview/download workflow.
export const pdfFixture = (() => {
  const content = 'BT /F1 16 Tf 36 100 Td (Synthetic frontend test source) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 160] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const start = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n `).join('\n')}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return pdf;
})();
