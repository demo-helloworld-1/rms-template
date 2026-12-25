// Portal entry point: sign-in, role-based navigation and the daily staff code.
import { backend } from './backend.js';
import { $, DEMO, dayKey, el, formatDate, formatTime, normaliseMenu, toast } from './common.js';
import { initBilling } from './admin-billing.js';
import { initMenuManager } from './admin-menu.js';

const NOTICE_KEY = 'rbs.notice';
let role = null;
let today = dayKey();
let staffAccess = null;

async function endStaffSession(notice) {
  sessionStorage.setItem(NOTICE_KEY, notice);
  await backend.signOut();
  location.reload();
}

function onError(error, message) {
  console.error(error);
  if (error.code === 'permission-denied' && role === 'staff') {
    endStaffSession('Your staff session has ended. Ask the owner for the current code.');
    return;
  }
  toast(error.code === 'permission-denied' ? `${message} You don’t have permission.` : `${message} Check your connection and try again.`);
}

const billing = initBilling({ onError });
const menuManager = initMenuManager({ onError });

function showDates() {
  const long = `${formatDate(new Date(), { weekday: 'short' })}, ${formatDate(new Date())}`.toUpperCase();
  document.querySelectorAll('[data-today-long]').forEach((node) => { node.textContent = long; });
  document.querySelectorAll('[data-today]').forEach((node) => { node.textContent = formatDate(new Date()); });
}

function applyMenu(data) {
  const menu = normaliseMenu(data);
  document.title = `${menu.restaurantName} — Restaurant Portal`;
  document.querySelectorAll('[data-restaurant-name]').forEach((node) => { node.textContent = menu.restaurantName; });
  billing.setMenu(menu);
  menuManager.setMenu(menu);
}

// ---------- Staff code ----------

function newStaffCode(previous) {
  let code;
  do {
    code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  } while (code === previous);
  const expiresAt = new Date();
  expiresAt.setHours(23, 59, 59, 999);
  return { code, expiresAt };
}

const isActive = (access) => Boolean(access) && access.expiresAt > new Date();

function renderStaffCode() {
  const active = isActive(staffAccess);
  $('#code-digits').replaceChildren(...[...(active ? staffAccess.code : '––––––')].map((digit) => el('span', {}, digit)));
  $('#code-status').textContent = active ? 'Active' : 'No active code';
  $('#code-status').classList.toggle('inactive', !active);
  $('#code-expiry').textContent = active ? `Valid until ${formatTime(staffAccess.expiresAt)} tonight` : 'Generate a code for today';
}

async function loadStaffCode() {
  try {
    staffAccess = await backend.getStaffAccess();
    renderStaffCode();
  } catch (error) {
    onError(error, 'Could not load the staff code.');
  }
}

$('#new-code').addEventListener('click', async (event) => {
  if (isActive(staffAccess) && !confirm('Replace today’s code? Staff signed in with the old code will lose access.')) return;
  event.target.disabled = true;
  try {
    const next = newStaffCode(staffAccess?.code);
    await backend.saveStaffAccess(next);
    staffAccess = next;
    renderStaffCode();
    toast('New staff code is active.');
  } catch (error) {
    onError(error, 'Could not create a new code.');
  } finally {
    event.target.disabled = false;
  }
});

// ---------- Navigation ----------

function route() {
  if (!role) return;
  const requested = location.hash.slice(1);
  // "#current-bill" is an in-page link inside Quick Billing.
  const view = role === 'owner' && ['menu', 'code'].includes(requested) ? requested : 'billing';
  for (const name of ['billing', 'menu', 'code']) $(`#view-${name}`).hidden = name !== view;
  for (const tab of $('#portal-tabs').children) {
    tab.toggleAttribute('aria-current', tab.dataset.view === view);
  }
  if (view === 'code') loadStaffCode();
}

function enterPortal(session) {
  role = session.role;
  $('#login').hidden = true;
  $('#portal').hidden = false;
  $('#session-label').textContent = role === 'owner' ? 'Owner session' : 'Staff session';
  document.querySelectorAll('[data-owner]').forEach((node) => { node.hidden = role !== 'owner'; });
  route();
  billing.start();
}

// ---------- Login ----------

const codeInput = $('#code-input');
const digits = Array.from({ length: 6 }, (_, i) => el('input', {
  inputmode: 'numeric', maxlength: 1, placeholder: '–', 'aria-label': `Digit ${i + 1}`,
  autocomplete: i === 0 ? 'one-time-code' : 'off'
}));
codeInput.append(...digits);

function fillDigits(start, text) {
  const values = text.replace(/\D/g, '').slice(0, 6 - start);
  [...values].forEach((value, i) => { digits[start + i].value = value; });
  digits[Math.min(start + values.length, 5)].focus();
}

digits.forEach((input, index) => {
  input.addEventListener('input', () => {
    const typed = input.value;
    input.value = '';
    fillDigits(index, typed);
  });
  input.addEventListener('paste', (event) => {
    event.preventDefault();
    fillDigits(index, event.clipboardData.getData('text'));
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Backspace' && !input.value && index > 0) {
      digits[index - 1].value = '';
      digits[index - 1].focus();
      event.preventDefault();
    }
  });
  input.addEventListener('focus', () => input.select());
});

function showLoginError(message) {
  $('#login-error').textContent = message;
  $('#login-error').hidden = !message;
}

async function attemptLogin(button, login) {
  showLoginError('');
  button.disabled = true;
  try {
    const session = await login();
    if (session) enterPortal(session);
  } catch (error) {
    showLoginError(error.message);
  } finally {
    button.disabled = false;
  }
}

$('#owner-login').addEventListener('click', (event) => attemptLogin(event.currentTarget, backend.signInOwner));

$('#staff-login').addEventListener('submit', (event) => {
  event.preventDefault();
  const code = digits.map((d) => d.value).join('');
  if (code.length !== 6) return showLoginError('Enter all 6 digits.');
  attemptLogin(event.submitter ?? $('#staff-login button'), () => backend.signInStaff(code));
});

async function showLogin() {
  $('#login').hidden = false;
  const notice = sessionStorage.getItem(NOTICE_KEY);
  sessionStorage.removeItem(NOTICE_KEY);
  if (notice) showLoginError(notice);
  if (DEMO) {
    let access = await backend.getStaffAccess();
    if (!isActive(access)) {
      access = newStaffCode();
      await backend.saveStaffAccess(access);
    }
    $('#login-demo').textContent = `Demo mode: the Google button signs you in as owner. Today’s staff code is ${access.code}.`;
    $('#login-demo').hidden = false;
  }
}

$('#sign-out').addEventListener('click', async () => {
  await backend.signOut();
  location.reload();
});

window.addEventListener('hashchange', route);

// A tablet left open overnight must move on to the new day.
setInterval(() => {
  if (dayKey() === today) return;
  today = dayKey();
  showDates();
  if (role === 'staff') endStaffSession('The daily code expired at midnight. Ask the owner for today’s code.');
  else if (role === 'owner') {
    billing.start();
    route();
  }
}, 30_000);

$('#demo-bar').hidden = !DEMO;
showDates();
backend.watchMenu(applyMenu, (error) => onError(error, 'Could not load the menu.'));
try {
  const session = await backend.restoreSession();
  if (session) enterPortal(session);
  else await showLogin();
} catch (error) {
  console.error(error);
  await showLogin();
}
$('#page-status').hidden = true;
