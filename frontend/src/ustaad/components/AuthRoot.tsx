import { ClerkProvider, useAuth, useClerk, useUser } from '@clerk/react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ProfileMenu } from './AppShell/ProfileMenu';
import { selectStorageOwner } from '../services/storage/db';
import { bootstrapAccount, localSnapshot, pushAccount, reconcileAccount } from '../services/accountSync';
import { progressStore } from '../services/progressStore';
import { topicWorkspace } from '../services/topicWorkspace';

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
  const revision = useRef(0);
  const fingerprint = useRef('');
  const busy = useRef(false);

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
      revision.current = result.revision;
      fingerprint.current = result.fingerprint;
      setSync('saved');
      setReady(true);
    }).catch((e: unknown) => {
      if (active) setError(e instanceof Error ? e.message : 'Account sync is unavailable.');
    });
    return () => { active = false; };
  }, [isLoaded, userId, attempt]);

  useEffect(() => {
    if (!ready || !userId) return;
    const syncNow = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        await progressStore.flush();
        const snapshot = await localSnapshot();
        const next = JSON.stringify(snapshot);
        if (next === fingerprint.current) { setSync('saved'); return; }
        setSync('saving');
        revision.current = await pushAccount(() => tokenRef.current(), revision.current, snapshot);
        fingerprint.current = next;
        setSync('saved');
      } catch (e) {
        if (e instanceof Error && e.message === 'conflict') {
          try {
            await topicWorkspace.flush();
            await progressStore.flush();
            await reconcileAccount(() => tokenRef.current());
            window.location.reload();
          } catch { setSync('offline'); }
        } else setSync('offline');
      } finally { busy.current = false; }
    };
    const timer = window.setInterval(() => void syncNow(), 15000);
    const onVisible = () => { if (document.visibilityState === 'visible') void syncNow(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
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
  const { openSignIn, signOut } = useClerk();
  const sync = useContext(SyncContext);
  if (!isLoaded) return null;
  const email = user?.primaryEmailAddress?.emailAddress;
  return <ProfileMenu
    displayName={isSignedIn ? user?.fullName || user?.firstName || user?.username || email || displayName : displayName}
    accountEmail={isSignedIn ? email : undefined}
    accountStatus={isSignedIn ? (sync === 'guest' ? undefined : sync) : undefined}
    onSignIn={!isSignedIn ? () => void openSignIn() : undefined}
    onSignOut={isSignedIn ? () => void signOut() : undefined}
  />;
}

export function AccountControl({ displayName }: { displayName?: string }) {
  return key ? <SignedInControl displayName={displayName} /> : <ProfileMenu displayName={displayName} />;
}
