import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  MailCheck,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useFirebase, type AuthActionResult } from '../../components/auth/FirebaseProvider.tsx';
import { MobixWordmark } from '../../components/brand/MobixWordmark.tsx';
import { Button, Card, Input, Notice, ThemeToggle } from '../../components/ui/index.ts';
import type { RouteId } from '../../config/navigation.ts';
import { getEffectiveRole, type EffectiveRole } from '../../config/routeAccess.ts';
import { useTheme } from '../../hooks/useTheme.tsx';
import { getPasswordStrength, isValidEmailFormat } from '../../lib/authErrors.ts';
import { submitSellerApplication } from '../../services/marketplaceService.ts';
import type { SellerAccountKind, SellerProfileRecord } from '../../types/domain.ts';
import { UserRole } from '../../types/roles.ts';

export type AuthRoleTab = 'buyer' | 'seller' | 'admin';

type AuthCardMode =
  | 'signin'
  | 'signup'
  | 'reset'
  | 'verify-email'
  | 'seller-apply'
  | 'seller-pending'
  | 'admin-denied';

const AUTH_INTENT_KEY = 'mobix_auth_intent';

interface AuthPageProps {
  initialTab?: AuthRoleTab;
  returnRoute?: RouteId | null;
  onBackToMarketplace: () => void;
  onOpenAccountProfile: () => void;
  onAuthenticated: (role: EffectiveRole, preferredRoute?: RouteId | null) => void;
  onNotify?: (message: string) => void;
}

const ROLE_COPY: Readonly<
  Record<
    AuthRoleTab,
    {
      label: string;
      eyebrow: string;
      headline: string;
      lead: string;
      highlights: ReadonlyArray<{ title: string; detail: string; Icon: typeof ShoppingBag }>;
    }
  >
> = {
  buyer: {
    label: 'Buyer',
    eyebrow: 'BUYER ACCESS',
    headline: 'Verified phones. Calm checkout.',
    lead: 'Sign in to sync saved devices, delivery addresses, orders, and exchange requests across every session.',
    highlights: [
      {
        title: 'Protected order history',
        detail: 'Track reservations, invoices, and delivery status from one profile.',
        Icon: ShoppingBag,
      },
      {
        title: 'Saved addresses & wishlist',
        detail: 'Keep favorite listings and checkout details ready when you return.',
        Icon: CheckCircle2,
      },
      {
        title: 'Verified email trust',
        detail: 'Every buyer account is verified before storing personal records.',
        Icon: ShieldCheck,
      },
    ],
  },
  seller: {
    label: 'Seller',
    eyebrow: 'SELLER ONBOARDING',
    headline: 'List directly. Reach real buyers.',
    lead: 'Sign in to manage inventory and enquiries, or create an account and submit your Seller application for Admin review.',
    highlights: [
      {
        title: 'Individual or Business accounts',
        detail: 'Sell a personal smartphone or manage a full retail storefront.',
        Icon: Store,
      },
      {
        title: 'Admin-reviewed approval',
        detail: 'Applications start pending so every live seller stays verified.',
        Icon: ShieldCheck,
      },
      {
        title: 'Dedicated Seller workspace',
        detail: 'Focused tools for listings, pricing, stock, and buyer messages.',
        Icon: Building2,
      },
    ],
  },
  admin: {
    label: 'Admin',
    eyebrow: 'OPERATIONS ACCESS',
    headline: 'Restricted operations access.',
    lead: 'Authorized administrators only. Self-registration is disabled and non-admin accounts are automatically signed out.',
    highlights: [
      {
        title: 'Seller & listing approvals',
        detail: 'Review pending seller applications and moderate catalog quality.',
        Icon: ShieldCheck,
      },
      {
        title: 'Separated catalog controls',
        detail: 'Manage real seller inventory and demo catalog settings cleanly.',
        Icon: Building2,
      },
      {
        title: 'Verified allowlist gate',
        detail: 'Access requires a verified email matching the admin registry.',
        Icon: ShieldAlert,
      },
    ],
  },
};

function GoogleMark() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function readStoredIntent(): AuthRoleTab | null {
  try {
    const val = window.sessionStorage.getItem(AUTH_INTENT_KEY);
    if (val === 'buyer' || val === 'seller' || val === 'admin') return val;
    return null;
  } catch {
    return null;
  }
}

function writeStoredIntent(tab: AuthRoleTab | null) {
  try {
    if (!tab) {
      window.sessionStorage.removeItem(AUTH_INTENT_KEY);
    } else {
      window.sessionStorage.setItem(AUTH_INTENT_KEY, tab);
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string;
  helperText?: string;
  onCapsLockChange?: (capsOn: boolean) => void;
  disabled?: boolean;
}

function PasswordField({
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
  helperText,
  onCapsLockChange,
  disabled,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const inputId = useId();
  const errorId = error ? `${inputId}-error` : undefined;
  const helperId = helperText ? `${inputId}-helper` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(' ') || undefined;

  const handleKeyEvent = (event: KeyboardEvent<HTMLInputElement>) => {
    if (onCapsLockChange) {
      onCapsLockChange(event.getModifierState('CapsLock'));
    }
  };

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <label htmlFor={inputId} className="text-sm font-medium text-[#0C1E28] dark:text-[#D7E6EE]">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyUp={handleKeyEvent}
          onKeyDown={handleKeyEvent}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`min-h-12 w-full rounded-xl bg-white/70 dark:bg-[#08151E]/56 backdrop-blur-md pl-4 pr-12 py-2.5 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#5B7888] dark:placeholder:text-[#7F9CAC] border transition-colors duration-150 ${
            error
              ? 'border-[#DC2626] dark:border-[#EF4444]'
              : 'border-[#0C1E28]/14 dark:border-white/16 hover:border-[#0C1E28]/28 dark:hover:border-white/30 focus:border-[#C97D00] dark:focus:border-[#F5B700]'
          } disabled:opacity-55 disabled:cursor-not-allowed`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          disabled={disabled}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white hover:bg-[#0C1E28]/6 dark:hover:bg-white/10 cursor-pointer disabled:opacity-45"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      {helperText && !error && (
        <p id={helperId} className="text-xs text-[#456272] dark:text-[#A9C0CD]">
          {helperText}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#F87171]">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Full-screen standalone Sign-In and Sign-Up page for Buyer, Seller, and Admin roles.
 * Supports Google Sign-In plus real Firebase Email/Password authentication,
 * mandatory email verification holding state, inline password reset, post-auth
 * Seller application submission, and a strict sign-in-only Admin access gate.
 */
export function AuthPage({
  initialTab = 'buyer',
  returnRoute = null,
  onBackToMarketplace,
  onOpenAccountProfile,
  onAuthenticated,
  onNotify,
}: AuthPageProps) {
  const { isDark } = useTheme();
  const {
    user,
    authReady,
    emailVerified,
    isAdmin,
    userRole,
    sellerProfile,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    reloadCurrentUser,
    signOutUser,
    refreshProfile,
  } = useFirebase();

  const [activeTab, setActiveTab] = useState<AuthRoleTab>(() => readStoredIntent() ?? initialTab);
  const [mode, setMode] = useState<AuthCardMode>('signin');

  // Form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Seller application fields
  const [sellerKind, setSellerKind] = useState<SellerAccountKind>('individual_seller');
  const [sellerFullName, setSellerFullName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [cityLocation, setCityLocation] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [shopDetails, setShopDetails] = useState('');
  const [verificationDocRef, setVerificationDocRef] = useState('');

  // Feedback / UI state
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [deniedEmail, setDeniedEmail] = useState<string | null>(null);
  const [pendingRecord, setPendingRecord] = useState<SellerProfileRecord | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resetCooldown, setResetCooldown] = useState(0);

  const roleCopy = ROLE_COPY[activeTab];
  const strength = getPasswordStrength(password);
  const isWideCard = mode === 'seller-apply';

  // Keep seller form hydrated with latest user/profile metadata when entering seller-apply.
  const hydrateSellerForm = useCallback(
    (nextUser: { displayName: string | null } | null, existing: SellerProfileRecord | null) => {
      if (existing) {
        setSellerKind(existing.sellerType);
        setSellerFullName(existing.fullName);
        setContactNumber(existing.contactNumber);
        setCityLocation(existing.cityLocation);
        setBusinessName(existing.businessName ?? '');
        setBusinessAddress(existing.businessAddress ?? '');
        setShopDetails(existing.shopDetails ?? '');
        setVerificationDocRef(existing.verificationDocRef ?? '');
      } else if (nextUser) {
        setSellerFullName((prev) => prev || nextUser.displayName || '');
      }
    },
    []
  );

  // If a signed-in unverified user lands on this page (e.g. page reload), surface Verify Email.
  useEffect(() => {
    if (!authReady) return;
    if (user && !emailVerified && mode !== 'verify-email' && mode !== 'admin-denied') {
      setMode('verify-email');
      return;
    }
    if (
      user &&
      emailVerified &&
      (mode === 'signin' || mode === 'signup') &&
      !busy
    ) {
      const intent = readStoredIntent();
      const effective = getEffectiveRole(true, userRole, isAdmin);
      if (intent === 'seller' && effective === 'buyer') {
        if (sellerProfile && sellerProfile.approvalStatus !== 'approved') {
          setPendingRecord(sellerProfile);
          setMode('seller-pending');
        } else {
          hydrateSellerForm(user, sellerProfile);
          setMode('seller-apply');
        }
        return;
      }
      if (!intent) {
        onAuthenticated(effective, returnRoute);
      }
    }
  }, [
    authReady,
    user,
    emailVerified,
    userRole,
    isAdmin,
    sellerProfile,
    mode,
    busy,
    hydrateSellerForm,
    onAuthenticated,
    returnRoute,
  ]);

  // Countdown timers for resend verification and password reset.
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const t = window.setTimeout(() => setResetCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resetCooldown]);

  const clearInlineFeedback = useCallback(() => {
    setFormError(null);
    setFieldErrors({});
    setInfoMessage(null);
    clearAuthError();
  }, [clearAuthError]);

  const handleSelectTab = (tab: AuthRoleTab) => {
    if (busy) return;
    setActiveTab(tab);
    writeStoredIntent(tab);
    clearInlineFeedback();
    setDeniedEmail(null);
    if (tab === 'admin' && mode === 'signup') {
      setMode('signin');
    } else if (mode === 'reset' || mode === 'admin-denied') {
      setMode('signin');
    }
  };

  const resolvePostAuth = useCallback(
    async (result: AuthActionResult, intentTab: AuthRoleTab) => {
      if (!result.emailVerified) {
        writeStoredIntent(intentTab);
        setMode('verify-email');
        setInfoMessage('Check your inbox and click the verification link to continue.');
        return;
      }

      if (intentTab === 'admin') {
        if (result.isAdmin) {
          writeStoredIntent(null);
          onNotify?.('Signed in to Admin Center.');
          onAuthenticated('admin', returnRoute);
          return;
        }
        const attemptedEmail = result.user.email || 'This account';
        writeStoredIntent(null);
        setDeniedEmail(attemptedEmail);
        await signOutUser();
        setMode('admin-denied');
        return;
      }

      const effective = getEffectiveRole(true, result.role, result.isAdmin);

      if (intentTab === 'seller') {
        if (effective === 'admin') {
          writeStoredIntent(null);
          onAuthenticated('admin', returnRoute);
          return;
        }
        if (effective === 'business_seller' || effective === 'individual_seller') {
          writeStoredIntent(null);
          onNotify?.('Welcome back to your Seller workspace.');
          onAuthenticated(effective, returnRoute);
          return;
        }
        // Buyer account entering via Seller tab -> inspect application status or open application form
        if (result.sellerProfile) {
          setPendingRecord(result.sellerProfile);
          if (result.sellerProfile.approvalStatus === 'approved') {
            await refreshProfile();
            writeStoredIntent(null);
            onAuthenticated(effective, returnRoute);
            return;
          }
          setMode('seller-pending');
          return;
        }
        hydrateSellerForm(result.user, null);
        setMode('seller-apply');
        setInfoMessage(null);
        return;
      }

      // Buyer tab
      writeStoredIntent(null);
      onNotify?.(`Welcome back${result.user.displayName ? `, ${result.user.displayName}` : ''}.`);
      onAuthenticated(effective, returnRoute);
    },
    [hydrateSellerForm, onAuthenticated, onNotify, refreshProfile, returnRoute, signOutUser]
  );

  const handleGoogleAuth = async () => {
    clearInlineFeedback();
    writeStoredIntent(activeTab);
    setBusy(true);
    try {
      const result = await signInWithGoogle();
      if (!result) return;
      await resolvePostAuth(result, activeTab);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (event: FormEvent) => {
    event.preventDefault();
    clearInlineFeedback();

    const errors: Record<string, string> = {};
    if (!isValidEmailFormat(email)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Enter your password.';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    writeStoredIntent(activeTab);
    setBusy(true);
    try {
      const result = await signInWithEmail(email, password);
      await resolvePostAuth(result, activeTab);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignUp = async (event: FormEvent) => {
    event.preventDefault();
    clearInlineFeedback();

    if (activeTab === 'admin') {
      setFormError('Admin self-registration is disabled.');
      return;
    }

    const errors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      errors.fullName = 'Enter your full name.';
    }
    if (!isValidEmailFormat(email)) {
      errors.email = 'Enter a valid email address.';
    }
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      errors.password = 'Use at least 8 characters with letters and numbers.';
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    writeStoredIntent(activeTab);
    setBusy(true);
    try {
      const result = await signUpWithEmail(fullName.trim(), email, password);
      setResendCooldown(60);
      await resolvePostAuth(result, activeTab);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to create account.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (event: FormEvent) => {
    event.preventDefault();
    clearInlineFeedback();
    if (!isValidEmailFormat(resetEmail)) {
      setFieldErrors({ resetEmail: 'Enter a valid email address.' });
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(resetEmail);
      setResetCooldown(60);
      setInfoMessage(
        'If an account matches this email, a password reset link has been sent to your inbox.'
      );
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to send reset email.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    clearInlineFeedback();
    setBusy(true);
    try {
      const result = await reloadCurrentUser();
      if (!result) {
        setMode('signin');
        return;
      }
      if (!result.emailVerified) {
        setInfoMessage('Still waiting for verification. Click the link in your email inbox, then check again.');
        return;
      }
      const intent = readStoredIntent() ?? activeTab;
      await resolvePostAuth(result, intent);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to verify right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return;
    clearInlineFeedback();
    setBusy(true);
    try {
      await resendVerificationEmail();
      setResendCooldown(60);
      setInfoMessage('A fresh verification link has been sent to your email.');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to resend email.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitSellerApplication = async (event: FormEvent) => {
    event.preventDefault();
    clearInlineFeedback();

    if (!user) {
      setFormError('Sign in first to submit your Seller application.');
      return;
    }

    const errors: Record<string, string> = {};
    if (sellerFullName.trim().length < 2) {
      errors.sellerFullName = sellerKind === 'business_seller' ? 'Enter the owner name.' : 'Enter your full name.';
    }
    if (!/^[+\d\s-]{8,20}$/.test(contactNumber.trim())) {
      errors.contactNumber = 'Enter a valid contact number.';
    }
    if (cityLocation.trim().length < 2) {
      errors.cityLocation = 'Enter your city and state.';
    }
    if (sellerKind === 'business_seller') {
      if (businessName.trim().length < 2) {
        errors.businessName = 'Enter your registered business or shop name.';
      }
      if (businessAddress.trim().length < 5) {
        errors.businessAddress = 'Enter your complete business address.';
      }
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setBusy(true);
    try {
      const saved = await submitSellerApplication({
        userId: user.uid,
        sellerType: sellerKind,
        fullName: sellerFullName.trim(),
        contactNumber: contactNumber.trim(),
        email: user.email ?? email.trim(),
        cityLocation: cityLocation.trim(),
        businessName: sellerKind === 'business_seller' ? businessName.trim() : undefined,
        businessAddress: sellerKind === 'business_seller' ? businessAddress.trim() : undefined,
        shopDetails: sellerKind === 'business_seller' ? shopDetails.trim() : undefined,
        verificationDocRef:
          sellerKind === 'business_seller' ? verificationDocRef.trim() : undefined,
      });
      await refreshProfile();
      setPendingRecord(saved);
      writeStoredIntent(null);
      setMode('seller-pending');
      onNotify?.('Seller application submitted for Admin review.');
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Unable to submit seller application.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutToForm = async () => {
    clearInlineFeedback();
    writeStoredIntent(null);
    await signOutUser();
    setPendingRecord(null);
    setPassword('');
    setConfirmPassword('');
    setMode('signin');
  };

  const displayedError = formError || authError;
  const activeSellerRecord = pendingRecord ?? sellerProfile;

  const strengthColor =
    strength.score <= 1
      ? 'bg-[#DC2626]'
      : strength.score === 2
        ? 'bg-[#C97D00]'
        : strength.score === 3
          ? 'bg-[#2563EB]'
          : 'bg-[#059669]';

  return (
    <div className="min-h-screen mobix-site-canvas text-[#0C1E28] dark:text-[#F4F8FB] flex flex-col">
      {/* Top utility bar */}
      <header className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 h-20 flex items-center justify-between gap-4 shrink-0">
        <button
          type="button"
          onClick={() => {
            writeStoredIntent(null);
            onBackToMarketplace();
          }}
          aria-label="Go to Mobix marketplace home"
          className="inline-flex items-center min-h-12 rounded-xl cursor-pointer transition-opacity duration-150 hover:opacity-85"
        >
          <MobixWordmark tone={isDark ? 'dark' : 'light'} size="md" />
        </button>

        <div className="flex items-center gap-3 shrink-0">
          <ThemeToggle variant="pill" className="hidden sm:inline-flex" />
          <ThemeToggle variant="icon" className="sm:hidden" />
          <Button
            variant="secondary"
            onClick={() => {
              writeStoredIntent(null);
              onBackToMarketplace();
            }}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Back to marketplace</span>
            <span className="sm:hidden">Store</span>
          </Button>
        </div>
      </header>

      {/* Main split-screen standalone content */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-10 flex items-center">
        <div
          className={`w-full grid grid-cols-1 items-center gap-10 lg:gap-16 ${
            isWideCard
              ? 'lg:grid-cols-[minmax(0,0.9fr)_minmax(0,560px)]'
              : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]'
          }`}
        >
          {/* Left calm brand column (desktop) */}
          <section className="hidden lg:flex flex-col justify-between space-y-10 pr-4">
            <div className="space-y-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A36900] dark:text-[#F5B700]">
                MOBIX · {roleCopy.eyebrow}
              </p>
              <h1
                className="font-display font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight leading-[1.08]"
                style={{ fontSize: 'clamp(2rem, 3.2vw, 2.85rem)' }}
              >
                {roleCopy.headline}
              </h1>
              <p className="text-base text-[#355160] dark:text-[#B9CDD8] leading-relaxed max-w-md">
                {roleCopy.lead}
              </p>
            </div>

            <div className="divide-y divide-[#0C1E28]/10 dark:divide-white/12 border-t border-b border-[#0C1E28]/10 dark:border-white/12 max-w-md">
              {roleCopy.highlights.map(({ title, detail, Icon }) => (
                <div key={title} className="flex items-start gap-3.5 py-4">
                  <Icon
                    className="h-5 w-5 text-[#A36900] dark:text-[#F5B700] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                      {title}
                    </h2>
                    <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                      {detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <p className="font-mono text-[11px] tracking-[0.06em] text-[#456272] dark:text-[#8FB0C2]">
              Verified sellers · Transparent condition · Role-based access
            </p>
          </section>

          {/* Right single-level elevated frosted-glass card */}
          <div className="w-full max-w-[460px] lg:max-w-none mx-auto">
            {/* Compact mobile heading */}
            <div className="lg:hidden mb-5 space-y-1.5 text-center">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#A36900] dark:text-[#F5B700]">
                MOBIX · {roleCopy.eyebrow}
              </p>
              <h1 className="font-display text-2xl font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
                {roleCopy.headline}
              </h1>
            </div>

            <Card className="p-6 sm:p-8 space-y-6 shadow-2xl">
              {/* Role Segmented Tabs (hidden during post-auth dedicated holding steps) */}
              {(mode === 'signin' || mode === 'signup' || mode === 'reset') && (
                <div
                  role="tablist"
                  aria-label="Choose account role"
                  className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0C1E28]/6 dark:bg-[#08151E]/60 border border-[#0C1E28]/10 dark:border-white/10"
                >
                  {(['buyer', 'seller', 'admin'] as const).map((tab) => {
                    const active = activeTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        disabled={busy}
                        onClick={() => handleSelectTab(tab)}
                        className={`min-h-10 rounded-lg text-xs sm:text-sm font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-50 ${
                          active
                            ? 'bg-[#0C1E28] text-white dark:bg-white dark:text-[#0B1820] shadow-sm'
                            : 'text-[#355160] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white'
                        }`}
                      >
                        {ROLE_COPY[tab].label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* ---------------- SIGN IN / SIGN UP ---------------- */}
              {(mode === 'signin' || mode === 'signup') && (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
                      {activeTab === 'admin'
                        ? 'Admin Sign In'
                        : mode === 'signup'
                          ? activeTab === 'seller'
                            ? 'Apply as a Seller'
                            : 'Create Buyer Account'
                          : activeTab === 'seller'
                            ? 'Seller Sign In'
                            : 'Welcome back'}
                    </h2>
                    <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                      {activeTab === 'admin'
                        ? 'Admin access is restricted to pre-authorized accounts. Sign-up is disabled.'
                        : activeTab === 'seller' && mode === 'signup'
                          ? 'Authenticate first, then submit your Seller application for Admin review. New accounts do not receive instant seller privileges.'
                          : activeTab === 'seller'
                            ? 'Access your Seller workspace or resume a pending application.'
                            : mode === 'signup'
                              ? 'Create a verified Mobix Buyer account to save devices and track orders.'
                              : 'Sign in with Google or your verified email and password.'}
                    </p>
                  </div>

                  {/* Sign In / Create Account toggle (Buyer & Seller only) */}
                  {activeTab !== 'admin' && (
                    <div className="flex items-center border-b border-[#0C1E28]/12 dark:border-white/14">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          clearInlineFeedback();
                          setMode('signin');
                        }}
                        className={`flex-1 pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                          mode === 'signin'
                            ? 'border-[#C97D00] dark:border-[#F5B700] text-[#0C1E28] dark:text-[#F4F8FB]'
                            : 'border-transparent text-[#456272] dark:text-[#8FA8B8] hover:text-[#0C1E28] dark:hover:text-white'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          clearInlineFeedback();
                          setMode('signup');
                        }}
                        className={`flex-1 pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                          mode === 'signup'
                            ? 'border-[#C97D00] dark:border-[#F5B700] text-[#0C1E28] dark:text-[#F4F8FB]'
                            : 'border-transparent text-[#456272] dark:text-[#8FA8B8] hover:text-[#0C1E28] dark:hover:text-white'
                        }`}
                      >
                        {activeTab === 'seller' ? 'Apply as Seller' : 'Create Account'}
                      </button>
                    </div>
                  )}

                  {/* Primary Google Sign-In button */}
                  <Button
                    variant="secondary"
                    fullWidth
                    disabled={!authReady || busy}
                    onClick={() => void handleGoogleAuth()}
                  >
                    <GoogleMark />
                    <span>
                      {busy
                        ? 'Please wait…'
                        : activeTab === 'seller' && mode === 'signup'
                          ? 'Continue with Google to apply'
                          : 'Continue with Google'}
                    </span>
                  </Button>

                  <div className="relative flex items-center gap-3">
                    <div className="flex-1 h-px bg-[#0C1E28]/12 dark:bg-white/14" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#4A6878] dark:text-[#8BA6B6]">
                      {mode === 'signup' ? 'or create with email' : 'or continue with email'}
                    </span>
                    <div className="flex-1 h-px bg-[#0C1E28]/12 dark:bg-white/14" />
                  </div>

                  {/* Email & Password Form */}
                  <form
                    onSubmit={(e) =>
                      void (mode === 'signup' ? handleEmailSignUp(e) : handleEmailSignIn(e))
                    }
                    className="space-y-4"
                    noValidate
                  >
                    {mode === 'signup' && (
                      <Input
                        label="Full Name"
                        placeholder="Your name"
                        autoComplete="name"
                        value={fullName}
                        disabled={busy}
                        error={fieldErrors.fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (fieldErrors.fullName) {
                            setFieldErrors((prev) => ({ ...prev, fullName: '' }));
                          }
                        }}
                      />
                    )}

                    <Input
                      label="Email address"
                      type="email"
                      placeholder="you@example.com"
                      autoComplete="email"
                      value={email}
                      disabled={busy}
                      error={fieldErrors.email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) {
                          setFieldErrors((prev) => ({ ...prev, email: '' }));
                        }
                      }}
                    />

                    <div className="space-y-2">
                      <PasswordField
                        label="Password"
                        placeholder={mode === 'signup' ? 'Minimum 8 characters' : 'Enter your password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        disabled={busy}
                        error={fieldErrors.password}
                        onCapsLockChange={setCapsLockOn}
                        onChange={(next) => {
                          setPassword(next);
                          if (fieldErrors.password) {
                            setFieldErrors((prev) => ({ ...prev, password: '' }));
                          }
                        }}
                      />

                      {mode === 'signup' && password.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                            {[1, 2, 3, 4].map((idx) => (
                              <span
                                key={idx}
                                className={`h-1 rounded-full transition-colors ${
                                  strength.score >= idx
                                    ? strengthColor
                                    : 'bg-[#0C1E28]/12 dark:bg-white/14'
                                }`}
                              />
                            ))}
                          </div>
                          <p className="text-[11px] text-[#456272] dark:text-[#A9C0CD]">
                            Strength: <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{strength.label}</span> · {strength.hint}
                          </p>
                        </div>
                      )}
                    </div>

                    {mode === 'signup' && (
                      <PasswordField
                        label="Confirm Password"
                        placeholder="Re-enter your password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        disabled={busy}
                        error={fieldErrors.confirmPassword}
                        onCapsLockChange={setCapsLockOn}
                        onChange={(next) => {
                          setConfirmPassword(next);
                          if (fieldErrors.confirmPassword) {
                            setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                          }
                        }}
                      />
                    )}

                    {capsLockOn && (
                      <p className="text-xs font-medium text-[#A36900] dark:text-[#F5B700]">
                        Caps Lock is turned on.
                      </p>
                    )}

                    {mode === 'signin' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            clearInlineFeedback();
                            setResetEmail(email);
                            setMode('reset');
                          }}
                          className="text-xs font-semibold text-[#A36900] dark:text-[#F5B700] hover:underline underline-offset-4 cursor-pointer disabled:opacity-50"
                        >
                          Forgot password?
                        </button>
                      </div>
                    )}

                    {displayedError && (
                      <Notice tone="error" title="Could not continue">
                        {displayedError}
                      </Notice>
                    )}

                    {infoMessage && (
                      <Notice tone="info" title="Notice">
                        {infoMessage}
                      </Notice>
                    )}

                    <Button type="submit" variant="primary" fullWidth disabled={!authReady || busy}>
                      {busy
                        ? mode === 'signup'
                          ? 'Creating account…'
                          : 'Signing in…'
                        : activeTab === 'admin'
                          ? 'Sign in to Admin Center'
                          : mode === 'signup'
                            ? activeTab === 'seller'
                              ? 'Create account & continue'
                              : 'Create Buyer account'
                            : 'Sign In'}
                    </Button>
                  </form>
                </div>
              )}

              {/* ---------------- PASSWORD RESET ---------------- */}
              {mode === 'reset' && (
                <form onSubmit={(e) => void handlePasswordReset(e)} className="space-y-5" noValidate>
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
                      Reset password
                    </h2>
                    <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                      Enter the email address for your Mobix account and we will send a password reset link.
                    </p>
                  </div>

                  <Input
                    label="Email address"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    value={resetEmail}
                    disabled={busy}
                    error={fieldErrors.resetEmail}
                    onChange={(e) => {
                      setResetEmail(e.target.value);
                      if (fieldErrors.resetEmail) {
                        setFieldErrors((prev) => ({ ...prev, resetEmail: '' }));
                      }
                    }}
                  />

                  {displayedError && (
                    <Notice tone="error" title="Unable to send reset link">
                      {displayedError}
                    </Notice>
                  )}
                  {infoMessage && (
                    <Notice tone="success" title="Reset email sent">
                      {infoMessage}
                    </Notice>
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    disabled={busy || resetCooldown > 0}
                  >
                    {busy
                      ? 'Sending link…'
                      : resetCooldown > 0
                        ? `Resend link in ${resetCooldown}s`
                        : 'Send reset link'}
                  </Button>

                  <Button
                    variant="ghost"
                    fullWidth
                    disabled={busy}
                    onClick={() => {
                      clearInlineFeedback();
                      setMode('signin');
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to sign in
                  </Button>
                </form>
              )}

              {/* ---------------- VERIFY EMAIL HOLDING VIEW ---------------- */}
              {mode === 'verify-email' && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3.5">
                    <div className="h-11 w-11 rounded-2xl bg-[#0C1E28] text-[#F5B700] dark:bg-[#F5B700] dark:text-[#0B1820] flex items-center justify-center shrink-0">
                      <MailCheck className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="font-display text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
                        Verify your email
                      </h2>
                      <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                        We sent a verification link to{' '}
                        <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                          {user?.email || email}
                        </span>
                        . Verify your email before saving profiles, seller applications, or orders.
                      </p>
                    </div>
                  </div>

                  {displayedError && (
                    <Notice tone="error" title="Verification error">
                      {displayedError}
                    </Notice>
                  )}
                  {infoMessage && (
                    <Notice tone="info" title="Check your inbox">
                      {infoMessage}
                    </Notice>
                  )}

                  <div className="space-y-2.5">
                    <Button
                      variant="primary"
                      fullWidth
                      disabled={busy}
                      onClick={() => void handleCheckVerification()}
                    >
                      {busy ? 'Checking status…' : "I've verified — continue"}
                    </Button>

                    <Button
                      variant="secondary"
                      fullWidth
                      disabled={busy || resendCooldown > 0}
                      onClick={() => void handleResendVerification()}
                    >
                      {resendCooldown > 0
                        ? `Resend verification email (${resendCooldown}s)`
                        : 'Resend verification email'}
                    </Button>

                    <Button
                      variant="ghost"
                      fullWidth
                      disabled={busy}
                      onClick={() => void handleSignOutToForm()}
                    >
                      Sign out / use a different account
                    </Button>
                  </div>
                </div>
              )}

              {/* ---------------- POST-AUTH SELLER APPLICATION ---------------- */}
              {mode === 'seller-apply' && (
                <form onSubmit={(e) => void handleSubmitSellerApplication(e)} className="space-y-5" noValidate>
                  <div className="space-y-1">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A36900] dark:text-[#F5B700]">
                      Step 2 of 2 · Seller Application
                    </p>
                    <h2 className="font-display text-xl font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
                      Tell us about your seller account
                    </h2>
                    <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                      Signed in as <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{user?.email}</span>. Your application is saved for Admin approval.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        {
                          id: 'individual_seller',
                          title: 'Individual Seller',
                          subtitle: 'Sell personal smartphones simply.',
                          Icon: User,
                        },
                        {
                          id: 'business_seller',
                          title: 'Business Seller',
                          subtitle: 'Mobile shops, retailers & stores.',
                          Icon: Building2,
                        },
                      ] as const
                    ).map(({ id, title, subtitle, Icon }) => {
                      const active = sellerKind === id;
                      const lockedToExisting = Boolean(activeSellerRecord && activeSellerRecord.sellerType !== id);
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={active}
                          disabled={busy || lockedToExisting}
                          onClick={() => {
                            setSellerKind(id);
                            setFieldErrors({});
                          }}
                          className={`text-left rounded-xl border p-4 space-y-1.5 cursor-pointer transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-[#0C1E28] border-[#0C1E28] text-white dark:bg-[#F5B700] dark:border-[#F5B700] dark:text-[#0B1820]'
                              : 'bg-white/60 dark:bg-[#08151E]/50 border-[#0C1E28]/14 dark:border-white/14 text-[#0C1E28] dark:text-[#F4F8FB] hover:border-[#C97D00]/60 dark:hover:border-[#F5B700]/60'
                          }`}
                        >
                          <Icon
                            className={`h-5 w-5 ${
                              active ? 'text-[#F5B700] dark:text-[#0B1820]' : 'text-[#A36900] dark:text-[#F5B700]'
                            }`}
                            aria-hidden="true"
                          />
                          <p className="text-sm font-bold">{title}</p>
                          <p
                            className={`text-xs ${
                              active ? 'text-[#CBE4F2] dark:text-[#1E293B]' : 'text-[#456272] dark:text-[#A9C0CD]'
                            }`}
                          >
                            {subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label={sellerKind === 'business_seller' ? 'Owner Name *' : 'Full Name *'}
                      value={sellerFullName}
                      disabled={busy}
                      error={fieldErrors.sellerFullName}
                      onChange={(e) => setSellerFullName(e.target.value)}
                    />
                    <Input
                      label="Contact Number *"
                      placeholder="+91 98765 43210"
                      value={contactNumber}
                      disabled={busy}
                      error={fieldErrors.contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                    />
                    <Input label="Verified Email" value={user?.email ?? ''} disabled />
                    <Input
                      label="City & State *"
                      placeholder="e.g. Pune, Maharashtra"
                      value={cityLocation}
                      disabled={busy}
                      error={fieldErrors.cityLocation}
                      onChange={(e) => setCityLocation(e.target.value)}
                    />

                    {sellerKind === 'business_seller' && (
                      <>
                        <Input
                          label="Business / Shop Name *"
                          placeholder="Registered store name"
                          value={businessName}
                          disabled={busy}
                          error={fieldErrors.businessName}
                          onChange={(e) => setBusinessName(e.target.value)}
                        />
                        <Input
                          label="Business Address *"
                          placeholder="Street address & PIN"
                          value={businessAddress}
                          disabled={busy}
                          error={fieldErrors.businessAddress}
                          onChange={(e) => setBusinessAddress(e.target.value)}
                        />
                        <Input
                          label="Shop Details"
                          placeholder="Brands stocked, hours, warranty…"
                          value={shopDetails}
                          disabled={busy}
                          onChange={(e) => setShopDetails(e.target.value)}
                        />
                        <Input
                          label="Verification Doc Ref (optional)"
                          placeholder="GST / shop license reference"
                          value={verificationDocRef}
                          disabled={busy}
                          onChange={(e) => setVerificationDocRef(e.target.value)}
                        />
                      </>
                    )}
                  </div>

                  {displayedError && (
                    <Notice tone="error" title="Check your details">
                      {displayedError}
                    </Notice>
                  )}

                  <div className="space-y-2.5">
                    <Button type="submit" variant="primary" fullWidth disabled={busy}>
                      {busy
                        ? 'Submitting application…'
                        : sellerKind === 'business_seller'
                          ? 'Submit Business Seller application'
                          : 'Submit Individual Seller application'}
                    </Button>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          writeStoredIntent(null);
                          onBackToMarketplace();
                        }}
                        className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white underline-offset-4 hover:underline cursor-pointer"
                      >
                        Skip for now — go to marketplace
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSignOutToForm()}
                        className="text-xs font-medium text-[#456272] dark:text-[#A9C0CD] hover:text-[#0C1E28] dark:hover:text-white underline-offset-4 hover:underline cursor-pointer"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* ---------------- SELLER APPLICATION STATUS ---------------- */}
              {mode === 'seller-pending' && activeSellerRecord && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3.5">
                    <div className="h-11 w-11 rounded-2xl bg-[#0C1E28] text-[#F5B700] dark:bg-[#F5B700] dark:text-[#0B1820] flex items-center justify-center shrink-0">
                      <Clock className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="font-display text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
                        {activeSellerRecord.approvalStatus === 'rejected'
                          ? 'Application not approved'
                          : activeSellerRecord.approvalStatus === 'needs_info'
                            ? 'More details requested'
                            : 'Application under review'}
                      </h2>
                      <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                        {activeSellerRecord.sellerType === 'business_seller'
                          ? `Business Seller · ${activeSellerRecord.businessName || activeSellerRecord.fullName}`
                          : `Individual Seller · ${activeSellerRecord.fullName}`}
                      </p>
                    </div>
                  </div>

                  <Notice
                    tone={
                      activeSellerRecord.approvalStatus === 'rejected'
                        ? 'error'
                        : activeSellerRecord.approvalStatus === 'needs_info'
                          ? 'warning'
                          : 'info'
                    }
                    title={`Status: ${activeSellerRecord.approvalStatus.replace('_', ' ').toUpperCase()}`}
                  >
                    {activeSellerRecord.adminNote
                      ? activeSellerRecord.adminNote
                      : activeSellerRecord.approvalStatus === 'rejected'
                        ? 'An administrator declined this seller application. Contact Support for assistance.'
                        : 'An administrator will review your details shortly. Until approved, your account retains Buyer access.'}
                  </Notice>

                  <div className="space-y-2.5">
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() => {
                        writeStoredIntent(null);
                        onOpenAccountProfile();
                      }}
                    >
                      View profile status
                    </Button>
                    {(activeSellerRecord.approvalStatus === 'pending' ||
                      activeSellerRecord.approvalStatus === 'needs_info') && (
                      <Button
                        variant="secondary"
                        fullWidth
                        onClick={() => {
                          hydrateSellerForm(user, activeSellerRecord);
                          setMode('seller-apply');
                        }}
                      >
                        Update application details
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      fullWidth
                      onClick={() => {
                        writeStoredIntent(null);
                        onBackToMarketplace();
                      }}
                    >
                      Return to marketplace
                    </Button>
                  </div>
                </div>
              )}

              {/* ---------------- ADMIN ACCESS DENIED ---------------- */}
              {mode === 'admin-denied' && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3.5">
                    <div className="h-11 w-11 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
                      <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="font-display text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB] tracking-tight">
                        Admin access denied
                      </h2>
                      <p className="text-xs text-[#456272] dark:text-[#A9C0CD] leading-relaxed">
                        <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                          {deniedEmail || 'That account'}
                        </span>{' '}
                        is not authorized for Admin access. For security, it has been signed out.
                      </p>
                    </div>
                  </div>

                  <Notice tone="warning" title="Restricted area">
                    Admin sign-in is limited to pre-authorized administrator accounts. Switch to Buyer or Seller to continue.
                  </Notice>

                  <div className="space-y-2.5">
                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() => {
                        setDeniedEmail(null);
                        setActiveTab('buyer');
                        setMode('signin');
                      }}
                    >
                      Sign in as Buyer
                    </Button>
                    <Button
                      variant="secondary"
                      fullWidth
                      onClick={() => {
                        setDeniedEmail(null);
                        setActiveTab('seller');
                        setMode('signin');
                      }}
                    >
                      Sign in as Seller
                    </Button>
                    <Button
                      variant="ghost"
                      fullWidth
                      onClick={() => {
                        setDeniedEmail(null);
                        setActiveTab('admin');
                        setMode('signin');
                      }}
                    >
                      Try another Admin account
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
