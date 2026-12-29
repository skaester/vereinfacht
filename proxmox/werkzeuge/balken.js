// Breite Tabellen: Der waagerechte Balken klebt am unteren Fensterrand, die Namensspalte bleibt stehen.
// Wird von einbinden.mjs in alle Seiten eingesetzt.
(() => {
  const names = ['Name', 'Mitglied', 'Stand vom', 'In MitCOM'], nth = n => 'table[data-name="' + n + '"]', all = end => [1, 2, 3, 4].map(n => nth(n) + ' ' + end + ':nth-child(' + n + ')').join(',');
  const style = document.createElement('style');
  style.textContent = '@media screen and (min-width:761px){' + all(':is(th,td)') + '{position:sticky;left:0;background:var(--card);box-shadow:inset -1px 0 0 var(--line);z-index:1}' + all('th') + '{z-index:3}}'
    + '.side{position:sticky;bottom:0;z-index:5;overflow-x:scroll;overflow-y:hidden;background:var(--card);scrollbar-width:thin}.side>div{height:1px}.moves{overflow-y:hidden;scrollbar-width:none}@media print{.side{display:none}}'
    // Die Seite hat nur einen Balken. Der Kopf langer Tabellen bleibt beim Scrollen trotzdem oben stehen
    + '.moves thead th{background:var(--card);position:relative;z-index:2;transform:translateY(var(--down,0))}'
    + 'html{scrollbar-gutter:stable}input[type=checkbox]{appearance:none;flex:none;width:16px!important;height:16px!important;min-width:0!important;padding:0!important;border:0;border-radius:4px;background:var(--card) center/100% no-repeat;box-shadow:inset 0 0 0 1px var(--box),0 1px 2px rgb(0 0 0/8%);cursor:pointer}'
    + 'input[type=checkbox]:checked{background-color:var(--fill);box-shadow:none;background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 16 16\' fill=\'%23fff\'%3E%3Cpath d=\'M12.2 4.8a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4 0l-2-2a1 1 0 0 1 1.4-1.4l1.3 1.3 4.3-4.3a1 1 0 0 1 1.4 0Z\'/%3E%3C/svg%3E")}input[type=checkbox]:indeterminate{background-color:var(--fill);box-shadow:none;background-image:linear-gradient(#fff,#fff);background-size:8px 2px}input[type=checkbox]:disabled{opacity:.5;cursor:not-allowed}'
    + ':root{--box:rgb(9 9 11/45%)}@media screen{html.dark{--box:rgb(255 255 255/45%)}}';
  document.head.append(style);
  for (const box of document.querySelectorAll('.wrap,.scroll')) {
    const table = box.querySelector('table'); if (!table) continue;
    const at = [...table.querySelectorAll('thead th')].findIndex(th => names.includes(th.textContent.trim())) + 1; if (at && at < 5) table.dataset.name = at;
    const bar = document.createElement('div'), inner = document.createElement('div'); bar.className = 'side'; bar.hidden = true; bar.setAttribute('aria-hidden', 'true'); bar.append(inner); box.classList.add('moves');
    // Eigener Rahmen, damit der Balken nur bei seiner Tabelle klebt
    const frame = document.createElement('div'); box.before(frame); frame.append(box, bar);
    const measure = () => { bar.hidden = !box.clientWidth || box.scrollWidth <= box.clientWidth + 1; bar.style.width = box.clientWidth + 'px'; inner.style.width = box.scrollWidth + 'px'; bar.scrollLeft = box.scrollLeft; };
    const head = table.tHead, stick = () => { if (!head || !box.clientHeight) return; const r = table.getBoundingClientRect(), top = document.getElementById('sState')?.offsetHeight || 0; table.style.setProperty('--down', Math.max(0, Math.min(top - r.top, r.height - head.offsetHeight)) + 'px'); };
    addEventListener('scroll', stick, { passive: true });
    const watch = new ResizeObserver(() => { measure(); stick(); }); watch.observe(box); watch.observe(table);
    box.addEventListener('scroll', () => { bar.scrollLeft = box.scrollLeft; }); bar.addEventListener('scroll', () => { box.scrollLeft = bar.scrollLeft; });
  }
})();
// Der Knopf des Browsers für Dateien ist je nach Gerät englisch, deshalb ein eigener
(() => {
  for (const input of document.querySelectorAll('input[type=file]:not([hidden])')) {
    if (getComputedStyle(input).display === 'none') continue;
    const many = input.multiple, button = document.createElement('button'), name = document.createElement('span'), row = document.createElement('span');
    button.type = 'button'; button.textContent = many ? 'Dateien auswählen' : 'Datei auswählen'; row.className = 'chosen'; row.append(button, name);
    button.setAttribute('aria-label', button.textContent + ': ' + (input.closest('label')?.firstChild?.textContent || '').trim());
    button.onclick = e => { e.preventDefault(); input.click(); };
    // Mehrere Dateien und Vorlagen haben ihre eigene Anzeige
    input.addEventListener('change', () => { if (!many && input.files.length) name.textContent = input.files[0].name; }, true);
    input.hidden = true; input.before(row);
  }
})();
