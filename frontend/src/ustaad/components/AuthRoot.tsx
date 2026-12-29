import { ClerkProvider, useAuth, useClerk, useUser } from '@clerk/react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ProfileMenu } from './AppShell/ProfileMenu';
import { selectStorageOwner } from '../services/storage/db';
import { bootstrapAccount, syncAccount, type LearningSnapshot } from '../services/accountSync';
import { progressStore } from '../services/progressStore';
import { topicWorkspace } from '../services/topicWorkspace';
import { projectWorkspace } from '../services/projectWorkspace';
import { subscribePrefs } from '../services/storage/prefs';
import { subscribeTheme } from '../../lib/theme';

type SyncState = 'guest' | 'saved' | 'saving' | 'offline';
const SyncContext = createContext<SyncState>('guest');
const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

export interface AccountProfile {
  configured: boolean;
  signedIn: boolean;
  name?: string;
  email?: string;
  signIn?: () => void;
  signUp?: () => void;
  editProfile?: () => void;
  signOut?: () => void;
}
const AccountContext = createContext<AccountProfile>({ configured: false, signedIn: false });
export const useAccountProfile = () => useContext(AccountContext);

function AccountGate({ children }: { children: ReactNode }) {
  const { isLoaded, userId, getToken } = useAuth();
  const { signOut, openSignIn, openSignUp, openUserProfile } = useClerk();
  const { user } = useUser();
  const accountName = user?.fullName || user?.firstName || user?.username || undefined;
  const tokenRef = useRef(getToken);
  useEffect(() => { tokenRef.current = getToken; }, [getToken]);
  const owner = useRef<string | null | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [sync, setSync] = useState<SyncState>('guest');
  const base = useRef<LearningSnapshot | null>(null);
  const pending = useRef<Promise<void> | null>(null);
  const syncNowRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (!ready || !userId || owner.current !== userId || !accountName) return;
    if (progressStore.getSnapshot().doc.profile.displayName !== accountName) {
      void progressStore.updateProfile({ displayName: accountName });
    }
  }, [ready, userId, accountName]);

  useEffect(() => {
    if (!isLoaded) return;
    if (owner.current !== undefined && owner.current !== (userId ?? null)) {
      void progressStore.flush().finally(() => window.location.reload());
      return;
    }
    if (owner.current === undefined) {
      owner.current = userId ?? null;
      selectStorageOwner(userId ?? null);
    }
    if (!userId) { setReady(true); return; }
    let active = true;
    setError('');
    void bootstrapAccount(() => tokenRef.current()).then((result) => {
      if (!active) return;
      base.current = result.snapshot;
      setSync('saved');
      setReady(true);
    }).catch((e: unknown) => {
      if (active) setError(e instanceof Error ? e.message : 'Account sync is unavailable.');
    });
    return () => { active = false; };
  }, [isLoaded, userId, attempt]);

  useEffect(() => {
    if (!ready || !userId) return;
    const syncNow = (): Promise<void> => {
      if (pending.current) return pending.current;
      if (!base.current || owner.current !== userId) return Promise.resolve();
      const task = (async () => {
        try {
          await topicWorkspace.flush();
          await projectWorkspace.flush();
          await progressStore.flush();
          setSync('saving');
          base.current = await syncAccount(() => tokenRef.current(), base.current!);
          setSync('saved');
        } catch { setSync('offline'); }
      })();
      pending.current = task;
      void task.finally(() => { if (pending.current === task) pending.current = null; });
      return task;
    };
    syncNowRef.current = syncNow;
    let debounce: number | undefined;
    const schedule = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => void syncNow(), 2500);
    };
    const unsubscribeProgress = progressStore.subscribe(schedule);
    const unsubscribePrefs = subscribePrefs(schedule);
    const unsubscribeTheme = subscribeTheme(schedule);
    // Avoid polling from hidden tabs and spread foreground refreshes across clients.
    const timer = window.setInterval(() => {
      if (!document.hidden && navigator.onLine) void syncNow();
    }, 55000 + Math.random() * 10000);
    window.addEventListener('online', syncNow);
    const onVisible = () => { if (document.visibilityState === 'visible') void syncNow(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', syncNow);
      clearInterval(timer); window.clearTimeout(debounce);
      unsubscribeProgress(); unsubscribePrefs(); unsubscribeTheme();
      syncNowRef.current = null;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ready, userId]);

  if (!isLoaded || !ready) {
    return <div style={{ minHeight: '100vh', display: 'grid', placeContent: 'center', gap: 12, textAlign: 'center' }}>
      {error ? <>
        <p role="alert">{error}</p>
        <button onClick={() => setAttempt(n => n + 1)}>Retry account sync</button>
        <button onClick={() => void signOut()}>Continue as guest</button>
      </> : <p role="status">Opening your learning workspace…</p>}
    </div>;
  }
  return <SyncContext.Provider value={sync}>
    <AccountContext.Provider value={{
      configured: true, signedIn: !!userId, name: accountName,
      email: user?.primaryEmailAddress?.emailAddress,
      signIn: () => void openSignIn(), signUp: () => void openSignUp(),
      editProfile: () => void openUserProfile(),
      signOut: () => { void (async () => {
        await syncNowRef.current?.();
        await syncNowRef.current?.();
        await signOut();
      })(); },
    }}>{children}</AccountContext.Provider>
  </SyncContext.Provider>;
}

export function AuthRoot({ children }: { children: ReactNode }) {
  if (!key) return <>{children}</>;
  return <ClerkProvider publishableKey={key}><AccountGate>{children}</AccountGate></ClerkProvider>;
}

function SignedInControl({ displayName }: { displayName?: string }) {
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const { openSignIn } = useClerk();
  const account = useAccountProfile();
  const sync = useContext(SyncContext);
  if (!isLoaded) return null;
  const email = user?.primaryEmailAddress?.emailAddress;
  return <ProfileMenu
    displayName={isSignedIn ? user?.fullName || user?.firstName || user?.username || email || displayName : displayName}
    accountEmail={isSignedIn ? email : undefined}
    accountStatus={isSignedIn ? (sync === 'guest' ? undefined : sync) : undefined}
    onSignIn={!isSignedIn ? () => void openSignIn() : undefined}
    onSignOut={isSignedIn ? account.signOut : undefined}
  />;
}

export function AccountControl({ displayName }: { displayName?: string }) {
  return key ? <SignedInControl displayName={displayName} /> : <ProfileMenu displayName={displayName} />;
}
