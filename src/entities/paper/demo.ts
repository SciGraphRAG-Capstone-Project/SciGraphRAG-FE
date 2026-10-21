export interface DemoPaper {
  id: string;
  title: string;
  authors: string;
  year: number;
  status: 'Ready' | 'Processing' | 'Needs attention';
  topic: string;
  page: number;
  passage: string;
  abstract: string;
}

// Fictional source material for interface review, not published scientific findings.
export const demoPapers: DemoPaper[] = [
  {
    id: 'retrieval',
    title: 'Grounded Retrieval for Scientific Question Answering',
    authors: 'M. Chen, A. Patel, L. Nguyen',
    year: 2025,
    status: 'Ready',
    topic: 'Scientific question answering',
    page: 6,
    passage:
      'Retrieval-Augmented Generation (RAG) retrieved source passages before composing an answer, making individual claims easier to trace. The source context remained necessary for judging whether each passage supported the claim.',
    abstract:
      'This fictional study examines passage retrieval as a way to make scientific question answering easier to inspect. It separates finding relevant text from evaluating the support that text provides.',
  },
  {
    id: 'graphs',
    title: 'Connecting Scientific Concepts through Evidence Graphs',
    authors: 'S. Park, E. Williams',
    year: 2025,
    status: 'Ready',
    topic: 'Scientific question answering',
    page: 8,
    passage:
      'An evidence graph preserved the links between concepts and the passages supporting each relation. A connected path made cross-paper reasoning inspectable, but connectivity alone did not establish causation.',
    abstract:
      'This fictional paper explores how source-backed concept connections can support reading across a collection. Every relation retains a passage reference so readers can inspect each step.',
  },
  {
    id: 'aliases',
    title: 'Entity Resolution in Cross-Paper Literature Analysis',
    authors: 'L. Nguyen, R. Smith',
    year: 2024,
    status: 'Ready',
    topic: 'Scientific question answering',
    page: 4,
    passage:
      'RAG and Retrieval-Augmented Generation were treated as aliases only when their source contexts described the same method. Retaining the original names preserved the evidence behind each resolution.',
    abstract:
      'This fictional paper illustrates the role of contextual alias resolution in connecting terminology across papers while preserving the original mentions and evidence.',
  },
  {
    id: 'evaluation',
    title: 'Evaluating Multi-hop Evidence in Research Collections',
    authors: 'A. Patel, J. Kim',
    year: 2026,
    status: 'Processing',
    topic: 'Evaluation methods',
    page: 0,
    passage: '',
    abstract:
      'A fictional intake record demonstrating a paper whose readable evidence is still being prepared.',
  },
  {
    id: 'survey',
    title: 'A Survey of Scientific Document Understanding',
    authors: 'E. Williams, M. Chen',
    year: 2024,
    status: 'Needs attention',
    topic: 'Evaluation methods',
    page: 0,
    passage: '',
    abstract:
      'A fictional intake record demonstrating a document that needs a readable replacement PDF.',
  },
];
