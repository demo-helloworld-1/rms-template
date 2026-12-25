import { firebaseConfig, OWNER_EMAIL } from './firebase-config.js';
import { FIREBASE_CDN, dayKey, dayRange } from './common.js';

const [
  { initializeApp },
  { getAuth, GoogleAuthProvider, signInWithPopup, signInAnonymously, signOut: firebaseSignOut },
  { getFirestore, collection, doc, getDocsFromServer, getDoc, setDoc, onSnapshot, query, where, orderBy, limit,
    runTransaction, serverTimestamp, Timestamp },
  { getStorage, ref, uploadBytes, getDownloadURL }
] = await Promise.all(['app', 'auth', 'firestore', 'storage'].map((name) => import(`${FIREBASE_CDN}/firebase-${name}.js`)));

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const menuRef = doc(db, 'config', 'menu');
const staffAccessRef = doc(db, 'private', 'staffAccess');

const isOwner = (user) => user.emailVerified && user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase();

export async function restoreSession() {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  if (!user.isAnonymous) {
    if (isOwner(user)) return { role: 'owner' };
    await firebaseSignOut(auth);
    return null;
  }
  try {
    // Only a session matching today's code may read orders.
    await getDocsFromServer(query(collection(db, 'orders'), limit(1)));
    return { role: 'staff' };
  } catch {
    return null;
  }
}

export async function signInOwner() {
  let result;
  try {
    result = await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(error.code)) return null;
    throw new Error(`Google sign-in failed (${error.code}).`);
  }
  if (!isOwner(result.user)) {
    await firebaseSignOut(auth);
    throw new Error(`${result.user.email} is not the owner account for this restaurant.`);
  }
  return { role: 'owner' };
}

export async function signInStaff(code) {
  // Reuses the anonymous account after a wrong code; new accounts are rate limited.
  if (!auth.currentUser?.isAnonymous) await signInAnonymously(auth);
  try {
    await setDoc(doc(db, 'staff_sessions', auth.currentUser.uid), { code, createdAt: serverTimestamp() });
  } catch (error) {
    if (error.code === 'permission-denied') throw new Error('That code is wrong or has expired.');
    throw new Error('Could not sign in. Check your connection and try again.');
  }
  return { role: 'staff' };
}

export const signOut = () => firebaseSignOut(auth);

export function watchMenu(onMenu, onError) {
  return onSnapshot(menuRef, (snapshot) => {
    // An empty cache is not proof that the menu is missing.
    if (!snapshot.exists() && snapshot.metadata.fromCache) return;
    onMenu(snapshot.exists() ? snapshot.data() : null);
  }, onError);
}

// Read-modify-write in a transaction so two devices can't overwrite each other's edits.
export function updateMenu(change) {
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(menuRef);
    const next = change(snapshot.exists() ? snapshot.data() : null);
    transaction.set(menuRef, { ...next, updatedAt: new Date().toISOString() });
  });
}

export async function uploadPhoto(itemId, blob) {
  const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const target = ref(getStorage(app), `menu/${itemId}.${extension}`);
  await uploadBytes(target, blob, { contentType: blob.type, cacheControl: 'public, max-age=604800' });
  return getDownloadURL(target);
}

export async function createBill(bill, firstNumber) {
  const day = dayKey();
  for (let attempt = 1; ; attempt++) {
    try {
      // Order ids are "<day>-<bill number>", so two counters can never claim the same number.
      return await runTransaction(db, async (transaction) => {
        let billNumber = firstNumber;
        let target;
        for (;;) {
          target = doc(db, 'orders', `${day}-${billNumber}`);
          if (!(await transaction.get(target)).exists()) break;
          billNumber++;
        }
        transaction.set(target, { ...bill, billNumber, createdBy: auth.currentUser.uid, createdAt: serverTimestamp() });
        return { ...bill, billNumber, createdAt: new Date() };
      });
    } catch (error) {
      // Staff can't overwrite bills, so losing a race also surfaces as permission-denied.
      if (error.code !== 'permission-denied' || attempt === 3) throw error;
    }
  }
}

export function watchBills(date, onBills, onError) {
  const [start, end] = dayRange(date);
  const todays = query(collection(db, 'orders'),
    where('createdAt', '>=', Timestamp.fromDate(start)),
    where('createdAt', '<', Timestamp.fromDate(end)),
    orderBy('createdAt', 'desc'));
  return onSnapshot(todays, (snapshot) => {
    onBills(snapshot.docs.map((d) => {
      const data = d.data({ serverTimestamps: 'estimate' });
      return { ...data, createdAt: data.createdAt.toDate() };
    }));
  }, onError);
}

export async function getStaffAccess() {
  const snapshot = await getDoc(staffAccessRef);
  if (!snapshot.exists()) return null;
  const { code, expiresAt } = snapshot.data();
  return { code, expiresAt: expiresAt.toDate() };
}

export async function saveStaffAccess({ code, expiresAt }) {
  await setDoc(staffAccessRef, { code, expiresAt: Timestamp.fromDate(expiresAt) });
}
