import 'server-only';

import { readData } from './server';

type ClubData = { name?: string; id?: string; onlineMandate?: boolean };

/** Checksum of a SEPA creditor identifier. Its business code does not count. */
function isCreditorId(value: string) {
    if (
        !/^[A-Z]{2}\d{2}[A-Z0-9]{4,31}$/.test(value) ||
        (value.startsWith('DE') && value.length !== 18)
    ) {
        return false;
    }
    const digits = (value.slice(7) + value.slice(0, 4)).replace(
        /[A-Z]/g,
        (letter) => String(letter.charCodeAt(0) - 55),
    );

    return BigInt(digits) % BigInt(97) === BigInt(1);
}

/**
 * The mandate that applicants agree to. Null without a valid creditor
 * identifier, or if the club has switched it off in the direct debit.
 */
export async function getMandateText(clubId: string | number | undefined) {
    if (!/^\d+$/.test(String(clubId))) return null;

    const stored = await readData(String(clubId)).catch((error) => {
        console.error('mandate', error);
        return null;
    });
    const club = (stored?.data as { club?: ClubData } | null)?.club;
    const name = club?.name?.trim();
    const id = (club?.id ?? '').replace(/\s/g, '').toUpperCase();

    if (!name || !isCreditorId(id) || club?.onlineMandate === false) {
        return null;
    }

    return `Ich ermächtige ${name} (Gläubiger-Identifikationsnummer ${id}), wiederkehrende Zahlungen aus meiner Mitgliedschaft von meinem Konto mittels Lastschrift einzuziehen. Zugleich weise ich mein Kreditinstitut an, die von ${name} auf mein Konto gezogenen Lastschriften einzulösen. Hinweis: Ich kann innerhalb von acht Wochen, beginnend mit dem Belastungsdatum, die Erstattung des belasteten Betrages verlangen. Es gelten dabei die mit meinem Kreditinstitut vereinbarten Bedingungen. Das angegebene Konto gehört mir, oder ich bin dafür bevollmächtigt.`;
}
