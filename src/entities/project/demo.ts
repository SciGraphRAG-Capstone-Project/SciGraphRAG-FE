export interface PreviewProject {
  id: string;
  name: string;
  description: string;
  domain: string;
  topic: string;
  scope: string;
  inclusion: string;
  exclusion: string;
  keywords: string;
  status: 'Active' | 'Archived';
  role: 'Owner' | 'Researcher' | 'Curator';
  members: number;
  papers: number;
  profileVersion: number;
  topicHistory?: PreviewTopicProfile[];
}

export type PreviewTopicProfile = Pick<
  PreviewProject,
  'domain' | 'topic' | 'scope' | 'inclusion' | 'exclusion' | 'keywords'
> & { version: number };

export const previewProjects: PreviewProject[] = [
  {
    id: 'literature',
    name: 'Connected literature',
    description:
      'Following the evidence across scientific question answering, terminology, and knowledge graphs.',
    domain: 'Computer science / Artificial intelligence',
    topic: 'Evidence-grounded scientific question answering',
    scope: 'Cross-paper reasoning with traceable passages and concept connections.',
    inclusion: 'Scientific QA, retrieval, evidence graphs, and contextual entity resolution.',
    exclusion: 'Uncited general-purpose chat and unrelated clinical applications.',
    keywords: 'GraphRAG, evidence, retrieval, entity resolution',
    status: 'Active',
    role: 'Owner',
    members: 3,
    papers: 5,
    profileVersion: 3,
  },
  {
    id: 'evaluation',
    name: 'Research evaluation methods',
    description:
      'A new collection for comparing evidence quality and research evaluation practices.',
    domain: 'Computer science / Information retrieval',
    topic: 'Evaluation of research evidence',
    scope: 'Evaluation methods for source-grounded research systems.',
    inclusion: 'Evidence quality and retrieval evaluation.',
    exclusion: 'Benchmarks without source provenance.',
    keywords: 'evaluation, evidence quality',
    status: 'Active',
    role: 'Researcher',
    members: 2,
    papers: 0,
    profileVersion: 1,
  },
  {
    id: 'archive',
    name: 'Early reading notes',
    description: 'An archived sample project. Research history remains available for inspection.',
    domain: 'Computer science / Artificial intelligence',
    topic: 'Literature discovery',
    scope: 'Early exploration of connected research.',
    inclusion: 'Literature discovery.',
    exclusion: 'Unrelated topics.',
    keywords: 'discovery',
    status: 'Archived',
    role: 'Owner',
    members: 1,
    papers: 3,
    profileVersion: 1,
  },
];
