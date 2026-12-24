import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AgentDashboard } from './components/AgentDashboard';
import { AuthView } from './components/AuthView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { EdrChatWidget } from './components/EdrChatWidget';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { AuthProvider, useAuth } from './lib/authContext';
import { normalizeCode } from './lib/finance';

type ViewMode = 'landing' | 'auth' | 'dashboard';
const REF_STORAGE_KEY = 'edr_pending_ref_code';

function AppShell() {
  const {
    firebaseUser,
    profile,
    settings,
    siteContent,
    authReady,
    loadingProfile,
    signOutUser,
    refreshProfile,
    refreshSettings,
    refreshSiteContent,
  } = useAuth();

  const [view, setView] = useState<ViewMode>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [capturedRefCode, setCapturedRefCode] = useState<string | undefined>(() => {
    try {
      const saved = window.sessionStorage.getItem(REF_STORAGE_KEY);
      return saved && saved.length >= 4 ? saved : undefined;
    } catch {
      return undefined;
    }
  });
  const [prefillAmount, setPrefillAmount] = useState<number | undefined>(undefined);

  // Capture ?ref=CODE query param and persist safely in sessionStorage
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawRef = params.get('ref');
    if (rawRef) {
      const normalized = normalizeCode(rawRef);
      if (normalized.length >= 4) {
        setCapturedRefCode(normalized);
        try {
          window.sessionStorage.setItem(REF_STORAGE_KEY, normalized);
        } catch {
          // ignore storage restrictions
        }
      }
    }
  }, []);

  const clearCapturedRefCode = () => {
    setCapturedRefCode(undefined);
    try {
      window.sessionStorage.removeItem(REF_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  // Automatically direct authenticated user without completed profile to onboarding if they clicked sign in
  useEffect(() => {
    if (authReady && firebaseUser && !profile && view === 'dashboard') {
      setView('auth');
    }
  }, [authReady, firebaseUser, profile, view]);

  if (!authReady || loadingProfile) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="text-center">
          <p className="font-display text-2xl font-semibold text-[#0F2438] mb-2">EDR GROUPS PVT LTD</p>
          <p className="text-xs text-[#4E5E6E]">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (profile?.status === 'suspended' && (view === 'dashboard' || view === 'auth')) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#FECACA] rounded-2xl p-8 text-center shadow-sm space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B91C1C]">Account Restricted</p>
          <h1 className="font-display text-2xl font-bold text-[#0F2438]">Access temporarily suspended</h1>
          <p className="text-sm text-[#4E5E6E] leading-relaxed">
            Your EDR GROUPS PVT LTD account has been suspended by an administrator. Please contact support at{' '}
            <a href="tel:+919160232405" className="font-semibold text-[#0D6B57] hover:underline">+91 91602 32405</a>{' '}
            for assistance.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setView('landing')}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#D4DEE6] text-[#0F2438] hover:bg-[#F4F6F8] cursor-pointer"
            >
              Back to Home
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOutUser();
                setView('landing');
              }}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#B91C1C] hover:bg-[#991B1B] text-white cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'auth') {
    return (
      <>
        <AuthView
          initialMode={authMode}
          initialRefCode={capturedRefCode}
          onClearRefCode={clearCapturedRefCode}
          onBack={() => setView('landing')}
          onComplete={() => setView('dashboard')}
        />
        <EdrChatWidget />
      </>
    );
  }

  if (view === 'dashboard' && profile) {
    let dashboardNode;
    if (profile.role === 'admin') {
      dashboardNode = (
        <AdminDashboard
          profile={profile}
          settings={settings}
          siteContent={siteContent}
          onSettingsRefresh={refreshSettings}
          onSiteContentRefresh={refreshSiteContent}
          onSignOut={async () => {
            await signOutUser();
            setPrefillAmount(undefined);
            setView('landing');
          }}
          onBackToHome={() => setView('landing')}
        />
      );
    } else if (profile.role === 'agent') {
      dashboardNode = (
        <AgentDashboard
          profile={profile}
          settings={settings}
          onProfileRefresh={refreshProfile}
          onSignOut={async () => {
            await signOutUser();
            setPrefillAmount(undefined);
            setView('landing');
          }}
          onBackToHome={() => setView('landing')}
        />
      );
    } else {
      dashboardNode = (
        <CustomerDashboard
          profile={profile}
          settings={settings}
          initialBookingAmount={prefillAmount}
          onClearInitialBookingAmount={() => setPrefillAmount(undefined)}
          onProfileRefresh={refreshProfile}
          onSignOut={async () => {
            await signOutUser();
            setPrefillAmount(undefined);
            setView('landing');
          }}
          onBackToHome={() => setView('landing')}
        />
      );
    }
    return (
      <>
        {dashboardNode}
        <EdrChatWidget />
      </>
    );
  }

  return (
    <>
      <LandingPage
        settings={settings}
        siteContent={siteContent}
        profile={profile}
        onOpenAuth={(mode = 'login', amount) => {
          if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
            setPrefillAmount(amount);
          }
          setAuthMode(mode);
          setView('auth');
        }}
        onOpenDashboard={(amount) => {
          if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
            setPrefillAmount(amount);
          }
          setView('dashboard');
        }}
      />
      <EdrChatWidget />
    </>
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
