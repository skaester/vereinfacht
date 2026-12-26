// Hängt die Werkzeuge (Serienbriefe, Serien-E-Mails, Lastschrift) in den vereinfacht-Quellcode ein.
// Aufruf: node einbinden.mjs QUELLORDNER
// Alles wird zuerst geprüft; passt etwas nicht mehr, bleibt der Quellcode unverändert (Exit 3).
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), src = process.argv[2], web = join(src, 'web_application/src');
const secure = join(web, 'app/[locale]/admin/(secure)');
const read = f => readFileSync(f, 'utf8');
function swap(text, from, to, what) {
    if (text.split(from).length !== 2) { console.error('Passt nicht mehr zum aktuellen vereinfacht: ' + what); process.exit(3); }
    return text.replace(from, () => to);
}

const navFile = join(secure, 'components/Navigation/Navigation.tsx'), dockerFile = join(src, 'docker/web_application/web_application.Dockerfile');
let nav, docker;
try { nav = read(navFile); docker = read(dockerFile); read(join(web, 'utils/auth.ts')); }
catch (e) { console.error('Datei fehlt: ' + e.path); process.exit(3); }

nav = swap(nav, "        {\n            title: t('admin.settings'),", `        {
            title: t('admin.tools'),
            items: [
                {
                    href: '/admin/tools/letters',
                    title: t('tool.letters'),
                    icon: <StatementsIcon />,
                    activeIcon: <StatementsFilledIcon />,
                },
                {
                    href: '/admin/tools/emails',
                    title: t('tool.emails'),
                    icon: <ContactsIcon />,
                    activeIcon: <ContactsFilledIcon />,
                },
                {
                    href: '/admin/tools/debit',
                    title: t('tool.debit'),
                    icon: <ReceiptesIcon />,
                    activeIcon: <ReceiptesFilledIcon />,
                },
                {
                    href: '/admin/tools/open',
                    title: t('tool.open'),
                    icon: <TaxAccountsIcon />,
                    activeIcon: <TaxAccountsFilledIcon />,
                },
                {
                    href: '/admin/tools/jubilee',
                    title: t('tool.jubilee'),
                    icon: <MembershipsIcon />,
                    activeIcon: <MembershipsFilledIcon />,
                },
                {
                    href: '/admin/tools/donation',
                    title: t('tool.donation'),
                    icon: <MembershipTypeIcon />,
                    activeIcon: <MembershipTypeFilledIcon />,
                },
                {
                    href: '/admin/tools/export',
                    title: t('tool.export'),
                    icon: <MembersIcon />,
                    activeIcon: <MembersFilledIcon />,
                },
                {
                    href: '/admin/backup',
                    title: t('admin.backup'),
                    icon: <DivisionsIcon />,
                    activeIcon: <DivisionsFilledIcon />,
                },
                {
                    href: '/admin/update',
                    title: t('admin.update'),
                    icon: <StatementsIcon />,
                    activeIcon: <StatementsFilledIcon />,
                },
            ],
        },
        {
            title: t('admin.settings'),`, 'Menü');
docker = swap(docker, '\nUSER nextjs\n', '\nRUN mkdir -p /data && chown nextjs:nodejs /data && chmod 700 /data\n\nUSER nextjs\n', 'Dockerfile');

const texts = { de: ['Werkzeuge', 'Serienbriefe', 'Serien-E-Mails', 'Lastschrift', 'Offene Beiträge', 'Geburtstage & Jubiläen', 'Spenden', 'Excel-Export'], en: ['Tools', 'Serial letters', 'Serial emails', 'Direct debit', 'Open fees', 'Birthdays & jubilees', 'Donations', 'Excel export'] };
const messages = [];
for (const name of readdirSync(join(src, 'web_application/messages')).filter(n => n.endsWith('.json'))) {
    const file = join(src, 'web_application/messages', name), all = JSON.parse(read(file)), [group, letters, emails, debit, open, jubilee, donation, excel] = texts[name.slice(0, -5)] ?? texts.en;
    if (!all.admin || all.tool) { console.error('Passt nicht mehr zum aktuellen vereinfacht: Übersetzungen'); process.exit(3); }
    all.admin.tools = group;
    all.admin.backup = name.startsWith('de') ? 'Backup & Wiederherstellung' : 'Backup & restore';
    all.admin.update = 'Update';
    all.tool = { letters, emails, debit, open, jubilee, donation, export: excel }; // die Seitentitel suchen hier nach dem Namen der Seite
    messages.push([file, JSON.stringify(all, null, 4) + '\n']);
}

// Mitgliedsantrag: Verantwortlich für die Daten ist der Verein, der vereinfacht selbst betreibt, nicht der Hersteller.
// Passt das nicht mehr, bleibt nur dieser Text im Original
const formFile = join(web, 'app/[locale]/[slug]/apply/components/SummaryForm.tsx');
const consent = {
    de: 'Ich habe die <privacyLink>Datenschutzerklärung</privacyLink> des Vereins zur Kenntnis genommen. Der Verein verarbeitet meine Angaben, um den Antrag zu bearbeiten und die Mitgliedschaft zu verwalten.',
    en: 'I have read the club’s <privacyLink>privacy policy</privacyLink>. The club processes my data to handle this application and to manage the membership.',
};
function fixConsent() {
    const link = /<Link\s+href="https:\/\/vereinfacht\.digital\/datenschutz"\s+target="_blank"\s+className="[^"]*"\s*>\s*\{chunks\}\s*<\/Link>/g;
    let form;
    try { form = read(formFile); } catch { return false; }
    const boxes = messages.map(m => JSON.parse(m[1]));
    if (form.match(link)?.length !== 1 || !form.includes('href={club.privacyStatementUrl}') || !boxes.every(all => all.application?.summary?.checkbox?.vereinfacht_terms)) return false;
    form = form.replace(link, '<TextLink href={club.privacyStatementUrl} target="_blank">{chunks}</TextLink>');
    if (!/<Link\b/.test(form)) form = form.replace("import Link from 'next/link';\n", '');
    boxes.forEach((all, i) => {
        all.application.summary.checkbox.vereinfacht_terms = consent[messages[i][0].slice(-7, -5)] ?? consent.en;
        messages[i][1] = JSON.stringify(all, null, 4) + '\n';
    });
    return form;
}
const form = fixConsent();
if (!form) console.error('Hinweis: Der Datenschutztext im Mitgliedsantrag passt nicht mehr und wurde nicht angepasst.');

let html = read(join(here, 'vereinfacht-werkzeuge.html'));
html = html.replace('<html lang="de">', '<html lang="de" data-server>').replace(/<!--[^>]*-->\s*<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '');
if (!html.includes('data-server>') || html.includes('http-equiv')) { console.error('Werkzeug-Datei ist unvollständig'); process.exit(3); }

// E-Mail-Versand der Serienbriefe über die API
const routesFile = join(src, 'api/routes/api.php');
let routes;
try { routes = read(routesFile); read(join(src, 'api/app/Http/Controllers/Controller.php')); }
catch (e) { console.error('Datei fehlt: ' + e.path); process.exit(3); }
if (!routes.includes("'auth:sanctum'") || !routes.includes("export/table") || /\?>\s*$/.test(routes)) { console.error('Passt nicht mehr zum aktuellen vereinfacht: API-Routen'); process.exit(3); }
routes = routes.trimEnd() + `

Route::middleware(['auth:sanctum'])
    ->prefix('v1')
    ->group(function () {
        Route::get('tools/mail', [\\App\\Http\\Controllers\\ToolsMailController::class, 'show']);
        Route::get('tools/backup', [\\App\\Http\\Controllers\\ToolsBackupController::class, 'show']);
        Route::post('tools/mail', [\\App\\Http\\Controllers\\ToolsMailController::class, 'send']);
        Route::post('tools/mail-file', [\\App\\Http\\Controllers\\ToolsMailController::class, 'upload']);
        Route::get('tools/transactions', [\\App\\Http\\Controllers\\ToolsController::class, 'transactions']);
        Route::get('tools/divisions', [\\App\\Http\\Controllers\\ToolsController::class, 'divisions']);
        Route::post('tools/paper', [\\App\\Http\\Controllers\\ToolsController::class, 'paper']);
        Route::get('tools/reminder', [\\App\\Http\\Controllers\\ToolsController::class, 'reminder']);
        Route::post('tools/reminder', [\\App\\Http\\Controllers\\ToolsController::class, 'saveReminder']);
    });
`;

// Anhänge sind größer als die 3 MB, die der Webserver der API sonst annimmt
const nginxFile = join(src, 'docker/api/nginx.conf');
let nginx = '';
try { nginx = read(nginxFile); } catch { /* Hinweis folgt */ }
if (/client_max_body_size\s+\d+M;/.test(nginx)) nginx = nginx.replace(/client_max_body_size\s+\d+M;/, 'client_max_body_size 20M;');
else { nginx = ''; console.error('Hinweis: Die Größengrenze für E-Mail-Anhänge konnte nicht angehoben werden.'); }

const put = (from, to) => { mkdirSync(dirname(to), { recursive: true }); cpSync(join(here, from), to); };
put('server.ts', join(web, 'tools/server.ts'));
writeFileSync(join(web, 'tools/html.ts'), 'const html = ' + JSON.stringify(html) + ';\n\nexport default html;\n');
put('route-app.ts', join(web, 'app/api/tools/app/route.ts'));
put('bank.ts', join(web, 'tools/bank.ts'));
put('route-bank.ts', join(web, 'app/api/tools/bank/route.ts'));
put('route-tan.ts', join(web, 'app/api/tools/tan/[secret]/route.ts'));
put('route-data.ts', join(web, 'app/api/tools/data/route.ts'));
put('route-export.ts', join(web, 'app/api/tools/export/[resource]/route.ts'));
put('route-mail.ts', join(web, 'app/api/tools/[name]/route.ts'));
put('route-templates.ts', join(web, 'app/api/tools/templates/route.ts'));
put('backup.ts', join(web, 'tools/backup.ts'));
put('route-backup.ts', join(web, 'app/api/tools/backup/route.ts'));
put('route-backup-app.ts', join(web, 'app/api/tools/backup-app/route.ts'));
put('page-backup.tsx', join(secure, 'backup/page.tsx'));
writeFileSync(join(web, 'tools/backup-html.ts'), 'const html = ' + JSON.stringify(read(join(here, 'sicherung.html'))) + ';\n\nexport default html;\n');
put('route-update-app.ts', join(web, 'app/api/tools/update-app/route.ts'));
put('page-update.tsx', join(secure, 'update/page.tsx'));
const style = read(join(here, 'sicherung.html')).match(/<style>[\s\S]*?<\/style>/)[0];
writeFileSync(join(web, 'tools/update-html.ts'), 'const html = ' + JSON.stringify(read(join(here, 'aktualisierung.html')).replace('<style></style>', () => style)) + ';\n\nexport default html;\n');
put('ToolsController.php', join(src, 'api/app/Http/Controllers/ToolsController.php'));
put('ToolsRemind.php', join(src, 'api/app/Console/Commands/ToolsRemind.php'));
put('ToolsBackupController.php', join(src, 'api/app/Http/Controllers/ToolsBackupController.php'));
put('ToolsMailController.php', join(src, 'api/app/Http/Controllers/ToolsMailController.php'));
writeFileSync(routesFile, routes);
for (const name of ['page.tsx', 'layout.tsx', 'ToolFrame.tsx']) put(name, join(secure, 'tools', name));
for (const tool of ['letters', 'emails', 'debit', 'open', 'jubilee', 'donation', 'export']) put('page-tool.tsx', join(secure, 'tools', tool, 'page.tsx'));
for (const [file, text] of messages) writeFileSync(file, text);
if (form) writeFileSync(formFile, form);
writeFileSync(navFile, nav);
writeFileSync(dockerFile, docker);
if (nginx) writeFileSync(nginxFile, nginx);
console.log('Werkzeuge eingebunden');
