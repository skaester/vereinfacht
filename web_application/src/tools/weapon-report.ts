import type { WeaponLicense } from '@/actions/club-areas';

/** The report to the weapon authority, put together from the template of the club. */

export type ReportingClub = {
    name: string;
    address: string | null;
    city: string;
    email: string | null;
    place: string | null;
    logoUrl: string | null;
};
/** Used by the serial emails and letters as well. */
export type SharedLetter = {
    sender: string;
    info: string;
    sign: string;
    /** A data URL. */
    logo: string;
    showsLogo: boolean;
};
export type ReportTemplate = SharedLetter & {
    subject: string;
    body: string;
    isStored: boolean;
};

export const LOGO = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
export const DEFAULT_SIGN = 'Mit freundlichen Grüßen';
export const DEFAULT_SUBJECT = 'Ausscheiden eines Mitglieds mit {erlaubnis}';
export const DEFAULT_BODY = `Sehr geehrte Damen und Herren,

das folgende Mitglied unseres Vereins {anlass}:

{name}
geboren am {geburtstag}
{anschrift}

Erlaubnis nach unserer Kenntnis: {erlaubnis}.
{hinweis}`;

export const PLACEHOLDERS = [
    'name',
    'geburtstag',
    'anschrift',
    'austritt',
    'anlass',
    'erlaubnis',
    'hinweis',
    'verein',
] as const;

const german = (iso: string | null) =>
    iso ? iso.split('-').reverse().join('.') : '';

function valuesOf(item: WeaponLicense, club: ReportingClub) {
    const day = german(item.leftOn);

    return {
        name: item.name,
        geburtstag: german(item.birthday),
        anschrift: [item.address, item.city].filter(Boolean).join('\n'),
        austritt: day,
        anlass: item.deceased
            ? `ist am ${day} verstorben`
            : item.hasLeft
              ? `ist am ${day} ausgeschieden`
              : `scheidet am ${day} aus`,
        erlaubnis: [
            item.hasCard && 'Waffenbesitzkarte',
            item.hunter && 'Jagdschein',
        ]
            .filter(Boolean)
            .join(' und '),
        // The duty to report only exists for sport shooters with a weapon card
        hinweis: item.hasCard
            ? 'Wir teilen Ihnen das Ausscheiden nach § 15 Absatz 5 des Waffengesetzes mit.'
            : 'Wir informieren Sie hiermit über das Ausscheiden.',
        verein: club.name,
    } satisfies Record<(typeof PLACEHOLDERS)[number], string>;
}

const FIELD = /\{\s*([a-zäöüß]+)\s*\}/gi;

export const unknownFields = (text: string) =>
    Array.from(text.matchAll(FIELD))
        .map(([field, name]) => ({ field, name: name.toLowerCase() }))
        .filter(
            ({ name }) => !(PLACEHOLDERS as readonly string[]).includes(name),
        )
        .map(({ field }) => field);

function fill(text: string, values: Record<string, string>) {
    return text
        .split('\n')
        .filter((line) => {
            // "geboren am" makes no sense without the birthday
            const names = Array.from(line.matchAll(FIELD)).map(([, name]) =>
                name.toLowerCase(),
            );

            return !names.length || names.some((name) => values[name] !== '');
        })
        .map((line) =>
            line.replace(
                FIELD,
                (field, name) => values[name.toLowerCase()] ?? field,
            ),
        )
        .join('\n');
}

/** The setup script fills in "Bitte ergänzen" where it does not know better. */
export const isFilled = (value?: string | null) =>
    !!value && !/bitte ergänzen/i.test(value);

export const clubLine = (club: ReportingClub) =>
    [club.name, club.address, club.city].filter(isFilled).join(', ');

export function composeReport(
    item: WeaponLicense,
    template: ReportTemplate,
    club: ReportingClub,
) {
    const values = valuesOf(item, club);
    const body = fill(template.body, values).trim();
    const sign = template.sign.trim() || DEFAULT_SIGN;
    const sender = template.sender.trim() || clubLine(club);

    return {
        subject: fill(template.subject, values).replace(/\s+/g, ' ').trim(),
        body,
        sign,
        sender,
        info: template.info.trim(),
        /** As an email, that needs no room for a signature. */
        text: [
            body,
            [sign.replace(/\n{2,}/g, '\n'), template.info.trim(), sender]
                .filter(Boolean)
                .join('\n'),
        ].join('\n\n'),
    };
}

export const SAMPLE: WeaponLicense = {
    id: '',
    memberId: null,
    name: 'Erika Muster',
    number: 12,
    birthday: '1980-05-01',
    address: 'Musterweg 1',
    city: '12345 Musterstadt',
    hunter: false,
    isYellow: true,
    hasCard: true,
    isDismissed: false,
    isHidden: false,
    authority: null,
    authorityEmail: null,
    leftOn: '2026-12-31',
    deceased: false,
    hasLeft: true,
    informedOn: null,
};
