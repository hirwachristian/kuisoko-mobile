import * as Sentry from '@sentry/react-native';

// Crash reporting is opt-in via EXPO_PUBLIC_SENTRY_DSN
const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN;
let isInitialized = false;

export function initErrorReporting() {
  if (!DSN || isInitialized) return;
  Sentry.init({
    dsn: DSN,
    tracesSampleRate: 0.2,
    // Matches app.json's own version field
    release: `kuisoko-mobile@1.0.0`,
  });
  isInitialized = true;
}

export function captureException(error: unknown, extra?: Record<string, unknown>) {
  if (!isInitialized) {
    // No DSN configured
    console.error('[captureException]', error, extra);
    return;
  }
  Sentry.captureException(error, extra ? { extra } : undefined);
}

export function setUserContext(user: { id: string; email?: string; username?: string } | null) {
  if (!isInitialized) return;
  Sentry.setUser(user);
}
