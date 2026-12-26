// Richtet den Bankzugang in Hibiscus ein. Läuft im Container der Web-Anwendung,
// gestartet mit "vereinfacht bank". Die PIN geht nur an Hibiscus und wird dort verschlüsselt gespeichert.
import { createInterface } from 'node:readline';

const { HIBISCUS_URL: base, HIBISCUS_PASSWORD: password, HIBISCUS_TAN_SECRET: secret } = process.env;
const auth = { Authorization: 'Basic ' + Buffer.from('admin:' + password).toString('base64') };
const tanUrl = 'http://127.0.0.1:3000/api/tools/tan/' + secret;
const handler = 'de.willuhn.jameica.hbci.payment.handler.XmlRpcTANHandler';
const decode = async r => new TextDecoder(/8859/.test(r.headers.get('content-type') || '') ? 'latin1' : 'utf-8').decode(await r.arrayBuffer());
const get = async p => decode(await fetch(base + p, { headers: auth }));
const post = async (p, form) => decode(await fetch(base + p, { method: 'POST', headers: auth, body: new URLSearchParams(form), signal: AbortSignal.timeout(900000) }));

let hidden = false, buffer = [], waiting = null, ended = false;
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const write = rl._writeToOutput?.bind(rl);
if (write) rl._writeToOutput = t => { if (!hidden || /[\r\n]/.test(t)) write(hidden ? '\n' : t); };
rl.on('line', l => { if (waiting) { const w = waiting; waiting = null; w(l); } else buffer.push(l); });
rl.on('close', () => { ended = true; waiting?.(null); });
rl.on('SIGINT', () => { console.log('\nAbgebrochen.'); process.exit(1); });
async function ask(text, { secretInput = false, fallback = '' } = {}) {
  process.stdout.write(text + (fallback ? ` [${fallback}]` : '') + ': ');
  hidden = secretInput;
  const line = buffer.length ? buffer.shift() : ended ? null : await new Promise(r => { waiting = r; });
  hidden = false;
  if (line === null) { console.log('\nAbgebrochen.'); process.exit(1); }
  return (secretInput ? line : line.trim()) || fallback;
}

const accounts = async () => JSON.parse(await get('/webadmin/rest/hibiscus/konto/list'));
const configs = async () => [...new Set([...(await get('/hibiscus/passports.pintan.html')).matchAll(/doEdit\('([^']+)'\)/g)].map(m => m[1]))];

// Freigaben während der Einrichtung hier im Fenster beantworten
let done = false;
async function approvals() {
  let last = 0;
  while (!done) {
    await new Promise(r => setTimeout(r, 1000));
    const tan = await fetch(tanUrl).then(r => r.json()).then(j => j.tan).catch(() => null);
    if (!tan || tan.id === last || done) continue;
    last = tan.id;
    console.log('\n--- Freigabe durch die Bank ---\n' + tan.text);
    let value = '';
    if (tan.type === 'DECOUPLED') await ask('Bitte in der Banking-App freigeben und erst danach Enter drücken');
    else {
      if (tan.payload.startsWith('data:image')) console.log('Das Bild dazu siehst du in vereinfacht unter "Lastschrift" (dort kannst du die TAN auch eingeben).');
      value = await ask('TAN');
    }
    await fetch(tanUrl, { method: 'PUT', body: JSON.stringify({ id: tan.id, value }) }).catch(() => {});
  }
}

const old = await configs();
if (old.length) {
  console.log('Es ist bereits ein Bankzugang eingerichtet.');
  if (!/^j/i.test(await ask('Löschen und neu einrichten? (ja/nein)', { fallback: 'nein' }))) process.exit(0);
  for (const config of old) await post('/hibiscus/passports.pintan.html', { action: 'delete', config });
}

console.log('\nBankzugang einrichten. Die Angaben findest du in den Unterlagen zum Online-Banking (FinTS/HBCI).\n');
// Konten eines früheren Zugangs entfernen, sonst könnte beim Senden das falsche benutzt werden.
// Der Verlauf der Einzüge liegt in vereinfacht und bleibt erhalten
for (const k of await accounts()) await post('/hibiscus/account.html?id=' + encodeURIComponent(k.id), { action: 'delete', id: k.id });

let blz, bank;
for (;;) {
  blz = (await ask('Bankleitzahl des Vereinskontos')).replace(/\s/g, '');
  if (!/^\d{8}$/.test(blz)) { console.log('Eine Bankleitzahl hat 8 Ziffern.'); continue; }
  bank = JSON.parse(await get('/webadmin/rest/hibiscus/bank/search?q=' + blz)).find(b => b.blz === blz);
  if (bank) console.log('Bank: ' + bank.name + (bank.location ? ', ' + bank.location : ''));
  break;
}
const url = (await ask('FinTS-Adresse der Bank', { fallback: (bank?.pinTanAddress || '').replace(/^https:\/\//, '') })).replace(/^https:\/\//, '');
const user = await ask('Benutzerkennung (Anmeldename)');
const customer = await ask('Kundenkennung (meist gleich)', { fallback: user });
const pin = await ask('PIN (wird nicht angezeigt)', { secretInput: true });
const pin2 = await ask('PIN wiederholen', { secretInput: true });
if (bank?.pinTanAddress && url !== bank.pinTanAddress.replace(/^https:\/\//, '')) console.log('Hinweis: Die Adresse weicht vom Bankenverzeichnis ab. Hibiscus stellt sie beim nächsten Neustart auf die Adresse aus dem Verzeichnis um.');
if (!url || !user || !pin || pin !== pin2) { console.log(pin !== pin2 ? 'Die PINs stimmen nicht überein.' : 'Angaben fehlen.'); process.exit(1); }
const tanmedia = await ask('Name des TAN-Geräts (leer = automatisch)');

console.log('\nVerbinde mit der Bank ...');
const watcher = approvals();
const form = {
  action: 'store', config: '', bezeichnung: 'Vereinskonto', blz, url, version: '300', benutzerkennung: user, kundenkennung: customer,
  pin, pin2, secmech: '', tanmedia, tanhandler: handler, [handler + '.url']: 'http://web_application:3000/api/tools/tan/' + secret, [handler + '.method']: 'hibiscus.getTan',
  [handler + '.username']: '', [handler + '.password']: '',
};
const page = await post('/hibiscus/passports.pintan.html', form);
done = true;
const message = page.match(/class="type-(\w+)">([^<]*)</);
const list = await accounts();
const log = JSON.parse(await get('/webadmin/rest/log/last/600'));
const methods = log.map(l => String(l.text)).find(t => t.includes('secmech list'))?.match(/\[(.*)\]/)?.[1];
const [config] = await configs();
if (!config || !list.length) {
  console.log('\nDer Bankzugang wurde nicht eingerichtet.' + (message ? '\nMeldung: ' + message[2] : ''));
  const errors = [...new Set(log.filter(l => l.level === 'ERROR').map(l => String(l.text).split('\n')[0]))].slice(0, 5);
  if (errors.length) console.log(errors.map(e => '  ' + e).join('\n'));
  console.log('\nBitte nicht mehrfach mit falscher PIN versuchen, sonst sperrt die Bank den Zugang.');
  process.exit(1);
}
// Bei mehreren TAN-Verfahren nimmt Hibiscus sonst ungefragt das erste
const choices = (methods || '').split('|').filter(Boolean).map(m => [m.slice(0, m.indexOf(':')), m.slice(m.indexOf(':') + 1)]);
if (choices.length > 1) {
  console.log('\nTAN-Verfahren laut Bank:\n' + choices.map(c => '  ' + c.join('  ')).join('\n'));
  let secmech;
  do secmech = await ask('Welches Verfahren nutzt du? Nummer', { fallback: choices[0][0] }); while (!choices.some(c => c[0] === secmech));
  await post('/hibiscus/passports.pintan.html', { ...form, config, pin: '', pin2: '', secmech });
}
// Nur Lastschriften senden. Nötig, weil Hibiscus das beim Löschen eines Zugangs für das Konto abschaltet
for (const k of list) await post('/hibiscus/account.html?id=' + encodeURIComponent(k.id), { action: 'store', id: k.id, sepalast: '1' });
console.log('\nFertig. Gefundene Konten:');
for (const k of list) console.log('  ' + (k.iban || k.kontonummer) + '  ' + (k.bezeichnung || ''));
process.exit(0);
