// Breite Tabellen: Der waagerechte Balken klebt am unteren Fensterrand, die Namensspalte bleibt stehen.
// Wird von einbinden.mjs in alle Seiten eingesetzt.
(() => {
  const names = ['Name', 'Mitglied', 'Stand vom', 'In MitCOM'], nth = n => 'table[data-name="' + n + '"]', all = end => [1, 2, 3, 4].map(n => nth(n) + ' ' + end + ':nth-child(' + n + ')').join(',');
  const style = document.createElement('style');
  style.textContent = '@media screen and (min-width:761px){' + all(':is(th,td)') + '{position:sticky;left:0;background:var(--card);box-shadow:inset -1px 0 0 var(--line);z-index:1}' + all('th') + '{z-index:3}}'
    + '.side{position:sticky;bottom:0;z-index:5;overflow-x:scroll;overflow-y:hidden;height:15px;background:var(--tint);border-radius:8px}.side>div{height:1px}'
    + '.side::-webkit-scrollbar{height:15px}.side::-webkit-scrollbar-thumb{background:var(--soft);border-radius:8px;min-width:60px}.side::-webkit-scrollbar-track{background:var(--tint);border-radius:8px}'
    + '.moves::-webkit-scrollbar{width:15px;height:0}.moves::-webkit-scrollbar-thumb{background:var(--soft);border-radius:8px;min-height:60px}.moves::-webkit-scrollbar-track{background:var(--tint);border-radius:8px}@media print{.side{display:none}}';
  document.head.append(style);
  for (const box of document.querySelectorAll('.wrap,.scroll')) {
    const table = box.querySelector('table'); if (!table) continue;
    const at = [...table.querySelectorAll('thead th')].findIndex(th => names.includes(th.textContent.trim())) + 1; if (at && at < 5) table.dataset.name = at;
    const bar = document.createElement('div'), inner = document.createElement('div'); bar.className = 'side'; bar.hidden = true; bar.setAttribute('aria-hidden', 'true'); bar.append(inner); box.classList.add('moves');
    // Eigener Rahmen, damit der Balken nur bei seiner Tabelle klebt
    const frame = document.createElement('div'); box.before(frame); frame.append(box, bar);
    const measure = () => { bar.hidden = !box.clientWidth || box.scrollWidth <= box.clientWidth + 1; bar.style.width = box.clientWidth + 'px'; inner.style.width = box.scrollWidth + 'px'; bar.scrollLeft = box.scrollLeft; };
    const watch = new ResizeObserver(measure); watch.observe(box); watch.observe(table);
    box.addEventListener('scroll', () => { bar.scrollLeft = box.scrollLeft; }); bar.addEventListener('scroll', () => { box.scrollLeft = bar.scrollLeft; });
  }
})();
