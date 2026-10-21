export type PreviewState = 'populated' | 'empty' | 'loading' | 'error' | 'insufficient';
export interface ResearchExample {
  id: 'synthesis' | 'multihop' | 'concept';
  kind: string;
  question: string;
  title: string;
  summary: string;
  sections: { heading: string; text: string; paper: string }[];
  path: { concept: string; detail: string; paper: string }[];
  date: string;
}

// Prepared examples are fictional; they never represent a live research response.
export const researchExamples: ResearchExample[] = [
  {
    id: 'synthesis',
    kind: 'Compare findings',
    date: 'Today',
    question: 'How do retrieval and evidence graphs make scientific answers easier to verify?',
    title: 'Verification needs both the original passage and the connection between findings.',
    summary:
      'These demo papers describe complementary approaches: retrieval makes a claim traceable, while an evidence graph makes a cross-paper explanation inspectable.',
    sections: [
      {
        heading: 'Start with the source context',
        text: 'Passage retrieval brings relevant text into view before an answer is composed. In the first fictional study, this makes individual claims easier to trace. Relevance still needs to be distinguished from support: a passage can discuss a topic without establishing the particular claim being made.',
        paper: 'retrieval',
      },
      {
        heading: 'Follow the connections across papers',
        text: 'The second fictional study retains a supporting passage for every relation in an evidence graph. This lets a reader inspect how one finding connects to another, instead of treating a list of references as a complete explanation.',
        paper: 'graphs',
      },
      {
        heading: 'Read the path as an explanation to check',
        text: 'Together, these approaches suggest two useful reading steps: inspect the passage behind each claim, then inspect the relations joining the claims. A connected path can organize an argument, but it does not by itself establish causation or the strength of the evidence.',
        paper: 'graphs',
      },
    ],
    path: [
      {
        concept: 'Passage retrieval',
        detail: 'Finds relevant original context',
        paper: 'retrieval',
      },
      {
        concept: 'Source traceability',
        detail: 'Keeps the context behind a claim inspectable',
        paper: 'retrieval',
      },
      {
        concept: 'Evidence graph',
        detail: 'Preserves passages behind connected findings',
        paper: 'graphs',
      },
    ],
  },
  {
    id: 'multihop',
    kind: 'Follow a multi-hop question',
    date: 'Yesterday',
    question: 'How could resolving aliases improve an explanation across several papers?',
    title: 'Consistent concept names help connect evidence without discarding its origin.',
    summary:
      'Follow the illustrative path from an alias decision to an evidence graph and then to cross-paper reasoning. Each step needs its own source check.',
    sections: [
      {
        heading: 'Resolve the name in context',
        text: 'The alias study treats “RAG” and “Retrieval-Augmented Generation” as the same method only when their source contexts agree. Original names remain available so a reader can review the decision rather than accepting a normalized label without evidence.',
        paper: 'aliases',
      },
      {
        heading: 'Connect mentions to a shared concept',
        text: 'An evidence graph can organize relations around the reviewed concept, making passages that use different names easier to explore together. Its source references remain essential: a shared name alone does not validate a relation.',
        paper: 'graphs',
      },
      {
        heading: 'Inspect every hop',
        text: 'The resulting explanation connects alias resolution, concept connections, and cross-paper reasoning. This is an illustrative synthesis of two demo papers, rather than a direct experimental result about the effect of alias resolution.',
        paper: 'graphs',
      },
    ],
    path: [
      {
        concept: 'Alias resolution',
        detail: 'RAG ↔ Retrieval-Augmented Generation',
        paper: 'aliases',
      },
      { concept: 'Evidence graph', detail: 'Connects reviewed concept mentions', paper: 'graphs' },
      {
        concept: 'Cross-paper reasoning',
        detail: 'An inspectable path through source-backed relations',
        paper: 'graphs',
      },
    ],
  },
  {
    id: 'concept',
    kind: 'Connect two concepts',
    date: 'Oct 18, 2026',
    question: 'What connects RAG with source provenance?',
    title: 'Retrieval supplies the context. Provenance lets a reader return to it.',
    summary:
      'RAG is a reviewed alias for Retrieval-Augmented Generation in this collection. Source provenance records the origin of the passages and relations used in an explanation.',
    sections: [
      {
        heading: 'Identify the method',
        text: '“RAG” and “Retrieval-Augmented Generation” refer to one concept in the reviewed contexts of the fictional alias study. This connection depends on source context, not only on a matching abbreviation.',
        paper: 'aliases',
      },
      {
        heading: 'Keep the source attached',
        text: 'Retrieval brings a passage into an answer’s context. Keeping its paper and page reference makes the statement inspectable later, which is useful when the reader needs to decide whether the passage supports the claim.',
        paper: 'retrieval',
      },
      {
        heading: 'Preserve context across connections',
        text: 'Provenance also applies to the relations connecting concepts. The evidence graph study retains those supporting passages so that a reader can follow both the original source and the broader explanation.',
        paper: 'graphs',
      },
    ],
    path: [
      {
        concept: 'RAG',
        detail: 'Reviewed name of the retrieval-augmented method',
        paper: 'aliases',
      },
      {
        concept: 'Retrieved context',
        detail: 'Passages made available for inspection',
        paper: 'retrieval',
      },
      {
        concept: 'Source provenance',
        detail: 'Original paper, page, and relation context',
        paper: 'graphs',
      },
    ],
  },
];

export const citationNumbers: Record<string, number> = { retrieval: 1, graphs: 2, aliases: 3 };
