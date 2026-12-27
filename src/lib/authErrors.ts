/**
 * Human-readable Firebase Auth error mapping and lightweight password strength scoring.
 */

export function extractAuthErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

/**
 * Maps a Firebase Auth error into a calm, actionable message.
 * Returns `null` when the user simply dismissed a sign-in popup.
 */
export function mapAuthError(error: unknown): string | null {
  const code = extractAuthErrorCode(error);
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Try again or reset your password.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In.';
    case 'auth/weak-password':
      return 'Use at least 8 characters with a mix of letters and numbers.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a moment before trying again.';
    case 'auth/operation-not-allowed':
      return "Email/Password sign-in isn't enabled yet in Firebase Console. Use Google Sign-In for now, or enable it under Authentication → Sign-in method → Email/Password.";
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Connection issue. Check your internet and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact Mobix support for help.';
    case 'auth/requires-recent-login':
      return 'Please sign out and sign back in to complete this action.';
    case 'auth/missing-password':
      return 'Enter your password.';
    default:
      if (error instanceof Error && error.message) {
        return error.message.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '').trim() || 'Authentication failed. Please try again.';
      }
      return 'Authentication failed. Please try again.';
  }
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hint: string;
}

export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: '', hint: 'At least 8 characters with letters and numbers.' };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  else if (/\d/.test(password) && password.length >= 8) score = Math.max(score, 2);

  const clamped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  if (clamped <= 1) {
    return { score: 1, label: 'Weak', hint: 'Add length, numbers, or uppercase letters.' };
  }
  if (clamped === 2) {
    return { score: 2, label: 'Fair', hint: 'Stronger with uppercase letters or a symbol.' };
  }
  if (clamped === 3) {
    return { score: 3, label: 'Good', hint: 'Meets recommended security guidelines.' };
  }
  return { score: 4, label: 'Strong', hint: 'Excellent password strength.' };
}

export function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
