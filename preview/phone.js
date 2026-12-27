'use strict';
// Stands in for the phone in the web preview. Corrections are kept until the page is reloaded.
{
const {ledger: base, codes, scale} = __DATA__, fixes = {};
let home = 'SAR', chosen = false, reminders = false, hidden = false, lock = false;
/** The sample is in riyals. Change it to the chosen currency, as the app does. */
const change = a => { const x = a * scale[home]; return scale[home] >= 5 ? Math.round(x / 1000) * 1000 : Math.round(x); };
const inHome = o => ({...o, cur: home, ...('amt' in o ? {amt: change(o.amt)} : {}), ...('bal' in o ? {bal: change(o.bal), moves: o.moves.map(([t, a]) => [t, Math.sign(a) * change(Math.abs(a))])} : {}),
  ...(o.body ? {body: o.body.replace(/SAR ([\d,.]*\d)/g, (_, a) => home + ' ' + (change(a.replace(/,/g, '') * 1000) / 1000).toLocaleString('en-US', {minimumFractionDigits: scale[home] >= 5 ? 0 : 2}))} : {})});
window.Android = {
  state: () => JSON.stringify({name: 'Money Inbox', version: 'preview', now: __NOW__, canRead: true, granted: true, sample: true, added: false, home, chosen, codes, reminders, hidden, lock, preview: true}),
  setCash() {}, setPlan() {},
  setCurrency: c => { home = c; chosen = true; },
  load: () => setTimeout(() => {
    const entries = base.entries.map(e => {
      const f = fixes['id:' + e.id] || (e.due ? '' : fixes['party:' + e.key]);
      return f ? {...e, type: f.split('|')[0], cat: f.split('|')[1], edited: true} : e;
    });
    Page.data({entries: entries.map(inHome), upcoming: base.upcoming.map(inHome), accounts: base.accounts.map(inHome)});
  }),
  correct: (k, v) => { if (v) fixes[k] = v; else delete fixes[k]; },
  setReminders: on => { reminders = on; Page.changed(); },
  setHidden: on => { hidden = on; },
  setLock: on => { lock = on; Page.changed(); },
  addText: () => 0, setSample() {}, wipe() { for (const k in fixes) delete fixes[k]; },
  askRead() {}, appSettings() {}, share() {},
};
}
