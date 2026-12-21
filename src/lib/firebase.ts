import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFirebase() {
  return signOut(auth);
}

export interface CloudStudentProfile {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: string;
  preferredLevel: string;
  bio: string;
}

const inFlightProfileSync = new Map<string, Promise<void>>();

export async function upsertStudentProfile(profile: CloudStudentProfile): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== profile.uid || !currentUser.emailVerified) {
    return;
  }

  const existingPromise = inFlightProfileSync.get(profile.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = async (): Promise<void> => {
    const profilePath = `users/${profile.uid}/private/profile`;
    const ref = doc(db, 'users', profile.uid, 'private', 'profile');
    const cleanDisplayName = (profile.displayName || '').trim().slice(0, 80) || 'Student';
    const cleanEmail = (currentUser.email || profile.email || '').trim().slice(0, 120);
    const rawLang = (profile.preferredLanguage || 'en').trim().slice(0, 12);
    const cleanLanguage = rawLang.length >= 2 ? rawLang : 'en';
    const cleanLevel = (profile.preferredLevel || 'High School').trim().slice(0, 40);
    const cleanBio = (profile.bio || '').trim().slice(0, 300);

    if (cleanEmail.length < 3) return;

    let currentOp: OperationType = OperationType.GET;
    try {
      await runTransaction(db, async (tx) => {
        currentOp = OperationType.GET;
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          currentOp = OperationType.CREATE;
          tx.set(ref, {
            uid: profile.uid,
            displayName: cleanDisplayName,
            email: cleanEmail,
            preferredLanguage: cleanLanguage,
            preferredLevel: cleanLevel,
            bio: cleanBio,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data();
          const unchanged =
            data.displayName === cleanDisplayName &&
            data.preferredLanguage === cleanLanguage &&
            data.preferredLevel === cleanLevel &&
            data.bio === cleanBio;
          if (unchanged) return;
          currentOp = OperationType.UPDATE;
          tx.update(ref, {
            displayName: cleanDisplayName,
            preferredLanguage: cleanLanguage,
            preferredLevel: cleanLevel,
            bio: cleanBio,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      handleFirestoreError(error, currentOp, profilePath);
    }
  };

  const promise = run().finally(() => {
    inFlightProfileSync.delete(profile.uid);
  });
  inFlightProfileSync.set(profile.uid, promise);
  return promise;
}

export async function saveProjectToCloud(
  uid: string,
  projectId: string,
  project: { type: string; title: string; content: string },
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'projects', projectId), {
      ownerId: uid,
      type: project.type,
      title: project.title.slice(0, 140),
      content: project.content.slice(0, 20000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listCloudProjects(uid: string) {
  const path = `users/${uid}/projects`;
  try {
    const q = query(collection(db, 'users', uid, 'projects'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCloudProject(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncReadingProgress(
  uid: string,
  bookId: string,
  data: { bookmarked: boolean; chapterIndex: number; percent: number },
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) {
    return;
  }
  const safeBookId = bookId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const path = `users/${uid}/reading/${safeBookId}`;
  const ref = doc(db, 'users', uid, 'reading', safeBookId);
  let currentOp: OperationType = OperationType.GET;
  try {
    await runTransaction(db, async (tx) => {
      currentOp = OperationType.GET;
      const snap = await tx.get(ref);
      const bookmarked = Boolean(data.bookmarked);
      const chapterIndex = Math.max(0, Math.round(data.chapterIndex));
      const percent = Math.min(100, Math.max(0, Math.round(data.percent)));
      if (!snap.exists()) {
        currentOp = OperationType.CREATE;
        tx.set(ref, {
          ownerId: uid,
          bookId: safeBookId,
          bookmarked,
          chapterIndex,
          percent,
          updatedAt: serverTimestamp(),
        });
      } else {
        currentOp = OperationType.UPDATE;
        tx.update(ref, {
          bookmarked,
          chapterIndex,
          percent,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, currentOp, path);
  }
}
