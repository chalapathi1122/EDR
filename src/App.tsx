import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AgentDashboard } from './components/AgentDashboard';
import { AuthView } from './components/AuthView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { AuthProvider, useAuth } from './lib/authContext';
import { normalizeCode } from './lib/finance';

type ViewMode = 'landing' | 'auth' | 'dashboard';

function AppShell() {
  const {
    firebaseUser,
    profile,
    settings,
    authReady,
    loadingProfile,
    signOutUser,
    refreshProfile,
    refreshSettings,
  } = useAuth();

  const [view, setView] = useState<ViewMode>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [capturedRefCode, setCapturedRefCode] = useState<string | undefined>(undefined);

  // Capture ?ref=CODE query param for automatic referral onboarding
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawRef = params.get('ref');
    if (rawRef) {
      const normalized = normalizeCode(rawRef);
      if (normalized.length >= 4) {
        setCapturedRefCode(normalized);
      }
    }
  }, []);

  // Automatically direct authenticated user without completed profile to onboarding if they clicked sign in
  useEffect(() => {
    if (authReady && firebaseUser && !profile && view === 'dashboard') {
      setView('auth');
    }
  }, [authReady, firebaseUser, profile, view]);

  if (!authReady || loadingProfile) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-6">
        <div className="text-center">
          <p className="font-display text-2xl font-semibold text-[#0F1B1A] mb-2">EDR GROUPS PVT LTD</p>
          <p className="text-xs text-[#4A5754]">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (view === 'auth') {
    return (
      <AuthView
        initialMode={authMode}
        initialRefCode={capturedRefCode}
        onBack={() => setView('landing')}
        onComplete={() => setView('dashboard')}
      />
    );
  }

  if (view === 'dashboard' && profile) {
    if (profile.role === 'admin') {
      return (
        <AdminDashboard
          profile={profile}
          settings={settings}
          onSettingsRefresh={refreshSettings}
          onSignOut={async () => {
            await signOutUser();
            setView('landing');
          }}
          onBackToHome={() => setView('landing')}
        />
      );
    }
    if (profile.role === 'agent') {
      return (
        <AgentDashboard
          profile={profile}
          settings={settings}
          onProfileRefresh={refreshProfile}
          onSignOut={async () => {
            await signOutUser();
            setView('landing');
          }}
          onBackToHome={() => setView('landing')}
        />
      );
    }
    return (
      <CustomerDashboard
        profile={profile}
        settings={settings}
        onProfileRefresh={refreshProfile}
        onSignOut={async () => {
          await signOutUser();
          setView('landing');
        }}
        onBackToHome={() => setView('landing')}
      />
    );
  }

  return (
    <LandingPage
      settings={settings}
      profile={profile}
      onOpenAuth={(mode = 'login') => {
        setAuthMode(mode);
        setView('auth');
      }}
      onOpenDashboard={() => setView('dashboard')}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
