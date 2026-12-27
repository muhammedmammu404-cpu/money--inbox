'use strict';
{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const app = window.Android;
const TYPES = {SALARY: 'Salary', INCOME: 'Other money in', EXPENSE: 'Spending', EMI_PAID: 'EMI paid', REFUND: 'Refund', TRANSFER: 'Transfer, not counted', IGNORED: 'Ignore this message'};
const CATS = ['Food', 'Groceries', 'Fuel', 'Travel', 'Phone and internet', 'Bills', 'Rent', 'Health', 'Shopping', 'Entertainment', 'Insurance', 'Savings and investments', 'Family and transfers', 'Cash', 'Other'];
// Payments that repeat because people have to make them. They aren't worth pointing out.
const NEEDS = ['Groceries', 'Fuel', 'Phone and internet', 'Bills', 'Rent', 'Health', 'Insurance', 'Savings and investments', 'Family and transfers', 'Cash'];
const PUT = 'Savings and investments';
const FILTERS = {spend: 'Spending', emi: 'EMIs', in: 'Money in', move: 'Transfers', all: 'All'};
const CASH_CATS = CATS.filter(c => c !== 'Cash');
const isIn = e => e.type === 'SALARY' || e.type === 'INCOME', isDue = e => e.type === 'EMI_DUE' || e.type === 'BILL_DUE';

let state = JSON.parse(app.state()), data = {entries: [], upcoming: [], accounts: []}, loaded = false;
let picked = 'all', flat = false, stage = null;
let from = 'home', tab = 'home', cur = '', month = 0, filter = 'all', cat = '', query = '', shown = 100, only = null;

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
const midnight = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const days = t => Math.round((midnight(t) - midnight(state.now)) / 864e5);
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
  'goal': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'cut': 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.500 7.500 20 18M8.500 16.500 20 6',
  'Insurance': 'M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6z',
  'Savings and investments': 'M4 19 10 12l4 4 6-9M15 7h5v5',
  'Family and transfers': 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-4 2-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6',
  'Cash': 'M3 7h18v10H3zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM6 10v4M18 10v4',
  'Other': 'M6 12h.01M12 12h.01M18 12h.01',
  'EMI': 'M4 6h16v14H4zM4 11h16M8 3v5M16 3v5', 'in': 'M12 4v14M6 12l6 6 6-6', 'Transfer': 'M4 8h15l-4-4M20 16H5l4 4', 'Refund': 'M4 9h11a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4',
  'add': 'M12 5v14M5 12h14', 'list': 'M4 6h16M4 12h16M4 18h10', 'help': 'M4 5h16v11H9l-5 4zM12 8v3M12 13.500h.01', 'lock': 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  'eye': 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'shut': 'M4 4l16 16M10 5.200C17 4 22 12 22 12s-1 2-3 4M6 7.500C3.500 9.500 2 12 2 12s4 7 10 7c1.500 0 3-.4 4-1',
  'Bank': 'M4 10l8-6 8 6zM6 10v8M10 10v8M14 10v8M18 10v8M4 20h16', 'bell': 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', 'msg': 'M4 5h16v12H9l-5 3z', 'bin': 'M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14', 'star': 'M4 14V5h16v14H4M8 9h8M8 13h5', 'down': 'm6 9 6 6 6-6', 'coin': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM14.500 9.500c-.5-1-1.500-1.500-2.500-1.500-1.500 0-2.500.8-2.500 2s1 1.700 2.500 2 2.500.8 2.500 2-1 2-2.500 2c-1 0-2-.5-2.500-1.500M12 6.500V8M12 16v1.500', 'next': 'm9 5 7 7-7 7', 'prev': 'm15 5-7 7 7 7',
  'gear': 'M12 15.200a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400zM10.300 3h3.400l.5 2.500 1.700 1 2.400-.9 1.700 3-1.900 1.600v2l1.900 1.600-1.700 3-2.400-.9-1.700 1-.5 2.500h-3.400l-.5-2.500-1.700-1-2.400.9-1.700-3 1.900-1.600v-2L4 8.600l1.700-3 2.400.9 1.700-1z',
  'search': 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 20 20', 'close': 'M6 6l12 12M18 6 6 18', 'tick': 'm5 12 5 5 9-10', 'back': 'M20 12H5M11 6l-6 6 6 6', 'clock': 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4l3 2', 'warn': 'M12 4 3 19h18zM12 10v4M12 16.500h.01', 'chart': 'M5 20V11M12 20V4M19 20v-6',
  'inbox': 'M3 13h5l2 3h4l2-3h5v7H3zM7 9h10M7 5h10',
};
const TONE = {'Food': 'orange', 'Groceries': 'green', 'Fuel': 'gold', 'Travel': 'blue', 'Phone and internet': 'teal', 'Bills': 'violet', 'Rent': 'blue', 'Health': 'rose', 'Shopping': 'pink', 'Entertainment': 'violet', 'Insurance': 'teal', 'Savings and investments': 'green', 'Family and transfers': 'teal', 'Cash': 'gold', 'EMI': 'violet', 'in': 'green', 'Refund': 'green'};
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
const bar = (title, more = '') => `<header class="bar"><h1>${title}</h1>${more}${gear()}</header>`;
const backBar = title => `<header class="bar back"><button class="ico" data-do="up" aria-label="Back">${icon('back')}</button><h1>${title}</h1></header>`;
/** An amount short enough to stand on a bar: 2,471 or 24.7K or 1.2M. */
const brief = a => {
  const v = Math.round(a / 1000), [d, s] = v >= 999.5e6 ? [1e9, 'B'] : v >= 999.5e3 ? [1e6, 'M'] : v >= 1e4 ? [1e3, 'K'] : [1, ''];
  return state.hidden ? '•••' : (v / d).toLocaleString('en', {maximumFractionDigits: d > 1 && v / d < 99.95 ? 1 : 0}) + s;
};
/** The top of both Spending pages. */
const spendTop = () => bar('Spending') + `<div class="seg" role="group" aria-label="Spending">${[['spending', 'History'], ['analysis', 'Analysis']].map(([k, v]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${v}</button>`).join('')}</div>`;
const sampleNote = () => state.sample ? `<div class="note"><span>Sample data, not real money</span><button data-do="${state.preview ? 'about' : 'useMine'}">${state.preview ? 'About' : 'Use mine'}</button></div>` : '';
/** Buttons for the other currencies that do have payments. */
const others = () => currencies().filter(c => c !== cur).slice(0, 3).map(c => `<div style="padding:0 16px"><button class="btn" data-do="cur" data-v="${esc(c)}">Show ${esc(curName(c))}</button></div>`).join('');
const nothing = (ic, h, p) => `<div class="empty">${dot(ic, 'blue')}<h2>${h}</h2><p class="mut">${p}</p></div>`;
const head = (h, b = '') => `<div class="head"><h2>${h}</h2>${b}</div>`;
const card = rows => `<div class="card">${rows}</div>`;
/*
 * Cash. Banks tell about money taken out of a machine, but not about what is paid with it, so people add that themselves.
 * The book has a payment {id, kind: 'pay', time, cur, amt, name, cat} or a count {id, kind: 'count', time, cur, amt}, newest last.
 */
let sampleBook = null, book = {since: 0, list: []};
function openBook() {
  if (state.sample) {
    if (!sampleBook || sampleBook.cur !== state.home) {
      const out = sum(data.entries, e => isCash(e) && e.time >= monthStart(0)), pay = (id, part, name, cat, ago) => ({id, kind: 'pay', time: state.now - ago * 864e5, cur: state.home, amt: Math.max(1000, Math.round(out * part / 1000) * 1000), name, cat});
      sampleBook = {cur: state.home, since: monthStart(0), list: out ? [pay('s1', .117, 'Taxi', 'Travel', 1.500), pay('s2', .157, 'Vegetable market', 'Groceries', .5)].filter(p => p.time >= monthStart(0)) : []};
    }
    book = sampleBook; return;
  }
  sampleBook = null;
  try { book = JSON.parse(state.cash || '{}'); } catch (damaged) { book = {}; }
  if (!Array.isArray(book.list)) book.list = [];
  if (!book.since) { book.since = monthStart(0); saveBook(); }
}
function saveBook() { if (!state.sample) { app.setCash(JSON.stringify(book)); state.cash = JSON.stringify(book); } }
const isCash = e => e.type === 'EXPENSE' && e.cat === 'Cash';
const cashPaid = c => book.list.filter(p => p.kind === 'pay' && p.cur === c);
/** What should be in the wallet: the last count, or nothing at the start, then plus what was taken out and minus what was paid. */
function cashLeft(c) {
  const count = book.list.filter(p => p.kind === 'count' && p.cur === c).sort((a, b) => b.time - a.time)[0], from = count ? count.time : book.since;
  return (count ? count.amt : 0) + sum(data.entries, e => isCash(e) && e.cur === c && e.time >= from) - sum(cashPaid(c), p => p.time > from || !count && p.time >= from);
}
/** Cash payments as they show in the list of activity. */
const cashEntries = () => cashPaid(cur).map(p => ({id: 'cash:' + p.id, type: 'CASH', party: p.name, cat: p.cat, cur: p.cur, amt: p.amt, time: p.time, bank: '', acct: '', body: ''}));

/*
 * What the person told the app: ends {loan: the month of the last EMI, counted from year 0},
 * and bal {account: {amt, time}} for a balance they typed. Their banks are explained further down.
 */
let samplePlan = null, plan = {ends: {}, bal: {}, on: {}, off: {}, split: {}, extra: []};
function openPlan() {
  if (state.sample) plan = samplePlan = samplePlan || {};
  else {
    samplePlan = null;
    try { plan = JSON.parse(state.plan || '{}'); } catch (damaged) { plan = {}; }
  }
  for (const k of ['ends', 'bal', 'on', 'off', 'split']) if (!plan[k] || typeof plan[k] !== 'object') plan[k] = {};
  if (!Array.isArray(plan.extra)) plan.extra = [];
}
function savePlan() { if (!state.sample) { app.setPlan(JSON.stringify(plan)); state.plan = JSON.stringify(plan); } }

/*
 * Banks. The app finds them in the messages by itself and shows one card for each. In Settings the person can correct that.
 * A bank gets a card when the person uses it: at least two payments in the last three months. One old top-up or an offer isn't enough.
 * In the plan: on {bank: true} for one to show all the same, off {bank: true} for one that isn't theirs, split {bank: true} when they have several accounts there,
 * and extra [bank] for one that sends no messages.
 */
let raw = data, draft = null;
const found = () => [...new Set(raw.accounts.map(a => a.bank).filter(Boolean))];
const recent = b => raw.entries.filter(e => e.bank === b && !isDue(e) && e.type !== 'IGNORED' && now() - e.time < 90 * 864e5).length;
const typedFor = b => Object.keys(plan.bal).some(k => k.startsWith(b + '|') && plan.bal[k].amt > 0);
/** When no bank has two payments yet, such as on a new phone, each one that was found counts. */
const active = b => recent(b) > 1 || typedFor(b) || plan.extra.includes(b) || !found().some(x => recent(x) > 1);
const uses = b => !plan.off[b] && (!!plan.on[b] || active(b));
/** Leaves out the banks that aren't the person's, with everything that came from them. */
function keepMine() {
  const mine = x => !plan.off[x.bank];
  data = {...raw, entries: raw.entries.filter(mine), upcoming: raw.upcoming.filter(mine), accounts: raw.accounts.filter(a => !a.bank || uses(a.bank)), many: found().filter(uses).length > 1};
}

/**
 * The person's banks in this currency, one for each, because a bank can write a card, a wallet and an account with different numbers.
 * A balance is the newest one that the bank or the person gave, with what moved after it.
 */
function banks() {
  const groups = {};
  for (const a of data.accounts) if (a.cur === cur) (groups[plan.split[a.bank] ? a.bank + '|' + a.acct : a.bank + '|'] = groups[plan.split[a.bank] ? a.bank + '|' + a.acct : a.bank + '|'] || []).push(a);
  for (const b of plan.extra) if (uses(b) && cur === state.home && !data.accounts.some(a => a.bank === b)) groups[b + '|'] = [{bank: b, acct: '', bal: -1, time: 0, moves: []}];
  return Object.keys(groups).map(g => {
    const list = groups[g], a = list.reduce((x, y) => y.time > x.time ? y : x), key = g + '|' + cur, whole = g.endsWith('|');
    const own = Object.keys(plan.bal).filter(k => whole ? k.startsWith(g) && k.endsWith('|' + cur) : k === key).map(k => plan.bal[k]).sort((x, y) => y.time - x.time)[0];
    const base = own && own.time > a.time ? own : a.time ? {amt: a.bal, time: a.time} : null;
    const later = base ? [].concat(...list.map(x => x.moves || [])).filter(m => m[0] > base.time) : [];
    return {key, bank: a.bank, acct: list.length === 1 ? a.acct : '', whole, all: list.map(x => x.acct).filter(Boolean), own: base === own && !!own, time: base ? base.time : 0, said: base && base !== own ? a.said || '' : '', since: later.length, base: base ? base.amt : 0, moved: later.length > 0, bal: base ? base.amt + later.reduce((s, m) => s + m[1], 0) : null};
  });
}
const has = (a, acct) => !!acct && a.all.some(n => n.endsWith(acct) || acct.endsWith(n));
const inBank = (a, e) => e.bank === a.bank && (a.whole || has(a, e.acct));
const total = list => sum(list.filter(a => a.bal !== null).map(a => ({amt: a.bal})), () => true) + Math.max(0, cashLeft(cur));

const monthNo = t => { const d = new Date(t); return d.getFullYear() * 12 + d.getMonth(); };
const monthName = n => fmt(new Date(Math.floor(n / 12), n % 12, 1), {month: 'short', year: 'numeric'});
/** How many EMIs are still to pay, or -1 when nobody said. What the person says goes before what the messages say. */
const toPay = u => plan.ends[u.key] !== undefined ? Math.max(0, plan.ends[u.key] - monthNo(u.due) + 1) : u.left;
const lastEmi = u => monthNo(u.due) + toPay(u) - 1;
/** What is still to pay. A loan is gone after its last EMI. */
const coming = () => data.upcoming.filter(u => !u.emi || toPay(u) !== 0);
/** The account an EMI is paid from, when it has too little for it and for the EMIs before it. */
function tooLow(u) {
  const n = days(u.due), from = u.emi && u.cur === cur && n >= 0 && n <= 10 && u.acct && banks().find(a => a.bal !== null && a.bank === u.bank && has(a, u.acct));
  if (!from) return null;
  const need = sum(coming(), x => x.emi && x.cur === cur && x.bank === u.bank && x.acct === u.acct && x.due <= u.due && days(x.due) >= 0);
  return from.bal < need ? {from, need} : null;
}
const warning = u => { const low = tooLow(u); return low ? `<div class="warn" role="note">${icon('warn')}<span><b>${esc(low.from.bank)} is too low for this EMI</b>It has ${money(low.from.bal, cur)}. You need ${money(low.need, cur)} by ${fmt(u.due, {day: 'numeric', month: 'short'})}.</span></div>` : ''; };

/** Payments that repeat: the same amount month after month, or small ones that come often. Amt is what they cost in a month. */
function repeats() {
  const shops = {}, out = [];
  for (const e of data.entries) if (e.type === 'EXPENSE' && e.cur === cur && e.key && e.party && !NEEDS.includes(e.cat) && days(e.time) > -125) (shops[e.key] = shops[e.key] || []).push(e);
  for (const key in shops) {
    const list = shops[key], last = list[0], recent = list.filter(e => days(e.time) > -30), months = {};
    for (const e of list) months[monthNo(e.time)] = (months[monthNo(e.time)] || 0) + 1;
    const same = list.every(e => Math.abs(e.amt - last.amt) <= last.amt * .05);
    if (Object.keys(months).length >= 3 && same && Object.values(months).every(n => n === 1) && days(last.time) > -40) out.push({name: last.party, cat: last.cat, amt: last.amt, why: 'Every month'});
    else if (recent.length >= 4) out.push({name: last.party, cat: last.cat, amt: sum(recent, () => true), why: `${recent.length} payments in 30 days`});
  }
  return out.sort((a, b) => b.amt - a.amt);
}

/** What came in and went out in a month, n months from now. */
function totals(n) {
  const list = data.entries.filter(e => e.cur === cur && e.time >= monthStart(n) && e.time < monthStart(n + 1));
  const back = sum(list, e => e.type === 'REFUND'), cats = {}, shops = {};
  for (const e of list) if (e.type === 'EXPENSE') {
    cats[e.cat] = (cats[e.cat] || 0) + e.amt;
    if (e.cat !== 'Cash' && e.party) shops[e.party] = {amt: (shops[e.party] ? shops[e.party].amt : 0) + e.amt, n: (shops[e.party] ? shops[e.party].n : 0) + 1, cat: e.cat};
  }
  // Cash counts as spent when it is taken out. Saying what it went on moves it to that category, so that it never counts twice.
  for (const p of cashPaid(cur)) if (p.time >= monthStart(n) && p.time < monthStart(n + 1) && cats.Cash) { const part = Math.min(p.amt, cats.Cash); cats.Cash -= part; cats[p.cat] = (cats[p.cat] || 0) + part; if (!cats.Cash) delete cats.Cash; }
  // Money put into savings or investments still belongs to the person, so it isn't spending.
  const put = cats[PUT] || 0, emi = sum(list, e => e.type === 'EMI_PAID'), came = sum(list, isIn), spent = Math.max(0, sum(list, e => e.type === 'EXPENSE') - put - back);
  delete cats[PUT]; for (const s in shops) if (shops[s].cat === PUT) delete shops[s];
  return {list, back, cats, shops, put, emi, spent, in: came};
}

function upcomingRow(u) {
  const n = days(u.due), when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n} ${n === -1 ? 'day' : 'days'} ago`;
  const text = {due: `Due ${when}`, overdue: 'Overdue, your bank says', check: 'No payment seen yet', expected: n > 0 ? `In ${n} ${n === 1 ? 'day' : 'days'}` : `Expected ${when}`}[u.status];
  const tone = u.status === 'overdue' ? 'late' : u.status === 'check' || n <= 3 ? 'soon' : '', left = toPay(u);
  const inside = `${dot(u.emi ? 'EMI' : 'Bills')}<span><b>${esc(u.name)}</b><span class="tag ${tone}">${icon(tone ? 'warn' : 'clock')}${text}</span>${!u.emi ? '' : left > 0 ? `<span class="sm mut" style="display:block;margin-top:4px">${left} left, ends ${monthName(lastEmi(u))}</span>` : '<span class="sm link">When is your last EMI?</span>'}</span><span class="end"><span class="amt">${money(u.amt, u.cur)}</span><br><span class="sm mut">${fmt(u.due, {day: 'numeric', month: 'short'})}</span></span>`;
  return u.emi ? `<button class="row" data-do="loan" data-v="${esc(u.key)}">${inside}</button>` : `<div class="row">${inside}</div>`;
}
function txRow(e, dated) {
  const plus = isIn(e) || e.type === 'REFUND', off = isDue(e) || e.type === 'IGNORED' || e.type === 'TRANSFER';
  const label = isDue(e) ? 'Payment reminder' : e.type === 'CASH' ? e.cat + ', paid in cash' : e.type === 'IGNORED' ? 'Ignored' : e.type === 'TRANSFER' ? 'Transfer, not counted' : e.cat + (e.bank && data.many ? ', ' + e.bank : '');
  const n = days(e.time), more = dated ? (n === 0 ? 'Today' : n === -1 ? 'Yesterday' : fmt(e.time, {day: 'numeric', month: 'short'})) : fmt(e.time, {hour: '2-digit', minute: '2-digit'});
  return `<button class="row" data-do="open" data-v="${esc(e.id)}">${eIcon(e)}<span><b>${esc(e.party || 'Unknown')}</b><span class="sm mut">${esc(label)}</span></span><span class="end"><span class="amt ${off ? 'mut' : plus ? 'plus' : ''}">${off ? '' : plus ? '+' : '−'}${money(e.amt, e.cur)}</span><br><span class="sm mut">${more}</span></span></button>`;
}
const catRow = (c, a, max, before) => {
  const d = before === undefined ? null : a - before;
  const text = d === null ? '' : !before ? 'None the month before' : Math.abs(d) < before / 100 ? 'Same as the month before' : `${money(Math.abs(d), cur, true)} ${d > 0 ? 'more' : 'less'} than the month before`;
  return `<button class="row" data-do="cat" data-v="${esc(c)}">${dot(c)}<span><span style="display:flex;justify-content:space-between;gap:12px"><b>${esc(c)}</b><span class="amt">${money(a, cur, true)}</span></span><span class="meter"><i style="--w:${a / max * 100}%"></i></span>${text ? `<span class="sm mut" style="display:block;margin-top:6px">${text}</span>` : ''}</span></button>`;
};
const byAmount = o => Object.entries(o).sort((a, b) => (b[1].amt || b[1]) - (a[1].amt || a[1]));
const bankRows = () => found().concat(draft.extra.filter(b => !found().includes(b)));
const setRow = (act, ic, tone, title, sub, on) => `<button class="row" data-do="${act}" ${act === 'feedback' ? 'data-v=""' : act === 'currency' ? 'data-v="mine"' : ''} ${on === undefined ? '' : `role="switch" aria-checked="${on}"`}>${dot(ic, tone)}<span><b>${title}</b><span class="sm mut">${sub}</span></span>${on === undefined ? `<span class="go2">${icon('next')}</span>` : '<span class="sw"></span>'}</button>`;

const views = {
  welcome: () => `<div class="hello"><div class="art" aria-hidden="true"><p>Salary deposit<br>Amount: ${full(65e5, cur)}</p><p>EMI of ${full(115e4, cur)} is due on 15 Jan</p><p><span>Total balance</span><span class="num">${full(5350e3, cur, true)}</span></p></div>
    <h1>All your money in one simple app</h1><p class="mut">${esc(state.name)} reads the messages your bank already sends you and shows your balance in every bank, your spending and your EMIs.</p>
    <div style="margin:12px 0"><div class="row">${dot('msg', 'blue')}<span><b>Bank messages only</b><span class="sm mut">OTPs and personal chats are skipped</span></span></div><div class="row">${dot('lock', 'green')}<span><b>Stays on your phone</b><span class="sm mut">The app has no internet access</span></span></div>${setRow('currency', 'coin', 'gold', 'Your currency', esc(curName(state.home)) + ', ' + state.home)}</div>
    ${state.canRead ? '<p class="sm mut" style="margin-bottom:8px">If you allow it, the app looks through the last 12 months of SMS on this phone to find bank messages. Nothing is read before you say yes.</p><button class="btn go" data-do="askRead">Allow bank messages</button><button class="btn txt" data-do="paste">Add messages myself</button>' : '<p class="sm mut" style="margin-bottom:8px">This app can’t open your messages. It sees only what you paste or share into it.</p><button class="btn go" data-do="paste">Add a bank message</button>'}
    <button class="btn txt" data-do="sample">Try it with sample data</button></div>`,

  home: () => `<section class="stage${flat ? ' plain' : ''}">${bar(esc(state.name), curButton())}<div id="slot"></div><p class="hint"></p><button class="ico eye" data-do="hide" aria-label="${state.hidden ? 'Show amounts' : 'Hide amounts'}">${icon(state.hidden ? 'shut' : 'eye')}</button></section>${sampleNote().replace('class="note"', 'class="note low"')}
      <div class="tabs" role="group" aria-label="Cards and wallet"></div><div id="under"></div>`,

  /** The list of payments. The Spending tab opens on it; other pages open it filtered, with a way back. */
  activity() {
    const q = query.trim().toLowerCase();
    const list = data.entries.concat(cashEntries()).sort((a, b) => b.time - a.time).filter(e => e.cur === cur && (!only || inBank(only, e)) && (filter === 'all' || filter === 'in' && (isIn(e) || e.type === 'REFUND') || filter === 'spend' && (e.type === 'EXPENSE' || e.type === 'CASH') || filter === 'emi' && (e.type === 'EMI_PAID' || e.type === 'EMI_DUE') || filter === 'move' && e.type === 'TRANSFER')
      && (!cat || e.cat === cat && (e.type === 'EXPENSE' || e.type === 'CASH') && e.time >= monthStart(month) && e.time < monthStart(month + 1)) && (!q || (e.party + ' ' + e.cat + ' ' + e.bank + ' ' + e.body).toLowerCase().includes(q)));
    let last = '', out = '';
    for (const e of list.slice(0, shown)) {
      const n = days(e.time), d = n === 0 ? 'Today' : n === -1 ? 'Yesterday' : fmt(e.time, {weekday: 'long', day: 'numeric', month: 'long', ...(new Date(e.time).getFullYear() === now().getFullYear() ? {} : {year: 'numeric'})});
      if (d !== last) out += `${last ? '</div>' : ''}<h3 class="date">${last = d}</h3><div class="card">`;
      out += txRow(e);
    }
    if (last) out += '</div>';
    return (tab === 'spending' ? spendTop() : backBar('Payments')) + sampleNote() + `<div class="find">${icon('search')}<input type="search" id="q" placeholder="Search" aria-label="Search by name, bank or message" value="${esc(query)}"></div>
      <div class="chips" role="group" aria-label="Show">${cat || only ? `<button data-do="uncat" aria-pressed="true"><span>${only ? esc((only.bank + ' ' + only.acct).trim()) : esc(cat) + ', ' + fmt(monthStart(month), {month: 'long'})}${icon('close')}</span></button>` : Object.entries(FILTERS).map(([k, v]) => `<button data-do="filter" data-v="${k}" aria-pressed="${k === filter}"><span>${k === filter ? icon('tick') : ''}${v}</span></button>`).join('')}</div>
      <div id="list">${out || nothing('search', 'Nothing found', currencies().length > 1 ? 'Try another filter or search. To see another currency, change it on Home.' : 'Try another filter or search.')}${list.length > shown ? '<div style="padding:4px 16px"><button class="btn" data-do="more">Show more</button></div>' : ''}</div>`;
  },

  spending: () => views.activity(),

  /** Where the money went, month by month. */
  analysis() {
    const t = totals(month), before = totals(month - 1), first = data.entries.length ? data.entries[data.entries.length - 1].time : state.now;
    const months = [-5, -4, -3, -2, -1, 0].map(n => ({n, spent: totals(n).spent})), top = Math.max(...months.map(m => m.spent), 1);
    const full_ = months.filter(m => m.n < 0 && monthStart(m.n + 1) > first && m.spent), avg = full_.length > 1 ? full_.reduce((s, m) => s + m.spent, 0) / full_.length : 0;
    const cats = byAmount(t.cats), again = repeats(), diff = t.spent - before.spent;
    const seen = first < monthStart(month), pct = before.spent ? Math.round(Math.abs(diff) / before.spent * 100) : 0;
    const h = v => Math.max(v / top * 85, v ? 2 : 0) + '%';
    return spendTop() + sampleNote() + `<section class="card pad"><p class="mut">Spent in ${fmt(monthStart(month), {month: 'long', year: 'numeric'})}</p><p class="num big" style="font-size:36px">${money(t.spent, cur, true)}</p>
      <p class="mut" style="min-height:1.4em">${seen && before.spent ? (pct ? `${pct}% ${diff > 0 ? 'more' : 'less'} than ${fmt(monthStart(month - 1), {month: 'long'})}${month === 0 ? ', and the month isn’t over' : ''}` : 'About the same as ' + fmt(monthStart(month - 1), {month: 'long'})) : ''}</p>
      <div class="cols" role="group" aria-label="Spending in each month. Choose a month to see it.">${months.map(m => `<button data-do="pick" data-v="${m.n}" aria-pressed="${m.n === month}" aria-label="${fmt(monthStart(m.n), {month: 'long'})}, ${money(m.spent, cur, true)}" style="--h:${h(m.spent)}">${m.spent ? `<small class="num">${brief(m.spent)}</small><i></i>` : '<i class="nil"></i>'}</button>`).join('')}${avg ? `<u style="--h:${h(avg)}"></u>` : ''}</div>
      <div class="mons" aria-hidden="true">${months.map(m => m.n === month ? `<b>${fmt(monthStart(m.n), {month: 'short'}).slice(0, 3)}</b>` : `<span>${fmt(monthStart(m.n), {month: 'short'}).slice(0, 3)}</span>`).join('')}</div>
      <p class="sm mut" style="margin-top:12px">Tap a month to see it.${avg ? ` The dashed line is your average full month, ${money(avg, cur, true)}.` : ''}</p></section>`
      + `<div class="card trio duo">${[['Money in', t.in, 'in'], ['EMIs', t.emi, 'emi']].map(([k, a, f]) => `<button data-do="goto" data-v="${f}"><span class="sm mut">${k}</span><b class="num">${state.hidden || Math.max(t.in, t.emi) < 1e8 ? money(a, cur, true) : num(a, cur, true)}</b></button>`).join('')}</div>`
      + (cats.length ? head('What you bought') + card(cats.map(([c, a]) => catRow(c, a, cats[0][1])).join('')) + (t.back ? `<p class="sm mut" style="margin:10px 20px 0">${money(t.back, cur)} in refunds is taken off the total above, not off a group.</p>` : '') : nothing('chart', 'No spending this month', 'Choose another month above.'))
      + (t.put ? `<p class="sm mut" style="margin:10px 20px 0">${money(t.put, cur, true)} put into investments isn’t counted as spending.</p>` : '')
      + (month === 0 && again.length ? head('Payments that repeat') + `<p class="mut lead">They cost ${money(sum(again, () => true), cur, true)} a month. Do you still use them all?</p>` + card(again.slice(0, 6).map(x => `<button class="row" data-do="find" data-v="${esc(x.name)}">${dot(x.cat)}<span><b>${esc(x.name)}</b><span class="sm mut">${x.why}</span></span><span class="end"><span class="amt">${money(x.amt, cur)}</span><br><span class="sm mut">a month</span></span></button>`).join('')) : '');
  },

  emis() {
    const list = coming(), emis = list.filter(u => u.emi), bills = list.filter(u => !u.emi), per = {};
    for (const u of emis) per[u.cur] = (per[u.cur] || 0) + u.amt;
    const past = data.entries.filter(e => e.type === 'EMI_PAID').slice(0, 6);
    return bar('EMIs') + sampleNote()
      + (emis.length ? `<section class="card pad"><p class="mut">EMIs each month</p>${Object.entries(per).map(([c, a]) => `<p class="num big" style="font-size:36px;margin-top:4px">${money(a, c, true)}</p>`).join('')}<p class="mut" style="margin-top:6px">${emis.length === 1 ? '1 loan' : emis.length + ' loans'}</p></section>` + emis.map(warning).join('') + head('Your loans') + card(emis.map(upcomingRow).join('')) : nothing('EMI', 'No EMIs found', 'When your bank sends an EMI or loan message, it shows here.'))
      + (bills.length ? head('Bills to pay') + card(bills.map(upcomingRow).join('')) : '')
      + head('Reminders') + card(setRow('reminders', 'bell', 'gold', 'Remind me before a due date', 'Three days before, and on the day', state.reminders))
      + (past.length ? head('Paid lately') + card(past.map(e => txRow(e, true)).join('')) : '');
  },

  /** For putting right what the app found by itself. */
  banks() {
    const on = b => !!draft.use[b];
    const about = b => { const l = raw.entries.filter(e => e.bank === b); return l.length ? `${l.length} ${l.length === 1 ? 'payment' : 'payments'}, latest ${fmt(l[0].time, {day: 'numeric', month: 'short'})}` : 'You added this one'; };
    const several = b => Object.values(raw.accounts.filter(a => a.bank === b).reduce((n, a) => ({...n, [a.cur]: (n[a.cur] || 0) + 1}), {})).some(n => n > 1);
    const sw = (act, b, title, sub, yes) => `<button class="row" data-do="${act}" data-v="${esc(b)}" role="switch" aria-checked="${yes}">${act === 'useBank' ? dot('Bank', 'blue') : '<span></span>'}<span><b>${title}</b><span class="sm mut">${sub}</span></span><span class="sw"></span></button>`;
    const list = bankRows();
    return backBar('My banks') + sampleNote()
      + `<p class="lead">${list.length ? 'The app found these banks in your messages. A bank with fewer than two payments in three months starts turned off. If one isn’t yours, turn it off.' : 'No bank messages found yet.'}</p>`
      + (list.length ? card(list.map(b => sw('useBank', b, esc(b), about(b), on(b)) + (on(b) && several(b) ? sw('splitBank', b, 'I have more than one account here', 'Turn on to show each account by itself', !!draft.split[b]) : '')).join('')) : '')
      + `<div style="padding:0 16px"><button class="btn" data-do="otherBank">Add another bank</button><button class="btn go" data-do="banksSave">Save</button></div>`;
  },

  settings: () => `<header class="bar back"><button class="ico" data-do="leave" aria-label="Back">${icon('back')}</button><h1>Settings</h1></header>
    ${head('Security')}${card(setRow('lock', 'lock', 'blue', 'App lock', 'Open with fingerprint, face or phone PIN', state.lock) + setRow('hide', 'shut', 'blue', 'Hide amounts', 'Show dots in place of numbers', state.hidden))}
    ${head('Money')}${card(setRow('myBanks', 'Bank', 'blue', 'My banks', banks().map(a => esc(a.bank)).filter((b, i, l) => l.indexOf(b) === i).join(', ') || 'None yet') + setRow('currency', 'coin', 'gold', 'My currency', esc(curName(state.home)) + ', ' + state.home))}
    ${head('Messages')}${card((state.canRead ? setRow(state.granted ? 'appSettings' : 'askRead', 'msg', 'green', state.granted ? 'Reading bank messages' : 'Allow bank messages', state.granted ? 'The last 12 months, each time you open the app' : 'Needed to find your salary, spending and EMIs') : '') + setRow('paste', 'add', 'green', 'Add a message', 'Paste it, or use Share in your messages app') + setRow('reminders', 'bell', 'green', 'EMI and bill reminders', 'Three days before, and on the day', state.reminders))}
    ${head('Help')}${card(setRow('feedback', 'help', 'violet', 'Send feedback', 'You see the text before it is sent') + setRow('sample', 'star', 'violet', 'Sample data', 'Show made-up messages in place of yours', state.sample) + setRow('wipe', 'bin', 'rose', 'Delete what I added', 'Added messages, cash, balances and corrections. Your SMS stays'))}
    ${head('Privacy')}<p style="margin:0 20px">Everything is worked out on this phone. The app has no internet permission, so it cannot send your messages anywhere. Feedback goes out only through an app you pick.</p><p class="sm mut" style="margin:12px 20px 0">${esc(state.name)} test version ${esc(state.version)}. Not a bank, and not connected to your bank.</p>`,
};

/** What each card and the wallet say. The total is always there, then the accounts in this currency, then the cash. */
const STYLES = [
  {colors: ['#0a2a9c', '#1c55f0', '#0b1f74'], foil: '#8fb2ff', edge: '#7fa4ff', rim: 0x9db8ff, bar: '#ffffff', pattern: 'rose', seed: 11, glow: '#2c62ff'},
  {colors: ['#15161b', '#34363f', '#0c0d10'], foil: '#c9a65a', edge: '#b8934a', rim: 0xe0b860, bar: '#f3cf83', pattern: 'hills', seed: 23, glow: '#b98a35'},
  {colors: ['#06372f', '#0f7a66', '#042520'], foil: '#8fe6cf', edge: '#7fd8c0', rim: 0xa9eedb, bar: '#b9ffe9', pattern: 'fan', seed: 37, glow: '#14a184'},
  {colors: ['#3d0b1e', '#8f2348', '#2a0614'], foil: '#ffb3c8', edge: '#e58fa9', rim: 0xf0b3c4, bar: '#ffd9e4', pattern: 'hills', seed: 53, glow: '#b32a58'},
];
const minus = e => ['EXPENSE', 'EMI_PAID', 'CASH'].includes(e.type);
function wallet() {
  const all = banks(), known = all.filter(a => a.bal !== null), cash = Math.max(0, cashLeft(cur)), rows = known.slice(0, 3).map(a => [a.bank, a.bal]).concat([['Cash in hand', cash]]), top = Math.max(1, ...rows.map(x => x[1]));
  const list = [{key: 'all', name: 'Total balance', right: fmt(now(), {day: 'numeric', month: 'long'}), label: 'Banks and cash', amt: all.length && !known.length && !cash ? null : total(all), backTitle: 'Where it is', rows: rows.map(([n, a]) => [n, money(a, cur, true), Math.max(0, a / top)])}];
  for (const a of all.slice(0, 3)) {
    const last = data.entries.filter(e => e.cur === cur && inBank(a, e) && (minus(e) || isIn(e) || e.type === 'REFUND')).slice(0, 4), day = fmt(a.time, {day: 'numeric', month: 'short'});
    list.push({key: a.key, a, name: a.bank || 'Bank account', right: a.acct ? '•••• ' + a.acct : '', label: a.bal === null ? 'Balance' : a.moved ? 'Balance, worked out' : (a.own ? 'Balance you typed on ' : 'Balance on ') + day, amt: a.bal, last, backTitle: 'Latest payments', rows: last.map(e => [e.party || e.cat, (minus(e) ? '−' : '+') + money(e.amt, e.cur, true)])});
  }
  list.forEach((c, i) => { c.style = STYLES[i]; });
  return list;
}
const cashCard = {key: 'cash', name: 'Cash'};
const shorten = (s, n) => s.length > n ? s.slice(0, n - 1).trim() + '…' : s;
/** How a card is drawn. The numbers are places on a card that is 1600 wide and 1009 high. */
function faceOf(c) {
  const f = ({write, chip}) => { write(shorten(c.name, 22), 92, 160, 74, 700); write(c.right, 1508, 158, 58, 500, 'right', .85); chip(92, 330); write(c.label, 92, 770, 52, 500, 'left', .85); if (c.amt === null) { write('Not known yet', 92, 912, 104, 700); return; } const w = write(sign(cur), 92, 912, 76, 600), n = state.hidden ? '••••' : (c.amt < 0 ? '−' : '') + num(Math.abs(c.amt), cur, Math.abs(c.amt) >= 1e9); write(n, 92 + w + 26, 912, n.length > 12 ? 104 : 148, 700); };
  f.pattern = true; return f;
}
const backOf = c => ({write, bar}) => { write(c.backTitle, 92, 160, 68, 700); if (!c.rows.length) write('Nothing here yet', 92, 330, 60, 500, 'left', .85); c.rows.forEach(([a, b, part], i) => { const y = 320 + i * 172; write(shorten(a, 25), 92, y, 60, 500); write(b, 1508, y, 60, 700, 'right'); if (part !== undefined && !state.hidden) { bar(92, y + 34, 1416, 14, false); bar(92, y + 34, Math.max(14, 1416 * part), 14, true); } }); };

/** Fills in what stands under the cards for the one in front. */
function under(back) {
  const list = wallet(), c = picked === 'cash' ? cashCard : list.find(x => x.key === picked) || list[0], el = $('#under');
  if (!el) return;
  $('.stage').style.setProperty('--glow', c.style ? c.style.glow : '#a35a2a');
  $('.tabs').innerHTML = [list[0], cashCard, ...list.slice(1)].map(x => `<button data-do="front" data-v="${esc(x.key)}" aria-pressed="${x.key === c.key}">${esc(shorten(x.name, 18))}</button>`).join('') + (banks().length > 3 ? '<button data-do="accounts">All banks</button>' : '');
  $('.hint').textContent = flat ? '' : c.key !== 'cash' ? 'Drag to turn. Tap to flip.' : state.hidden || cashLeft(cur) < 1000 ? 'Drag to turn.' : 'Tap a note to see it. Drag to turn.';
  if (stage) stage.canvas.setAttribute('aria-label', c.key === 'cash' ? `Wallet with ${money(cashLeft(cur), cur)} in cash` : `${c.name} card, ${back ? 'back' : 'front'}. ${c.label}: ${c.amt === null ? 'not known' : money(c.amt, cur, c.whole)}`);
  const box = html => `<div class="card pad info">${html}</div>`;
  if (c.key === 'all') {
    const t = totals(0), next = coming().find(u => u.emi && u.cur === cur), missing = banks().filter(a => a.bal === null);
    el.innerHTML = (next ? warning(next) : '')
      + missing.slice(0, 2).map(a => `<div class="warn info" role="note">${icon('add')}<span><b>${esc(a.bank)} ${a.acct ? '•••• ' + esc(a.acct) : ''} isn’t in the total</b>Its messages don’t say the balance.<button data-do="balance" data-v="${esc(a.key)}">Type the balance</button></span></div>`).join('')
      + card(`<button class="row" data-tab="spending">${dot('Shopping')}<span><b>Spent this month</b><span class="sm mut">${byAmount(t.cats).length ? 'Most on ' + esc(byAmount(t.cats)[0][0]).toLowerCase() : 'Nothing yet'}</span></span><span class="end amt">${money(t.spent, cur)}</span></button>`
        + (next ? `<button class="row" data-tab="emis">${dot('EMI')}<span><b>Next EMI</b><span class="sm mut">${esc(next.name)}</span></span><span class="end"><span class="amt">${money(next.amt, cur)}</span><br><span class="sm mut">${fmt(next.due, {day: 'numeric', month: 'short'})}</span></span></button>` : ''))
      + (t.list.length ? '' : others());
  } else if (c.key === 'cash') {
    const outs = data.entries.filter(e => isCash(e) && e.cur === cur).slice(0, 3).map(e => ({time: e.time, html: txRow({...e, type: 'REFUND', cat: 'Cash', party: 'Cash withdrawal'}, true).replace('Refund</span>', 'From your bank message</span>')}));
    const own = book.list.filter(p => p.cur === cur).map(p => ({time: p.time, html: p.kind === 'pay' ? txRow({...p, id: 'cash:' + p.id, type: 'CASH', party: p.name}, true) : `<button class="row" data-do="open" data-v="cash:${esc(p.id)}">${dot('tick', 'blue')}<span><b>You set your cash in hand</b><span class="sm mut">The wallet starts from this</span></span><span class="end"><span class="amt mut">${money(p.amt, cur)}</span><br><span class="sm mut">${days(p.time) === 0 ? 'Today' : fmt(p.time, {day: 'numeric', month: 'short'})}</span></span></button>`}));
    const rows = outs.concat(own).sort((a, b) => b.time - a.time).slice(0, 4);
    el.innerHTML = `<div class="two side"><button class="btn go" data-do="cashPay">I paid cash</button><button class="btn" data-do="cashCount">Edit cash in hand</button></div>` + (rows.length ? `<div style="height:12px"></div>` + card(rows.map(x => x.html).join('')) : '<p class="mut" style="margin:16px 20px 0">When you take out cash, your bank’s message puts it in this wallet. If you already carry some, tap “Edit cash in hand”.</p>');
  } else el.innerHTML = `<div class="two side"><button class="btn" data-do="balance" data-v="${esc(c.key)}">${c.amt === null ? 'Type the balance' : 'Check balance'}</button><button class="btn" data-do="bank" data-v="${esc(c.key)}">All payments</button></div><div style="height:12px"></div>` + (c.last.length ? card(c.last.slice(0, 3).map(e => txRow(e, true)).join('')) : box('<p class="mut">No payments found for this account.</p>'));
  if (!state.canRead && c.key === 'all') el.innerHTML += '<div style="padding:0 16px"><button class="btn" data-do="paste">Add a bank message</button></div>';
}

// The cards are pictures, so their letters have to be there before they are drawn.
let fontsReady = false;
Promise.all(['500 20px Figtree', '700 20px "Playfair Display"', '900 20px "Playfair Display"'].map(x => document.fonts.load(x))).catch(() => {}).then(() => { fontsReady = true; if ($('#slot')) render(true); });
/** Puts the 3D cards on the page. They are kept between pages, because making them takes a phone a moment. */
function show3d() {
  const slot = $('#slot'), list = wallet(), cash = state.hidden ? null : Math.max(0, cashLeft(cur)), key = cur + list.map(c => c.key).join('|');
  if (picked !== 'cash' && !list.some(c => c.key === picked)) picked = 'all';
  const at = picked === 'cash' ? list.length : list.findIndex(c => c.key === picked);
  const looks = list.map(c => JSON.stringify([c.name, c.right, c.label, c.amt, c.rows, state.hidden]));
  if (!flat && stage && stage.key !== key) { stage.view.stop(); stage.canvas.remove(); stage = null; }
  if (!flat && !fontsReady) return;
  if (!flat && !stage) {
    const canvas = document.createElement('canvas'); canvas.setAttribute('role', 'img'); slot.append(canvas);
    try {
      const mine = {canvas, key, looks, cash, n: list.length, at: 0};
      mine.view = window.Wallet3D(canvas, {cards: list.map(c => ({style: c.style, front: faceOf(c), back: backOf(c)})), cash, code: cur, changed(id, back) { mine.at = id; picked = id === mine.n ? 'cash' : (wallet()[id] || {key: 'all'}).key; under(back); },
        failed(lost) { mine.view.stop(); canvas.remove(); if (stage === mine) stage = null; if (!lost) flat = true; if ($('#slot')) render(true); }});
      stage = mine;
    } catch (no3d) { canvas.remove(); flat = true; $('.stage').classList.add('plain'); }
  }
  if (flat) { const c = list[at]; slot.innerHTML = `<div class="flatcard" style="--a:${c ? c.style.colors[0] : '#4a2412'};--b:${c ? c.style.colors[1] : '#7a3d1e'}"><p>${esc(c ? c.name : 'Cash')}<span>${esc(c ? c.right : '')}</span></p><p>${esc(c ? c.label : 'In your wallet')}</p><p class="num">${c && c.amt === null ? 'Not known yet' : money(c ? c.amt : cashLeft(cur), cur)}</p></div>`; return; }
  if (stage.canvas.parentNode !== slot) slot.append(stage.canvas);
  list.forEach((c, i) => { if (stage.looks[i] !== looks[i]) { stage.view.redraw(i, faceOf(c), backOf(c)); stage.looks[i] = looks[i]; } });
  if (stage.cash !== cash) { stage.view.fill(cash); stage.cash = cash; }
  if (stage.at !== at) stage.view.pick(at);
}

let drawn = '';
function render(keep) {
  const cs = currencies();
  if (!cur || !cs.includes(cur) && cur !== state.home) cur = state.chosen || cs.includes(state.home) || !cs.length ? state.home : cs[0];
  const main = $('#main'), y = main.scrollTop, start = !state.granted && !state.sample && !state.added;
  const view = start && tab !== 'settings' ? 'welcome' : tab;
  if (view !== 'banks') draft = null;
  else if (!draft) draft = {use: found().concat(plan.extra).reduce((o, b) => ({...o, [b]: uses(b)}), {}), split: {...plan.split}, extra: [...plan.extra]};
  $('#nav').hidden = ['welcome', 'settings', 'banks'].includes(view);
  if (stage && stage.canvas.parentNode) stage.canvas.remove();
  main.innerHTML = !loaded && !start ? '<p class="bar" role="status">Reading your bank messages…</p><div class="bone" style="height:210px"></div><div class="bone" style="height:88px"></div><div class="bone" style="height:300px"></div>'
    : view !== 'welcome' && view !== 'settings' && view !== 'banks' && !raw.entries.length ? bar(esc(state.name), view === 'home' ? curButton() : '') + `<div class="empty">${dot('inbox', 'blue')}<h2>No bank messages found</h2><p class="mut">${esc(state.name)} looked for messages about payments, salary and EMIs and found none it could read. If your bank does send them, please tell us what they look like.</p><button class="btn go" data-do="paste">Add a message</button><button class="btn txt" data-do="feedback" data-v="">Tell us</button></div>`
    : views[view]();
  if ($('#slot')) { show3d(); under(); }
  main.classList.toggle('new', drawn !== view + loaded);
  drawn = view + loaded;
  main.scrollTop = keep ? y : 0;
  for (const b of document.querySelectorAll('#nav button')) b.dataset.tab === (tab === 'activity' || tab === 'analysis' ? 'spending' : tab) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}
/** Goes to a page and forgets the last search and filter there. */
function goTo(page) { tab = page; cat = ''; only = null; query = ''; filter = page === 'spending' ? 'spend' : 'all'; shown = 100; render(); }
function reload() { state = JSON.parse(app.state()); app.load(); }

function sheet(html) { const d = $('#sheet'); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
const close = () => $('#sheet').close();
let snackTimer;
function snack(text) { const n = $('#snack'); n.textContent = text; n.hidden = false; clearTimeout(snackTimer); snackTimer = setTimeout(() => { n.hidden = true; }, 4000); }
const notice = (h, p) => sheet(`<h2>${h}</h2><p style="margin-top:8px">${p}</p><button class="btn go" data-do="close">OK</button>`);

/** An amount that someone typed, in thousandths. It takes 1,200.50 and 12,5 and Arabic numbers. */
function typed(text) {
  let t = text.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g, '.').replace(/[\s٬]/g, '');
  t = /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  return /^\d{1,11}(\.\d*)?$/.test(t) ? Math.round(parseFloat(t) * 1000) : NaN;
}

/** Hides account numbers, references, links and payment addresses, so that a report is safer to send. */
const mask = s => s.replace(/https?:\S+/g, '[link]').replace(/[\w.-]+@[\w.-]+/g, '[address]').replace(/\+?\d{5,}/g, d => '#'.repeat(d.length)).replace(/([xX*]+)\d{3,6}/g, '$1####').replace(/((?:a\/c|acct|account|card|from|by|to|من|حساب)[^\d\n]{0,12})\d{3,6}\b(?![.,]\d)/gi, '$1####');

const actions = {
  currency: v => sheet(`<h2 tabindex="-1" autofocus>${v ? 'My currency' : 'Choose a currency'}</h2><div class="find" style="margin:12px 0 0">${icon('search')}<input type="search" id="c-q" data-mine="${v}" placeholder="Search" aria-label="Search by currency name or code"></div><div id="c-list">${curRows('', v)}</div>`),
  cur(v) {
    const code = v.slice(0, 3);
    close(); shown = 100; cur = code;
    // Looking at another currency found in the messages doesn't change the person's own one, because that decides what $ and Rs mean.
    if (v.length === 3 && currencies().includes(code)) { render(true); return; }
    app.setCurrency(code); reload();
  },
  filter: v => { filter = v; shown = 100; render(); },
  cat: v => { only = null; from = tab; tab = 'activity'; filter = 'all'; query = ''; cat = v; shown = 100; render(); },
  uncat: () => { cat = ''; only = null; render(); },
  up: () => { goTo(tab === 'analysis' ? 'spending' : tab === 'banks' ? 'settings' : from); },
  find: v => { from = tab; tab = 'activity'; cat = ''; only = null; filter = 'all'; query = v; shown = 100; render(); },
  bank: v => { from = tab; tab = 'activity'; cat = ''; query = ''; filter = 'all'; only = banks().find(a => a.key === v) || null; shown = 100; render(); },
  more: () => { shown += 100; render(true); },
  close,
  askRead: () => app.askRead(),
  appSettings: () => app.appSettings(),
  sample: () => { app.setSample(!state.sample); loaded = false; tab = 'home'; month = 0; cur = ''; picked = 'all'; reload(); render(); },
  useMine: () => { app.setSample(false); loaded = false; state = JSON.parse(app.state()); tab = 'home'; cur = ''; if (state.canRead && !state.granted) app.askRead(); reload(); render(); },
  pick: v => { month = +v; render(true); },
  leave: () => { tab = 'home'; render(); },
  accounts: () => sheet(`<h2>All banks</h2><div style="margin:8px -16px 0">${banks().map(a => `<button class="row" data-do="balance" data-v="${esc(a.key)}">${dot('Cash', 'blue')}<span><b>${esc(a.bank || 'Bank account')}</b><span class="sm mut">${a.acct ? '•••• ' + esc(a.acct) : ''}</span></span><span class="end amt">${a.bal === null ? 'Not known' : money(a.bal, cur)}</span></button>`).join('')}</div><button class="btn txt" data-do="close">Close</button>`),
  balance(key) {
    const a = banks().find(x => x.key === key); if (!a) return;
    sheet(`<h2>${esc(a.bank)} ${a.acct ? '•••• ' + esc(a.acct) : ''}</h2><p class="mut" style="margin-top:8px">${a.bal === null ? 'This bank’s messages don’t say the balance. Type it once, and each new payment will change it.' : `${a.own ? 'You typed' : 'This message said'} ${money(a.base, cur)} on ${fmt(a.time, {day: 'numeric', month: 'long', year: 'numeric'})}.${a.moved ? ` ${a.since === 1 ? 'One payment' : a.since + ' payments'} after it changed the balance to ${money(a.bal, cur)}.` : ''}`}</p>${a.said ? `<p class="msg" dir="auto">${esc(a.said)}</p>` : ''}<label>Balance now, in ${esc(cur)}<input id="k-amt" inputmode="decimal" autocomplete="off" value="${a.bal !== null && a.bal >= 0 && !state.hidden ? a.bal / 1000 : ''}"></label><p class="bad" id="k-bad" role="alert"></p><button class="btn go" data-do="balanceSave" data-v="${esc(key)}">Save</button><button class="btn" data-do="notMine" data-v="${esc(a.bank)}">I don’t use this bank</button><button class="btn txt" data-do="close">Cancel</button>`);
  },
  balanceSave(key) { const amt = typed($('#k-amt').value); if (!(amt >= 0)) { $('#k-bad').textContent = 'Type an amount, such as 500.'; return; } plan.bal[key] = {amt, time: Date.now()}; savePlan(); close(); render(true); snack('Balance saved'); },
  notMine(b) { plan.off[b] = true; delete plan.on[b]; plan.extra = plan.extra.filter(x => x !== b); savePlan(); close(); keepMine(); picked = 'all'; render(); snack('Removed. You can turn it on again in My banks'); },
  myBanks: () => { close(); tab = 'banks'; render(); },
  useBank: b => { draft.use[b] = !draft.use[b]; render(true); },
  splitBank: b => { draft.split[b] = !draft.split[b]; render(true); },
  banksSave() {
    const on = {}, off = {};
    for (const b of found()) if (draft.use[b]) { if (!active(b) || plan.on[b]) on[b] = true; } else if (uses(b) || plan.off[b]) off[b] = true;
    Object.assign(plan, {on, off, split: draft.split, extra: draft.extra.filter(b => draft.use[b])});
    draft = null; savePlan(); keepMine(); tab = 'home'; picked = 'all'; render();
  },
  otherBank: () => sheet(`<h2>Add a bank</h2><p class="mut" style="margin-top:8px">For a bank that sends no messages. You type its balance, and change it when you want.</p><label>Bank name<input id="k-name" autocomplete="off" maxlength="30"></label><label>Balance now, in ${esc(state.home)}<input id="k-amt" inputmode="decimal" autocomplete="off"></label><p class="bad" id="k-bad" role="alert"></p><button class="btn go" data-do="otherSave">Add</button><button class="btn txt" data-do="close">Cancel</button>`),
  otherSave() {
    const name = $('#k-name').value.trim().replace(/\|/g, ' '), amt = typed($('#k-amt').value), same = bankRows().find(b => b.toLowerCase() === name.toLowerCase());
    if (!name || !same && !(amt >= 0)) { $('#k-bad').textContent = name ? 'Type an amount, such as 500.' : 'Type the bank’s name.'; return; }
    if (!same) draft.extra.push(name);
    draft.use[same || name] = true;
    if (amt >= 0) { plan.bal[(same || name) + '||' + state.home] = {amt, time: Date.now()}; savePlan(); }
    close(); render(true);
  },
  loan(key) {
    const u = data.upcoming.find(x => x.key === key); if (!u) return;
    const left = toPay(u), at = left > 0 ? lastEmi(u) : monthNo(u.due), y = new Date(state.now).getFullYear(), years = Array.from({length: 31}, (_, i) => y + i), fact = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    sheet(`<div class="mid">${dot('EMI')}<p style="font-size:34px;font-weight:700;margin-top:8px" class="num">${money(u.amt, u.cur)}</p><h2>${esc(u.name)}</h2></div><dl class="facts">${fact('Next EMI', fmt(u.due, {day: 'numeric', month: 'long', year: 'numeric'}))}${left > 0 ? fact('EMIs left', left) + fact('Last EMI', monthName(lastEmi(u))) + fact('Still to pay', money(left * u.amt, u.cur)) : ''}</dl>
      <h2 style="margin-top:20px">${left > 0 ? 'Is the last EMI right?' : 'When is your last EMI?'}</h2><p class="mut" style="margin-top:4px">${plan.ends[key] !== undefined ? 'You typed this month.' : left > 0 ? 'This comes from your bank’s message.' : 'Your loan papers or your bank’s app show it.'}</p>
      <div class="two"><label>Month<select id="l-m">${Array.from({length: 12}, (_, i) => `<option value="${i}" ${i === at % 12 ? 'selected' : ''}>${fmt(new Date(2026, i, 1), {month: 'long'})}</option>`).join('')}</select></label><label>Year<select id="l-y">${years.map(n => `<option ${n === Math.floor(at / 12) ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <p class="bad" id="k-bad" role="alert"></p><button class="btn go" data-do="loanSave" data-v="${esc(key)}">Save</button>${plan.ends[key] !== undefined ? `<button class="btn" data-do="loanDrop" data-v="${esc(key)}">Remove what I typed</button>` : ''}<button class="btn txt" data-do="close">Close</button>`);
  },
  loanSave(key) {
    const u = data.upcoming.find(x => x.key === key), end = +$('#l-y').value * 12 + +$('#l-m').value;
    if (end < monthNo(u.due)) { $('#k-bad').textContent = `The next EMI is in ${monthName(monthNo(u.due))}, so the last one can’t be earlier.`; return; }
    plan.ends[key] = end; savePlan(); close(); render(true); snack('Saved');
  },
  loanDrop(key) { delete plan.ends[key]; savePlan(); close(); render(true); snack('Removed'); },
  front: v => { if (!flat && stage) { const i = v === 'cash' ? stage.n : wallet().findIndex(c => c.key === v); if (i === stage.at) stage.view.flip(); else stage.view.pick(i); } else { picked = v; render(true); } },
  cashPay: () => sheet(`<h2>What did you pay in cash?</h2><label>Amount in ${esc(cur)}<input id="k-amt" inputmode="decimal" autocomplete="off"></label><label>What for<input id="k-name" autocomplete="off" maxlength="40" placeholder="Such as taxi or lunch"></label><label>Category<select id="k-cat">${CASH_CATS.map(c => `<option>${c}</option>`).join('')}</select></label><p class="bad" id="k-bad" role="alert"></p><button class="btn go" data-do="cashSave" data-v="pay">Save</button><button class="btn txt" data-do="close">Cancel</button>`),
  cashCount: () => sheet(`<h2>How much cash do you have in hand?</h2><label>Amount in ${esc(cur)}<input id="k-amt" inputmode="decimal" autocomplete="off" value="${state.hidden ? '' : Math.max(0, cashLeft(cur)) / 1000}"></label><p class="bad" id="k-bad" role="alert"></p><button class="btn go" data-do="cashSave" data-v="count">Save</button><button class="btn txt" data-do="close">Cancel</button>`),
  cashSave(kind) {
    const amt = typed($('#k-amt').value), have = cashLeft(cur), bad = t => { $('#k-bad').textContent = t; };
    if (!(amt > 0) && !(kind === 'count' && amt === 0)) { bad('Type an amount, such as 20.'); return; }
    if (kind === 'pay' && amt > have) { bad(`Your wallet has ${money(Math.max(0, have), cur)}. If you carry more, edit your cash in hand first.`); return; }
    const item = {id: Date.now().toString(36), kind, time: Date.now(), cur, amt};
    if (kind === 'pay') { item.cat = $('#k-cat').value; item.name = $('#k-name').value.trim() || item.cat; } else book.list = book.list.filter(p => p.kind !== 'count' || p.cur !== cur);
    book.list.push(item); saveBook(); state.now = Math.max(state.now, item.time); close(); render(true); snack(kind === 'pay' ? 'Payment saved' : 'Wallet updated');
  },
  cashDrop(id) { book.list = book.list.filter(p => p.id !== id); saveBook(); close(); render(true); snack('Removed'); },
  hide: () => { app.setHidden(!state.hidden); state = JSON.parse(app.state()); render(true); },
  lock: () => app.setLock(!state.lock),
  goto: v => { from = tab; tab = 'activity'; cat = ''; only = null; query = ''; filter = v; shown = 100; render(); },
  reminders: () => app.setReminders(!state.reminders),
  about: () => notice('Preview with sample data', 'You can tap through every screen here. Reading real messages, reminders and the app lock work only in the Android app.'),
  open(id) {
    if (id.startsWith('cash:')) {
      const p = book.list.find(x => 'cash:' + x.id === id); if (!p) return;
      sheet(`<div class="mid">${dot(p.kind === 'pay' ? p.cat : 'tick', p.kind === 'pay' ? undefined : 'blue')}<p style="font-size:34px;font-weight:700;margin-top:8px" class="num">${money(p.amt, p.cur)}</p><h2>${esc(p.kind === 'pay' ? p.name : 'You set your cash in hand')}</h2><p class="mut">${p.kind === 'pay' ? esc(p.cat) + ', paid in cash' : ''} ${fmt(p.time, {weekday: 'short', day: 'numeric', month: 'long'})}</p></div><button class="btn del" data-do="cashDrop" data-v="${esc(p.id)}">Remove this</button><button class="btn txt" data-do="close">Close</button>`);
      return;
    }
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
    if (n > 0) { if (state.sample) app.setSample(false); tab = 'home'; actions.goto('all'); cur = ''; close(); reload(); snack(n === 1 ? '1 payment added' : `${n} payments added`); }
    else notice('No payment found', state.preview ? 'Adding messages works only in the Android app.' : state.name + ' couldn’t read a payment in that text. OTPs, offers and failed payments are skipped on purpose.');
  },
  feedback(id) {
    const e = data.entries.find(x => x.id === id);
    const text = e ? `${state.name} ${state.version} read this message wrongly.\n\nIt said: ${TYPES[e.type] || 'Payment reminder'}, ${full(e.amt, e.cur)}, ${mask(e.party)}, ${e.cat}\nIt should be: \n\nMessage from ${mask(e.sender) || 'my bank'}:\n${mask(e.body)}` : `${state.name} ${state.version} feedback:\n\n`;
    sheet(`<h2>Send feedback</h2><label>Check the text first. Long numbers are hidden, but names and amounts are not.<textarea id="r-text" dir="auto" style="min-height:240px">${esc(text)}</textarea></label><button class="btn go" data-do="send">Choose how to send it</button><button class="btn txt" data-do="close">Cancel</button>`);
  },
  send: () => { const t = $('#r-text').value; close(); app.share(t); },
  wipe: () => sheet(`<h2>Delete what you added?</h2><p style="margin-top:8px">Messages you pasted or shared, your cash records, the balances and loan dates you typed, and all your corrections will be removed from this app. This can’t be undone. Your SMS inbox stays as it is.</p><button class="btn del" data-do="wipeYes">Delete</button><button class="btn txt" data-do="close">Keep them</button>`),
  wipeYes: () => { app.wipe(); close(); reload(); snack('Deleted'); },
};

document.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) { if (ev.target === $('#sheet')) close(); return; }
  if (b.dataset.tab) goTo(b.dataset.tab);
  else if (b.dataset.do) actions[b.dataset.do](b.dataset.v);
});
document.addEventListener('change', ev => { if (ev.target.id === 'f-type') $('#f-catl').hidden = ev.target.value !== 'EXPENSE'; });
document.addEventListener('input', ev => {
  if (ev.target.id === 'c-q') { $('#c-list').innerHTML = curRows(ev.target.value, ev.target.dataset.mine); return; }
  if (ev.target.id !== 'q') return;
  query = ev.target.value; shown = 100;
  const box = document.createElement('div');
  box.innerHTML = views[tab]();
  $('#list').replaceWith(box.querySelector('#list'));
});

/** Called by the app. */
window.Page = {
  data(json) { raw = {accounts: [], ...json}; loaded = true; openPlan(); keepMine(); openBook(); render(true); },
  changed() { reload(); render(true); },
  denied() { sheet(`<h2>Messages aren’t allowed yet</h2><p style="margin-top:8px">${esc(state.name)} can’t find your salary or EMIs without this. In the app’s settings, open Permissions, then SMS, and choose Allow.</p><p class="mut" style="margin-top:8px">If SMS is greyed out, tap the three dots at the top of that settings page and choose “Allow restricted settings” first.</p><button class="btn go" data-do="appSettings">Open settings</button><button class="btn txt" data-do="close">Not now</button>`); },
  added(n) { reload(); n ? snack('Payment added') : notice('No payment found', state.name + ' couldn’t read a payment in that text.'); },
  noScreenLock() { notice('Set a screen lock first', 'Your phone has no PIN, pattern or fingerprint. Add one in the phone’s settings, then turn this on.'); },
  /** True when the back button was used up inside the page. */
  back() { if ($('#sheet').open) { close(); return true; } if (tab === 'activity' || tab === 'analysis' || tab === 'banks') { actions.up(); return true; } if (tab !== 'home') { tab = 'home'; render(); return true; } return false; },
};
render();
app.load();
}
