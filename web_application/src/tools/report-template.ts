import 'server-only';

import { readLogo } from './logo';
import { getAccess, readData, writeData } from './server';
import {
    DEFAULT_BODY,
    DEFAULT_SIGN,
    DEFAULT_SUBJECT,
    LOGO,
    type ReportTemplate,
} from './weapon-report';

const MAX_LOGO = 1_300_000;

type Data = {
    version?: number;
    letter?: Record<string, unknown>;
    weapon?: { subject?: unknown; body?: unknown };
};

/** An uploaded club logo as a data URL. Those of other servers are not fetched. */
export async function logoData(url: string | null | undefined) {
    const name = url?.match(/\/api\/club-logo\/([^/?#]+)$/)?.[1];
    const file = name && (await readLogo(name));
    if (!file) return '';
    const data = `data:image/png;base64,${file.toString('base64')}`;

    return data.length <= MAX_LOGO ? data : '';
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export async function readReportTemplate(
    logoUrl: string | null,
): Promise<ReportTemplate> {
    const access = await getAccess();
    const data = ((access && (await readData(access.clubId)).data) ??
        {}) as Data;
    const { letter = {}, weapon } = data;
    const own = text(letter.logo);

    return {
        subject: text(weapon?.subject) || DEFAULT_SUBJECT,
        body: text(weapon?.body) || DEFAULT_BODY,
        isStored: Boolean(weapon),
        sender: text(letter.sender),
        info: text(letter.info),
        sign: text(letter.sign) || DEFAULT_SIGN,
        logo: LOGO.test(own) ? own : await logoData(logoUrl),
        showsLogo: Boolean(letter.mailLogo),
    };
}

/** The shared part is only given by those who may use the tools. */
export async function storeReportTemplate(
    weapon: { subject: string; body: string },
    letter?: Record<string, string>,
) {
    const access = await getAccess();
    if (!access) return false;

    // Again if somebody else saved in between
    for (let attempt = 0; attempt < 5; attempt++) {
        const { rev, data: stored } = await readData(access.clubId);
        const data = structuredClone(
            stored ?? {
                version: 1,
                club: { name: '', iban: '', id: '' },
                mandates: {},
                runs: [],
            },
        ) as Data;
        data.weapon = weapon;
        if (letter) data.letter = { ...data.letter, ...letter };
        if ((await writeData(access.clubId, rev, data)) !== null) return true;
    }

    return false;
}
