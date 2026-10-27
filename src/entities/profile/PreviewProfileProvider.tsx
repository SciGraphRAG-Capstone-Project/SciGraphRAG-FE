import { useMemo, useState, type ReactNode } from 'react';
import { PreviewProfileContext } from './preview-context';

export function PreviewProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState({
    name: 'Mira Chen',
    email: 'mira.chen@gmail.com',
    bio: 'Exploring how scientific ideas connect across papers.',
  });
  const value = useMemo(() => ({ profile, setProfile }), [profile]);
  return <PreviewProfileContext.Provider value={value}>{children}</PreviewProfileContext.Provider>;
}
