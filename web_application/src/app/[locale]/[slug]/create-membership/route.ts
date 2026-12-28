import { FormMember } from '@/hooks/application/ApplicationProvider';
import { clubApi, MembershipApplicationError } from '@/services/club-api';
import { Membership } from '@/types/models';
import { fetchClubDataOrFail } from '@/actions/fetchClubDataOrFail';
import { getMandateText } from '@/tools/mandate';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ locale: string; slug: string }> },
) {
    const { locale, slug } = await params;
    const data = await request.json();
    const members: FormMember[] = data.application.members;
    const membership: Membership = data.application.membership;
    const honeypot: string = data.honeypot ?? '';

    try {
        // The text always comes from the server, never from the browser
        const club = data.mandate
            ? await fetchClubDataOrFail(slug, locale)
            : null;
        const mandate = club && (await getMandateText(club.id));

        // Changed since the page was opened, so nobody has agreed to this one
        if (data.mandate && mandate !== data.mandate) {
            return new Response('{}', { status: 409 });
        }

        // The honeypot is forwarded, so the API silently drops spam applications.
        await clubApi.applyForMembership(slug, locale, {
            membership,
            members,
            honeypot,
            ...(mandate && {
                mandateText: `${mandate} Kontoinhaber: ${membership.bankAccountHolder}, IBAN endet auf ${membership.bankIban.slice(-4)}.`,
            }),
        });

        return NextResponse.json('');
    } catch (error) {
        if (
            error instanceof MembershipApplicationError &&
            error.status === 422
        ) {
            return new Response(JSON.stringify(error.errors), {
                status: 422,
                statusText: error.message,
            });
        }
        return NextResponse.error();
    }
}
