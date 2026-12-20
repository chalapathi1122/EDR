import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { DEFAULT_PROGRAM_SETTINGS } from './finance';
import { fetchProgramSettings, fetchUserProfile } from './firestoreService';
import type { ProgramSettings, UserProfile } from './types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  settings: ProgramSettings;
  authReady: boolean;
  loadingProfile: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  setProfileDirect: (p: UserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<ProgramSettings>(DEFAULT_PROGRAM_SETTINGS as ProgramSettings);
  const [authReady, setAuthReady] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshSettings = useCallback(async () => {
    const next = await fetchProgramSettings();
    setSettings(next);
  }, []);

  const refreshProfile = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setProfile(null);
      return;
    }
    setLoadingProfile(true);
    try {
      const p = await fetchUserProfile(uid);
      setProfile(p);
    } catch (err) {
      console.error('Profile load error:', err);
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setLoadingProfile(true);
        try {
          const p = await fetchUserProfile(user.uid);
          setProfile(p);
        } catch (err) {
          console.error('Failed to load profile on auth change:', err);
          setProfile(null);
        } finally {
          setLoadingProfile(false);
          setAuthReady(true);
        }
      } else {
        setProfile(null);
        setLoadingProfile(false);
        setAuthReady(true);
      }
    });
    return unsub;
  }, [refreshSettings]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        settings,
        authReady,
        loadingProfile,
        authError,
        signInWithGoogle,
        signOutUser,
        refreshProfile,
        refreshSettings,
        setProfileDirect: setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
