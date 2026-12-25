import { firebaseConfig } from './firebase-config.js';
import { $, DEMO, FIREBASE_CDN, dietDot, el, money, normaliseMenu } from './common.js';

const state = { menu: null, diet: 'all', search: '' };
const list = $('#dish-list');
const tabs = $('#tabs');

async function fetchMenu() {
  if (DEMO) {
    const { readDemoMenu } = await import('./demo-data.js');
    return readDemoMenu();
  }
  // Firestore Lite keeps the public page small: one read, no listeners.
  const [{ initializeApp }, { getFirestore, doc, getDoc }] = await Promise.all([
    import(`${FIREBASE_CDN}/firebase-app.js`),
    import(`${FIREBASE_CDN}/firebase-firestore-lite.js`)
  ]);
  const snapshot = await getDoc(doc(getFirestore(initializeApp(firebaseConfig)), 'config', 'menu'));
  return snapshot.exists() ? snapshot.data() : null;
}

function dishRow(item) {
  const soldOut = item.available === false;
  return el('article', { class: `dish${item.image ? ' has-photo' : ''}${soldOut ? ' sold-out' : ''}` },
    item.image && el('img', { class: 'dish-photo', src: item.image, alt: item.name, loading: 'lazy', width: 72, height: 72 }),
    el('div', { class: 'dish-details' },
      el('h3', {}, dietDot(item.vegType), item.name),
      item.description && el('p', {}, item.description)),
    el('div', { class: 'dish-price' },
      el('strong', {}, money(item.price, state.menu.currency)),
      soldOut && el('span', { class: 'badge' }, 'Sold Out')));
}

function visibleSections() {
  const term = state.search.trim().toLowerCase();
  const matches = (item) =>
    (state.diet === 'all' || item.vegType === state.diet) &&
    (!term || `${item.name} ${item.description ?? ''}`.toLowerCase().includes(term));

  return state.menu.categories
    .map((name, index) => ({ name, index, items: state.menu.items.filter((i) => i.category === name && matches(i)) }))
    .filter((section) => section.items.length);
}

function render() {
  const sections = visibleSections();

  tabs.replaceChildren(...sections.map((s) =>
    el('button', { type: 'button', 'data-target': `category-${s.index}`, onclick: () => jumpTo(`category-${s.index}`) }, s.name)));

  list.replaceChildren(...sections.map((s) =>
    el('section', { class: 'menu-section', id: `category-${s.index}` },
      el('div', { class: 'section-heading' },
        el('h2', {}, s.name),
        el('span', { class: 'rule' }),
        el('span', { class: 'section-number' }, String(s.index + 1).padStart(2, '0'))),
      s.items.map(dishRow))));

  if (!sections.length) {
    list.replaceChildren(el('p', { class: 'empty' },
      state.menu.items.length ? 'No dishes match your search.' : 'The menu is being prepared. Please check back soon.'));
  }
  highlightTab();
}

function jumpTo(id) {
  document.getElementById(id).scrollIntoView({ behavior: 'smooth' });
}

function highlightTab() {
  const sections = [...list.querySelectorAll('.menu-section')];
  if (!sections.length) return;
  const offset = $('#controls').offsetHeight + 24;
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2 && window.scrollY > 0;
  const current = atBottom ? sections.at(-1) : sections.filter((s) => s.getBoundingClientRect().top <= offset).at(-1) ?? sections[0];
  for (const tab of tabs.children) tab.classList.toggle('active', tab.dataset.target === current.id);
}

function showHeader() {
  const { restaurantName, tagline, timings } = state.menu;
  document.title = `${restaurantName} — Menu`;
  $('#restaurant-name').textContent = restaurantName;
  for (const [id, text] of [['#tagline', tagline], ['#timings', timings]]) {
    $(id).textContent = text;
    $(id).hidden = !text;
  }
}

$('#search').addEventListener('input', (event) => {
  state.search = event.target.value;
  if (state.menu) render();
});

$('#diet-filters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-diet]');
  if (!button) return;
  state.diet = button.dataset.diet;
  for (const other of $('#diet-filters').children) other.setAttribute('aria-pressed', String(other === button));
  if (state.menu) render();
});

window.addEventListener('scroll', highlightTab, { passive: true });
new ResizeObserver(([entry]) => {
  document.documentElement.style.setProperty('--controls-height', `${entry.target.offsetHeight}px`);
}).observe($('#controls'));

async function load() {
  try {
    state.menu = normaliseMenu(await fetchMenu());
    showHeader();
    render();
  } catch (error) {
    console.error(error);
    list.replaceChildren(el('p', { class: 'empty' }, 'Could not load the menu. ',
      el('button', { type: 'button', class: 'btn btn-outline', onclick: load }, 'Try again')));
  }
}

$('#demo-note').hidden = !DEMO;
load();
