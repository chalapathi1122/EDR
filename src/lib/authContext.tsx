import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { DEFAULT_PROGRAM_SETTINGS } from './finance';
import { fetchProgramSettings, fetchSiteContent, fetchUserProfile } from './firestoreService';
import type { ProgramSettings, SiteContent, UserProfile } from './types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  settings: ProgramSettings;
  siteContent: SiteContent;
  authReady: boolean;
  loadingProfile: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshSiteContent: () => Promise<void>;
  setProfileDirect: (p: UserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<ProgramSettings>(DEFAULT_PROGRAM_SETTINGS as ProgramSettings);
  const [siteContent, setSiteContent] = useState<SiteContent>({});
  const [authReady, setAuthReady] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshSettings = useCallback(async (signedIn?: boolean) => {
    const isAuth = typeof signedIn === 'boolean' ? signedIn : Boolean(auth.currentUser);
    const next = await fetchProgramSettings(isAuth);
    setSettings(next);
  }, []);

  const refreshSiteContent = useCallback(async () => {
    const next = await fetchSiteContent();
    setSiteContent(next);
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
    void refreshSettings(false);
    void refreshSiteContent();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setLoadingProfile(true);
        try {
          const [p] = await Promise.all([
            fetchUserProfile(user.uid),
            refreshSettings(true),
          ]);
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
        void refreshSettings(false);
        setLoadingProfile(false);
        setAuthReady(true);
      }
    });
    return unsub;
  }, [refreshSettings, refreshSiteContent]);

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
        siteContent,
        authReady,
        loadingProfile,
        authError,
        signInWithGoogle,
        signOutUser,
        refreshProfile,
        refreshSettings,
        refreshSiteContent,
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
