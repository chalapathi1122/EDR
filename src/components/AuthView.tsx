import React, { useEffect, useState } from 'react';
import { ArrowLeft, Briefcase, Building2, Check, ShieldCheck, User } from 'lucide-react';
import { ESTATE_IMAGES } from '../lib/catalog';
import { useAuth } from '../lib/authContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import { createUserOnboardingProfile, lookupCode } from '../lib/firestoreService';
import { normalizeCode } from '../lib/finance';
import { EdrLogo } from './EdrLogo';

interface AuthViewProps {
  initialMode: 'login' | 'signup';
  initialRefCode?: string;
  onBack: () => void;
  onComplete: () => void;
}

export function AuthView({
  initialMode,
  initialRefCode,
  onBack,
  onComplete,
}: AuthViewProps) {
  const { firebaseUser, profile, authError, signInWithGoogle, signOutUser, setProfileDirect } = useAuth();
  const [selectedRole, setSelectedRole] = useState<'customer' | 'agent'>('customer');
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [refCode, setRefCode] = useState(initialRefCode || '');
  const [refCheckStatus, setRefCheckStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBootstrappedAdmin =
    firebaseUser?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    if (firebaseUser && profile) {
      onComplete();
    }
  }, [firebaseUser, profile, onComplete]);

  if (firebaseUser && profile) {
    return null;
  }

  const handleCheckRefCode = async () => {
    const code = normalizeCode(refCode);
    if (!code) return;
    setRefCheckStatus('Checking code...');
    try {
      const entry = await lookupCode(code);
      if (entry) {
        setRefCheckStatus(`Valid ${entry.type} code · Referred by ${entry.displayName}`);
      } else {
        setRefCheckStatus('Code not found. You can leave this blank to continue.');
      }
    } catch {
      setRefCheckStatus('Unable to validate code right now.');
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);

    const nameVal = (fullName || firebaseUser.displayName || '').trim();
    if (nameVal.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (phone.trim().length < 8) {
      setError('Please enter a valid phone number.');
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
        chosenRole: selectedRole,
        referredByCode: refCode.trim() ? normalizeCode(refCode) : undefined,
      });
      setProfileDirect(created);
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to finish account setup.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] grid lg:grid-cols-12">
      {/* Left Architectural Panel */}
      <div className="hidden lg:flex lg:col-span-5 relative edr-hero-dark text-white flex-col justify-between p-12 overflow-hidden">
        <img
          src={ESTATE_IMAGES.sovereign_ridge}
          alt="EDR Sovereign Ridge clubhouse at twilight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30 edr-kenburns"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#071321]/92 via-[#0F2438]/82 to-[#092924]/75" />
        <div className="absolute -bottom-20 -right-20 w-72 h-72 rounded-full bg-[#C9A24B]/18 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs text-[#C8DAD6] hover:text-white transition-colors mb-12 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to EDR GROUPS PVT LTD
          </button>
          <div className="mb-4">
            <EdrLogo variant="dark" />
          </div>
          <p className="text-sm text-[#C8DAD6] leading-relaxed max-w-sm">
            Unified portal for plot buyers, authorized agents, and administrators managing 24-month 100%
            return schedules, commissions, and two-tier referral rewards.
          </p>
        </div>

        <div className="relative z-10 space-y-3 border-t border-white/12 pt-7 text-xs text-[#C8DAD6]">
          <div className="flex items-start gap-3 rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
            <User className="w-4 h-4 text-[#E8C675] shrink-0 mt-0.5" />
            <div>
              <p className="text-white font-semibold">Customer Account</p>
              <p className="mt-0.5">Buy plots, view 25-month schedules, and earn 2% referral rewards open to everyone.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
            <Briefcase className="w-4 h-4 text-[#E8C675] shrink-0 mt-0.5" />
            <div>
              <p className="text-white font-semibold">Partner Portal</p>
              <p className="mt-0.5">Manage client bookings, leads, and private partner statements.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
            <ShieldCheck className="w-4 h-4 text-[#E8C675] shrink-0 mt-0.5" />
            <div>
              <p className="text-white font-semibold">Admin Console</p>
              <p className="mt-0.5">Approve purchases, mark monthly payouts, and manage inventory.</p>
            </div>
          </div>
          <p className="pt-3 text-[11px] font-semibold text-[#E8C675]">
            Global Desk · India HQ: Tirupathi · +91 91602 32405
          </p>
        </div>
      </div>

      {/* Right Auth Card */}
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

          <div className="edr-surface rounded-2xl p-7 sm:p-8">
            {!firebaseUser ? (
              <div>
                <div className="inline-flex items-center gap-2 text-xs text-[#0D6B57] font-semibold mb-3">
                  <Building2 className="w-4 h-4" />
                  <span>{initialMode === 'signup' ? 'Create Your Account' : 'Sign In to Portal'}</span>
                </div>
                <h1 className="font-display text-3xl font-semibold text-[#0F1D1B] mb-2.5">
                  {initialMode === 'signup' ? 'Join EDR GROUPS PVT LTD' : 'Welcome back'}
                </h1>
                <p className="text-sm text-[#51615D] leading-relaxed mb-7">
                  Sign in securely with Google. New accounts pick Customer or Agent role on the next step.
                </p>

                <div className="grid grid-cols-3 gap-2.5 mb-7">
                  <button
                    type="button"
                    onClick={() => setSelectedRole('customer')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedRole === 'customer'
                        ? 'border-[#0D6B57] bg-[#E9F4F1]/70'
                        : 'border-[#E2E8E5] bg-white hover:border-[#C7D4CF]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#0F1D1B]">Customer</p>
                    <p className="text-[11px] text-[#51615D] mt-0.5">Buy &amp; Earn</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRole('agent')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedRole === 'agent'
                        ? 'border-[#0D6B57] bg-[#E9F4F1]/70'
                        : 'border-[#E2E8E5] bg-white hover:border-[#C7D4CF]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#0F1D1B]">Partner</p>
                    <p className="text-[11px] text-[#51615D] mt-0.5">Authorized</p>
                  </button>
                  <div className="p-3 rounded-xl border border-[#E2E8E5] bg-[#F4F6F5] text-left">
                    <p className="text-xs font-semibold text-[#0F1D1B]">Admin</p>
                    <p className="text-[11px] text-[#51615D] mt-0.5">Verified</p>
                  </div>
                </div>

                {initialRefCode && (
                  <div className="mb-6 p-3.5 rounded-xl bg-[#E9F4F1] border border-[#0D6B57]/25 text-xs text-[#0D6B57]">
                    Referral code <span className="font-mono-num font-semibold">{initialRefCode}</span> detected
                    and will be applied during onboarding.
                  </div>
                )}

                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl text-sm font-semibold edr-btn-primary cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                    />
                  </svg>
                  Continue with Google
                </button>

                {authError && (
                  <p className="mt-4 text-xs text-[#B91C1C] font-medium">{authError}</p>
                )}

                <p className="mt-6 text-xs text-[#51615D] leading-relaxed">
                  All plot bookings, monthly payout schedules, and referral rewards are subject to EDR GROUPS PVT LTD
                  verification and allotment terms.
                </p>
              </div>
            ) : (
              <form onSubmit={handleOnboardingSubmit} className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#0D6B57] mb-1">Complete Registration</p>
                    <h1 className="font-display text-2xl font-semibold text-[#0F1D1B]">
                      Configure your account
                    </h1>
                  </div>
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="text-xs text-[#51615D] hover:text-[#0F1D1B] underline cursor-pointer shrink-0"
                  >
                    Switch
                  </button>
                </div>

                <p className="text-xs text-[#51615D] pb-4 border-b border-[#E2E8E5]">
                  Signed in as <span className="font-medium text-[#0F1D1B]">{firebaseUser.email}</span>
                </p>

                {isBootstrappedAdmin ? (
                  <div className="p-4 rounded-xl bg-[#E9F4F1] border border-[#0D6B57]/25 text-xs text-[#0D6B57] flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <div>
                      <p className="font-semibold">Company Administrator Verified</p>
                      <p className="text-[#51615D]">
                        Your account will open with full Admin privileges.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-2">
                      Select Account Role
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedRole('customer')}
                        className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          selectedRole === 'customer'
                            ? 'border-[#0D6B57] bg-[#E9F4F1]/65'
                            : 'border-[#E2E8E5] bg-[#F8FAF9]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-semibold text-[#0F1D1B]">Customer</span>
                          {selectedRole === 'customer' && <Check className="w-4 h-4 text-[#0D6B57]" />}
                        </div>
                        <p className="text-xs text-[#51615D]">Buy plots &amp; monthly returns</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedRole('agent')}
                        className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          selectedRole === 'agent'
                            ? 'border-[#0D6B57] bg-[#E9F4F1]/65'
                            : 'border-[#E2E8E5] bg-[#F8FAF9]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-semibold text-[#0F1D1B]">Agent</span>
                          {selectedRole === 'agent' && <Check className="w-4 h-4 text-[#0D6B57]" />}
                        </div>
                        <p className="text-xs text-[#51615D]">Client bookings &amp; portal</p>
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName || firebaseUser.displayName || ''}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter legal full name"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 91602 32405"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">City</label>
                    <input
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
                  <label className="block text-xs font-medium text-[#0F1D1B] mb-1.5">
                    Referral Code (Optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={refCode}
                      onChange={(e) => {
                        setRefCode(e.target.value.toUpperCase());
                        setRefCheckStatus(null);
                      }}
                      placeholder="EDR-R-XXXXXX"
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-xl bg-white border border-[#DCE5E1] focus:border-[#0D6B57] focus:outline-none font-mono-num uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleCheckRefCode}
                      className="px-4 py-2 text-xs font-medium rounded-xl border border-[#DCE5E1] bg-white hover:border-[#0D6B57] text-[#0F1D1B] cursor-pointer whitespace-nowrap"
                    >
                      Verify
                    </button>
                  </div>
                  {refCheckStatus && (
                    <p className="mt-1.5 text-xs text-[#0D6B57]">{refCheckStatus}</p>
                  )}
                </div>

                {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl text-sm font-semibold edr-btn-primary disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Creating Account...' : 'Complete Setup & Enter Portal'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
