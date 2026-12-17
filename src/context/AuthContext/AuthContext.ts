import { createContext } from 'react';
import type { FirebaseAuthTypes } from '@react-native-firebase/auth';

type User = FirebaseAuthTypes.User;

export type AuthContextType = {
  user: User | null;
  setUser: (user: User | null) => void;
  isLoadingUser: boolean;
  /** Single-word name shown on transactions, stored on users/{uid}.username (separate from Auth displayName). */
  username: string | null;
  setUsername: (username: string | null) => void;
};

export const AuthContext = createContext<AuthContextType>({
  user: null,
  setUser: () => {},
  isLoadingUser: true,
  username: null,
  setUsername: () => {},
});
