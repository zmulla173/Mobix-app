import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  clampString,
  FIRESTORE_BOOTSTRAPPED_ADMIN_EMAIL,
  FIRESTORE_MAX_LENGTHS,
} from '../../config/firebaseSchema.ts';
import { mapAuthError } from '../../lib/authErrors.ts';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../../lib/firebase.ts';
import { getMySellerProfile } from '../../services/marketplaceService.ts';
import { touchLastSignIn } from '../../services/profileService.ts';
import type { SellerProfileRecord } from '../../types/domain.ts';
import { UserRole } from '../../types/roles.ts';

export interface AuthActionResult {
  user: User;
  emailVerified: boolean;
  isAdmin: boolean;
  role: UserRole;
  sellerProfile: SellerProfileRecord | null;
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  emailVerified: boolean;
  isAdmin: boolean;
  userRole: UserRole;
  sellerProfile: SellerProfileRecord | null;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<AuthActionResult | null>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  reloadCurrentUser: () => Promise<AuthActionResult | null>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

async function ensureUserProfile(user: User): Promise<{
  isAdmin: boolean;
  role: UserRole;
  sellerProfile: SellerProfileRecord | null;
}> {
  if (!user.emailVerified) {
    return { isAdmin: false, role: UserRole.GUEST, sellerProfile: null };
  }
  const userPath = `users/${user.uid}`;
  let role: UserRole = UserRole.BUYER;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: user.uid,
        fullName: clampString(user.displayName || 'Mobix User', FIRESTORE_MAX_LENGTHS.fullName),
        email: clampString(user.email || '', FIRESTORE_MAX_LENGTHS.email),
        role: 'buyer',
        countryCode: 'IN',
        locale: 'en-IN',
        consentAt: serverTimestamp(),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data() as Record<string, unknown>;
      if (typeof data.role === 'string' && Object.values(UserRole).includes(data.role as UserRole)) {
        role = data.role as UserRole;
      }
      void touchLastSignIn(user.uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  let isAdmin = user.email === FIRESTORE_BOOTSTRAPPED_ADMIN_EMAIL;
  if (!isAdmin) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      isAdmin = adminSnap.exists();
    } catch {
      isAdmin = false;
    }
  }
  if (isAdmin && role === UserRole.BUYER) {
    role = UserRole.ADMIN;
  }

  const sellerProfile = await getMySellerProfile(user.uid);
  return { isAdmin, role, sellerProfile };
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>(UserRole.GUEST);
  const [sellerProfile, setSellerProfile] = useState<SellerProfileRecord | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const loadForUser = useCallback(async (nextUser: User | null): Promise<{
    isAdmin: boolean;
    role: UserRole;
    sellerProfile: SellerProfileRecord | null;
  }> => {
    if (!nextUser) {
      setEmailVerified(false);
      setIsAdmin(false);
      setUserRole(UserRole.GUEST);
      setSellerProfile(null);
      return { isAdmin: false, role: UserRole.GUEST, sellerProfile: null };
    }
    setEmailVerified(Boolean(nextUser.emailVerified));
    if (!nextUser.emailVerified) {
      setIsAdmin(false);
      setUserRole(UserRole.GUEST);
      setSellerProfile(null);
      return { isAdmin: false, role: UserRole.GUEST, sellerProfile: null };
    }
    try {
      const profile = await ensureUserProfile(nextUser);
      setIsAdmin(profile.isAdmin);
      setUserRole(profile.role);
      setSellerProfile(profile.sellerProfile);
      return profile;
    } catch (error) {
      setIsAdmin(false);
      setUserRole(UserRole.BUYER);
      setSellerProfile(null);
      setAuthError(
        error instanceof Error ? error.message : 'Unable to initialize Firestore profile.'
      );
      return { isAdmin: false, role: UserRole.BUYER, sellerProfile: null };
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      await loadForUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadForUser]);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadForUser(auth.currentUser);
    }
  }, [loadForUser]);

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult | null> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await loadForUser(cred.user);
      setUser(cred.user);
      return {
        user: cred.user,
        emailVerified: Boolean(cred.user.emailVerified),
        ...profile,
      };
    } catch (error) {
      const message = mapAuthError(error);
      if (message) setAuthError(message);
      return null;
    }
  }, [loadForUser]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      setAuthError(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const profile = await loadForUser(cred.user);
        setUser(cred.user);
        return {
          user: cred.user,
          emailVerified: Boolean(cred.user.emailVerified),
          ...profile,
        };
      } catch (error) {
        const message = mapAuthError(error) ?? 'Sign-in failed. Please try again.';
        setAuthError(message);
        throw new Error(message);
      }
    },
    [loadForUser]
  );

  const signUpWithEmail = useCallback(
    async (fullName: string, email: string, password: string): Promise<AuthActionResult> => {
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const trimmedName = clampString(fullName.trim(), FIRESTORE_MAX_LENGTHS.fullName);
        if (trimmedName) {
          await updateProfile(cred.user, { displayName: trimmedName });
        }
        await sendEmailVerification(cred.user);
        setUser(cred.user);
        setEmailVerified(Boolean(cred.user.emailVerified));
        setIsAdmin(false);
        setUserRole(UserRole.GUEST);
        setSellerProfile(null);
        return {
          user: cred.user,
          emailVerified: Boolean(cred.user.emailVerified),
          isAdmin: false,
          role: UserRole.GUEST,
          sellerProfile: null,
        };
      } catch (error) {
        const message = mapAuthError(error) ?? 'Account creation failed. Please try again.';
        setAuthError(message);
        throw new Error(message);
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<void> => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      // Do not reveal whether an email exists in Firebase Auth.
      if (code === 'auth/user-not-found') return;
      const message = mapAuthError(error) ?? 'Unable to send password reset email.';
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<void> => {
    setAuthError(null);
    if (!auth.currentUser) {
      throw new Error('Sign in first to resend a verification email.');
    }
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (error) {
      const message = mapAuthError(error) ?? 'Unable to send verification email.';
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const reloadCurrentUser = useCallback(async (): Promise<AuthActionResult | null> => {
    if (!auth.currentUser) return null;
    try {
      await reload(auth.currentUser);
      // Force an ID token refresh so Firestore rules immediately see updated email_verified.
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
      }
      const current = auth.currentUser;
      setUser(current);
      const profile = await loadForUser(current);
      return {
        user: current,
        emailVerified: Boolean(current.emailVerified),
        ...profile,
      };
    } catch (error) {
      const message = mapAuthError(error) ?? 'Unable to refresh verification status.';
      setAuthError(message);
      throw new Error(message);
    }
  }, [loadForUser]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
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
    }),
    [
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
    ]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider.');
  }
  return ctx;
}
