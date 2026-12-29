import { getCurrentClub } from '@/actions/clubs/getCurrent';
import { logoData } from '@/tools/report-template';
import { getAccess, json, mayUse } from '@/tools/server';
import { isFilled } from '@/tools/weapon-report';

export const dynamic = 'force-dynamic';

/** Name, address and logo of the club, to suggest them for letters. */
export async function GET() {
    const access = await getAccess();
    if (!access) return json({}, 401);
    const status = await mayUse(access);
    if (status !== 200) return json({}, status);

    const club = (await getCurrentClub()) as Record<string, any> | null;

    return json({
        sender: [
            club?.extendedTitle || club?.title,
            club?.address,
            [club?.zipCode, club?.city].filter(Boolean).join(' '),
        ]
            .filter(isFilled)
            .join(', '),
        logo: await logoData(club?.logoUrl),
    });
}
