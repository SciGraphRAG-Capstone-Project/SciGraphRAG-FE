import { createContext, useContext, type Dispatch, type SetStateAction } from 'react';

export interface PreviewProfile {
  name: string;
  email: string;
  bio: string;
}

export const PreviewProfileContext = createContext<{
  profile: PreviewProfile;
  setProfile: Dispatch<SetStateAction<PreviewProfile>>;
} | null>(null);

export function usePreviewProfile() {
  const context = useContext(PreviewProfileContext);
  if (!context) throw new Error('Profile previews require PreviewProfileProvider');
  return context;
}
