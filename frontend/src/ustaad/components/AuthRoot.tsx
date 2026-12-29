import { ClerkProvider, useAuth, useClerk, useUser } from '@clerk/react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ProfileMenu } from './AppShell/ProfileMenu';
import { getStorageMode, selectStorageOwner } from '../services/storage/db';
import { saveStatus } from '../services/saveStatus';
import { useUstaadT } from '../i18n/useUstaadT';
import { bootstrapAccount, syncAccount, type LearningSnapshot } from '../services/accountSync';
import { progressStore } from '../services/progressStore';
import { topicWorkspace } from '../services/topicWorkspace';
import { projectWorkspace } from '../services/projectWorkspace';
import { subscribePrefs } from '../services/storage/prefs';
import { subscribeTheme } from '../../lib/theme';

type SyncState = 'guest' | 'saved' | 'saving' | 'offline';
const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

async function flushLearningData() {
  await Promise.all([topicWorkspace.flush(), projectWorkspace.flush()]);
  await progressStore.flush();
}

export interface AccountProfile {
  configured: boolean;
  signedIn: boolean;
  sync?: Exclude<SyncState, 'guest'>;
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
  const { t } = useUstaadT();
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

  // OAuth may navigate away before a session change reaches this tab.
  const startAuth = async (mode: 'in' | 'up') => {
    try {
      await flushLearningData();
      if (getStorageMode() === 'memory' || progressStore.getSnapshot().error || saveStatus.get() === 'error') {
        window.alert(t('accountSetup.saveFailed'));
        return;
      }
    } catch {
      window.alert(t('accountSetup.saveFailed'));
      return;
    }
    const fallbackRedirectUrl = window.location.href;
    if (mode === 'in') openSignIn({ fallbackRedirectUrl, signUpFallbackRedirectUrl: fallbackRedirectUrl });
    else openSignUp({ fallbackRedirectUrl, signInFallbackRedirectUrl: fallbackRedirectUrl });
  };

  useEffect(() => {
    if (!ready || !userId || owner.current !== userId || !accountName) return;
    if (progressStore.getSnapshot().doc.profile.displayName !== accountName) {
      void progressStore.updateProfile({ displayName: accountName });
    }
  }, [ready, userId, accountName]);

  useEffect(() => {
    if (!isLoaded) return;
    if (owner.current !== undefined && owner.current !== (userId ?? null)) {
      void flushLearningData().finally(() => window.location.reload());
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
          await flushLearningData();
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
  return <AccountContext.Provider value={{
      configured: true, signedIn: !!userId, name: accountName,
      sync: sync === 'guest' ? undefined : sync,
      email: user?.primaryEmailAddress?.emailAddress,
      signIn: () => void startAuth('in'), signUp: () => void startAuth('up'),
      editProfile: () => void openUserProfile(),
      signOut: () => { void (async () => {
        await syncNowRef.current?.();
        await syncNowRef.current?.();
        await signOut();
      })(); },
    }}>{children}</AccountContext.Provider>;
}

export function AuthRoot({ children }: { children: ReactNode }) {
  if (!key) return <>{children}</>;
  return <ClerkProvider publishableKey={key}><AccountGate>{children}</AccountGate></ClerkProvider>;
}

export function AccountControl({ displayName }: { displayName?: string }) {
  const account = useAccountProfile();
  return <ProfileMenu
    displayName={account.name || account.email || displayName}
    accountEmail={account.email}
    accountStatus={account.sync}
    onSignIn={account.signedIn ? undefined : account.signIn}
    onSignOut={account.signedIn ? account.signOut : undefined}
  />;
}
