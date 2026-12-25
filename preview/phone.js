'use strict';
// Stands in for the phone in the web preview. Corrections are kept until the page is reloaded.
{
const base = __DATA__, fixes = {};
let reminders = false, hidden = false, lock = false;
window.Android = {
  state: () => JSON.stringify({name: 'Money Inbox', version: 'preview', now: __NOW__, canRead: true, granted: true, sample: true, added: false, reminders, hidden, lock, preview: true}),
  load: () => setTimeout(() => {
    const entries = base.entries.map(e => {
      const f = fixes['id:' + e.id] || (e.due ? '' : fixes['party:' + e.key]);
      return f ? {...e, type: f.split('|')[0], cat: f.split('|')[1], edited: true} : e;
    });
    Page.data({entries, upcoming: base.upcoming, accounts: base.accounts});
  }),
  correct: (k, v) => { if (v) fixes[k] = v; else delete fixes[k]; },
  setReminders: on => { reminders = on; Page.changed(); },
  setHidden: on => { hidden = on; },
  setLock: on => { lock = on; Page.changed(); },
  addText: () => 0, setSample() {}, wipe() { for (const k in fixes) delete fixes[k]; },
  askRead() {}, appSettings() {}, share() {},
};
}
