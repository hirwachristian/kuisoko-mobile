import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';

type EntryMode = 'welcome' | 'guest' | 'signin' | 'signup' | 'forgot';

interface GuestModeContextValue {
  mode: EntryMode;
  isGuest: boolean;
  enterGuestMode: () => void;
  /** Callable from anywhere in the tree, not just the Welcome screen */
  requestSignIn: () => void;
  requestSignUp: () => void;
  requestForgotPassword: () => void;
  returnToWelcome: () => void;
}

const GuestModeContext = createContext<GuestModeContextValue | undefined>(undefined);

// Tracks the pre-auth entry flow as its own state, separate from AuthContext's user
export const GuestModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Opening the app lands on the Welcome screen's Sign In/Sign Up choice by default
  const [mode, setMode] = useState<EntryMode>('welcome');

  // Signing out should land straight on the storefront
  const { user } = useAuth();
  const wasSignedIn = useRef(!!user);
  useEffect(() => {
    if (wasSignedIn.current && !user) setMode('guest');
    wasSignedIn.current = !!user;
  }, [user]);

  return (
    <GuestModeContext.Provider
      value={{
        mode,
        isGuest: mode === 'guest',
        enterGuestMode: () => setMode('guest'),
        requestSignIn: () => setMode('signin'),
        requestSignUp: () => setMode('signup'),
        requestForgotPassword: () => setMode('forgot'),
        returnToWelcome: () => setMode('welcome'),
      }}
    >
      {children}
    </GuestModeContext.Provider>
  );
};

export function useGuestMode(): GuestModeContextValue {
  const ctx = useContext(GuestModeContext);
  if (!ctx) throw new Error('useGuestMode must be used within a GuestModeProvider');
  return ctx;
}
