import { firebaseConfig } from './firebase-config.js';

export const DEMO = firebaseConfig.apiKey.startsWith('REPLACE_');
export const FIREBASE_CDN = 'https://www.gstatic.com/firebasejs/13.5.1';
export const DIETS = { veg: 'Veg', nonveg: 'Non-Veg', egg: 'Egg' };

export const $ = (selector, root = document) => root.querySelector(selector);

// Builds DOM nodes without innerHTML, so menu and order text is never parsed as markup.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const dietDot = (vegType) =>
  el('span', { class: `dot dot-${vegType}`, role: 'img', 'aria-label': DIETS[vegType], title: DIETS[vegType] });

export const money = (amount, currency = '₹') => currency + Number(amount).toLocaleString('en-IN');

export function dayKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayRange(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return [start, end];
}

export const formatDate = (date, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  date.toLocaleDateString('en-IN', options);

export const formatTime = (date) => date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

let toastTimer;
export function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 4500);
}

export function normaliseMenu(data) {
  const items = data?.items ?? [];
  return {
    restaurantName: data?.restaurantName || 'Restaurant Name',
    tagline: data?.tagline || '',
    timings: data?.timings || '',
    currency: data?.currency || '₹',
    updatedAt: data?.updatedAt ?? null,
    categories: [...new Set([...(data?.categories ?? []), ...items.map((i) => i.category)])],
    items
  };
}
