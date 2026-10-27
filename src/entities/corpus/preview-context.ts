import { createContext, useCallback, useContext, type SetStateAction } from 'react';

export interface PreviewCorpus {
  id: string;
  name: string;
  description: string;
  paperIds: string[];
}

type CorporaByProject = Record<string, PreviewCorpus[]>;
const emptyCorpora: PreviewCorpus[] = [];
export const PreviewCorpusContext = createContext<{
  byProject: CorporaByProject;
  updateCorpora: (projectId: string, changes: SetStateAction<PreviewCorpus[]>) => void;
} | null>(null);

export function usePreviewCorpora(projectId: string) {
  const context = useContext(PreviewCorpusContext);
  if (!context) throw new Error('Corpus previews require PreviewCorpusProvider');
  const { byProject, updateCorpora } = context;
  const setCorpora = useCallback(
    (changes: SetStateAction<PreviewCorpus[]>) => updateCorpora(projectId, changes),
    [projectId, updateCorpora],
  );
  return { corpora: byProject[projectId] ?? emptyCorpora, setCorpora };
}
