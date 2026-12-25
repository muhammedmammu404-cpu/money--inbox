'use strict';
{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const app = window.Android;
const TYPES = {SALARY: 'Salary', INCOME: 'Other money in', EXPENSE: 'Spending', EMI_PAID: 'EMI paid', REFUND: 'Refund', TRANSFER: 'Transfer, not counted', IGNORED: 'Ignore this message'};
const CATS = ['Food', 'Groceries', 'Fuel', 'Travel', 'Phone and internet', 'Bills', 'Rent', 'Health', 'Shopping', 'Entertainment', 'Investment and insurance', 'Family and transfers', 'Cash', 'Other'];
const FILTERS = {all: 'All', in: 'Money in', spend: 'Spending', emi: 'EMIs', move: 'Transfers'};
const isIn = e => e.type === 'SALARY' || e.type === 'INCOME', isDue = e => e.type === 'EMI_DUE' || e.type === 'BILL_DUE';

let state = JSON.parse(app.state()), data = {entries: [], upcoming: []}, loaded = false;
let tab = 'home', cur = '', month = 0, filter = 'all', cat = '', query = '', shown = 100;

const now = () => new Date(state.now);
const monthStart = n => { const d = now(); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); };
const fmt = (t, o) => new Intl.DateTimeFormat('en-GB', o).format(t);
const num = (amt, c, whole) => new Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-US', {minimumFractionDigits: whole || amt % 1000 === 0 ? 0 : 2, maximumFractionDigits: whole ? 0 : amt % 10 ? 3 : 2}).format(amt / 1000);
const sign = c => c === 'INR' ? '₹' : c;
const money = (amt, c, whole) => (amt < 0 ? '−' : '') + (c === 'INR' ? '₹' : c + '\u00a0') + num(Math.abs(amt), c, whole);
const days = t => { const d = now(); return Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); };
const inMonth = () => data.entries.filter(e => e.cur === cur && e.time >= monthStart(month) && e.time < monthStart(month + 1));
const sum = (list, f) => list.reduce((s, e) => f(e) ? s + e.amt : s, 0);

function currencies() {
  const n = {};
  for (const e of data.entries) if (e.type !== 'IGNORED') n[e.cur] = (n[e.cur] || 0) + 1;
  for (const u of data.upcoming) n[u.cur] = n[u.cur] || 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}
function top_(title) {
  const cs = currencies();
  const oldest = data.entries.length ? data.entries[data.entries.length - 1].time : state.now;
  return `<div class="bar">${title ? `<h1>${title}</h1>` : `<div class="month"><button data-do="month" data-v="-1" aria-label="Previous month" ${oldest >= monthStart(month) ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button><span>${fmt(monthStart(month), {month: 'long', year: 'numeric'})}</span><button data-do="month" data-v="1" aria-label="Next month" ${month >= 0 ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div>`}
  ${cs.length > 1 && tab !== 'emis' ? `<div class="seg" role="group" aria-label="Currency">${cs.slice(0, 3).map(c => `<button data-do="cur" data-v="${esc(c)}" aria-pressed="${c === cur}">${esc(c)}</button>`).join('')}</div>` : ''}</div>`;
}
const sampleNote = () => state.sample ? `<div class="note"><span>These are made-up sample messages.</span><button data-do="${state.preview ? 'about' : 'useMine'}">${state.preview ? 'About' : 'Use mine'}</button></div>` : '';
const nothing = (h, p) => `<div class="empty"><h2>${h}</h2><p class="mut">${p}</p></div>`;

function upcomingRow(u) {
  const n = days(u.due), when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n} ${n === -1 ? 'day' : 'days'} ago`;
  const text = {due: `Due ${when}`, overdue: 'The bank says this is overdue', check: `Was due ${when}. No payment message seen`, expected: `Expected ${when}, from last month’s payment`}[u.status];
  return `<div class="row"><span class="num day">${fmt(u.due, {day: 'numeric'})}<small>${fmt(u.due, {month: 'short'})}</small></span><span><b style="white-space:normal">${esc(u.name)}${u.emi ? ' EMI' : ' bill'}</b><span class="sm ${u.status === 'overdue' || (u.status === 'due' && n <= 3) ? 'red' : 'mut'}">${text}</span></span><span class="amt">${money(u.amt, u.cur)}</span></div>`;
}
function txRow(e) {
  const plus = isIn(e) || e.type === 'REFUND';
  const label = isDue(e) ? 'Payment reminder' : e.type === 'IGNORED' ? 'Ignored' : e.type === 'TRANSFER' ? 'Transfer, not counted' : e.cat;
  return `<button class="row tx" data-do="open" data-v="${esc(e.id)}"><span><b>${esc(e.party || 'Unknown')}</b><span class="sm mut">${esc(label)}${e.bank && e.bank !== e.party ? ' · ' + esc(e.bank) : ''}</span></span><span class="amt ${isDue(e) || e.type === 'IGNORED' || e.type === 'TRANSFER' ? 'mut' : ''}">${plus ? '+' : ''}${money(e.amt, e.cur)}</span></button>`;
}

const views = {
  welcome: () => `<div class="hero"><h1>Your salary, spending and EMIs in one place</h1>
    <p>${esc(state.name)} reads the messages your bank already sends you and does the adding up.</p>
    <ul><li>Bank messages only. OTPs and personal chats are skipped.</li><li>Nothing leaves your phone. The app has no internet access.</li><li>Free, with no account to make.</li></ul>
    ${state.canRead ? '<button class="btn go" data-do="askRead">Read my bank messages</button>' : '<button class="btn go" data-do="paste">Add a bank message</button>'}
    <button class="btn alt" data-do="sample">Look around with sample data</button></div>`,

  home() {
    const list = inMonth();
    const inn = sum(list, isIn), emi = sum(list, e => e.type === 'EMI_PAID'), back = sum(list, e => e.type === 'REFUND');
    const spent = Math.max(0, sum(list, e => e.type === 'EXPENSE') - back), left = inn - emi - spent, whole = Math.max(inn, emi + spent) || 1;
    const cats = {};
    for (const e of list) if (e.type === 'EXPENSE') cats[e.cat] = (cats[e.cat] || 0) + e.amt;
    const rows = Object.entries(cats).sort((a, b) => b[1] - a[1]), max = rows.length ? rows[0][1] : 1;
    const soon = data.upcoming.filter(u => days(u.due) <= 35);
    const head = inn ? left : emi + spent;
    return top_() + sampleNote() + (list.some(e => !isDue(e) && e.type !== 'IGNORED') ? `
      <p style="margin-top:20px">${!inn ? 'Paid out this month' : left >= 0 ? 'Left from this month’s money' : 'Paid out more than came in'}</p>
      <p class="num big ${inn && left < 0 ? 'red' : ''}"><small>${esc(sign(cur))}</small>${num(Math.abs(head), cur, true)}</p>
      <div class="split" aria-hidden="true"><i style="flex:${emi / whole};background:var(--red)" ${emi ? '' : 'hidden'}></i><i style="flex:${spent / whole};background:var(--ink)" ${spent ? '' : 'hidden'}></i><i style="flex:${Math.max(0, left) / whole};background:var(--line)" ${left > 0 ? '' : 'hidden'}></i></div>
      <div class="keys"><p><span style="--c:var(--red)">EMIs</span><b class="num">${money(emi, cur, true)}</b></p><p><span style="--c:var(--ink)">Spent</span><b class="num">${money(spent, cur, true)}</b></p><p><span style="--c:var(--line)">Left</span><b class="num">${money(Math.max(0, left), cur, true)}</b></p></div>
      <section><h2>Money in</h2>${list.filter(isIn).map(e => `<div class="in"><span>${e.type === 'SALARY' ? '<b>Salary</b>, ' : ''}${esc(e.party || 'Unknown')}<br><span class="sm mut">${fmt(e.time, {day: 'numeric', month: 'short'})}</span></span><b class="num">${money(e.amt, cur)}</b></div>`).join('') || '<p class="mut" style="padding:12px 0">No salary or other money in yet this month.</p>'}</section>` : nothing('Nothing in this month', 'No payments in ' + esc(cur || 'any currency') + ' were found in your bank messages.'))
      + (month === 0 && soon.length ? `<section><h2>Coming up</h2>${soon.map(upcomingRow).join('')}</section>` : '')
      + (rows.length ? `<section><h2>Where it went</h2>${rows.map(([c, a]) => `<button class="cat" data-do="cat" data-v="${esc(c)}"><div><span>${esc(c)}</span><b class="num">${money(a, cur, true)}</b></div><i style="width:${a / max * 100}%"></i></button>`).join('')}${back ? `<p class="sm mut" style="margin-top:8px">${money(back, cur)} in refunds is already taken off what you spent.</p>` : ''}</section>` : '');
  },

  activity() {
    const q = query.trim().toLowerCase();
    const list = data.entries.filter(e => e.cur === cur && (filter === 'all' || filter === 'in' && (isIn(e) || e.type === 'REFUND') || filter === 'spend' && e.type === 'EXPENSE' || filter === 'emi' && (e.type === 'EMI_PAID' || e.type === 'EMI_DUE') || filter === 'move' && e.type === 'TRANSFER')
      && (!cat || e.cat === cat && e.type === 'EXPENSE' && e.time >= monthStart(month) && e.time < monthStart(month + 1)) && (!q || (e.party + ' ' + e.cat + ' ' + e.bank + ' ' + e.body).toLowerCase().includes(q)));
    let day = '', out = '';
    for (const e of list.slice(0, shown)) {
      const d = fmt(e.time, {weekday: 'short', day: 'numeric', month: 'long', year: 'numeric'});
      if (d !== day) out += `<p class="date">${day = d}</p>`;
      out += txRow(e);
    }
    return top_('Activity') + sampleNote() + `<input type="search" id="q" placeholder="Search name, bank or message" aria-label="Search" value="${esc(query)}">
      <div class="chips" role="group" aria-label="Show">${cat ? `<button data-do="uncat" aria-pressed="true">${esc(cat)}, ${fmt(monthStart(month), {month: 'short'})} ✕</button>` : Object.entries(FILTERS).map(([k, v]) => `<button data-do="filter" data-v="${k}" aria-pressed="${k === filter}">${v}</button>`).join('')}</div>
      <div id="list">${out || nothing('Nothing found', 'Try another filter or search.')}${list.length > shown ? '<button class="btn alt" data-do="more">Show more</button>' : ''}</div>`;
  },

  emis() {
    const emis = data.upcoming.filter(u => u.emi), bills = data.upcoming.filter(u => !u.emi), per = {};
    for (const u of emis) per[u.cur] = (per[u.cur] || 0) + u.amt;
    const past = data.entries.filter(e => e.type === 'EMI_PAID').slice(0, 24);
    return top_('EMIs') + sampleNote() + (emis.length ? `<p style="margin-top:20px">Your EMIs each month</p>${Object.entries(per).map(([c, a]) => `<p class="num" style="font-size:44px;margin-top:6px"><small style="font-size:.45em">${esc(sign(c))}</small> ${num(a, c, true)}</p>`).join('')}
      <section><h2>Next payments</h2>${emis.map(upcomingRow).join('')}</section>` : nothing('No EMIs found', 'When your bank sends an EMI or loan message, it shows here.'))
      + (bills.length ? `<section><h2>Bills to pay</h2>${bills.map(upcomingRow).join('')}</section>` : '')
      + `<section><h2>Reminders</h2><button class="set" data-do="reminders"><span><b>Remind me before an EMI is due</b><span class="sm mut">A notification three days before, and on the day</span></span><em>${state.reminders ? 'On' : 'Off'}</em></button></section>`
      + (past.length ? `<section><h2>Paid</h2>${past.map(e => `<button class="row" data-do="open" data-v="${esc(e.id)}"><span class="num day">${fmt(e.time, {day: 'numeric'})}<small>${fmt(e.time, {month: 'short'})}</small></span><b>${esc(e.party)}</b><span class="amt">${money(e.amt, e.cur)}</span></button>`).join('')}</section>` : '');
  },

  settings: () => `<div class="bar"><h1>Settings</h1></div>
    ${state.canRead ? `<button class="set" data-do="${state.granted ? 'appSettings' : 'askRead'}"><span><b>Read bank messages</b><span class="sm mut">${state.granted ? 'The last 12 months are read each time you open the app' : 'Needed to find your salary, spending and EMIs'}</span></span><em>${state.granted ? 'Allowed' : 'Allow'}</em></button>` : ''}
    <button class="set" data-do="paste"><span><b>Add a message yourself</b><span class="sm mut">Paste it here, or use Share in your messages app</span></span><em>Add</em></button>
    <button class="set" data-do="sample"><span><b>Sample data</b><span class="sm mut">Show made-up messages in place of yours</span></span><em>${state.sample ? 'On' : 'Off'}</em></button>
    <button class="set" data-do="reminders"><span><b>EMI and bill reminders</b><span class="sm mut">Three days before, and on the day</span></span><em>${state.reminders ? 'On' : 'Off'}</em></button>
    <button class="set" data-do="feedback" data-v=""><span><b>Tell us what went wrong</b><span class="sm mut">You see the text before it is sent</span></span><em>Write</em></button>
    <button class="set" data-do="wipe"><span><b>Delete what I added</b><span class="sm mut">Removes added messages and corrections. Your SMS inbox is not touched</span></span><em class="red">Delete</em></button>
    <section><h2>Your privacy</h2><p style="margin-top:8px">Everything is worked out on this phone. The app has no internet permission, so it cannot send your messages anywhere. Feedback goes out only through an app you pick.</p><p class="sm mut" style="margin-top:12px">${esc(state.name)} test version ${esc(state.version)}</p></section>`,
};

function render(keep) {
  const cs = currencies();
  if (!cs.includes(cur)) cur = cs[0] || '';
  const main = $('#main'), y = main.scrollTop, start = !state.granted && !state.sample && !state.added;
  const view = start && tab !== 'settings' ? 'welcome' : tab;
  $('#nav').hidden = start && tab !== 'settings';
  main.innerHTML = !loaded && !start ? '<p class="empty mut">Reading your bank messages…</p>'
    : view !== 'welcome' && view !== 'settings' && !data.entries.length ? `<div class="empty"><h1>No bank messages found</h1><p class="mut">${esc(state.name)} looked for messages about payments, salary and EMIs and found none it could read. If your bank does send them, please tell us what they look like.</p><button class="btn" data-do="paste">Add a message</button><button class="btn alt" data-do="feedback" data-v="">Tell us</button></div>`
    : views[view]();
  main.scrollTop = keep ? y : 0;
  for (const b of document.querySelectorAll('#nav button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}
function reload() { state = JSON.parse(app.state()); app.load(); }

function sheet(html) { const d = $('#sheet'); d.innerHTML = html; if (!d.open) d.showModal(); d.scrollTop = 0; }
const close = () => $('#sheet').close();
const notice = (h, p) => sheet(`<h2>${h}</h2><p style="margin-top:8px">${p}</p><button class="btn" data-do="close">OK</button>`);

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
  reminders: () => app.setReminders(!state.reminders),
  about: () => notice('Preview with sample data', 'You can tap through every screen here. Reading real messages and reminders work only in the Android app.'),
  open(id) {
    const e = data.entries.find(x => x.id === id);
    if (!e) return;
    const fix = isDue(e) ? '' : `<label>This is<select id="f-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === e.type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label id="f-catl" ${e.type === 'EXPENSE' ? '' : 'hidden'}>Category<select id="f-cat">${CATS.map(c => `<option ${c === e.cat || c === 'Other' && !CATS.includes(e.cat) ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      ${e.party ? `<label class="check"><input type="checkbox" id="f-all"><span>Do the same for every message about ${esc(e.party)}</span></label>` : ''}
      <button class="btn go" data-do="save" data-v="${esc(e.id)}">Save</button>${e.edited ? `<button class="btn alt" data-do="undo" data-v="${esc(e.id)}">Undo my correction</button>` : ''}`;
    sheet(`<p class="mut">${fmt(e.time, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}</p><p class="num" style="font-size:36px;margin:6px 0">${money(e.amt, e.cur)}</p><h2>${esc(e.party || 'Unknown')}</h2><p class="msg" dir="auto">${esc(e.body)}</p>${fix}
      <button class="btn alt" data-do="feedback" data-v="${esc(e.id)}">Report a wrong reading</button><button class="btn alt" data-do="close">Close</button>`);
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
  paste: () => sheet(`<h2>Add bank messages</h2><label>Paste one or more, with an empty line between them<textarea id="p-text" dir="auto"></textarea></label><button class="btn go" data-do="add">Add</button><button class="btn alt" data-do="close">Cancel</button>`),
  add() {
    const n = app.addText($('#p-text').value);
    if (n > 0) { if (state.sample) app.setSample(false); tab = 'home'; reload(); notice(n === 1 ? 'Added 1 payment' : `Added ${n} payments`, 'You can see it under Activity.'); }
    else notice('No payment found', state.preview ? 'Adding messages works only in the Android app.' : state.name + ' couldn’t read a payment in that text. OTPs, offers and failed payments are skipped on purpose.');
  },
  feedback(id) {
    const e = data.entries.find(x => x.id === id);
    const text = e ? `${state.name} ${state.version} read this message wrongly.\n\nIt said: ${TYPES[e.type] || 'Payment reminder'}, ${money(e.amt, e.cur)}, ${mask(e.party)}, ${e.cat}\nIt should be: \n\nMessage from ${mask(e.sender) || 'my bank'}:\n${mask(e.body)}` : `${state.name} ${state.version} feedback:\n\n`;
    sheet(`<h2>Tell us what went wrong</h2><label>Check the text first. Long numbers are hidden, but names and amounts are not.<textarea id="r-text" dir="auto" style="min-height:240px">${esc(text)}</textarea></label><button class="btn go" data-do="send">Choose how to send it</button><button class="btn alt" data-do="close">Cancel</button>`);
  },
  send: () => { const t = $('#r-text').value; close(); app.share(t); },
  wipe: () => sheet(`<h2>Delete what you added?</h2><p style="margin-top:8px">Messages you pasted or shared and all your corrections will be removed from this app. This can’t be undone. Your SMS inbox stays as it is.</p><button class="btn go" data-do="wipeYes">Delete</button><button class="btn alt" data-do="close">Keep them</button>`),
  wipeYes: () => { app.wipe(); close(); reload(); },
};

document.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) { if (ev.target === $('#sheet')) close(); return; }
  if (b.dataset.tab) { tab = b.dataset.tab; cat = ''; shown = 100; render(); }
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
  denied() { sheet(`<h2>Messages aren’t allowed yet</h2><p style="margin-top:8px">${esc(state.name)} can’t find your salary or EMIs without this. In the app’s settings, open Permissions, then SMS, and choose Allow.</p><p class="mut" style="margin-top:8px">If SMS is greyed out, tap the three dots at the top of that settings page and choose “Allow restricted settings” first.</p><button class="btn" data-do="appSettings">Open settings</button><button class="btn alt" data-do="close">Not now</button>`); },
  added(n) { reload(); n ? notice('Message added', 'You can see it under Activity.') : notice('No payment found', state.name + ' couldn’t read a payment in that text.'); },
  /** True when the back button was used up inside the page. */
  back() { if ($('#sheet').open) { close(); return true; } if (tab !== 'home') { tab = 'home'; cat = ''; render(); return true; } return false; },
};
render();
app.load();
}
