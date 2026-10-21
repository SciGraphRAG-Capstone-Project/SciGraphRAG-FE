import { demoPapers } from '@/entities/paper/demo';

export interface ReviewIssue {
  id: string;
  title: string;
  type: 'Entity duplicate' | 'Relation review';
  corpus: string;
  status: 'Open' | 'In review';
  reason: string;
  canonicalName: string;
  aliases: string;
  sources: { name: string; description: string; paperId: string }[];
}

export const reviewIssues: ReviewIssue[] = [
  {
    id: 'rag-alias',
    title: 'RAG ↔ Retrieval-Augmented Generation',
    type: 'Entity duplicate',
    corpus: 'Scientific question answering',
    status: 'Open',
    reason:
      'Check whether these mentions describe the same method before combining their source references.',
    canonicalName: 'Retrieval-Augmented Generation',
    aliases: 'RAG, Retrieval augmented generation',
    sources: [
      { name: 'RAG', description: 'Method · abbreviated mention', paperId: 'aliases' },
      {
        name: 'Retrieval-Augmented Generation',
        description: 'Method · full-name mention',
        paperId: 'retrieval',
      },
    ],
  },
  {
    id: 'evidence-relation',
    title: 'Evidence graph → Answer traceability',
    type: 'Relation review',
    corpus: 'Scientific question answering',
    status: 'In review',
    reason:
      'Inspect the scope of the relation. A connected graph alone does not establish a causal effect.',
    canonicalName: 'Evidence graph',
    aliases: 'Source-backed concept graph',
    sources: [
      { name: 'Evidence graph', description: 'Proposed relation · supports', paperId: 'graphs' },
      {
        name: 'Answer traceability',
        description: 'Outcome · source context matters',
        paperId: 'retrieval',
      },
    ],
  },
  {
    id: 'source-alias',
    title: 'Source passages ↔ Supporting passages',
    type: 'Entity duplicate',
    corpus: 'Scientific question answering',
    status: 'Open',
    reason: 'Review the meaning of these terms in context before treating them as interchangeable.',
    canonicalName: 'Source passages',
    aliases: 'Supporting passages',
    sources: [
      {
        name: 'Source passages',
        description: 'Concept · original document text',
        paperId: 'retrieval',
      },
      {
        name: 'Supporting passages',
        description: 'Concept · evidence reference',
        paperId: 'graphs',
      },
    ],
  },
];

export function sourcePaper(id: string) {
  return demoPapers.find((paper) => paper.id === id);
}
