// Same interface as backend-firebase.js, stored in localStorage. It is for previewing
// the site only: there is no real authentication or protection here.
import { dayKey } from './common.js';
import { DEMO_MENU_KEY, readDemoMenu } from './demo-data.js';

const KEYS = { orders: 'rbs.demo.orders', staff: 'rbs.demo.staff', session: 'rbs.demo.session' };
const read = (key, fallback = null) => JSON.parse(localStorage.getItem(key)) ?? fallback;
const listeners = new Set();

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
  listeners.forEach((notify) => notify());
}
window.addEventListener('storage', () => listeners.forEach((notify) => notify()));

function watch(emit) {
  listeners.add(emit);
  queueMicrotask(emit);
  return () => listeners.delete(emit);
}

const denied = () => Object.assign(new Error('Session expired.'), { code: 'permission-denied' });

const codeIsValid = (code) => {
  const access = read(KEYS.staff);
  return access?.code === code && new Date(access.expiresAt) > new Date();
};

const allowed = () => {
  const session = read(KEYS.session);
  return session?.role === 'owner' || (session?.role === 'staff' && codeIsValid(session.code));
};

export async function restoreSession() {
  return allowed() ? { role: read(KEYS.session).role } : null;
}

export async function signInOwner() {
  write(KEYS.session, { role: 'owner' });
  return { role: 'owner' };
}

export async function signInStaff(code) {
  if (!codeIsValid(code)) throw new Error('That code is wrong or has expired.');
  write(KEYS.session, { role: 'staff', code });
  return { role: 'staff' };
}

export async function signOut() {
  localStorage.removeItem(KEYS.session);
}

export const watchMenu = (onMenu) => watch(() => onMenu(readDemoMenu()));

export async function updateMenu(change) {
  write(DEMO_MENU_KEY, { ...change(readDemoMenu()), updatedAt: new Date().toISOString() });
}

export function uploadPhoto(itemId, blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function createBill(bill, firstNumber) {
  if (!allowed()) throw denied();
  const orders = read(KEYS.orders, []);
  const taken = new Set(orders.filter((o) => dayKey(new Date(o.createdAt)) === dayKey()).map((o) => o.billNumber));
  let billNumber = firstNumber;
  while (taken.has(billNumber)) billNumber++;
  const saved = { ...bill, billNumber, createdAt: new Date() };
  write(KEYS.orders, [...orders, saved]);
  return saved;
}

export function watchBills(date, onBills, onError) {
  return watch(() => {
    if (!allowed()) return onError(denied());
    onBills(read(KEYS.orders, [])
      .map((o) => ({ ...o, createdAt: new Date(o.createdAt) }))
      .filter((o) => dayKey(o.createdAt) === dayKey(date))
      .sort((a, b) => b.createdAt - a.createdAt));
  });
}

export async function getStaffAccess() {
  const access = read(KEYS.staff);
  return access && { code: access.code, expiresAt: new Date(access.expiresAt) };
}

export async function saveStaffAccess(access) {
  write(KEYS.staff, access);
}
