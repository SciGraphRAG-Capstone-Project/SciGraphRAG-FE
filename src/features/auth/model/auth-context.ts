import { createContext, useContext } from 'react';
import type { User } from '@/shared/api/types';
export const AuthContext = createContext<{
  user?: User;
  loading: boolean;
  error?: unknown;
  refresh: () => void;
  signedIn: (user: User) => void;
}>({ loading: true, refresh: () => {}, signedIn: () => {} });
export const useAuth = () => useContext(AuthContext);
