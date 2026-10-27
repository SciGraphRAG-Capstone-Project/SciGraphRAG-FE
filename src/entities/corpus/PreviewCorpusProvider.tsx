import { useCallback, useMemo, useState, type ReactNode, type SetStateAction } from 'react';
import { PreviewCorpusContext, type PreviewCorpus } from './preview-context';

export function PreviewCorpusProvider({ children }: { children: ReactNode }) {
  const [byProject, setByProject] = useState<Record<string, PreviewCorpus[]>>({
    literature: [
      {
        id: 'qa',
        name: 'Scientific question answering',
        description: 'Evidence graphs, terminology, and source-grounded answers.',
        paperIds: ['retrieval', 'graphs', 'aliases'],
      },
      {
        id: 'evaluation',
        name: 'Evaluation methods',
        description: 'Papers being reviewed for relevance and readability.',
        paperIds: ['evaluation', 'survey'],
      },
    ],
  });
  const updateCorpora = useCallback(
    (projectId: string, changes: SetStateAction<PreviewCorpus[]>) => {
      setByProject((current) => ({
        ...current,
        [projectId]: typeof changes === 'function' ? changes(current[projectId] ?? []) : changes,
      }));
    },
    [],
  );
  const value = useMemo(() => ({ byProject, updateCorpora }), [byProject, updateCorpora]);
  return <PreviewCorpusContext.Provider value={value}>{children}</PreviewCorpusContext.Provider>;
}
