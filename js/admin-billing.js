// Quick bill builder, receipt / KOT printing and the daily sales summary.
import { backend } from './backend.js';
import { $, dayKey, dietDot, el, formatDate, formatTime, money, normaliseMenu, toast } from './common.js';

const TABLE_COUNT = 20;

export function initBilling({ onError }) {
  const state = {
    menu: normaliseMenu(null),
    cart: new Map(),
    orderType: 'Dine-In',
    table: '',
    category: 'all',
    search: '',
    saving: false,
    todayBills: [],
    // Set only while the owner is looking at an earlier day.
    history: null
  };
  let stopToday = null;
  let stopHistory = null;

  const price = (amount) => money(amount, state.menu.currency);
  const cartLines = () => [...state.cart.values()];
  const total = () => Math.round(cartLines().reduce((sum, l) => sum + l.price * l.qty, 0) * 100) / 100;
  const nextNumber = () => Math.max(0, ...state.todayBills.map((b) => b.billNumber)) + 1;

  // ---------- Catalog ----------

  function changeQuantity(item, delta) {
    if (state.saving) return;
    const qty = (state.cart.get(item.id)?.qty ?? 0) + delta;
    if (qty <= 0) state.cart.delete(item.id);
    else state.cart.set(item.id, { id: item.id, name: item.name, price: item.price, qty });
    renderBill();
  }

  function dishTile(item) {
    const soldOut = item.available === false;
    return el('button', { type: 'button', class: 'tile', disabled: soldOut, onclick: () => changeQuantity(item, 1) },
      el('span', { class: 'tile-top' },
        el('span', { class: 'tile-category' },
          soldOut ? el('span', { class: 'dot' }) : dietDot(item.vegType),
          soldOut ? 'Sold out' : item.category),
        soldOut ? el('span', {}, '—') : el('span', { class: 'tile-add' }, el('img', { src: 'assets/icons/add.svg', alt: 'Add' }))),
      el('span', { class: 'tile-bottom' }, el('span', {}, item.name), el('span', {}, price(item.price))));
  }

  function renderCatalog() {
    const { menu } = state;
    if (state.category !== 'all' && !menu.categories.includes(state.category)) state.category = 'all';
    $('#catalog-categories').replaceChildren(...['all', ...menu.categories].map((name) =>
      el('button', {
        type: 'button', 'aria-pressed': String(state.category === name),
        onclick: () => { state.category = name; renderCatalog(); }
      }, name === 'all' ? 'All dishes' : name)));

    const term = state.search.trim().toLowerCase();
    const items = menu.categories
      .flatMap((c) => menu.items.filter((i) => i.category === c))
      .filter((i) => (state.category === 'all' || i.category === state.category) && i.name.toLowerCase().includes(term));
    $('#dish-grid').replaceChildren(...items.map(dishTile));
    if (!items.length) $('#dish-grid').append(el('p', { class: 'empty' }, 'No dishes found.'));
    $('#available-count').textContent = `${menu.items.filter((i) => i.available !== false).length} available`;
  }

  // ---------- Current bill ----------

  function billLine(line) {
    const step = (delta, label, symbol) => el('button', {
      type: 'button', 'aria-label': `${label} ${line.name}`, onclick: () => changeQuantity(line, delta)
    }, symbol);
    return el('li', {},
      el('div', { class: 'line-name' }, el('strong', {}, line.name), el('small', {}, `${price(line.price)} each`)),
      el('div', { class: 'stepper' }, step(-1, 'Remove one', '−'), el('span', {}, String(line.qty)), step(1, 'Add one', '+')),
      el('strong', { class: 'line-total' }, price(line.price * line.qty)));
  }

  function renderBill() {
    const lines = cartLines();
    const count = lines.reduce((sum, l) => sum + l.qty, 0);
    $('#bill-number').textContent = `BILL #${String(nextNumber()).padStart(3, '0')}`;
    $('#bill-lines').replaceChildren(...(lines.length
      ? lines.map(billLine)
      : [el('li', { class: 'empty' }, 'Tap a dish to add it to the bill.')]));
    $('#item-count').textContent = `${count} ${count === 1 ? 'item' : 'items'}`;
    $('#bill-total').textContent = price(total());
    $('#table-select').hidden = state.orderType === 'Parcel';
    $('#table-select').value = state.table;
    for (const button of $('#order-type').children) {
      button.setAttribute('aria-pressed', String(button.dataset.type === state.orderType));
    }
    for (const id of ['#save-bill', '#print-kot', '#clear-bill']) $(id).disabled = !lines.length || state.saving;
    $('#save-bill span').textContent = state.saving ? 'Saving…' : 'Save & Print Bill';
    $('#view-bill').hidden = !lines.length;
    $('#view-bill').textContent = `${count} ${count === 1 ? 'item' : 'items'} · ${price(total())} · View bill ↓`;
  }

  function draftBill() {
    return {
      orderType: state.orderType,
      table: state.orderType === 'Parcel' ? '' : state.table,
      items: cartLines().map((l) => ({ ...l })),
      total: total()
    };
  }

  const orderLabel = (bill) => (bill.orderType === 'Parcel' ? 'Parcel' : bill.table || 'Dine-In');

  // ---------- Printing ----------

  function print(bill, { kot = false } = {}) {
    const number = bill.billNumber ? `#${String(bill.billNumber).padStart(3, '0')}` : '';
    const when = bill.createdAt ?? new Date();
    $('#receipt').replaceChildren(
      el('h1', {}, kot ? 'KITCHEN ORDER' : state.menu.restaurantName),
      el('p', { class: 'receipt-meta' }, [number && `Bill ${number}`, orderLabel(bill)].filter(Boolean).join('  ·  ')),
      el('p', { class: 'receipt-meta' }, `${formatDate(when)}, ${formatTime(when)}`),
      el('table', {},
        el('thead', {}, el('tr', {}, el('th', {}, 'Item'), el('th', {}, 'Qty'), !kot && el('th', {}, 'Amount'))),
        el('tbody', {}, bill.items.map((l) => el('tr', {},
          el('td', {}, l.name, !kot && el('small', {}, `${price(l.price)} each`)),
          el('td', {}, String(l.qty)),
          !kot && el('td', {}, price(l.price * l.qty)))))),
      !kot && el('p', { class: 'receipt-total' }, el('span', {}, 'TOTAL'), el('span', {}, price(bill.total))),
      !kot && el('p', { class: 'receipt-thanks' }, 'Thank you! Visit again.'));
    window.print();
  }

  // ---------- Sales summary and ledger ----------

  function renderSales() {
    const past = state.history;
    const bills = past ? past.bills : state.todayBills;
    const parcels = bills.filter((b) => b.orderType === 'Parcel').length;
    $('#sales-title').textContent = past ? `Sales on ${formatDate(past.date)}` : 'Today’s sales';
    $('#recent-title').textContent = past ? 'Bills' : 'Recent bills';
    $('#sales-total').textContent = price(bills.reduce((sum, b) => sum + b.total, 0));
    $('#sales-count').textContent = `${bills.length} ${bills.length === 1 ? 'bill' : 'bills'} closed`;
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    $('#sales-split').textContent = `${plural(bills.length - parcels, 'table order')}  ·  ${plural(parcels, 'parcel order')}`;
    $('#bill-rows').replaceChildren(...bills.map((bill) => el('tr', {},
      el('td', {}, el('strong', {}, `#${String(bill.billNumber).padStart(3, '0')}`)),
      el('td', {}, orderLabel(bill)),
      el('td', {}, formatTime(bill.createdAt)),
      el('td', { class: 'num' }, el('strong', {}, price(bill.total))),
      el('td', { class: 'num' }, el('button', {
        type: 'button', class: 'btn btn-outline btn-small',
        'aria-label': `Re-print bill ${bill.billNumber}`, onclick: () => print(bill)
      }, 'Print')))));
    if (!bills.length) {
      $('#bill-rows').append(el('tr', {}, el('td', { colspan: 5, class: 'empty' }, past ? 'No bills on this day.' : 'No bills yet today.')));
    }
  }

  function watch(date, apply) {
    return backend.watchBills(date, apply, (error) => onError(error, 'Could not load bills.'));
  }

  function showDay(value) {
    stopHistory?.();
    stopHistory = null;
    state.history = null;
    if (value && value !== dayKey()) {
      const date = new Date(`${value}T00:00:00`);
      state.history = { date, bills: [] };
      stopHistory = watch(date, (bills) => { state.history.bills = bills; renderSales(); });
    }
    renderSales();
  }

  // ---------- Events ----------

  $('#table-select').append(
    el('option', { value: '' }, 'No table'),
    ...Array.from({ length: TABLE_COUNT }, (_, i) => {
      const name = `Table ${String(i + 1).padStart(2, '0')}`;
      return el('option', { value: name }, name);
    }));
  $('#table-select').addEventListener('change', (e) => { state.table = e.target.value; });
  $('#order-type').addEventListener('click', (event) => {
    const button = event.target.closest('[data-type]');
    if (!button || state.saving) return;
    state.orderType = button.dataset.type;
    renderBill();
  });
  $('#catalog-search').addEventListener('input', (e) => { state.search = e.target.value; renderCatalog(); });
  $('#clear-bill').addEventListener('click', () => { state.cart.clear(); renderBill(); });
  $('#print-kot').addEventListener('click', () => print(draftBill(), { kot: true }));
  $('#view-bill').addEventListener('click', (event) => {
    event.preventDefault();
    $('#current-bill').scrollIntoView({ behavior: 'smooth' });
  });
  $('#bill-date').addEventListener('change', (e) => showDay(e.target.value));
  $('#save-bill').addEventListener('click', async () => {
    if (!state.cart.size || state.saving) return;
    const bill = draftBill();
    state.saving = true;
    renderBill();
    let saved;
    try {
      saved = await backend.createBill(bill, nextNumber());
      state.cart.clear();
      state.table = '';
    } catch (error) {
      onError(error, 'The bill was not saved.');
    } finally {
      state.saving = false;
      renderBill();
    }
    if (saved) {
      toast(`Bill #${String(saved.billNumber).padStart(3, '0')} saved.`);
      print(saved);
    }
  });

  renderBill();

  return {
    setMenu(menu) {
      state.menu = menu;
      // Keep the open bill in step with price and Sold Out changes made elsewhere.
      const removed = [];
      for (const [id, line] of state.cart) {
        const item = menu.items.find((i) => i.id === id);
        if (!item || item.available === false) {
          state.cart.delete(id);
          removed.push(line.name);
        } else {
          state.cart.set(id, { ...line, name: item.name, price: item.price });
        }
      }
      if (removed.length) toast(`Removed from the bill (no longer available): ${removed.join(', ')}`);
      renderCatalog();
      renderBill();
      renderSales();
    },
    // Called after sign-in and again when the date changes.
    start() {
      stopToday?.();
      $('#bill-date').max = dayKey();
      $('#bill-date').value = dayKey();
      showDay(null);
      stopToday = watch(new Date(), (bills) => {
        state.todayBills = bills;
        renderBill();
        renderSales();
      });
    }
  };
}
