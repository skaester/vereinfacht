'use server';

import { getPermissions } from '@/tools/access';
import { storeReportTemplate } from '@/tools/report-template';
import { LOGO, type SharedLetter } from '@/tools/weapon-report';
import { may } from '@/utils/may';
import { revalidatePath } from 'next/cache';

const clip = (value: unknown, length: number) =>
    String(value ?? '')
        .replace(/\r\n?/g, '\n')
        .slice(0, length);

/** Without a logo in "shared" the stored one stays. */
export async function saveReportTemplate(
    template: { subject: string; body: string },
    shared?: Omit<SharedLetter, 'logo'> & { logo?: string },
): Promise<{ error: string } | { ok: true }> {
    const access = await getPermissions();
    if (!access || !may(access, 'update weapons')) {
        return { error: 'Dir fehlt die Berechtigung dafür.' };
    }
    const subject = clip(template.subject, 200).replace(/\s+/g, ' ').trim();
    const body = clip(template.body, 6000).trim();
    if (!subject || !body) {
        return { error: 'Betreff und Text dürfen nicht leer sein.' };
    }
    const mayShare = shared && may(access, 'view tools');
    if (mayShare && shared.logo && !LOGO.test(shared.logo)) {
        return { error: 'Das Bild konnte nicht gelesen werden.' };
    }

    const isStored = await storeReportTemplate(
        { subject, body },
        mayShare
            ? {
                  sender: clip(shared.sender, 90).trim(),
                  info: clip(shared.info, 1000),
                  sign: clip(shared.sign, 1000),
                  mailLogo: shared.showsLogo ? '1' : '',
                  ...(shared.logo ? { logo: shared.logo } : {}),
              }
            : undefined,
    ).catch(() => false);
    if (!isStored) {
        return {
            error: 'Das wurde nicht gespeichert. Bitte noch einmal versuchen.',
        };
    }
    revalidatePath('/', 'layout');

    return { ok: true };
}
