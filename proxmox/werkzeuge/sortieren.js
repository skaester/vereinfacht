// Jede Spalte lässt sich sortieren: einmal klicken aufsteigend, noch einmal absteigend, dann wieder wie üblich.
// Verschoben werden nur die Zeilen, Haken und Eingaben bleiben erhalten. Wird von einbinden.mjs in alle Seiten eingesetzt.
(() => {
  const PLAIN = ['', 'Auswahl', 'Einziehen', 'Löschen', 'Erinnern', 'Aktionen'], NAMES = ['Name', 'Mitglied', 'Von', 'In MitCOM'], letters = new Intl.Collator('de', { numeric: true, sensitivity: 'base' }), UNIT = { KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 };
  const style = document.createElement('style');
  style.textContent = 'th button.sort{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;margin-left:3px;border-radius:50%;cursor:pointer;vertical-align:middle;color:var(--soft)}th button.sort:hover{background:var(--tint)}th button.sort:focus-visible{outline:2px solid var(--main)}'
    + 'th button.sort::before{content:"↕";font-size:15px;line-height:1}th[aria-sort] button.sort{color:var(--ink)}th[aria-sort=ascending] button.sort::before{content:"↑"}th[aria-sort=descending] button.sort::before{content:"↓"}@media print{th button.sort{display:none}}';
  document.head.append(style);
  const parse = text => {
    const s = text.replace(/\s+/g, ' ').trim(); if (/^(–|-|nie|noch nie)?$/i.test(s)) return null;
    let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,? (?:um )?(\d{1,2}):(\d{2}))?/); if (m) return Date.UTC(m[3], m[2] - 1, m[1], m[4] || 0, m[5] || 0);
    m = s.match(/^(\d{4})-(\d\d)-(\d\d)$/); if (m) return Date.UTC(m[1], m[2] - 1, m[3]);
    m = s.match(/^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(?: ?(€|KB|MB|GB|TB))?(?: \(.*\))?$/); if (m) return (m[1] ? -1 : 1) * (m[2].replace(/\./g, '') + '.' + (m[3] || 0)) * (UNIT[m[4]] || 1);
    return s;
  };
  const valueOf = td => {
    if (!td) return null; if (td.dataset.sort !== undefined) return parse(td.dataset.sort);
    const field = td.querySelector('select,input:not([type=checkbox])'); if (field) return parse(field.tagName === 'SELECT' ? (field.value ? field.selectedOptions[0]?.textContent || '' : '') : field.value);
    return parse(td.textContent);
  };
  const compare = (a, b) => typeof a === 'number' && typeof b === 'number' ? a - b : typeof a !== typeof b ? (typeof a === 'number' ? -1 : 1) : letters.compare(a, b);
  const saved = new Map(); // damit neu aufgebaute Tabellen sortiert bleiben
  function setup(table) {
    const heads = [...table.querySelectorAll('thead th')], body = table.tBodies[0]; if (!body || !heads.length || table.dataset.sortable) return; table.dataset.sortable = '1';
    const key = body.id || heads.map(th => th.textContent.trim()).join('|'), nameAt = heads.findIndex(th => NAMES.includes(th.textContent.trim()));
    let state = saved.get(key) || { at: -1, dir: 0 }, usual = [...body.rows];
    const watch = new MutationObserver(() => { usual = [...body.rows]; apply(); }), listen = () => watch.observe(body, { childList: true });
    function apply() {
      heads.forEach((th, i) => { const b = th.querySelector('button.sort'); if (!b) return; const on = state.dir && state.at === i; on ? th.setAttribute('aria-sort', state.dir > 0 ? 'ascending' : 'descending') : th.removeAttribute('aria-sort'); b.title = 'Nach „' + b.dataset.name + '“ ' + (!on ? 'sortieren' : state.dir > 0 ? 'aufsteigend sortiert. Klicken für absteigend' : 'absteigend sortiert. Klicken für die übliche Reihenfolge'); b.setAttribute('aria-label', b.title); });
      let next = usual;
      if (state.dir && usual.every(tr => tr.cells.length === heads.length)) {
        next = usual.map(tr => ({ tr, v: valueOf(tr.cells[state.at]), n: nameAt < 0 ? null : valueOf(tr.cells[nameAt]) })).sort((a, b) => a.v === null || b.v === null ? (a.v === null) - (b.v === null) || tie(a, b) : compare(a.v, b.v) * state.dir || tie(a, b)).map(x => x.tr);
      }
      if (next.every((tr, i) => body.rows[i] === tr)) return;
      watch.disconnect(); body.append(...next); listen();
    }
    const tie = (a, b) => a.n === null || b.n === null ? 0 : compare(a.n, b.n);
    heads.forEach((th, i) => {
      const name = th.textContent.trim(); if (PLAIN.includes(name) || th.querySelector('input')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sort'; b.dataset.name = name; th.append(b);
      b.onclick = () => { state = state.at !== i || !state.dir ? { at: i, dir: 1 } : state.dir > 0 ? { at: i, dir: -1 } : { at: -1, dir: 0 }; saved.set(key, state); apply(); };
    });
    listen(); apply();
  }
  document.querySelectorAll('.wrap table,.scroll table').forEach(setup);
  // Rücklastschriften und Zahlungen entstehen erst beim Einlesen
  const found = document.getElementById('oFound'); if (found) new MutationObserver(() => found.querySelectorAll('table').forEach(setup)).observe(found, { childList: true });
})();
