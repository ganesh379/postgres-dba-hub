// Firebase web config for the "postgrespilot" project. These values are public
// identifiers (they ship in every Firebase web bundle), not secrets.
const firebaseConfig = {
  apiKey: 'AIzaSyDjFBwlM5BGspW6FNwef5tn8dJAtzUp7B8',
  authDomain: 'postgrespilot.firebaseapp.com',
  projectId: 'postgrespilot',
  storageBucket: 'postgrespilot.firebasestorage.app',
  messagingSenderId: '954083017656',
  appId: '1:954083017656:web:7bfcfa71e4e549133b454d',
  measurementId: 'G-F2C7R12BF0',
} as const;

/**
 * Starts Google Analytics after first paint, in production builds only.
 * The SDK is loaded as a separate chunk so it never delays the app shell.
 */
export function initAnalytics(): void {
  if (!import.meta.env.PROD || typeof window === 'undefined') return;
  const start = async () => {
    try {
      const [{ initializeApp }, { getAnalytics, isSupported }] = await Promise.all([
        import('firebase/app'),
        import('firebase/analytics'),
      ]);
      if (!(await isSupported())) return;
      getAnalytics(initializeApp(firebaseConfig));
    } catch {
      // Analytics is optional (e.g. blocked by an ad blocker): never break the app.
    }
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => void start());
  else setTimeout(() => void start(), 1500);
}
