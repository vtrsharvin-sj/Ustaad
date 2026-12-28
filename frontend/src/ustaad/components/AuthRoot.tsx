import { ClerkProvider, useAuth, useClerk, useUser, UserButton } from '@clerk/react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { LogIn, Cloud, CloudOff } from 'lucide-react';
import { selectStorageOwner } from '../services/storage/db';
import { bootstrapAccount, localSnapshot, pushAccount, reconcileAccount } from '../services/accountSync';
import { progressStore } from '../services/progressStore';
import { topicWorkspace } from '../services/topicWorkspace';

type SyncState = 'guest' | 'saved' | 'saving' | 'offline';
const SyncContext = createContext<SyncState>('guest');
const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

function AccountGate({ children }: { children: ReactNode }) {
  const { isLoaded, userId, getToken } = useAuth();
  const { signOut } = useClerk();
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const owner = useRef<string | null | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [sync, setSync] = useState<SyncState>('guest');
  const revision = useRef(0);
  const fingerprint = useRef('');
  const busy = useRef(false);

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
  return <SyncContext.Provider value={sync}>{children}</SyncContext.Provider>;
}

export function AuthRoot({ children }: { children: ReactNode }) {
  if (!key) return <>{children}</>;
  return <ClerkProvider publishableKey={key}><AccountGate>{children}</AccountGate></ClerkProvider>;
}

function SignedInControl() {
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const { openSignIn } = useClerk();
  const sync = useContext(SyncContext);
  if (!isLoaded) return null;
  if (!isSignedIn) return <button type="button" className="u-chip" onClick={() => openSignIn()}>
    <LogIn size={16} aria-hidden="true" /> Sign in
  </button>;
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
    <span title={sync === 'offline' ? 'Cloud sync unavailable; saved on this device' : 'Account sync'}
      aria-label={sync === 'offline' ? 'Cloud sync unavailable' : 'Account sync active'}>
      {sync === 'offline' ? <CloudOff size={16} /> : <Cloud size={16} />}
    </span>
    <span className="u-profile__label">{user?.primaryEmailAddress?.emailAddress}</span>
    <UserButton />
  </span>;
}

export function AccountControl() {
  return key ? <SignedInControl /> : null;
}
