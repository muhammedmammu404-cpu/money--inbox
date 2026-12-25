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
let tab = 'home', cur = '', month = 0, filter = 'all', cat = '', query = '', shown = 100;

const now = () => new Date(state.now);
const monthStart = n => { const d = now(); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); };
const fmt = (t, o) => new Intl.DateTimeFormat('en-GB', o).format(t);
const num = (amt, c, whole) => new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-US', {minimumFractionDigits: whole || amt % 1000 === 0 ? 0 : 2, maximumFractionDigits: whole ? 0 : amt % 10 ? 3 : 2}).format(amt / 1000);
const sign = c => c === 'INR' ? '₹' : c;
const full = (amt, c, whole) => (amt < 0 ? '−' : '') + (c === 'INR' ? '₹' : c + '\u00a0') + num(Math.abs(amt), c, whole);
const money = (amt, c, whole) => state.hidden ? (c === 'INR' ? '₹' : c + '\u00a0') + '••••' : full(amt, c, whole);
const days = t => { const d = now(); return Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); };
const inMonth = () => data.entries.filter(e => e.cur === cur && e.time >= monthStart(month) && e.time < monthStart(month + 1));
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
  'bell': 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', 'msg': 'M4 5h16v12H9l-5 3z', 'bin': 'M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14', 'star': 'M4 14V5h16v14H4M8 9h8M8 13h5', 'next': 'm9 5 7 7-7 7', 'prev': 'm15 5-7 7 7 7',
  'inbox': 'M3 13h5l2 3h4l2-3h5v7H3zM7 9h10M7 5h10',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n] || PATHS.Other}"/></svg>`;
const dot = (n, c = '') => `<span class="dot ${c}">${icon(n)}</span>`;
const eIcon = e => isIn(e) ? dot('in', 'plus') : e.type === 'REFUND' ? dot('Refund', 'plus') : e.type === 'EMI_PAID' || e.type === 'EMI_DUE' ? dot('EMI') : e.type === 'BILL_DUE' ? dot('Bills') : e.type === 'TRANSFER' ? dot('Transfer') : dot(e.cat);
const BANK = ['#0b2f6b', '#0f6b5c', '#7a2338', '#3b4252'];

function currencies() {
  const n = {};
  for (const e of data.entries) if (e.type !== 'IGNORED') n[e.cur] = (n[e.cur] || 0) + 1;
  for (const u of data.upcoming) n[u.cur] = n[u.cur] || 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}
const seg = () => { const cs = currencies(); return cs.length > 1 ? `<div class="seg" role="group" aria-label="Currency">${cs.slice(0, 3).map(c => `<button data-do="cur" data-v="${esc(c)}" aria-pressed="${c === cur}">${esc(c)}</button>`).join('')}</div>` : ''; };
const eye = () => `<button class="ico" data-do="hide" aria-label="${state.hidden ? 'Show amounts' : 'Hide amounts'}">${icon(state.hidden ? 'shut' : 'eye')}</button>`;
const sampleNote = () => state.sample ? `<div class="note"><span>Sample data, not real money</span><button data-do="${state.preview ? 'about' : 'useMine'}">${state.preview ? 'About' : 'Use mine'}</button></div>` : '';
const nothing = (h, p) => `<div class="empty"><h2>${h}</h2><p class="mut">${p}</p></div>`;
const head = (h, b = '') => `<div class="head"><h2>${h}</h2>${b}</div>`;
const day = (t, c = '') => `<span class="day num ${c}">${fmt(t, {day: 'numeric'})}<small>${fmt(t, {month: 'short'})}</small></span>`;

function upcomingRow(u) {
  const n = days(u.due), when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n} ${n === -1 ? 'day' : 'days'} ago`;
  const text = {due: `Due ${when}`, overdue: 'Overdue, your bank says', check: `Was due ${when}. No payment message seen`, expected: `Expected ${when}`}[u.status];
  const late = u.status === 'overdue' || (u.status === 'due' && n <= 3) ? 'late' : '';
  return `<div class="row">${day(u.due, late)}<span><b>${esc(u.name)}${u.emi ? ' EMI' : ' bill'}</b><span class="sm ${late || 'mut'}">${text}</span></span><span class="amt">${money(u.amt, u.cur)}</span></div>`;
}
function txRow(e, dated) {
  const plus = isIn(e) || e.type === 'REFUND', off = isDue(e) || e.type === 'IGNORED' || e.type === 'TRANSFER';
  const label = isDue(e) ? 'Payment reminder' : e.type === 'IGNORED' ? 'Ignored' : e.type === 'TRANSFER' ? 'Transfer, not counted' : e.cat;
  const more = dated ? fmt(e.time, {day: 'numeric', month: 'short'}) : e.bank !== e.party ? e.bank : '';
  return `<button class="row" data-do="open" data-v="${esc(e.id)}">${eIcon(e)}<span><b>${esc(e.party || 'Unknown')}</b><span class="sm mut">${esc(label)}${more ? ' · ' + esc(more) : ''}</span></span><span class="amt ${off ? 'mut' : plus ? 'plus' : ''}">${off ? '' : plus ? '+' : '−'}${money(e.amt, e.cur)}</span></button>`;
}
const setRow = (act, ic, title, sub, on) => `<button class="row" data-do="${act}" ${act === 'feedback' ? 'data-v=""' : ''} ${on === undefined ? '' : `role="switch" aria-checked="${on}"`}>${dot(ic)}<span><b>${title}</b><span class="sm mut">${sub}</span></span>${on === undefined ? `<span class="go2">${icon('next')}</span>` : '<span class="sw"></span>'}</button>`;

const views = {
  welcome: () => `<div class="hero"><header>${icon('inbox')}<h1>Your salary, spending and EMIs in one place</h1><p>${esc(state.name)} reads the messages your bank already sends you and does the adding up.</p></header>
    <section><div class="row">${dot('msg')}<span><b>Bank messages only</b><span class="sm mut">OTPs and personal chats are skipped</span></span></div><div class="row">${dot('lock')}<span><b>Nothing leaves your phone</b><span class="sm mut">The app has no internet access</span></span></div>
    ${state.canRead ? '<button class="btn go" data-do="askRead">Read my bank messages</button>' : '<button class="btn go" data-do="paste">Add a bank message</button>'}
    <button class="btn" data-do="sample">Look around with sample data</button></section></div>`,

  home() {
    const list = inMonth(), oldest = data.entries.length ? data.entries[data.entries.length - 1].time : state.now;
    const inn = sum(list, isIn), emi = sum(list, e => e.type === 'EMI_PAID'), back = sum(list, e => e.type === 'REFUND');
    const spent = Math.max(0, sum(list, e => e.type === 'EXPENSE') - back), left = inn - emi - spent, whole = Math.max(inn, emi + spent) || 1;
    const cats = {};
    for (const e of list) if (e.type === 'EXPENSE') cats[e.cat] = (cats[e.cat] || 0) + e.amt;
    const rows = Object.entries(cats).sort((a, b) => b[1] - a[1]), max = rows.length ? rows[0][1] : 1;
    const soon = data.upcoming.filter(u => days(u.due) <= 35), accs = data.accounts || [];
    const recent = list.filter(e => !isDue(e) && e.type !== 'IGNORED').slice(0, 5);
    return `<header class="top tall"><div class="bar"><div class="month"><button class="ico" data-do="month" data-v="-1" aria-label="Previous month" ${oldest >= monthStart(month) ? 'disabled' : ''}>${icon('prev')}</button><span>${fmt(monthStart(month), {month: 'long', year: 'numeric'})}</span><button class="ico" data-do="month" data-v="1" aria-label="Next month" ${month >= 0 ? 'disabled' : ''}>${icon('next')}</button></div>${seg()}</div>${sampleNote()}
      <p class="lead">${!inn ? 'Paid out this month' : left >= 0 ? 'Left from this month’s money' : 'Paid out more than came in'}</p>
      <div class="bar"><p class="num big"><small>${esc(sign(cur))}</small>${state.hidden ? '••••' : num(Math.abs(inn ? left : emi + spent), cur, true)}</p>${eye()}</div></header>
      <div class="card over"><div class="split" aria-hidden="true"><i style="flex:${emi / whole};background:var(--amber)" ${emi ? '' : 'hidden'}></i><i style="flex:${spent / whole};background:var(--link)" ${spent ? '' : 'hidden'}></i><i style="flex:${Math.max(0, left) / whole}" ${left > 0 ? '' : 'hidden'}></i></div>
      <div class="keys"><p><span style="--c:var(--in)">Money in</span><b class="num">${money(inn, cur, true)}</b></p><p><span style="--c:var(--link)">Spent</span><b class="num">${money(spent, cur, true)}</b></p><p><span style="--c:var(--amber)">EMIs</span><b class="num">${money(emi, cur, true)}</b></p></div></div>
      <div class="quick"><button data-do="paste">${dot('add')}Add</button><button data-do="goto" data-v="in">${dot('in')}Money in</button><button data-do="goto" data-v="spend">${dot('Shopping')}Spending</button><button data-do="feedback" data-v="">${dot('help')}Report</button></div>`
      + (accs.length ? head('Accounts') + `<div class="acc">${accs.map((a, i) => `<div class="bank" style="--b:${BANK[i % BANK.length]}"><p><span>${esc(a.bank || 'Bank account')}</span><span class="num">•• ${esc(a.acct)}</span></p><div><b class="num">${money(a.bal, a.cur)}</b><span>Balance in the message of ${fmt(a.time, {day: 'numeric', month: 'short'})}</span></div></div>`).join('')}</div>` : '')
      + (month === 0 && soon.length ? head('Coming up', '<button data-tab="emis">See all</button>') + `<div class="card">${soon.map(upcomingRow).join('')}</div>` : '')
      + (recent.length ? head(month === 0 ? 'Latest payments' : 'Payments', '<button data-tab="activity">See all</button>') + `<div class="card">${recent.map(e => txRow(e, true)).join('')}</div>` : nothing('Nothing in this month', 'No payments in ' + esc(cur || 'any currency') + ' were found in your bank messages.'))
      + (rows.length ? head('Where it went') + `<div class="card">${rows.map(([c, a]) => `<button class="row" data-do="cat" data-v="${esc(c)}">${dot(c)}<span class="cat"><b>${esc(c)}</b><i style="--w:${a / max * 100}%"></i></span><span class="amt">${money(a, cur, true)}</span></button>`).join('')}</div>${back ? `<p class="sm mut" style="margin:10px 16px 0">${money(back, cur)} in refunds is already taken off what you spent.</p>` : ''}` : '');
  },

  activity() {
    const q = query.trim().toLowerCase();
    const list = data.entries.filter(e => e.cur === cur && (filter === 'all' || filter === 'in' && (isIn(e) || e.type === 'REFUND') || filter === 'spend' && e.type === 'EXPENSE' || filter === 'emi' && (e.type === 'EMI_PAID' || e.type === 'EMI_DUE') || filter === 'move' && e.type === 'TRANSFER')
      && (!cat || e.cat === cat && e.type === 'EXPENSE' && e.time >= monthStart(month) && e.time < monthStart(month + 1)) && (!q || (e.party + ' ' + e.cat + ' ' + e.bank + ' ' + e.body).toLowerCase().includes(q)));
    let last = '', out = '';
    for (const e of list.slice(0, shown)) {
      const n = days(e.time), d = n === 0 ? 'Today' : fmt(e.time, {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'});
      if (d !== last) out += `${last ? '</div>' : ''}<p class="date">${last = d}</p><div class="card">`;
      out += txRow(e);
    }
    if (last) out += '</div>';
    return `<header class="top"><div class="bar"><h1>Activity</h1>${seg()}</div>${sampleNote()}<input type="search" id="q" placeholder="Search name, bank or message" aria-label="Search" value="${esc(query)}"></header>
      <div class="chips" role="group" aria-label="Show">${cat ? `<button data-do="uncat" aria-pressed="true">${esc(cat)}, ${fmt(monthStart(month), {month: 'short'})} ✕</button>` : Object.entries(FILTERS).map(([k, v]) => `<button data-do="filter" data-v="${k}" aria-pressed="${k === filter}">${v}</button>`).join('')}</div>
      <div id="list">${out || nothing('Nothing found', 'Try another filter or search.')}${list.length > shown ? '<div style="padding:4px 16px"><button class="btn" data-do="more">Show more</button></div>' : ''}</div>`;
  },

  emis() {
    const emis = data.upcoming.filter(u => u.emi), bills = data.upcoming.filter(u => !u.emi), per = {};
    for (const u of emis) per[u.cur] = (per[u.cur] || 0) + u.amt;
    const past = data.entries.filter(e => e.type === 'EMI_PAID').slice(0, 24);
    return `<header class="top"><div class="bar"><h1>EMIs and bills</h1>${eye()}</div>${sampleNote()}${emis.length ? `<p class="lead">EMIs each month</p>${Object.entries(per).map(([c, a]) => `<p class="num big" style="font-size:38px"><small>${esc(sign(c))}</small>${state.hidden ? '••••' : num(a, c, true)}</p>`).join('')}` : ''}</header>`
      + (emis.length ? head('Next EMIs') + `<div class="card">${emis.map(upcomingRow).join('')}</div>` : nothing('No EMIs found', 'When your bank sends an EMI or loan message, it shows here.'))
      + (bills.length ? head('Bills to pay') + `<div class="card">${bills.map(upcomingRow).join('')}</div>` : '')
      + head('Reminders') + `<div class="card">${setRow('reminders', 'bell', 'Remind me before a due date', 'Three days before, and on the day', state.reminders)}</div>`
      + (past.length ? head('Paid EMIs') + `<div class="card">${past.map(e => txRow(e, true)).join('')}</div>` : '');
  },

  settings: () => `<header class="top"><div class="bar"><h1>Settings</h1></div></header>
    ${head('Security')}<div class="card">${setRow('lock', 'lock', 'Lock the app', 'Open it with your fingerprint, face or phone PIN', state.lock)}${setRow('hide', 'shut', 'Hide amounts', 'Show dots until you tap the eye', state.hidden)}</div>
    ${head('Messages')}<div class="card">${state.canRead ? setRow(state.granted ? 'appSettings' : 'askRead', 'msg', state.granted ? 'Reading bank messages' : 'Allow bank messages', state.granted ? 'The last 12 months, each time you open the app' : 'Needed to find your salary, spending and EMIs') : ''}${setRow('paste', 'add', 'Add a message yourself', 'Paste it here, or use Share in your messages app')}${setRow('reminders', 'bell', 'EMI and bill reminders', 'Three days before, and on the day', state.reminders)}</div>
    ${head('Help')}<div class="card">${setRow('feedback', 'help', 'Tell us what went wrong', 'You see the text before it is sent')}${setRow('sample', 'star', 'Sample data', 'Show made-up messages in place of yours', state.sample)}${setRow('wipe', 'bin', 'Delete what I added', 'Added messages and corrections. Your SMS stays')}</div>
    ${head('Your privacy')}<p style="margin:0 16px">Everything is worked out on this phone. The app has no internet permission, so it cannot send your messages anywhere. Feedback goes out only through an app you pick.</p><p class="sm mut" style="margin:12px 16px 0">${esc(state.name)} test version ${esc(state.version)}. Not a bank, and not connected to your bank.</p>`,
};

function render(keep) {
  const cs = currencies();
  if (!cs.includes(cur)) cur = cs[0] || '';
  const main = $('#main'), y = main.scrollTop, start = !state.granted && !state.sample && !state.added;
  const view = start && tab !== 'settings' ? 'welcome' : tab;
  $('#nav').hidden = start && tab !== 'settings';
  main.innerHTML = !loaded && !start ? '<p class="empty mut">Reading your bank messages…</p>'
    : view !== 'welcome' && view !== 'settings' && !data.entries.length ? `<div class="empty" style="padding-top:72px"><h1>No bank messages found</h1><p class="mut">${esc(state.name)} looked for messages about payments, salary and EMIs and found none it could read. If your bank does send them, please tell us what they look like.</p><button class="btn go" data-do="paste">Add a message</button><button class="btn" data-do="feedback" data-v="">Tell us</button></div>`
    : views[view]();
  main.scrollTop = keep ? y : 0;
  for (const b of document.querySelectorAll('#nav button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}
function reload() { state = JSON.parse(app.state()); app.load(); }

function sheet(html) { const d = $('#sheet'); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
const close = () => $('#sheet').close();
const notice = (h, p) => sheet(`<h2>${h}</h2><p style="margin-top:8px">${p}</p><button class="btn go" data-do="close">OK</button>`);

/** Hides account numbers, references, links and payment addresses, so that a report is safer to send. */
const mask = s => s.replace(/https?:\S+/g, '[link]').replace(/[\w.-]+@[\w.-]+/g, '[address]').replace(/\+?\d{5,}/g, d => '#'.repeat(d.length)).replace(/([xX*]+)\d{3,6}/g, '$1####').replace(/((?:a\/c|acct|account|card|from|by|to|من|حساب)[^\d\n]{0,12})\d{3,6}\b(?![.,]\d)/gi, '$1####');

const actions = {
  month: v => { month += +v; render(); },
  cur: v => { cur = v; shown = 100; render(true); },
  filter: v => { filter = v; shown = 100; render(); },
  cat: v => { tab = 'activity'; filter = 'all'; query = ''; cat = v; shown = 100; render(); },
  uncat: () => { cat = ''; render(); },
  more: () => { shown += 100; render(true); },
  close,
  askRead: () => app.askRead(),
  appSettings: () => app.appSettings(),
  sample: () => { app.setSample(!state.sample); tab = 'home'; month = 0; reload(); render(); },
  useMine: () => { app.setSample(false); state = JSON.parse(app.state()); tab = 'home'; if (state.canRead && !state.granted) app.askRead(); reload(); render(); },
  hide: () => { app.setHidden(!state.hidden); state = JSON.parse(app.state()); render(true); },
  lock: () => app.setLock(!state.lock),
  goto: v => { tab = 'activity'; cat = ''; query = ''; filter = v; shown = 100; render(); },
  reminders: () => app.setReminders(!state.reminders),
  about: () => notice('Preview with sample data', 'You can tap through every screen here. Reading real messages, reminders and the app lock work only in the Android app.'),
  open(id) {
    const e = data.entries.find(x => x.id === id);
    if (!e) return;
    const fix = isDue(e) ? '' : `<label>This is<select id="f-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === e.type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label id="f-catl" ${e.type === 'EXPENSE' ? '' : 'hidden'}>Category<select id="f-cat">${CATS.map(c => `<option ${c === e.cat || c === 'Other' && !CATS.includes(e.cat) ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      ${e.party ? `<label class="check"><input type="checkbox" id="f-all"><span>Do the same for every message about ${esc(e.party)}</span></label>` : ''}
      <button class="btn go" data-do="save" data-v="${esc(e.id)}">Save</button>${e.edited ? `<button class="btn" data-do="undo" data-v="${esc(e.id)}">Undo my correction</button>` : ''}`;
    sheet(`<div class="mid">${eIcon(e)}<p style="font-size:34px;font-weight:700;margin-top:6px" class="num">${money(e.amt, e.cur)}</p><h2>${esc(e.party || 'Unknown')}</h2><p class="mut sm">${fmt(e.time, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}${e.bank ? ' · ' + esc(e.bank) : ''}${e.acct ? ' •• ' + esc(e.acct) : ''}</p></div><p class="msg" dir="auto">${esc(e.body)}</p>${fix}
      <button class="btn" data-do="feedback" data-v="${esc(e.id)}">Report a wrong reading</button><button class="btn" data-do="close">Close</button>`);
  },
  save(id) {
    const e = data.entries.find(x => x.id === id), type = $('#f-type').value, all = $('#f-all') && $('#f-all').checked;
    const c = type === 'EXPENSE' ? $('#f-cat').value : {SALARY: 'Salary', INCOME: 'Money received', EMI_PAID: 'EMI', REFUND: 'Refund', TRANSFER: 'Transfer', IGNORED: 'Ignored'}[type];
    // A correction to one message would hide a later one to them all, so clear it.
    if (all) app.correct('id:' + id, '');
    app.correct(all ? 'party:' + e.key : 'id:' + id, type + '|' + c);
    close(); reload();
  },
  undo(id) { const e = data.entries.find(x => x.id === id); app.correct('id:' + id, ''); app.correct('party:' + e.key, ''); close(); reload(); },
  paste: () => sheet(`<h2>Add bank messages</h2><label>Paste one or more, with an empty line between them<textarea id="p-text" dir="auto"></textarea></label><button class="btn go" data-do="add">Add</button><button class="btn" data-do="close">Cancel</button>`),
  add() {
    const n = app.addText($('#p-text').value);
    if (n > 0) { if (state.sample) app.setSample(false); tab = 'home'; reload(); notice(n === 1 ? 'Added 1 payment' : `Added ${n} payments`, 'You can see it under Activity.'); }
    else notice('No payment found', state.preview ? 'Adding messages works only in the Android app.' : state.name + ' couldn’t read a payment in that text. OTPs, offers and failed payments are skipped on purpose.');
  },
  feedback(id) {
    const e = data.entries.find(x => x.id === id);
    const text = e ? `${state.name} ${state.version} read this message wrongly.\n\nIt said: ${TYPES[e.type] || 'Payment reminder'}, ${full(e.amt, e.cur)}, ${mask(e.party)}, ${e.cat}\nIt should be: \n\nMessage from ${mask(e.sender) || 'my bank'}:\n${mask(e.body)}` : `${state.name} ${state.version} feedback:\n\n`;
    sheet(`<h2>Tell us what went wrong</h2><label>Check the text first. Long numbers are hidden, but names and amounts are not.<textarea id="r-text" dir="auto" style="min-height:240px">${esc(text)}</textarea></label><button class="btn go" data-do="send">Choose how to send it</button><button class="btn" data-do="close">Cancel</button>`);
  },
  send: () => { const t = $('#r-text').value; close(); app.share(t); },
  wipe: () => sheet(`<h2>Delete what you added?</h2><p style="margin-top:8px">Messages you pasted or shared and all your corrections will be removed from this app. This can’t be undone. Your SMS inbox stays as it is.</p><button class="btn del" data-do="wipeYes">Delete</button><button class="btn" data-do="close">Keep them</button>`),
  wipeYes: () => { app.wipe(); close(); reload(); },
};

document.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) { if (ev.target === $('#sheet')) close(); return; }
  if (b.dataset.tab) { tab = b.dataset.tab; cat = ''; query = ''; filter = 'all'; shown = 100; render(); }
  else if (b.dataset.do) actions[b.dataset.do](b.dataset.v);
});
document.addEventListener('change', ev => { if (ev.target.id === 'f-type') $('#f-catl').hidden = ev.target.value !== 'EXPENSE'; });
document.addEventListener('input', ev => {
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
  denied() { sheet(`<h2>Messages aren’t allowed yet</h2><p style="margin-top:8px">${esc(state.name)} can’t find your salary or EMIs without this. In the app’s settings, open Permissions, then SMS, and choose Allow.</p><p class="mut" style="margin-top:8px">If SMS is greyed out, tap the three dots at the top of that settings page and choose “Allow restricted settings” first.</p><button class="btn go" data-do="appSettings">Open settings</button><button class="btn" data-do="close">Not now</button>`); },
  added(n) { reload(); n ? notice('Message added', 'You can see it under Activity.') : notice('No payment found', state.name + ' couldn’t read a payment in that text.'); },
  noScreenLock() { notice('Set a screen lock first', 'Your phone has no PIN, pattern or fingerprint. Add one in the phone’s settings, then turn this on.'); },
  /** True when the back button was used up inside the page. */
  back() { if ($('#sheet').open) { close(); return true; } if (tab !== 'home') { tab = 'home'; cat = ''; render(); return true; } return false; },
};
render();
app.load();
}
