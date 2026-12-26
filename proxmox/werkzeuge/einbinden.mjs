// Übernimmt die drei Seiten in die Web-Anwendung. Nach jeder Änderung an den HTML-Dateien ausführen:
//   node proxmox/werkzeuge/einbinden.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), read = f => readFileSync(join(here, f), 'utf8');
const write = (name, html) => writeFileSync(join(here, '../../web_application/src/tools', name), 'const html = ' + JSON.stringify(html) + ';\n\nexport default html;\n');

const tools = read('vereinfacht-werkzeuge.html').replace('<html lang="de">', '<html lang="de" data-server>').replace(/<!--[^>]*-->\s*<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '');
if (!tools.includes('data-server>') || tools.includes('http-equiv')) throw new Error('vereinfacht-werkzeuge.html ist unvollständig');
const backup = read('sicherung.html');
write('html.ts', tools);
write('backup-html.ts', backup);
write('update-html.ts', read('aktualisierung.html').replace('<style></style>', () => backup.match(/<style>[\s\S]*?<\/style>/)[0]));
