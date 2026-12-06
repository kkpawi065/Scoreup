import { getApps, getApp, initializeApp } from 'firebase/app';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  Firestore
} from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth } from './googleAuth';

/**
 * Cloud sync (Firestore) so web and mobile show the same data.
 *
 * Layout: users/{uid}/sync/{key}            -> { rev, n, deviceId, updatedAt }
 *         users/{uid}/sync/{key}__{index}   -> { rev, data }   (JSON text, chunked < 1 MiB per doc)
 * Conflict policy: last write wins. On the very first snapshot the cloud copy wins over
 * local data; keys that do not exist in the cloud yet are seeded from this device.
 */

const CHUNK_SIZE = 200_000; // chars; Thai text is up to 3 bytes/char, so < 1 MiB per document
const PUSH_DEBOUNCE_MS = 1500;
const DEVICE_ID = `dev-${Math.random().toString(36).slice(2, 10)}`;

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
let db: Firestore | null = null;
function getDb(): Firestore {
  if (!db) {
    db = (firebaseConfig as any).firestoreDatabaseId
      ? getFirestore(app, (firebaseConfig as any).firestoreDatabaseId)
      : getFirestore(app);
  }
  return db;
}

export type SyncStatus = 'off' | 'signed-out' | 'connecting' | 'synced' | 'error';

export interface SyncSlice<T = any> {
  key: string;
  value: T;
  apply: (remote: T) => void;
  /** Upload this slice automatically when the cloud has none yet. Default false, so a device that only holds
   *  mock/default data never overwrites real data from another device. */
  seedIfMissing?: boolean;
}

interface RemoteMeta { rev: string; n: number; }

export function useCloudSync(enabled: boolean, slices: SyncSlice[]): { status: SyncStatus; error: string; user: User | null; uploadAll: () => void } {
  const [status, setStatus] = useState<SyncStatus>('off');
  const [error, setError] = useState('');
  const [user, setUser] = useState<User | null>(null);

  const slicesRef = useRef(slices);
  slicesRef.current = slices;
  // Last JSON known to be identical to the cloud copy, per key (prevents echo loops).
  const lastSyncedRef = useRef<Record<string, string>>({});
  const remoteMetaRef = useRef<Record<string, RemoteMeta>>({});
  const readyRef = useRef(false);
  const prevValuesRef = useRef<Record<string, any>>({});
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    if (!enabled) { setStatus('off'); return; }
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) setStatus('signed-out');
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !user) return;
    readyRef.current = false;
    lastSyncedRef.current = {};
    remoteMetaRef.current = {};
    setStatus('connecting');
    setError('');

    const col = collection(getDb(), 'users', user.uid, 'sync');
    const unsub = onSnapshot(
      col,
      { includeMetadataChanges: false },
      (snap) => {
        const docs = new Map<string, any>();
        snap.forEach((d) => docs.set(d.id, d.data()));
        const first = !readyRef.current;

        for (const slice of slicesRef.current) {
          const meta = docs.get(slice.key) as { rev: string; n: number } | undefined;
          if (!meta) continue;
          remoteMetaRef.current[slice.key] = { rev: meta.rev, n: meta.n };
          let text = '';
          let complete = true;
          for (let i = 0; i < meta.n; i++) {
            const part = docs.get(`${slice.key}__${i}`);
            if (!part || part.rev !== meta.rev) { complete = false; break; }
            text += part.data;
          }
          if (!complete) continue;
          if (lastSyncedRef.current[slice.key] === text) continue;
          lastSyncedRef.current[slice.key] = text;
          try {
            slice.apply(JSON.parse(text));
          } catch (e) {
            console.error('cloudSync: bad remote data for', slice.key, e);
          }
        }

        if (first) {
          readyRef.current = true;
          for (const sl of slicesRef.current) prevValuesRef.current[sl.key] = sl.value;
          // Seed only slices that opt in (settings that differ from defaults).
          for (const slice of slicesRef.current) {
            if (!docs.has(slice.key) && slice.seedIfMissing) schedulePush(slice.key, 0);
          }
        }
        setStatus('synced');
      },
      (err) => {
        console.error('cloudSync snapshot error', err);
        setError(err?.code === 'permission-denied'
          ? 'permission-denied (ต้อง deploy firestore.rules)'
          : String(err?.message || err));
        setStatus('error');
      }
    );
    return () => {
      unsub();
      Object.values(timersRef.current).forEach(clearTimeout);
      timersRef.current = {};
      readyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, user?.uid]);

  function schedulePush(key: string, delay = PUSH_DEBOUNCE_MS) {
    if (timersRef.current[key]) clearTimeout(timersRef.current[key]);
    timersRef.current[key] = setTimeout(() => { void push(key); }, delay);
  }

  async function push(key: string) {
    const u = auth.currentUser;
    const slice = slicesRef.current.find((s) => s.key === key);
    if (!u || !slice) return;
    const text = JSON.stringify(slice.value);
    if (lastSyncedRef.current[key] === text) return;
    const chunks: string[] = [];
    for (let i = 0; i < text.length; i += CHUNK_SIZE) chunks.push(text.slice(i, i + CHUNK_SIZE));
    if (chunks.length === 0) chunks.push('');
    const rev = `${Date.now()}-${DEVICE_ID}`;
    try {
      const batch = writeBatch(getDb());
      const base = ['users', u.uid, 'sync'] as const;
      chunks.forEach((data, i) => batch.set(doc(getDb(), ...base, `${key}__${i}`), { rev, data }));
      const oldN = remoteMetaRef.current[key]?.n || 0;
      for (let i = chunks.length; i < oldN; i++) batch.delete(doc(getDb(), ...base, `${key}__${i}`));
      batch.set(doc(getDb(), ...base, key), { rev, n: chunks.length, deviceId: DEVICE_ID, updatedAt: serverTimestamp() });
      await batch.commit();
      lastSyncedRef.current[key] = text;
      remoteMetaRef.current[key] = { rev, n: chunks.length };
    } catch (e: any) {
      console.error('cloudSync push failed', key, e);
      setError(String(e?.code || e?.message || e));
      setStatus('error');
    }
  }

  // Push local edits (debounced) once the first cloud snapshot has been applied.
  const signature = slices.map((s) => s.key).join(',');
  useEffect(() => {
    if (!enabled || !user || !readyRef.current) return;
    for (const slice of slicesRef.current) {
      // Only slices the user actually changed on this device are pushed (never untouched defaults/mock data).
      if (prevValuesRef.current[slice.key] === slice.value) continue;
      prevValuesRef.current[slice.key] = slice.value;
      if (JSON.stringify(slice.value) !== lastSyncedRef.current[slice.key]) schedulePush(slice.key);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, user?.uid, signature, ...slices.map((s) => s.value)]);

  const uploadAll = () => {
    for (const slice of slicesRef.current) { lastSyncedRef.current[slice.key] = ''; void push(slice.key); }
  };

  return { status, error, user, uploadAll };
}
