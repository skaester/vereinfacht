// Lässt vereinfacht IBANs verschlüsselt speichern. Aufruf: node iban-verschluesseln.mjs QUELLORDNER
// Alles wird zuerst geprüft; passt etwas nicht mehr, bleibt der Quellcode unverändert (Exit 3).
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), api = join(process.argv[2], 'api');
const stop = what => { console.error('IBAN-Verschlüsselung passt nicht mehr zum aktuellen vereinfacht: ' + what); process.exit(3); };
const models = { Membership: 'bank_iban', Transaction: 'bank_iban', FinanceAccount: 'iban' };

// Kommt eine weitere IBAN-Spalte dazu oder ändert sich eine, muss das jemand ansehen
const migrations = join(api, 'database/migrations'), columns = [];
if (!existsSync(migrations)) stop('Ordner für Migrationen fehlt');
for (const name of readdirSync(migrations)) for (const [, column] of readFileSync(join(migrations, name), 'utf8').matchAll(/['"](\w*iban\w*)['"]/gi)) columns.push(column);
if (columns.sort().join() !== 'bank_iban,bank_iban,iban') stop('IBAN-Spalten geändert (' + columns.join(', ') + ')');

const changed = [];
for (const [model, column] of Object.entries(models)) {
    const file = join(api, 'app/Models', model + '.php');
    if (!existsSync(file)) stop(model + ' fehlt');
    const text = readFileSync(file, 'utf8'), start = /(function casts\(\)[^{]*\{\s*return \[\n)/g;
    if (text.match(start)?.length !== 1 || !text.includes(`'${column}',`) || new RegExp(`'${column}'\\s*=>`).test(text)) stop(model);
    changed.push([file, text.replace(start, (_, head) => head + `            '${column}' => \\App\\Casts\\EncryptedIban::class,\n`)]);
}
for (const [file, text] of changed) writeFileSync(file, text);
cpSync(join(here, 'EncryptedIban.php'), join(api, 'app/Casts/EncryptedIban.php'));
cpSync(join(here, 'iban-migration.php'), join(migrations, '2026_12_25_000000_encrypt_ibans.php'));

// E-Mails gehen unverschlüsselt raus: nur die letzten vier Stellen zeigen. Passt das nicht mehr, stoppt deshalb kein Update
const mail = join(api, 'resources/views/emails/components/membership-data.blade.php'), full = /\{\{\s*\$membership->bank_iban\s*\}\}/g;
const view = existsSync(mail) ? readFileSync(mail, 'utf8') : '';
if (view.match(full)?.length === 1) writeFileSync(mail, view.replace(full, () => "{{ '•••• ' . substr((string) $membership->bank_iban, -4) }}"));
else console.error('Hinweis: Die E-Mail zum Mitgliedsantrag hat sich geändert, die IBAN darin wurde nicht gekürzt.');
console.log('IBAN-Verschlüsselung eingebunden');
