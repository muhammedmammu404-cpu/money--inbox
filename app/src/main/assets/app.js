'use strict';
{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const app = window.Android;
const TYPES = {SALARY: 'Salary', INCOME: 'Other money in', EXPENSE: 'Spending', EMI_PAID: 'EMI paid', REFUND: 'Refund', TRANSFER: 'Transfer, not counted', IGNORED: 'Ignore this message'};
const CATS = ['Food', 'Groceries', 'Fuel', 'Travel', 'Phone and internet', 'Bills', 'Rent', 'Health', 'Shopping', 'Entertainment', 'Insurance', 'Savings and investments', 'Family and transfers', 'Cash', 'Other'];
// Nobody should be told to cut these, so the app doesn't suggest it.
const NEEDS = ['Groceries', 'Fuel', 'Phone and internet', 'Bills', 'Rent', 'Health', 'Insurance', 'Savings and investments', 'Family and transfers', 'Cash'];
const PUT = 'Savings and investments';
const FILTERS = {all: 'All', in: 'Money in', spend: 'Spending', emi: 'EMIs', move: 'Transfers'};
const CASH_CATS = CATS.filter(c => c !== 'Cash');
const isIn = e => e.type === 'SALARY' || e.type === 'INCOME', isDue = e => e.type === 'EMI_DUE' || e.type === 'BILL_DUE';

let state = JSON.parse(app.state()), data = {entries: [], upcoming: [], accounts: []}, loaded = false;
let picked = 'month', flat = false, stage = null;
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
  'bell': 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', 'msg': 'M4 5h16v12H9l-5 3z', 'bin': 'M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14', 'star': 'M4 14V5h16v14H4M8 9h8M8 13h5', 'down': 'm6 9 6 6 6-6', 'coin': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM14.500 9.500c-.5-1-1.500-1.500-2.500-1.500-1.500 0-2.500.8-2.500 2s1 1.700 2.500 2 2.500.8 2.500 2-1 2-2.500 2c-1 0-2-.5-2.500-1.500M12 6.500V8M12 16v1.500', 'next': 'm9 5 7 7-7 7', 'prev': 'm15 5-7 7 7 7',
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
const bar = (title, more = curButton()) => `<header class="bar"><h1>${title}</h1>${more}${gear()}</header>`;
const sampleNote = () => state.sample ? `<div class="note"><span>Sample data, not real money</span><button data-do="${state.preview ? 'about' : 'useMine'}">${state.preview ? 'About' : 'Use mine'}</button></div>` : '';
/** Buttons for the other currencies that do have payments. */
const others = () => currencies().filter(c => c !== cur).slice(0, 3).map(c => `<div style="padding:0 16px"><button class="btn" data-do="cur" data-v="${esc(c)}">Show ${esc(curName(c))}</button></div>`).join('');
const nothing = (ic, h, p) => `<div class="empty">${dot(ic, 'blue')}<h2>${h}</h2><p class="mut">${p}</p></div>`;
const head = (h, b = '') => `<div class="head"><h2>${h}</h2>${b}</div>`;
const card = rows => `<div class="card">${rows}</div>`;
const monthBar = () => { const oldest = data.entries.length ? data.entries[data.entries.length - 1].time : state.now; return `<div class="month"><button class="ico" data-do="month" data-v="-1" aria-label="Previous month" ${oldest >= monthStart(month) ? 'disabled' : ''}>${icon('prev')}</button><span aria-live="polite">${fmt(monthStart(month), {month: 'long', year: 'numeric'})}</span><button class="ico" data-do="month" data-v="1" aria-label="Next month" ${month >= 0 ? 'disabled' : ''}>${icon('next')}</button></div>`; };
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
 * The savings plan: goal {currency: amount a month}, ids {payment: 1 when it wasn't needed, 0 when it was},
 * and shops {key: {cut: true or false, time}}, where false means that the person needs it and doesn't want to hear about it again.
 */
let samplePlan = null, plan = {goal: {}, ids: {}, shops: {}};
function openPlan() {
  if (state.sample) {
    if (!samplePlan || samplePlan.cur !== state.home) {
      const pizza = data.entries.find(e => e.key === 'out:pizza place' && e.time >= monthStart(0)), was = cur;
      cur = state.home; const saved = totals(0).saved; cur = was;
      samplePlan = {cur: state.home, goal: saved > 0 ? {[state.home]: nice(saved * 1.200)} : {}, ids: pizza ? {[pizza.id]: 1} : {}, shops: {}};
    }
    plan = samplePlan; return;
  }
  samplePlan = null;
  try { plan = JSON.parse(state.plan || '{}'); } catch (damaged) { plan = {}; }
  for (const k of ['goal', 'ids', 'shops']) if (!plan[k] || typeof plan[k] !== 'object') plan[k] = {};
}
function savePlan() { if (!state.sample) { app.setPlan(JSON.stringify(plan)); state.plan = JSON.stringify(plan); } }
/** Rounds an amount up to one that a person would pick, such as 4,500. */
const nice = a => { const step = 10 ** Math.max(3, Math.floor(Math.log10(a)) - 1) * 5; return Math.ceil(a / step) * step; };
const unneeded = n => data.entries.filter(e => e.type === 'EXPENSE').concat(cashEntries()).filter(e => e.cur === cur && plan.ids[e.id] === 1 && e.time >= monthStart(n) && e.time < monthStart(n + 1)).sort((a, b) => b.time - a.time);

/** Payments that a person could stop: the same amount month after month, or small ones that come often. Amt is what they cost in a month. */
function ideas() {
  const shops = {}, out = [];
  for (const e of data.entries) if (e.type === 'EXPENSE' && e.cur === cur && e.key && e.party && !NEEDS.includes(e.cat) && days(e.time) > -125) (shops[e.key] = shops[e.key] || []).push(e);
  for (const key in shops) {
    const list = shops[key], last = list[0], recent = list.filter(e => days(e.time) > -30), months = {};
    for (const e of list) { const d = new Date(e.time), m = d.getFullYear() * 12 + d.getMonth(); months[m] = (months[m] || 0) + 1; }
    const m = Object.keys(months), same = list.every(e => Math.abs(e.amt - last.amt) <= last.amt * .05);
    if (m.length >= 3 && same && Object.values(months).every(n => n === 1) && days(last.time) > -40) out.push({key, name: last.party, cat: last.cat, amt: last.amt, why: 'Every month', fixed: true});
    else if (recent.length >= 4) out.push({key, name: last.party, cat: last.cat, amt: sum(recent, () => true), why: `${recent.length} payments in 30 days`});
  }
  return out.sort((a, b) => b.amt - a.amt);
}
const openIdeas = () => ideas().filter(i => !plan.shops[i.key]);
const ideaRow = i => `<div class="row ask">${dot(i.cat)}<span><b>${esc(i.name)}</b><span class="sm mut">${i.why}</span></span><span class="end"><span class="amt">${money(i.amt, cur)}</span><br><span class="sm mut">a month</span></span><span class="pair"><button data-do="stop" data-v="${esc(i.key)}">Stop paying</button><button data-do="need" data-v="${esc(i.key)}">I need it</button></span></div>`;
/** What the person decided to stop, and whether it did stop. */
function cutRows() {
  return Object.entries(plan.shops).filter(([, s]) => s.cut && s.cur === cur).map(([key, s]) => {
    const again = data.entries.filter(e => e.key === key && e.type === 'EXPENSE' && e.cur === cur && e.time > s.time);
    const text = again.length ? `Paid again on ${fmt(again[0].time, {day: 'numeric', month: 'short'})}` : `No payment since ${fmt(s.time, {day: 'numeric', month: 'short'})}`;
    return `<button class="row" data-do="cutInfo" data-v="${esc(key)}">${dot('cut', again.length ? 'rose' : 'green')}<span><b>${esc(s.name)}</b><span class="tag ${again.length ? 'late' : 'good'}">${icon(again.length ? 'warn' : 'tick')}${text}</span></span><span class="end"><span class="amt">${money(s.amt, cur)}</span><br><span class="sm mut">a month</span></span></button>`;
  }).join('');
}
/** Payments from the last two weeks that weren't clearly needed, for the person to judge. */
const toJudge = (skip = new Set(ideas().map(i => i.key))) => data.entries.filter(e => e.type === 'EXPENSE' && e.cur === cur && !NEEDS.includes(e.cat) && days(e.time) > -14 && plan.ids[e.id] === undefined && !plan.shops[e.key] && !skip.has(e.key)).slice(0, 3);
/** How much of the goal is saved. */
function goalLine(saved) {
  const goal = plan.goal[cur]; if (!goal) return '';
  const left = goal - saved;
  return `<span class="meter tall"><i style="--w:${state.hidden ? 0 : Math.max(0, Math.min(100, saved / goal * 100))}%"></i></span><span class="mut" style="display:block;margin-top:8px">${left <= 0 ? `Goal of ${money(goal, cur, true)} reached so far` : `${money(left, cur, true)} to go to your goal of ${money(goal, cur, true)}`}</span>`;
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
  return {list, back, cats, shops, put, emi, spent, in: came, saved: came - emi - spent};
}

function upcomingRow(u) {
  const n = days(u.due), when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n} ${n === -1 ? 'day' : 'days'} ago`;
  const text = {due: `Due ${when}`, overdue: 'Overdue, your bank says', check: 'No payment seen yet', expected: `Expected ${when}`}[u.status];
  const tone = u.status === 'overdue' ? 'late' : u.status === 'check' || n <= 3 ? 'soon' : '';
  return `<div class="row">${dot(u.emi ? 'EMI' : 'Bills')}<span><b>${esc(u.name)}</b><span class="tag ${tone}">${icon(tone ? 'warn' : 'clock')}${text}</span></span><span class="end"><span class="amt">${money(u.amt, u.cur)}</span><br><span class="sm mut">${fmt(u.due, {day: 'numeric', month: 'short'})}</span></span></div>`;
}
function txRow(e, dated) {
  const plus = isIn(e) || e.type === 'REFUND', off = isDue(e) || e.type === 'IGNORED' || e.type === 'TRANSFER';
  const label = isDue(e) ? 'Payment reminder' : e.type === 'CASH' ? e.cat + (plan.ids[e.id] === 1 ? ', cash, not needed' : ', paid in cash') : e.type === 'IGNORED' ? 'Ignored' : e.type === 'TRANSFER' ? 'Transfer, not counted' : e.cat + (plan.ids[e.id] === 1 ? ', not needed' : '');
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
  welcome: () => `<div class="hello"><div class="art" aria-hidden="true"><p>Salary deposit<br>Amount: ${full(65e5, cur)}</p><p>EMI of ${full(115e4, cur)} is due on 15 Jan</p><p><span>Saved this month</span><span class="num">${full(2035e3, cur, true)}</span></p></div>
    <h1>See where your money goes, and save more</h1><p class="mut">${esc(state.name)} reads the messages your bank already sends you and adds up your salary, spending and EMIs. Then it finds payments you could stop.</p>
    <div style="margin:12px 0"><div class="row">${dot('msg', 'blue')}<span><b>Bank messages only</b><span class="sm mut">OTPs and personal chats are skipped</span></span></div><div class="row">${dot('lock', 'green')}<span><b>Stays on your phone</b><span class="sm mut">The app has no internet access</span></span></div>${setRow('currency', 'coin', 'gold', 'Your currency', esc(curName(state.home)) + ', ' + state.home)}</div>
    ${state.canRead ? '<p class="sm mut" style="margin-bottom:8px">If you allow it, the app looks through the last 12 months of SMS on this phone to find bank messages. Nothing is read before you say yes.</p><button class="btn go" data-do="askRead">Allow bank messages</button><button class="btn txt" data-do="paste">Add messages myself</button>' : '<p class="sm mut" style="margin-bottom:8px">This app can’t open your messages. It sees only what you paste or share into it.</p><button class="btn go" data-do="paste">Add a bank message</button>'}
    <button class="btn txt" data-do="sample">Try it with sample data</button></div>`,

  home() {
    const soon = data.upcoming.filter(u => days(u.due) <= 35).slice(0, 2);
    return `<section class="stage${flat ? ' plain' : ''}">${bar(esc(state.name))}<div id="slot"></div><p class="hint"></p><button class="ico eye" data-do="hide" aria-label="${state.hidden ? 'Show amounts' : 'Hide amounts'}">${icon(state.hidden ? 'shut' : 'eye')}</button></section>${sampleNote().replace('class="note"', 'class="note low"')}
      <div class="tabs" role="group" aria-label="Cards and wallet"></div><div id="under"></div>`
      + (soon.length ? head('Coming up', '<button data-tab="emis">See all</button>') + card(soon.map(upcomingRow).join('')) : '');
  },

  savings() {
    const t = totals(0), goal = plan.goal[cur], list = openIdeas(), cut = cutRows(), judge = toJudge(), no = unneeded(0), before = unneeded(-1), cost = sum(list, () => true);
    const due = data.upcoming.filter(u => u.cur === cur && u.due < monthStart(1) && u.status !== 'check'), owed = sum(due, () => true);
    const past = [-1, -2, -3, -4, -5].map(n => ({n, t: totals(n)})).filter(m => m.t.in), top = Math.max(1, ...past.map(m => m.t.saved));
    return bar('Savings') + sampleNote() + `<section class="card pad"><p class="mut">${t.in ? t.saved >= 0 ? 'Saved so far in ' + fmt(monthStart(0), {month: 'long'}) : 'Spent more than came in this month' : 'Savings in ' + fmt(monthStart(0), {month: 'long'})}</p>
      ${t.in ? `<p class="num big" style="font-size:36px">${money(Math.abs(t.saved), cur, true)}</p>${goalLine(t.saved)}` : '<p style="margin-top:4px">No salary or other money in this month yet, so there is nothing to compare your spending with.</p>'}
      ${t.in && owed ? `<p class="mut" style="margin-top:8px">${money(owed, cur, true)} in EMIs and bills is still due this month.</p>` : ''}${t.put ? `<p class="mut" style="margin-top:8px">This includes ${money(t.put, cur, true)} you put into investments.</p>` : ''}
      <button class="btn ${goal ? '' : 'go'}" data-do="goal">${goal ? 'Change my goal' : 'Set a monthly goal'}</button></section>`
      + (list.length ? head('Could you stop these?') + `<p class="mut lead">Together they cost ${money(cost, cur, true)} a month, or ${money(cost * 12, cur, true)} a year.</p>` + card(list.slice(0, 5).map(ideaRow).join('')) : '')
      + (judge.length ? head('Did you need these?') + card(judge.map(e => `<div class="row ask">${eIcon(e)}<span><b>${esc(e.party || 'Unknown')}</b><span class="sm mut">${esc(e.cat)}, ${days(e.time) === 0 ? 'today' : fmt(e.time, {day: 'numeric', month: 'short'})}</span></span><span class="end amt">${money(e.amt, cur)}</span><span class="pair"><button data-do="judge" data-v="0${esc(e.id)}">Yes</button><button data-do="judge" data-v="1${esc(e.id)}">No, I didn’t</button></span></div>`).join('')) : '')
      + (cut ? head('You decided to stop') + card(cut) : '')
      + (no.length ? head('Not needed this month') + `<p class="mut lead">${money(sum(no, () => true), cur)} in ${no.length === 1 ? '1 payment' : no.length + ' payments'}${before.length ? `. ${fmt(monthStart(-1), {month: 'long'})} had ${money(sum(before, () => true), cur)}` : ''}.</p>` + card(no.slice(0, 6).map(e => txRow(e, true)).join('')) : '')
      + (!list.length && !judge.length && !cut && !no.length ? nothing('goal', 'Nothing to cut right now', 'When the app finds a payment that repeats, or many small ones, it shows here.') : '')
      + (past.length ? head('Saved each month') + card(past.map(m => `<div class="row">${dot('goal', m.t.saved >= 0 ? 'green' : 'rose')}<span><span style="display:flex;justify-content:space-between;gap:12px"><b>${fmt(monthStart(m.n), {month: 'long'})}</b><span class="amt">${money(m.t.saved, cur, true)}</span></span><span class="meter"><i style="--w:${state.hidden ? 0 : Math.max(0, m.t.saved / top * 100)}%"></i></span></span></div>`).join('')) : '');
  },

  activity() {
    const q = query.trim().toLowerCase();
    const list = data.entries.concat(cashEntries()).sort((a, b) => b.time - a.time).filter(e => e.cur === cur && (filter === 'all' || filter === 'in' && (isIn(e) || e.type === 'REFUND') || filter === 'spend' && (e.type === 'EXPENSE' || e.type === 'CASH') || filter === 'emi' && (e.type === 'EMI_PAID' || e.type === 'EMI_DUE') || filter === 'move' && e.type === 'TRANSFER')
      && (!cat || e.cat === cat && (e.type === 'EXPENSE' || e.type === 'CASH') && e.time >= monthStart(month) && e.time < monthStart(month + 1)) && (!q || (e.party + ' ' + e.cat + ' ' + e.bank + ' ' + e.body).toLowerCase().includes(q)));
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
    ${head('Help')}${card(setRow('feedback', 'help', 'violet', 'Send feedback', 'You see the text before it is sent') + setRow('sample', 'star', 'violet', 'Sample data', 'Show made-up messages in place of yours', state.sample) + setRow('wipe', 'bin', 'rose', 'Delete what I added', 'Added messages, cash, savings goal and corrections. Your SMS stays'))}
    ${head('Privacy')}<p style="margin:0 20px">Everything is worked out on this phone. The app has no internet permission, so it cannot send your messages anywhere. Feedback goes out only through an app you pick.</p><p class="sm mut" style="margin:12px 20px 0">${esc(state.name)} test version ${esc(state.version)}. Not a bank, and not connected to your bank.</p>`,
};

/** What each card and the wallet say. The month is always there, then the accounts in this currency, then the cash. */
const STYLES = [
  {colors: ['#0a2a9c', '#1c55f0', '#0b1f74'], foil: '#8fb2ff', edge: '#7fa4ff', rim: 0x9db8ff, bar: '#ffffff', pattern: 'rose', seed: 11, glow: '#2c62ff'},
  {colors: ['#15161b', '#34363f', '#0c0d10'], foil: '#c9a65a', edge: '#b8934a', rim: 0xe0b860, bar: '#f3cf83', pattern: 'hills', seed: 23, glow: '#b98a35'},
  {colors: ['#06372f', '#0f7a66', '#042520'], foil: '#8fe6cf', edge: '#7fd8c0', rim: 0xa9eedb, bar: '#b9ffe9', pattern: 'fan', seed: 37, glow: '#14a184'},
  {colors: ['#3d0b1e', '#8f2348', '#2a0614'], foil: '#ffb3c8', edge: '#e58fa9', rim: 0xf0b3c4, bar: '#ffd9e4', pattern: 'hills', seed: 53, glow: '#b32a58'},
];
const minus = e => ['EXPENSE', 'EMI_PAID', 'CASH'].includes(e.type);
function wallet() {
  const t = totals(month), left = t.saved, title = !t.in ? 'Paid out this month' : left < 0 ? 'Spent more than came in' : month === 0 ? 'Saved so far' : 'Saved', big = byAmount(t.cats).slice(0, 4);
  const list = [{key: 'month', name: month === 0 ? 'This month' : fmt(monthStart(month), {month: 'long'}), right: fmt(monthStart(month), {month: 'long', year: 'numeric'}), label: title, amt: Math.abs(t.in ? left : t.emi + t.spent), whole: true, t, backTitle: 'Where it went', rows: big.map(([c, a]) => [c, money(a, cur, true), a / big[0][1]])}];
  for (const a of data.accounts.filter(x => x.cur === cur).slice(0, 3)) {
    const last = data.entries.filter(e => e.acct === a.acct && e.bank === a.bank && e.cur === cur && (minus(e) || isIn(e) || e.type === 'REFUND')).slice(0, 4);
    list.push({key: a.bank + a.acct + a.cur, name: a.bank || 'Bank account', right: '•••• ' + a.acct, label: 'Balance on ' + fmt(a.time, {day: 'numeric', month: 'short'}), amt: a.bal, last, backTitle: 'Latest payments', rows: last.map(e => [e.party || e.cat, (minus(e) ? '−' : '+') + money(e.amt, e.cur, true)])});
  }
  list.forEach((c, i) => { c.style = STYLES[i]; });
  return list;
}
const cashCard = {key: 'cash', name: 'Cash'};
const shorten = (s, n) => s.length > n ? s.slice(0, n - 1).trim() + '…' : s;
/** How a card is drawn. The numbers are places on a card that is 1600 wide and 1009 high. */
function faceOf(c) {
  const f = ({write, chip}) => { write(shorten(c.name, 22), 92, 160, 74, 700); write(c.right, 1508, 158, 58, 500, 'right', .85); chip(92, 330); write(c.label, 92, 770, 52, 500, 'left', .85); const w = write(sign(cur), 92, 912, 76, 600), n = state.hidden ? '••••' : (c.amt < 0 ? '−' : '') + num(Math.abs(c.amt), cur, c.whole); write(n, 92 + w + 26, 912, n.length > 12 ? 104 : 148, 700); };
  f.pattern = true; return f;
}
const backOf = c => ({write, bar}) => { write(c.backTitle, 92, 160, 68, 700); if (!c.rows.length) write('Nothing here yet', 92, 330, 60, 500, 'left', .85); c.rows.forEach(([a, b, part], i) => { const y = 320 + i * 172; write(shorten(a, 25), 92, y, 60, 500); write(b, 1508, y, 60, 700, 'right'); if (part !== undefined && !state.hidden) { bar(92, y + 34, 1416, 14, false); bar(92, y + 34, Math.max(14, 1416 * part), 14, true); } }); };

/** Fills in what stands under the cards for the one in front. */
function under(back) {
  const list = wallet(), c = picked === 'cash' ? cashCard : list.find(x => x.key === picked) || list[0], el = $('#under');
  if (!el) return;
  $('.stage').style.setProperty('--glow', c.style ? c.style.glow : '#a35a2a');
  $('.tabs').innerHTML = [list[0], cashCard, ...list.slice(1)].map(x => `<button data-do="front" data-v="${esc(x.key)}" aria-pressed="${x.key === c.key}">${esc(shorten(x.name, 18))}</button>`).join('') + (data.accounts.filter(a => a.cur === cur).length > 3 ? '<button data-do="accounts">All accounts</button>' : '');
  $('.hint').textContent = flat ? '' : c.key !== 'cash' ? 'Drag to turn. Tap to flip.' : state.hidden || cashLeft(cur) < 1000 ? 'Drag to turn.' : 'Tap a note to see it. Drag to turn.';
  if (stage) stage.canvas.setAttribute('aria-label', c.key === 'cash' ? `Wallet with ${money(cashLeft(cur), cur)} in cash` : `${c.name} card, ${back ? 'back' : 'front'}. ${c.label}: ${money(c.amt, cur, c.whole)}`);
  const box = html => `<div class="card pad info">${html}</div>`;
  if (c.key === 'month') {
    const any = c.t.list.some(e => !isDue(e) && e.type !== 'IGNORED');
    const found = openIdeas(), cost = sum(found, () => true), goal = c.t.in && goalLine(c.t.saved);
    const save = month !== 0 ? '' : `<button class="card pad saver" data-tab="savings">${goal || `<b>Set a monthly savings goal</b>`}${cost ? `<span class="cutline">${icon('cut')}<span>You could stop <b>${money(cost, cur, true)}</b> of payments a month</span></span>` : ''}${icon('next')}</button>`;
    el.innerHTML = (any ? save : '') + monthBar() + (any ? `<div class="card trio">${[['Spent', c.t.spent, 'spend'], ['EMIs', c.t.emi, 'emi'], ['Money in', c.t.in, 'in']].map(([k, a, f]) => `<button data-do="goto" data-v="${f}"><span class="sm mut">${k}</span><b class="num">${state.hidden || Math.max(c.t.spent, c.t.emi, c.t.in) < 1e8 ? money(a, cur, true) : num(a, cur, true)}</b></button>`).join('')}</div>` : nothing('inbox', 'Nothing in this month', `No payments in ${esc(curName(cur))} were found in your bank messages for this month.`) + others());
    if (flat && c.rows.length) el.innerHTML += head('Where it went') + card(byAmount(c.t.cats).slice(0, 4).map(([n, a], i, all) => catRow(n, a, all[0][1])).join(''));
  } else if (c.key === 'cash') {
    const outs = data.entries.filter(e => isCash(e) && e.cur === cur).slice(0, 3).map(e => ({time: e.time, html: txRow({...e, type: 'REFUND', cat: 'Cash', party: 'Cash withdrawal'}, true).replace('Refund</span>', 'From your bank message</span>')}));
    const own = book.list.filter(p => p.cur === cur).map(p => ({time: p.time, html: p.kind === 'pay' ? txRow({...p, id: 'cash:' + p.id, type: 'CASH', party: p.name}, true) : `<button class="row" data-do="open" data-v="cash:${esc(p.id)}">${dot('tick', 'blue')}<span><b>You counted your cash</b><span class="sm mut">The wallet starts from this</span></span><span class="end"><span class="amt mut">${money(p.amt, cur)}</span><br><span class="sm mut">${days(p.time) === 0 ? 'Today' : fmt(p.time, {day: 'numeric', month: 'short'})}</span></span></button>`}));
    const rows = outs.concat(own).sort((a, b) => b.time - a.time).slice(0, 4);
    el.innerHTML = `<div class="two side"><button class="btn go" data-do="cashPay">I paid cash</button><button class="btn" data-do="cashCount">Count my cash</button></div>` + (rows.length ? `<div style="height:12px"></div>` + card(rows.map(x => x.html).join('')) : '<p class="mut" style="margin:16px 20px 0">When you take out cash, your bank’s message puts it in this wallet. If you already carry some, count it first.</p>');
  } else el.innerHTML = c.last.length ? card(c.last.slice(0, 3).map(e => txRow(e, true)).join('')) : box('<p class="mut">No payments found for this account.</p>');
  if (!state.canRead && c.key === 'month') el.innerHTML += '<div style="padding:0 16px"><button class="btn" data-do="paste">Add a bank message</button></div>';
}

// The cards are pictures, so their letters have to be there before they are drawn.
let fontsReady = false;
Promise.all(['500 20px Figtree', '700 20px "Playfair Display"', '900 20px "Playfair Display"'].map(x => document.fonts.load(x))).catch(() => {}).then(() => { fontsReady = true; if ($('#slot')) render(true); });
/** Puts the 3D cards on the page. They are kept between pages, because making them takes a phone a moment. */
function show3d() {
  const slot = $('#slot'), list = wallet(), cash = state.hidden ? null : Math.max(0, cashLeft(cur)), key = cur + list.map(c => c.key).join('|');
  if (picked !== 'cash' && !list.some(c => c.key === picked)) picked = 'month';
  const at = picked === 'cash' ? list.length : list.findIndex(c => c.key === picked);
  const looks = list.map(c => JSON.stringify([c.name, c.right, c.label, c.amt, c.rows, state.hidden]));
  if (!flat && stage && stage.key !== key) { stage.view.stop(); stage.canvas.remove(); stage = null; }
  if (!flat && !fontsReady) return;
  if (!flat && !stage) {
    const canvas = document.createElement('canvas'); canvas.setAttribute('role', 'img'); slot.append(canvas);
    try {
      const mine = {canvas, key, looks, cash, n: list.length, at: 0};
      mine.view = window.Wallet3D(canvas, {cards: list.map(c => ({style: c.style, front: faceOf(c), back: backOf(c)})), cash, code: cur, changed(id, back) { mine.at = id; picked = id === mine.n ? 'cash' : (wallet()[id] || {key: 'month'}).key; under(back); },
        failed(lost) { mine.view.stop(); canvas.remove(); if (stage === mine) stage = null; if (!lost) flat = true; if ($('#slot')) render(true); }});
      stage = mine;
    } catch (no3d) { canvas.remove(); flat = true; $('.stage').classList.add('plain'); }
  }
  if (flat) { const c = list[at]; slot.innerHTML = `<div class="flatcard" style="--a:${c ? c.style.colors[0] : '#4a2412'};--b:${c ? c.style.colors[1] : '#7a3d1e'}"><p>${esc(c ? c.name : 'Cash')}<span>${esc(c ? c.right : '')}</span></p><p>${esc(c ? c.label : 'In your wallet')}</p><p class="num">${money(c ? c.amt : cashLeft(cur), cur, c && c.whole)}</p></div>`; return; }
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
  $('#nav').hidden = view === 'welcome' || view === 'settings';
  if (stage && stage.canvas.parentNode) stage.canvas.remove();
  main.innerHTML = !loaded && !start ? '<p class="bar" role="status">Reading your bank messages…</p><div class="bone" style="height:210px"></div><div class="bone" style="height:88px"></div><div class="bone" style="height:300px"></div>'
    : view !== 'welcome' && view !== 'settings' && !data.entries.length ? bar(esc(state.name)) + `<div class="empty">${dot('inbox', 'blue')}<h2>No bank messages found</h2><p class="mut">${esc(state.name)} looked for messages about payments, salary and EMIs and found none it could read. If your bank does send them, please tell us what they look like.</p><button class="btn go" data-do="paste">Add a message</button><button class="btn txt" data-do="feedback" data-v="">Tell us</button></div>`
    : views[view]();
  if ($('#slot')) { show3d(); under(); }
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
const judgeButton = id => plan.ids[id] === 1 ? `<button class="btn" data-do="judge" data-v="0${esc(id)}">I did need this</button>` : `<button class="btn" data-do="judge" data-v="1${esc(id)}">I didn’t need this</button>`;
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
  sample: () => { app.setSample(!state.sample); tab = 'home'; month = 0; cur = ''; picked = 'month'; reload(); render(); },
  useMine: () => { app.setSample(false); state = JSON.parse(app.state()); tab = 'home'; cur = ''; if (state.canRead && !state.granted) app.askRead(); reload(); render(); },
  pick: v => { month = +v; render(true); },
  leave: () => { tab = 'home'; render(); },
  accounts: () => sheet(`<h2>All accounts</h2><p class="mut" style="margin-top:8px">The three with the newest messages have a card.</p><div style="margin:8px -16px 0">${data.accounts.filter(a => a.cur === cur).map(a => `<div class="row">${dot('Cash', 'blue')}<span><b>${esc(a.bank || 'Bank account')}</b><span class="sm mut">•••• ${esc(a.acct)}, ${fmt(a.time, {day: 'numeric', month: 'short'})}</span></span><span class="end amt">${money(a.bal, a.cur)}</span></div>`).join('')}</div><button class="btn txt" data-do="close">Close</button>`),
  front: v => { if (!flat && stage) { const i = v === 'cash' ? stage.n : wallet().findIndex(c => c.key === v); if (i === stage.at) stage.view.flip(); else stage.view.pick(i); } else { picked = v; render(true); } },
  cashPay: () => sheet(`<h2>What did you pay in cash?</h2><label>Amount in ${esc(cur)}<input id="k-amt" inputmode="decimal" autocomplete="off"></label><label>What for<input id="k-name" autocomplete="off" maxlength="40" placeholder="Such as taxi or lunch"></label><label>Category<select id="k-cat">${CASH_CATS.map(c => `<option>${c}</option>`).join('')}</select></label><p class="bad" id="k-bad" role="alert"></p><button class="btn go" data-do="cashSave" data-v="pay">Save</button><button class="btn txt" data-do="close">Cancel</button>`),
  cashCount: () => sheet(`<h2>How much cash do you have now?</h2><p class="mut" style="margin-top:8px">The wallet starts again from what you count.</p><label>Amount in ${esc(cur)}<input id="k-amt" inputmode="decimal" autocomplete="off"></label><p class="bad" id="k-bad" role="alert"></p><button class="btn go" data-do="cashSave" data-v="count">Save</button><button class="btn txt" data-do="close">Cancel</button>`),
  cashSave(kind) {
    const amt = typed($('#k-amt').value), have = cashLeft(cur), bad = t => { $('#k-bad').textContent = t; };
    if (!(amt > 0) && !(kind === 'count' && amt === 0)) { bad('Type an amount, such as 20.'); return; }
    if (kind === 'pay' && amt > have) { bad(`Your wallet has ${money(Math.max(0, have), cur)}. If you carry more, count your cash first.`); return; }
    const item = {id: Date.now().toString(36), kind, time: Date.now(), cur, amt};
    if (kind === 'pay') { item.cat = $('#k-cat').value; item.name = $('#k-name').value.trim() || item.cat; } else book.list = book.list.filter(p => p.kind !== 'count' || p.cur !== cur);
    book.list.push(item); saveBook(); state.now = Math.max(state.now, item.time); close(); render(true); snack(kind === 'pay' ? 'Payment saved' : 'Wallet updated');
  },
  cashDrop(id) { delete plan.ids['cash:' + id]; savePlan(); book.list = book.list.filter(p => p.id !== id); saveBook(); close(); render(true); snack('Removed'); },
  goal: () => sheet(`<h2>How much do you want to save each month?</h2>${(() => { const good = [-1, -2, -3].map(n => totals(n)).filter(t => t.in); return good.length ? `<p class="mut" style="margin-top:8px">You saved about ${money(good.reduce((s, t) => s + t.saved, 0) / good.length, cur, true)} a month lately.</p>` : ''; })()}<label>Amount in ${esc(cur)}<input id="k-amt" inputmode="decimal" autocomplete="off" value="${plan.goal[cur] && !state.hidden ? plan.goal[cur] / 1000 : ''}"></label><p class="bad" id="k-bad" role="alert"></p><button class="btn go" data-do="goalSave">Save</button>${plan.goal[cur] ? '<button class="btn" data-do="goalDrop">Remove my goal</button>' : ''}<button class="btn txt" data-do="close">Cancel</button>`),
  goalSave() { const amt = typed($('#k-amt').value); if (!(amt > 0)) { $('#k-bad').textContent = 'Type an amount, such as 500.'; return; } plan.goal[cur] = amt; savePlan(); close(); render(true); snack('Goal saved'); },
  goalDrop() { delete plan.goal[cur]; savePlan(); close(); render(true); snack('Goal removed'); },
  stop(key) {
    const i = ideas().find(x => x.key === key); if (!i) return;
    plan.shops[key] = {cut: true, time: Date.now(), name: i.name, amt: i.amt, cur}; savePlan(); render(true);
    sheet(`<h2>Now stop it at ${esc(i.name)}</h2><p style="margin-top:8px">${esc(state.name)} can’t cancel or block payments. ${i.fixed ? 'Cancel it in their app or website, or ask your bank.' : 'Next time, think of what you are saving for.'}</p><p style="margin-top:8px">If your bank reports another payment there, it shows under “You decided to stop”.</p><button class="btn go" data-do="close">OK</button>`);
  },
  need(key) { plan.shops[key] = {cut: false}; savePlan(); render(true); snack('OK, it won’t be suggested again'); },
  cutInfo(key) { const s = plan.shops[key]; sheet(`<h2>${esc(s.name)}</h2><p style="margin-top:8px">You decided to stop this on ${fmt(s.time, {day: 'numeric', month: 'long'})}. It cost ${money(s.amt, cur)} a month.</p><button class="btn" data-do="cutDrop" data-v="${esc(key)}">I’m keeping it after all</button><button class="btn txt" data-do="close">Close</button>`); },
  cutDrop(key) { plan.shops[key] = {cut: false}; savePlan(); close(); render(true); snack('Removed'); },
  judge(v) { plan.ids[v.slice(1)] = +v[0]; savePlan(); if ($('#sheet').open) close(); render(true); snack(v[0] === '1' ? 'Marked as not needed' : 'Marked as needed'); },
  hide: () => { app.setHidden(!state.hidden); state = JSON.parse(app.state()); render(true); },
  lock: () => app.setLock(!state.lock),
  goto: v => { tab = 'activity'; cat = ''; query = ''; filter = v; shown = 100; render(); },
  reminders: () => app.setReminders(!state.reminders),
  about: () => notice('Preview with sample data', 'You can tap through every screen here. Reading real messages, reminders and the app lock work only in the Android app.'),
  open(id) {
    if (id.startsWith('cash:')) {
      const p = book.list.find(x => 'cash:' + x.id === id); if (!p) return;
      sheet(`<div class="mid">${dot(p.kind === 'pay' ? p.cat : 'tick', p.kind === 'pay' ? undefined : 'blue')}<p style="font-size:34px;font-weight:700;margin-top:8px" class="num">${money(p.amt, p.cur)}</p><h2>${esc(p.kind === 'pay' ? p.name : 'You counted your cash')}</h2><p class="mut">${p.kind === 'pay' ? esc(p.cat) + ', paid in cash' : ''} ${fmt(p.time, {weekday: 'short', day: 'numeric', month: 'long'})}</p></div>${p.kind === 'pay' ? judgeButton(id) : ''}<button class="btn del" data-do="cashDrop" data-v="${esc(p.id)}">Remove this</button><button class="btn txt" data-do="close">Close</button>`);
      return;
    }
    const e = data.entries.find(x => x.id === id);
    if (!e) return;
    const fact = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
    sheet(`<div class="mid">${eIcon(e)}<p style="font-size:34px;font-weight:700;letter-spacing:-.02em;margin-top:8px" class="num">${money(e.amt, e.cur)}</p><h2>${esc(e.party || 'Unknown')}</h2></div>
      <dl class="facts">${fact('Type', TYPES[e.type] || 'Payment reminder')}${fact('Category', e.type === 'EXPENSE' ? e.cat : '')}${fact('Date', fmt(e.time, {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'}))}${fact('Due', e.due ? fmt(e.due, {day: 'numeric', month: 'long', year: 'numeric'}) : '')}${fact('Account', [e.bank, e.acct && '•••• ' + e.acct].filter(Boolean).join(' '))}</dl>
      ${e.type === 'EXPENSE' ? judgeButton(e.id) : ''}<p class="mut" style="margin-top:16px">Message from your bank</p><p class="msg" dir="auto">${esc(e.body)}</p>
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
  wipe: () => sheet(`<h2>Delete what you added?</h2><p style="margin-top:8px">Messages you pasted or shared, your cash records, your savings goal and choices, and all your corrections will be removed from this app. This can’t be undone. Your SMS inbox stays as it is.</p><button class="btn del" data-do="wipeYes">Delete</button><button class="btn txt" data-do="close">Keep them</button>`),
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
  data(json) { data = {accounts: [], ...json}; loaded = true; openBook(); openPlan(); render(true); },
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
