'use strict';
{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const app = window.Android;
const TYPES = {SALARY: 'Salary', INCOME: 'Other money in', EXPENSE: 'Spending', EMI_PAID: 'EMI paid', REFUND: 'Refund', TRANSFER: 'Transfer, not counted', IGNORED: 'Ignore this message'};
const CATS = ['Food', 'Groceries', 'Fuel', 'Travel', 'Phone and internet', 'Bills', 'Rent', 'Health', 'Shopping', 'Entertainment', 'Investment and insurance', 'Family and transfers', 'Cash', 'Other'];
const FILTERS = {all: 'All', in: 'Money in', spend: 'Spending', emi: 'EMIs', move: 'Transfers'};
const isIn = e => e.type === 'SALARY' || e.type === 'INCOME', isDue = e => e.type === 'EMI_DUE' || e.type === 'BILL_DUE';

let state = JSON.parse(app.state()), data = {entries: [], upcoming: [], accounts: []}, loaded = false;
let from = 'home', tab = 'home', cur = '', month = 0, filter = 'all', cat = '', query = '', shown = 100;

const now = () => new Date(state.now);
const monthStart = n => { const d = now(); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); };
const fmt = (t, o) => new Intl.DateTimeFormat('en-GB', o).format(t);
const forms = {};
/** How a currency is written: its sign, as in $, CA$, SAR, and how many decimals it has. */
const form = c => forms[c] || (forms[c] = (() => {
  try {
    const f = new Intl.NumberFormat('en-US', {style: 'currency', currency: c});
    return {sign: f.formatToParts(0).find(p => p.type === 'currency').value.trim(), places: f.resolvedOptions().maximumFractionDigits};
  } catch (unknown) { return {sign: c, places: 2}; }
})());
const places = c => form(c).places;
const num = (amt, c, whole) => new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-US', {minimumFractionDigits: whole ? 0 : places(c), maximumFractionDigits: whole ? 0 : places(c)}).format(amt / 1000);
const sign = c => form(c).sign;
const lead = c => sign(c) + (/[a-z]$/i.test(sign(c)) ? '\u00a0' : '');
const full = (amt, c, whole) => (amt < 0 ? '−' : '') + lead(c) + num(Math.abs(amt), c, whole);
const money = (amt, c, whole) => state.hidden ? lead(c) + '••••' : full(amt, c, whole);
/** A whole amount without its currency, for where the currency is already shown. */
const bare = amt => state.hidden ? '••••' : num(amt, cur, true);
const days = t => { const d = now(); return Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); };
const sum = (list, f) => list.reduce((s, e) => f(e) ? s + e.amt : s, 0);

const PATHS = {
  'Food': 'M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 1-3 4-3 7 0 2 1 3 3 3zM17 3v18',
  'Groceries': 'M4 9h16l-2 11H6zM8 9l3-6M16 9l-3-6',
  'Fuel': 'M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M3 21h13M8 7h3M14 11h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3',
  'Travel': 'M4 16v-4l2-6h12l2 6v4zM4 12h16M6 16v3M18 16v3M7.500 14h.01M16.500 14h.01',
  'Phone and internet': 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
  'Bills': 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  'Rent': 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  'Health': 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z',
  'Shopping': 'M5 8h14l1 13H4zM9 11V7a3 3 0 0 1 6 0v4',
  'Entertainment': 'M3 5h18v12H3zM10 8v6l5-3zM8 21h8',
  'Investment and insurance': 'M4 19 10 12l4 4 6-9M15 7h5v5',
  'Family and transfers': 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-4 2-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6',
  'Cash': 'M3 7h18v10H3zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM6 10v4M18 10v4',
  'Other': 'M6 12h.01M12 12h.01M18 12h.01',
  'EMI': 'M4 6h16v14H4zM4 11h16M8 3v5M16 3v5', 'in': 'M12 4v14M6 12l6 6 6-6', 'Transfer': 'M4 8h15l-4-4M20 16H5l4 4', 'Refund': 'M4 9h11a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4',
  'add': 'M12 5v14M5 12h14', 'list': 'M4 6h16M4 12h16M4 18h10', 'help': 'M4 5h16v11H9l-5 4zM12 8v3M12 13.500h.01', 'lock': 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  'eye': 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'shut': 'M4 4l16 16M10 5.200C17 4 22 12 22 12s-1 2-3 4M6 7.500C3.500 9.500 2 12 2 12s4 7 10 7c1.500 0 3-.4 4-1',
  'bell': 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', 'msg': 'M4 5h16v12H9l-5 3z', 'bin': 'M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14', 'star': 'M4 14V5h16v14H4M8 9h8M8 13h5', 'down': 'm6 9 6 6 6-6', 'coin': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM14.500 9.500c-.5-1-1.500-1.500-2.500-1.500-1.500 0-2.500.8-2.500 2s1 1.700 2.500 2 2.500.8 2.500 2-1 2-2.500 2c-1 0-2-.5-2.500-1.500M12 6.500V8M12 16v1.500', 'next': 'm9 5 7 7-7 7', 'prev': 'm15 5-7 7 7 7',
  'gear': 'M12 15.200a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400zM10.300 3h3.400l.5 2.500 1.700 1 2.400-.9 1.700 3-1.900 1.600v2l1.900 1.600-1.700 3-2.400-.9-1.700 1-.5 2.500h-3.400l-.5-2.500-1.700-1-2.400.9-1.700-3 1.900-1.600v-2L4 8.600l1.700-3 2.400.9 1.700-1z',
  'search': 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 20 20', 'close': 'M6 6l12 12M18 6 6 18', 'tick': 'm5 12 5 5 9-10', 'back': 'M20 12H5M11 6l-6 6 6 6', 'clock': 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4l3 2', 'warn': 'M12 4 3 19h18zM12 10v4M12 16.500h.01', 'chart': 'M5 20V11M12 20V4M19 20v-6',
  'inbox': 'M3 13h5l2 3h4l2-3h5v7H3zM7 9h10M7 5h10',
};
const TONE = {'Food': 'orange', 'Groceries': 'green', 'Fuel': 'gold', 'Travel': 'blue', 'Phone and internet': 'teal', 'Bills': 'violet', 'Rent': 'blue', 'Health': 'rose', 'Shopping': 'pink', 'Entertainment': 'violet', 'Investment and insurance': 'green', 'Family and transfers': 'teal', 'Cash': 'gold', 'EMI': 'violet', 'in': 'green', 'Refund': 'green'};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n] || PATHS.Other}"/></svg>`;
const dot = (n, c) => `<span class="dot ${c === undefined ? TONE[n] || '' : c}">${icon(n)}</span>`;
const eIcon = e => dot(isIn(e) ? 'in' : {REFUND: 'Refund', EMI_PAID: 'EMI', EMI_DUE: 'EMI', BILL_DUE: 'Bills', TRANSFER: 'Transfer', IGNORED: 'Other'}[e.type] || e.cat);

function currencies() {
  const n = {};
  for (const e of data.entries) if (e.type !== 'IGNORED') n[e.cur] = (n[e.cur] || 0) + 1;
  for (const u of data.upcoming) n[u.cur] = n[u.cur] || 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}
const curButton = () => `<button class="cur" data-do="currency" data-v="" aria-label="Currency: ${esc(cur)}. Change">${esc(cur)}${icon('down')}</button>`;
let names;
const curName = c => { try { names = names || new Intl.DisplayNames(['en'], {type: 'currency'}); return names.of(c) || c; } catch (old) { return c; } };
/** The rows of the currency list that match a search. Mine is true when the choice is for good, not only for what to show now. */
function curRows(q, mine) {
  const found = mine ? [] : currencies(), all = state.codes.split(' '), hit = c => (c + ' ' + curName(c) + ' ' + sign(c)).toLowerCase().includes(q.trim().toLowerCase());
  const row = c => `<button class="row" data-do="cur" data-v="${c}${mine ? '!' : ''}" aria-pressed="${c === (mine ? state.home : cur)}"><span class="dot blue" aria-hidden="true">${esc(sign(c).slice(0, 3))}</span><span><b>${esc(curName(c))}</b><span class="sm mut">${c}</span></span>${c === (mine ? state.home : cur) ? `<span class="go2">${icon('tick')}</span>` : ''}</button>`;
  const group = (h, cs) => cs.length ? `<h3 class="date">${h}</h3>${cs.map(row).join('')}` : '';
  const rest = all.filter(c => !found.includes(c) && hit(c)).sort((a, b) => (b === state.home) - (a === state.home) || curName(a).localeCompare(curName(b)));
  return group('In your messages', found.filter(hit)) + group('All currencies', rest) || '<p class="mut" style="padding:24px 16px">No currency found. Try its name or its three-letter code.</p>';
}
const gear = () => `<button class="ico" data-tab="settings" aria-label="Settings">${icon('gear')}</button>`;
const bar = (title, more = curButton()) => `<header class="bar"><h1>${title}</h1>${more}${gear()}</header>`;
const sampleNote = () => state.sample ? `<div class="note"><span>Sample data, not real money</span><button data-do="${state.preview ? 'about' : 'useMine'}">${state.preview ? 'About' : 'Use mine'}</button></div>` : '';
/** Buttons for the other currencies that do have payments. */
const others = () => currencies().filter(c => c !== cur).slice(0, 3).map(c => `<div style="padding:0 16px"><button class="btn" data-do="cur" data-v="${esc(c)}">Show ${esc(curName(c))}</button></div>`).join('');
const nothing = (ic, h, p) => `<div class="empty">${dot(ic, 'blue')}<h2>${h}</h2><p class="mut">${p}</p></div>`;
const head = (h, b = '') => `<div class="head"><h2>${h}</h2>${b}</div>`;
const card = rows => `<div class="card">${rows}</div>`;
const monthBar = () => { const oldest = data.entries.length ? data.entries[data.entries.length - 1].time : state.now; return `<div class="month"><button class="ico" data-do="month" data-v="-1" aria-label="Previous month" ${oldest >= monthStart(month) ? 'disabled' : ''}>${icon('prev')}</button><span aria-live="polite">${fmt(monthStart(month), {month: 'long', year: 'numeric'})}</span><button class="ico" data-do="month" data-v="1" aria-label="Next month" ${month >= 0 ? 'disabled' : ''}>${icon('next')}</button></div>`; };
/** Two letters that stand for a bank, as in "AR" for Al Rajhi Bank. */
const initials = s => (s.replace(/\bbank\b/i, '').trim().split(/\s+/).map(w => w[0]).join('') || 'B').slice(0, 2).toUpperCase();

/** What came in and went out in a month, n months from now. */
function totals(n) {
  const list = data.entries.filter(e => e.cur === cur && e.time >= monthStart(n) && e.time < monthStart(n + 1));
  const back = sum(list, e => e.type === 'REFUND'), cats = {}, shops = {};
  for (const e of list) if (e.type === 'EXPENSE') {
    cats[e.cat] = (cats[e.cat] || 0) + e.amt;
    if (e.cat !== 'Cash' && e.party) shops[e.party] = {amt: (shops[e.party] ? shops[e.party].amt : 0) + e.amt, n: (shops[e.party] ? shops[e.party].n : 0) + 1, cat: e.cat};
  }
  return {list, back, cats, shops, in: sum(list, isIn), emi: sum(list, e => e.type === 'EMI_PAID'), spent: Math.max(0, sum(list, e => e.type === 'EXPENSE') - back)};
}

function upcomingRow(u) {
  const n = days(u.due), when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n} ${n === -1 ? 'day' : 'days'} ago`;
  const text = {due: `Due ${when}`, overdue: 'Overdue, your bank says', check: 'No payment seen yet', expected: `Expected ${when}`}[u.status];
  const tone = u.status === 'overdue' ? 'late' : u.status === 'check' || n <= 3 ? 'soon' : '';
  return `<div class="row">${dot(u.emi ? 'EMI' : 'Bills')}<span><b>${esc(u.name)}</b><span class="tag ${tone}">${icon(tone ? 'warn' : 'clock')}${text}</span></span><span class="end"><span class="amt">${money(u.amt, u.cur)}</span><br><span class="sm mut">${fmt(u.due, {day: 'numeric', month: 'short'})}</span></span></div>`;
}
const accRow = a => `<div class="row"><span class="dot blue" aria-hidden="true">${esc(initials(a.bank))}</span><span><b>${esc(a.bank || 'Bank account')}</b><span class="sm mut num">•••• ${esc(a.acct)}</span></span><span class="end"><span class="amt">${money(a.bal, a.cur)}</span><br><span class="sm mut">on ${fmt(a.time, {day: 'numeric', month: 'short'})}</span></span></div>`;
function txRow(e, dated) {
  const plus = isIn(e) || e.type === 'REFUND', off = isDue(e) || e.type === 'IGNORED' || e.type === 'TRANSFER';
  const label = isDue(e) ? 'Payment reminder' : e.type === 'IGNORED' ? 'Ignored' : e.type === 'TRANSFER' ? 'Transfer, not counted' : e.cat;
  const n = days(e.time), more = dated ? (n === 0 ? 'Today' : n === -1 ? 'Yesterday' : fmt(e.time, {day: 'numeric', month: 'short'})) : fmt(e.time, {hour: '2-digit', minute: '2-digit'});
  return `<button class="row" data-do="open" data-v="${esc(e.id)}">${eIcon(e)}<span><b>${esc(e.party || 'Unknown')}</b><span class="sm mut">${esc(label)}</span></span><span class="end"><span class="amt ${off ? 'mut' : plus ? 'plus' : ''}">${off ? '' : plus ? '+' : '−'}${money(e.amt, e.cur)}</span><br><span class="sm mut">${more}</span></span></button>`;
}
const catRow = (c, a, max, before) => {
  const d = before === undefined ? null : a - before;
  const text = d === null ? '' : !before ? 'None the month before' : Math.abs(d) < before / 100 ? 'Same as the month before' : `${money(Math.abs(d), cur, true)} ${d > 0 ? 'more' : 'less'} than the month before`;
  return `<button class="row" data-do="cat" data-v="${esc(c)}">${dot(c)}<span><span style="display:flex;justify-content:space-between;gap:12px"><b>${esc(c)}</b><span class="amt">${money(a, cur, true)}</span></span><span class="meter"><i style="--w:${a / max * 100}%"></i></span>${text ? `<span class="sm mut" style="display:block;margin-top:6px">${text}</span>` : ''}</span></button>`;
};
const byAmount = o => Object.entries(o).sort((a, b) => (b[1].amt || b[1]) - (a[1].amt || a[1]));
const setRow = (act, ic, tone, title, sub, on) => `<button class="row" data-do="${act}" ${act === 'feedback' ? 'data-v=""' : act === 'currency' ? 'data-v="mine"' : ''} ${on === undefined ? '' : `role="switch" aria-checked="${on}"`}>${dot(ic, tone)}<span><b>${title}</b><span class="sm mut">${sub}</span></span>${on === undefined ? `<span class="go2">${icon('next')}</span>` : '<span class="sw"></span>'}</button>`;

const views = {
  welcome: () => `<div class="hello"><div class="art" aria-hidden="true"><p>Salary deposit<br>Amount: ${full(65e5, cur)}</p><p>EMI of ${full(115e4, cur)} is due on 15 Jan</p><p><span>Left this month</span><span class="num">${full(2035e3, cur, true)}</span></p></div>
    <h1>See all your money in one place</h1><p class="mut">${esc(state.name)} reads the messages your bank already sends you and adds up your salary, spending and EMIs.</p>
    <div style="margin:12px 0"><div class="row">${dot('msg', 'blue')}<span><b>Bank messages only</b><span class="sm mut">OTPs and personal chats are skipped</span></span></div><div class="row">${dot('lock', 'green')}<span><b>Stays on your phone</b><span class="sm mut">The app has no internet access</span></span></div>${setRow('currency', 'coin', 'gold', 'Your currency', esc(curName(state.home)) + ', ' + state.home)}</div>
    ${state.canRead ? '<p class="sm mut" style="margin-bottom:8px">If you allow it, the app looks through the last 12 months of SMS on this phone to find bank messages. Nothing is read before you say yes.</p><button class="btn go" data-do="askRead">Allow bank messages</button><button class="btn txt" data-do="paste">Add messages myself</button>' : '<p class="sm mut" style="margin-bottom:8px">This app can’t open your messages. It sees only what you paste or share into it.</p><button class="btn go" data-do="paste">Add a bank message</button>'}
    <button class="btn txt" data-do="sample">Try it with sample data</button></div>`,

  home() {
    const t = totals(month), left = t.in - t.emi - t.spent, whole = Math.max(t.in, t.emi + t.spent) || 1;
    const soon = data.upcoming.filter(u => days(u.due) <= 35).slice(0, 2), accs = data.accounts || [];
    const any = t.list.some(e => !isDue(e) && e.type !== 'IGNORED');
    const title = !t.in ? 'Paid out this month' : left >= 0 ? 'Left to spend' : 'Spent more than came in';
    return bar(esc(state.name)) + sampleNote() + monthBar() + `<section class="hero"><div class="lead"><span>${title}</span><button class="ico" data-do="hide" aria-label="${state.hidden ? 'Show amounts' : 'Hide amounts'}">${icon(state.hidden ? 'shut' : 'eye')}</button></div>
      <p class="num big"><small>${esc(sign(cur))}</small>${state.hidden ? '••••' : num(Math.abs(t.in ? left : t.emi + t.spent), cur, true)}</p>
      <div class="split" aria-hidden="true"><i style="flex:${t.spent / whole};background:#fff" ${t.spent ? '' : 'hidden'}></i><i style="flex:${t.emi / whole};background:#ffc24a" ${t.emi ? '' : 'hidden'}></i><i style="flex:${Math.max(0, left) / whole};background:rgba(255,255,255,.25)" ${left > 0 ? '' : 'hidden'}></i></div>
      <div class="keys"><p><span style="--c:#fff">Spent</span><b class="num">${bare(t.spent)}</b></p><p><span style="--c:#ffc24a">EMIs</span><b class="num">${bare(t.emi)}</b></p><p><span class="bare">Money in</span><b class="num">${bare(t.in)}</b></p></div></section>
      <div class="quick"><button data-do="paste">${dot('add')}Add</button><button data-do="goto" data-v="in">${dot('in', '')}Income</button><button data-do="goto" data-v="spend">${dot('Shopping', '')}Spending</button><button data-do="feedback" data-v="">${dot('help')}Feedback</button></div>`
      + (any ? '' : nothing('inbox', 'Nothing in this month', `No payments in ${esc(curName(cur))} were found in your bank messages for this month.`) + others())
      + (accs.length ? head('Accounts', accs.length > 3 ? '<button data-do="accounts">See all</button>' : '') + card(accs.slice(0, 3).map(accRow).join('')) : '')
      + (month === 0 && soon.length ? head('Coming up', '<button data-tab="emis">See all</button>') + card(soon.map(upcomingRow).join('')) : '');
  },

  activity() {
    const q = query.trim().toLowerCase();
    const list = data.entries.filter(e => e.cur === cur && (filter === 'all' || filter === 'in' && (isIn(e) || e.type === 'REFUND') || filter === 'spend' && e.type === 'EXPENSE' || filter === 'emi' && (e.type === 'EMI_PAID' || e.type === 'EMI_DUE') || filter === 'move' && e.type === 'TRANSFER')
      && (!cat || e.cat === cat && e.type === 'EXPENSE' && e.time >= monthStart(month) && e.time < monthStart(month + 1)) && (!q || (e.party + ' ' + e.cat + ' ' + e.bank + ' ' + e.body).toLowerCase().includes(q)));
    let last = '', out = '';
    for (const e of list.slice(0, shown)) {
      const n = days(e.time), d = n === 0 ? 'Today' : n === -1 ? 'Yesterday' : fmt(e.time, {weekday: 'long', day: 'numeric', month: 'long', ...(new Date(e.time).getFullYear() === now().getFullYear() ? {} : {year: 'numeric'})});
      if (d !== last) out += `${last ? '</div>' : ''}<h3 class="date">${last = d}</h3><div class="card">`;
      out += txRow(e);
    }
    if (last) out += '</div>';
    return bar('Activity') + sampleNote() + `<div class="find">${icon('search')}<input type="search" id="q" placeholder="Search" aria-label="Search by name, bank or message" value="${esc(query)}"></div>
      <div class="chips" role="group" aria-label="Show">${cat ? `<button data-do="uncat" aria-pressed="true"><span>${esc(cat)}, ${fmt(monthStart(month), {month: 'long'})}${icon('close')}</span></button>` : Object.entries(FILTERS).map(([k, v]) => `<button data-do="filter" data-v="${k}" aria-pressed="${k === filter}"><span>${k === filter ? icon('tick') : ''}${v}</span></button>`).join('')}</div>
      <div id="list">${out || nothing('search', 'Nothing found', 'Try another filter, search or currency.')}${list.length > shown ? '<div style="padding:4px 16px"><button class="btn" data-do="more">Show more</button></div>' : ''}</div>`;
  },

  insights() {
    const t = totals(month), before = totals(month - 1), first = data.entries.length ? data.entries[data.entries.length - 1].time : state.now;
    const months = [-5, -4, -3, -2, -1, 0].map(n => ({n, spent: totals(n).spent})), top = Math.max(...months.map(m => m.spent), 1);
    const full_ = months.filter(m => m.n < 0 && monthStart(m.n + 1) > first && m.spent), avg = full_.length > 1 ? full_.reduce((s, m) => s + m.spent, 0) / full_.length : 0;
    const cats = byAmount(t.cats), shops = byAmount(t.shops).slice(0, 5), diff = t.spent - before.spent;
    const seen = first < monthStart(month), pct = before.spent ? Math.round(Math.abs(diff) / before.spent * 100) : 0;
    const h = v => Math.max(v / top * 88, v ? 2 : 0) + '%';
    return bar('Insights') + sampleNote() + `<section class="card pad"><p class="mut">Spent in ${fmt(monthStart(month), {month: 'long', year: 'numeric'})}</p><p class="num big" style="font-size:36px">${money(t.spent, cur, true)}</p>
      <p class="mut" style="min-height:1.4em">${seen && before.spent ? (pct ? `${pct}% ${diff > 0 ? 'more' : 'less'} than ${fmt(monthStart(month - 1), {month: 'long'})}${month === 0 ? ', and the month isn’t over' : ''}` : 'About the same as ' + fmt(monthStart(month - 1), {month: 'long'})) : ''}</p>
      <div class="cols" role="group" aria-label="Spending in each month. Choose a month to see it.">${months.map(m => `<button data-do="pick" data-v="${m.n}" aria-pressed="${m.n === month}" aria-label="${fmt(monthStart(m.n), {month: 'long'})}, ${money(m.spent, cur, true)}"><i style="--h:${h(m.spent)}"></i></button>`).join('')}${avg ? `<u style="--h:${h(avg)}"></u>` : ''}</div>
      <div class="mons" aria-hidden="true">${months.map(m => m.n === month ? `<b>${fmt(monthStart(m.n), {month: 'short'}).slice(0, 3)}</b>` : `<span>${fmt(monthStart(m.n), {month: 'short'}).slice(0, 3)}</span>`).join('')}</div>
      <p class="sm mut" style="margin-top:12px">Tap a month to see it.${avg ? ` The dashed line is your average full month, ${money(avg, cur, true)}.` : ''}</p></section>`
      + (cats.length ? head('Categories') + card(cats.map(([c, a]) => catRow(c, a, cats[0][1], seen && before.list.length ? before.cats[c] || 0 : undefined)).join('')) + (t.back ? `<p class="sm mut" style="margin:10px 20px 0">${money(t.back, cur)} in refunds is taken off the total above, not off a category.</p>` : '') : nothing('chart', 'No spending this month', 'Choose another month above.'))
      + (shops.length ? head('Where you paid most') + card(shops.map(([p, x]) => `<div class="row">${dot(x.cat)}<span><b>${esc(p)}</b><span class="sm mut">${x.n} ${x.n === 1 ? 'payment' : 'payments'}</span></span><span class="end amt">${money(x.amt, cur)}</span></div>`).join('')) : '')
      + (t.in ? head('Money in') + card(t.list.filter(isIn).map(e => txRow(e, true)).join('')) : '');
  },

  emis() {
    const emis = data.upcoming.filter(u => u.emi), bills = data.upcoming.filter(u => !u.emi), per = {};
    for (const u of emis) per[u.cur] = (per[u.cur] || 0) + u.amt;
    const past = data.entries.filter(e => e.type === 'EMI_PAID').slice(0, 24);
    return bar('EMIs and bills', '') + sampleNote()
      + (emis.length ? `<section class="card pad"><p class="mut">EMIs each month</p>${Object.entries(per).map(([c, a]) => `<p class="num big" style="font-size:36px;margin-top:4px">${money(a, c, true)}</p>`).join('')}<p class="mut" style="margin-top:6px">${emis.length === 1 ? '1 loan' : emis.length + ' loans'}</p></section>` + head('Next EMIs') + card(emis.map(upcomingRow).join('')) : nothing('EMI', 'No EMIs found', 'When your bank sends an EMI or loan message, it shows here.'))
      + (bills.length ? head('Bills to pay') + card(bills.map(upcomingRow).join('')) : '')
      + head('Reminders') + card(setRow('reminders', 'bell', 'gold', 'Remind me before a due date', 'Three days before, and on the day', state.reminders))
      + (past.length ? head('Paid') + card(past.map(e => txRow(e, true)).join('')) : '');
  },

  settings: () => `<header class="bar back"><button class="ico" data-do="leave" aria-label="Back">${icon('back')}</button><h1>Settings</h1></header>
    ${head('Security')}${card(setRow('lock', 'lock', 'blue', 'App lock', 'Open with fingerprint, face or phone PIN', state.lock) + setRow('hide', 'shut', 'blue', 'Hide amounts', 'Show dots in place of numbers', state.hidden))}
    ${head('Money')}${card(setRow('currency', 'coin', 'gold', 'My currency', esc(curName(state.home)) + ', ' + state.home))}
    ${head('Messages')}${card((state.canRead ? setRow(state.granted ? 'appSettings' : 'askRead', 'msg', 'green', state.granted ? 'Reading bank messages' : 'Allow bank messages', state.granted ? 'The last 12 months, each time you open the app' : 'Needed to find your salary, spending and EMIs') : '') + setRow('paste', 'add', 'green', 'Add a message', 'Paste it, or use Share in your messages app') + setRow('reminders', 'bell', 'green', 'EMI and bill reminders', 'Three days before, and on the day', state.reminders))}
    ${head('Help')}${card(setRow('feedback', 'help', 'violet', 'Send feedback', 'You see the text before it is sent') + setRow('sample', 'star', 'violet', 'Sample data', 'Show made-up messages in place of yours', state.sample) + setRow('wipe', 'bin', 'rose', 'Delete what I added', 'Added messages and corrections. Your SMS stays'))}
    ${head('Privacy')}<p style="margin:0 20px">Everything is worked out on this phone. The app has no internet permission, so it cannot send your messages anywhere. Feedback goes out only through an app you pick.</p><p class="sm mut" style="margin:12px 20px 0">${esc(state.name)} test version ${esc(state.version)}. Not a bank, and not connected to your bank.</p>`,
};

let drawn = '';
function render(keep) {
  const cs = currencies();
  if (!cur || !cs.includes(cur) && cur !== state.home) cur = state.chosen || cs.includes(state.home) || !cs.length ? state.home : cs[0];
  const main = $('#main'), y = main.scrollTop, start = !state.granted && !state.sample && !state.added;
  const view = start && tab !== 'settings' ? 'welcome' : tab;
  $('#nav').hidden = view === 'welcome' || view === 'settings';
  main.innerHTML = !loaded && !start ? '<p class="bar" role="status">Reading your bank messages…</p><div class="bone" style="height:210px"></div><div class="bone" style="height:88px"></div><div class="bone" style="height:300px"></div>'
    : view !== 'welcome' && view !== 'settings' && !data.entries.length ? bar(esc(state.name)) + `<div class="empty">${dot('inbox', 'blue')}<h2>No bank messages found</h2><p class="mut">${esc(state.name)} looked for messages about payments, salary and EMIs and found none it could read. If your bank does send them, please tell us what they look like.</p><button class="btn go" data-do="paste">Add a message</button><button class="btn txt" data-do="feedback" data-v="">Tell us</button></div>`
    : views[view]();
  main.classList.toggle('new', drawn !== view + loaded);
  drawn = view + loaded;
  main.scrollTop = keep ? y : 0;
  for (const b of document.querySelectorAll('#nav button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}
function reload() { state = JSON.parse(app.state()); app.load(); }

function sheet(html) { const d = $('#sheet'); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
const close = () => $('#sheet').close();
let snackTimer;
function snack(text) { const n = $('#snack'); n.textContent = text; n.hidden = false; clearTimeout(snackTimer); snackTimer = setTimeout(() => { n.hidden = true; }, 4000); }
const notice = (h, p) => sheet(`<h2>${h}</h2><p style="margin-top:8px">${p}</p><button class="btn go" data-do="close">OK</button>`);

/** Hides account numbers, references, links and payment addresses, so that a report is safer to send. */
const mask = s => s.replace(/https?:\S+/g, '[link]').replace(/[\w.-]+@[\w.-]+/g, '[address]').replace(/\+?\d{5,}/g, d => '#'.repeat(d.length)).replace(/([xX*]+)\d{3,6}/g, '$1####').replace(/((?:a\/c|acct|account|card|from|by|to|من|حساب)[^\d\n]{0,12})\d{3,6}\b(?![.,]\d)/gi, '$1####');

const actions = {
  month: v => { month += +v; render(); },
  currency: v => sheet(`<h2 tabindex="-1" autofocus>${v ? 'My currency' : 'Choose a currency'}</h2><div class="find" style="margin:12px 0 0">${icon('search')}<input type="search" id="c-q" data-mine="${v}" placeholder="Search" aria-label="Search by currency name or code"></div><div id="c-list">${curRows('', v)}</div>`),
  cur(v) {
    const code = v.slice(0, 3);
    close(); shown = 100; cur = code;
    // Looking at another currency found in the messages doesn't change the person's own one, because that decides what $ and Rs mean.
    if (v.length === 3 && currencies().includes(code)) { render(true); return; }
    app.setCurrency(code); reload();
  },
  filter: v => { filter = v; shown = 100; render(); },
  cat: v => { from = tab; tab = 'activity'; filter = 'all'; query = ''; cat = v; shown = 100; render(); },
  uncat: () => { cat = ''; tab = from; render(); },
  more: () => { shown += 100; render(true); },
  close,
  askRead: () => app.askRead(),
  appSettings: () => app.appSettings(),
  sample: () => { app.setSample(!state.sample); tab = 'home'; month = 0; cur = ''; reload(); render(); },
  useMine: () => { app.setSample(false); state = JSON.parse(app.state()); tab = 'home'; cur = ''; if (state.canRead && !state.granted) app.askRead(); reload(); render(); },
  pick: v => { month = +v; render(true); },
  accounts: () => sheet(`<h2>Accounts</h2><div style="margin:8px -16px 0">${data.accounts.map(accRow).join('')}</div><button class="btn txt" data-do="close">Close</button>`),
  leave: () => { tab = 'home'; render(); },
  hide: () => { app.setHidden(!state.hidden); state = JSON.parse(app.state()); render(true); },
  lock: () => app.setLock(!state.lock),
  goto: v => { tab = 'activity'; cat = ''; query = ''; filter = v; shown = 100; render(); },
  reminders: () => app.setReminders(!state.reminders),
  about: () => notice('Preview with sample data', 'You can tap through every screen here. Reading real messages, reminders and the app lock work only in the Android app.'),
  open(id) {
    const e = data.entries.find(x => x.id === id);
    if (!e) return;
    const fact = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
    sheet(`<div class="mid">${eIcon(e)}<p style="font-size:34px;font-weight:700;letter-spacing:-.02em;margin-top:8px" class="num">${money(e.amt, e.cur)}</p><h2>${esc(e.party || 'Unknown')}</h2></div>
      <dl class="facts">${fact('Type', TYPES[e.type] || 'Payment reminder')}${fact('Category', e.type === 'EXPENSE' ? e.cat : '')}${fact('Date', fmt(e.time, {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'}))}${fact('Due', e.due ? fmt(e.due, {day: 'numeric', month: 'long', year: 'numeric'}) : '')}${fact('Account', [e.bank, e.acct && '•••• ' + e.acct].filter(Boolean).join(' '))}</dl>
      <p class="mut" style="margin-top:16px">Message from your bank</p><p class="msg" dir="auto">${esc(e.body)}</p>
      <div class="two">${isDue(e) ? '' : `<button class="btn go" data-do="edit" data-v="${esc(e.id)}">Change</button>`}<button class="btn" data-do="feedback" data-v="${esc(e.id)}">Report a mistake</button></div><button class="btn txt" data-do="close">Close</button>`);
  },
  edit(id) {
    const e = data.entries.find(x => x.id === id);
    sheet(`<h2>Change ${esc(e.party || 'this payment')}</h2><label>Type<select id="f-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === e.type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label id="f-catl" ${e.type === 'EXPENSE' ? '' : 'hidden'}>Category<select id="f-cat">${CATS.map(c => `<option ${c === e.cat || c === 'Other' && !CATS.includes(e.cat) ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      ${e.party ? `<label class="check"><input type="checkbox" id="f-all"><span>Do the same for every message about ${esc(e.party)}</span></label>` : ''}
      <button class="btn go" data-do="save" data-v="${esc(e.id)}">Save</button>${e.edited ? `<button class="btn" data-do="undo" data-v="${esc(e.id)}">Go back to the first reading</button>` : ''}<button class="btn txt" data-do="open" data-v="${esc(e.id)}">Cancel</button>`);
  },
  save(id) {
    const e = data.entries.find(x => x.id === id), type = $('#f-type').value, all = $('#f-all') && $('#f-all').checked;
    const c = type === 'EXPENSE' ? $('#f-cat').value : {SALARY: 'Salary', INCOME: 'Money received', EMI_PAID: 'EMI', REFUND: 'Refund', TRANSFER: 'Transfer', IGNORED: 'Ignored'}[type];
    // A correction to one message would hide a later one to them all, so clear it.
    if (all) app.correct('id:' + id, '');
    app.correct(all ? 'party:' + e.key : 'id:' + id, type + '|' + c);
    close(); reload(); snack('Saved');
  },
  undo(id) { const e = data.entries.find(x => x.id === id); app.correct('id:' + id, ''); app.correct('party:' + e.key, ''); close(); reload(); snack('Correction removed'); },
  paste: () => sheet(`<h2>Add bank messages</h2><label>Paste one or more, with an empty line between them<textarea id="p-text" dir="auto"></textarea></label><button class="btn go" data-do="add">Add</button><button class="btn txt" data-do="close">Cancel</button>`),
  add() {
    const n = app.addText($('#p-text').value);
    if (n > 0) { if (state.sample) app.setSample(false); tab = 'activity'; cur = ''; close(); reload(); snack(n === 1 ? '1 payment added' : `${n} payments added`); }
    else notice('No payment found', state.preview ? 'Adding messages works only in the Android app.' : state.name + ' couldn’t read a payment in that text. OTPs, offers and failed payments are skipped on purpose.');
  },
  feedback(id) {
    const e = data.entries.find(x => x.id === id);
    const text = e ? `${state.name} ${state.version} read this message wrongly.\n\nIt said: ${TYPES[e.type] || 'Payment reminder'}, ${full(e.amt, e.cur)}, ${mask(e.party)}, ${e.cat}\nIt should be: \n\nMessage from ${mask(e.sender) || 'my bank'}:\n${mask(e.body)}` : `${state.name} ${state.version} feedback:\n\n`;
    sheet(`<h2>Send feedback</h2><label>Check the text first. Long numbers are hidden, but names and amounts are not.<textarea id="r-text" dir="auto" style="min-height:240px">${esc(text)}</textarea></label><button class="btn go" data-do="send">Choose how to send it</button><button class="btn txt" data-do="close">Cancel</button>`);
  },
  send: () => { const t = $('#r-text').value; close(); app.share(t); },
  wipe: () => sheet(`<h2>Delete what you added?</h2><p style="margin-top:8px">Messages you pasted or shared and all your corrections will be removed from this app. This can’t be undone. Your SMS inbox stays as it is.</p><button class="btn del" data-do="wipeYes">Delete</button><button class="btn txt" data-do="close">Keep them</button>`),
  wipeYes: () => { app.wipe(); close(); reload(); snack('Deleted'); },
};

document.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) { if (ev.target === $('#sheet')) close(); return; }
  if (b.dataset.tab) { tab = b.dataset.tab; cat = ''; query = ''; filter = 'all'; shown = 100; render(); }
  else if (b.dataset.do) actions[b.dataset.do](b.dataset.v);
});
document.addEventListener('change', ev => { if (ev.target.id === 'f-type') $('#f-catl').hidden = ev.target.value !== 'EXPENSE'; });
document.addEventListener('input', ev => {
  if (ev.target.id === 'c-q') { $('#c-list').innerHTML = curRows(ev.target.value, ev.target.dataset.mine); return; }
  if (ev.target.id !== 'q') return;
  query = ev.target.value; shown = 100;
  const box = document.createElement('div');
  box.innerHTML = views.activity();
  $('#list').replaceWith(box.querySelector('#list'));
});

/** Called by the app. */
window.Page = {
  data(json) { data = json; loaded = true; render(true); },
  changed() { reload(); render(true); },
  denied() { sheet(`<h2>Messages aren’t allowed yet</h2><p style="margin-top:8px">${esc(state.name)} can’t find your salary or EMIs without this. In the app’s settings, open Permissions, then SMS, and choose Allow.</p><p class="mut" style="margin-top:8px">If SMS is greyed out, tap the three dots at the top of that settings page and choose “Allow restricted settings” first.</p><button class="btn go" data-do="appSettings">Open settings</button><button class="btn txt" data-do="close">Not now</button>`); },
  added(n) { reload(); n ? snack('Payment added') : notice('No payment found', state.name + ' couldn’t read a payment in that text.'); },
  noScreenLock() { notice('Set a screen lock first', 'Your phone has no PIN, pattern or fingerprint. Add one in the phone’s settings, then turn this on.'); },
  /** True when the back button was used up inside the page. */
  back() { if ($('#sheet').open) { close(); return true; } if (cat) { cat = ''; tab = from; render(); return true; } if (tab !== 'home') { tab = 'home'; render(); return true; } return false; },
};
render();
app.load();
}
