import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Gift,
  Lock,
  ShieldCheck,
  Sparkles,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { ESTATE_IMAGES } from '../lib/catalog';
import { useAuth } from '../lib/authContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import { createUserOnboardingProfile, lookupCode } from '../lib/firestoreService';
import { normalizeCode } from '../lib/finance';
import { EdrLogo } from './EdrLogo';

interface AuthViewProps {
  initialMode: 'login' | 'signup';
  initialRefCode?: string;
  onClearRefCode?: () => void;
  onBack: () => void;
  onComplete: () => void;
}

type RefCheckState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'valid'; displayName: string; type: 'referral' | 'agent'; code: string }
  | { status: 'invalid'; message: string };

export function AuthView({
  initialMode,
  initialRefCode,
  onClearRefCode,
  onBack,
  onComplete,
}: AuthViewProps) {
  const { firebaseUser, profile, settings, authError, signInWithGoogle, signOutUser, setProfileDirect } = useAuth();
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [refCode, setRefCode] = useState(initialRefCode || '');
  const [refState, setRefState] = useState<RefCheckState>({ status: 'idle' });
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBootstrappedAdmin =
    firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    if (firebaseUser && profile) {
      onComplete();
    }
  }, [firebaseUser, profile, onComplete]);

  useEffect(() => {
    if (firebaseUser?.displayName && !fullName) {
      setFullName(firebaseUser.displayName);
    }
  }, [firebaseUser?.displayName, fullName]);

  useEffect(() => {
    if (initialRefCode && !refCode) {
      setRefCode(initialRefCode);
    }
  }, [initialRefCode, refCode]);

  const verifyRefCode = useCallback(async (raw: string) => {
    const code = normalizeCode(raw);
    if (!code) {
      setRefState({ status: 'idle' });
      return;
    }
    if (code.length < 4) {
      setRefState({ status: 'invalid', message: 'Enter at least 4 characters or leave blank.' });
      return;
    }
    setRefState({ status: 'checking' });
    try {
      const entry = await lookupCode(code);
      if (entry) {
        if (firebaseUser && entry.ownerUid === firebaseUser.uid) {
          setRefState({ status: 'invalid', message: 'You cannot use your own referral code.' });
          return;
        }
        setRefState({
          status: 'valid',
          displayName: entry.displayName,
          type: entry.type,
          code: entry.code,
        });
      } else {
        setRefState({
          status: 'invalid',
          message: 'Code not found. Leave blank to continue without a referral.',
        });
      }
    } catch {
      setRefState({
        status: 'invalid',
        message: 'Could not verify right now. You can still continue.',
      });
    }
  }, [firebaseUser]);

  // Automatically verify pre-filled referral code once signed in
  useEffect(() => {
    if (firebaseUser && refCode.trim().length >= 4 && refState.status === 'idle') {
      void verifyRefCode(refCode);
    }
  }, [firebaseUser, refCode, refState.status, verifyRefCode]);

  if (firebaseUser && profile) {
    return null;
  }

  const handleGoogleContinue = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);

    const nameVal = (fullName || firebaseUser.displayName || '').trim();
    if (nameVal.length < 2) {
      setError('Please enter your legal full name (at least 2 characters).');
      return;
    }
    const cleanPhone = phone.replace(/[^\d+]/g, '');
    if (cleanPhone.length < 8) {
      setError('Please enter a valid mobile number so our desk can coordinate allotment & payouts.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createUserOnboardingProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName: nameVal,
        phone: phone.trim(),
        city: city.trim() || 'Tirupathi',
        referredByCode: refState.status === 'valid' ? refState.code : (refCode.trim() ? normalizeCode(refCode) : undefined),
      });
      onClearRefCode?.();
      setProfileDirect(created);
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to finish account setup.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalPlanMonths = settings.coolingMonths + settings.payoutMonths;

  return (
    <div className="min-h-screen bg-[#F4F6F8] grid lg:grid-cols-12">
      {/* Left Brand Showcase (Stripe / Mercury-inspired minimal split panel) */}
      <div className="hidden lg:flex lg:col-span-5 relative edr-hero-dark text-white flex-col justify-between p-12 overflow-hidden">
        <img
          src={ESTATE_IMAGES.sovereign_ridge}
          alt="EDR Sovereign Ridge clubhouse at twilight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-28 edr-kenburns"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#071321]/94 via-[#0F2438]/84 to-[#092924]/78" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#C9A24B]/18 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#C8DAD6] hover:text-white transition-colors mb-12 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to EDR GROUPS PVT LTD
          </button>

          <div className="mb-6">
            <EdrLogo variant="dark" />
          </div>

          <h2 className="font-display text-3xl font-semibold text-white leading-tight max-w-sm">
            One account for plots, payouts, and referrals.
          </h2>
          <p className="text-sm text-[#C8DAD6] leading-relaxed max-w-sm mt-3">
            Sign in once with Google. Your workspace automatically opens based on your assigned access level—Customer, Partner, or Administrator.
          </p>
        </div>

        <div className="relative z-10 space-y-4 border-t border-white/12 pt-7">
          <div className="flex items-start gap-3">
            <BadgeCheck className="w-4 h-4 text-[#E8C675] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">Verified Customer Onboarding</p>
              <p className="text-xs text-[#C8DAD6]/90 mt-0.5">
                Track clear-title allotments, booking verification status, and existing signed agreements ({totalPlanMonths}-month historical plans preserved).
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Gift className="w-4 h-4 text-[#6EE7B7] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">Permanent Member &amp; Partner Code</p>
              <p className="text-xs text-[#C8DAD6]/90 mt-0.5">
                Every new member receives a unique code. Active partner commissions run exclusively under the 5-Level Unilevel Plan on verified revenue.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">Admin-Managed Partner Access</p>
              <p className="text-xs text-[#C8DAD6]/90 mt-0.5">
                Authorized agents and team roles are verified and assigned directly by the administrator.
              </p>
            </div>
          </div>
          <p className="pt-2 text-[11px] font-medium text-[#E8C675]">
            India HQ · Tirupathi · +91 91602 32405
          </p>
        </div>
      </div>

      {/* Right Single-Flow Auth Card */}
      <div className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-12 lg:p-16">
        <div className="max-w-md w-full mx-auto">
          <div className="lg:hidden flex items-center justify-between gap-4 mb-8">
            <EdrLogo variant="light" compact />
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs text-[#51615D] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          </div>

          <div className="edr-surface rounded-3xl p-7 sm:p-9 shadow-[0_24px_60px_-30px_rgba(11,23,38,0.22)]">
            {!firebaseUser ? (
              <div>
                <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0D6B57] mb-3">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{initialMode === 'signup' ? 'Secure Sign Up' : 'Single Sign-On'}</span>
                </div>
                <h1 className="font-display text-3xl font-semibold text-[#0F1D1B] tracking-tight">
                  {initialMode === 'signup' ? 'Create your EDR account' : 'Sign in to EDR Groups'}
                </h1>
                <p className="text-sm text-[#51615D] leading-relaxed mt-2 mb-7">
                  Use your Google account to continue. Returning members go straight to their assigned portal; new members complete a quick profile.
                </p>

                {initialRefCode && (
                  <div className="mb-6 p-3.5 rounded-2xl bg-[#E9F4F1] border border-[#0D6B57]/25 flex items-start gap-2.5">
                    <Gift className="w-4 h-4 text-[#0D6B57] shrink-0 mt-0.5" />
                    <div className="text-xs text-[#0D6B57]">
                      <p className="font-semibold">Referral invite applied</p>
                      <p className="mt-0.5">
                        Code <span className="font-mono-num font-bold">{initialRefCode}</span> will be linked automatically during setup.
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void handleGoogleContinue()}
                  className="w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-2xl text-sm font-semibold bg-[#0B1726] hover:bg-[#13283F] text-white shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09a6.97 6.97 0 0 1 0-4.17V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
                      />
                    </svg>
                  </span>
                  {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
                </button>

                {authError && (
                  <div className="mt-4 p-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs text-[#B91C1C] font-medium">
                    {authError}
                  </div>
                )}

                <div className="mt-7 pt-5 border-t border-[#E2E8E5] space-y-2.5 text-xs text-[#51615D]">
                  <p className="flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#A67C23] shrink-0" />
                    No role selection needed — access is routed automatically.
                  </p>
                  <p className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0D6B57] shrink-0" />
                    Protected by Google verification &amp; role-based permissions.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleOnboardingSubmit} className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0D6B57] mb-1">
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Step 2 of 2 · Profile Setup</span>
                    </div>
                    <h1 className="font-display text-2xl font-semibold text-[#0F1D1B]">
                      Finish creating your account
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="text-xs font-medium text-[#51615D] hover:text-[#0F1D1B] underline cursor-pointer shrink-0 mt-1"
                  >
                    Switch account
                  </button>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#F4F6F8] border border-[#E2E8E5]">
                  <div className="w-9 h-9 rounded-full bg-[#0B1726] text-[#E8C675] flex items-center justify-center text-xs font-bold shrink-0">
                    {(firebaseUser.displayName || firebaseUser.email || 'E')[0].toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#0F1D1B] truncate">
                      {firebaseUser.displayName || 'Google Account Verified'}
                    </p>
                    <p className="text-[11px] text-[#51615D] truncate">{firebaseUser.email}</p>
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-[#E9F4F1] text-[#0D6B57] shrink-0">
                    Verified
                  </span>
                </div>

                {isBootstrappedAdmin ? (
                  <div className="p-3.5 rounded-2xl bg-[#E9F4F1] border border-[#0D6B57]/25 text-xs text-[#0D6B57] flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <div>
                      <p className="font-semibold">Administrator Account Detected</p>
                      <p className="text-[#51615D] mt-0.5">
                        Your workspace will open with full Admin Console privileges.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#DCE3EA] text-xs text-[#4E5E6E] leading-relaxed">
                    New accounts open as <span className="font-semibold text-[#0F1D1B]">Customer</span> with instant plot access and a personal referral link. Partner/Agent roles are assigned by an administrator after review.
                  </div>
                )}

                <div>
                  <label htmlFor="onb-name" className="block text-xs font-semibold text-[#0F1D1B] mb-1.5">
                    Legal Full Name
                  </label>
                  <input
                    id="onb-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="onb-phone" className="block text-xs font-semibold text-[#0F1D1B] mb-1.5">
                      Mobile Number
                    </label>
                    <input
                      id="onb-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none font-mono-num"
                    />
                  </div>
                  <div>
                    <label htmlFor="onb-city" className="block text-xs font-semibold text-[#0F1D1B] mb-1.5">
                      City
                    </label>
                    <input
                      id="onb-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Tirupathi"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="onb-ref" className="block text-xs font-semibold text-[#0F1D1B] mb-1.5">
                    Referral / Invite Code <span className="font-normal text-[#51615D]">(Optional)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="onb-ref"
                      type="text"
                      value={refCode}
                      onChange={(e) => {
                        setRefCode(e.target.value.toUpperCase());
                        setRefState({ status: 'idle' });
                      }}
                      placeholder="EDR-R-XXXXXX"
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none font-mono-num uppercase"
                    />
                    <button
                      type="button"
                      disabled={refState.status === 'checking' || !refCode.trim()}
                      onClick={() => void verifyRefCode(refCode)}
                      className="px-4 py-2 text-xs font-semibold rounded-xl border border-[#DCE5E1] bg-white hover:border-[#0D6B57] text-[#0F1D1B] cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      {refState.status === 'checking' ? 'Checking...' : 'Apply'}
                    </button>
                  </div>
                  {refState.status === 'valid' && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#0D6B57]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Valid {refState.type} invite from <span className="font-semibold">{refState.displayName}</span>
                    </p>
                  )}
                  {refState.status === 'invalid' && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#B45309]">
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      {refState.message}
                    </p>
                  )}
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-xs text-[#B91C1C] font-medium">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-2xl text-sm font-semibold edr-btn-primary disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Creating Your Account...' : 'Create Account & Enter Portal'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
