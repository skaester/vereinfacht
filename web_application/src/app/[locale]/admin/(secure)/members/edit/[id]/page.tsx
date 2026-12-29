import { listWeaponLicenses } from '@/actions/club-areas';
import { getCurrentClub } from '@/actions/clubs/getCurrent';
import { getMember } from '@/actions/members/get';
import { getRecordOptions, saveRecord } from '@/actions/members/record';
import { getSupervisor } from '@/actions/supervisors';
import { getPermissions } from '@/tools/access';
import { readMandates } from '@/tools/mandates';
import { EditPageParams } from '@/types/params';
import { today } from '@/utils/dates';
import { may } from '@/utils/may';
import { notFound } from 'next/navigation';
import CreateForm from '../../_components/create-form';

interface Props {
    params: EditPageParams;
}

export default async function Page({ params }: Props) {
    const { id } = await params;
    const [member, club, options, access, supervisor] = await Promise.all([
        getMember({
            id,
            include: [
                'media',
                'membership',
                'membership.owner',
                'membership.membershipType',
                'membership.paymentPeriod',
                'divisions',
            ],
        }),
        getCurrentClub(),
        getRecordOptions(),
        getPermissions(),
        getSupervisor(id),
    ]);

    if (!member) {
        notFound();
    }

    const weapons = may(access, 'update weapons')
        ? await listWeaponLicenses()
        : null;
    const isYellow =
        weapons && !('error' in weapons) ? weapons.cards[id] : undefined;
    // Left out when it is unknown, so saving cannot remove a card
    const weaponCard =
        !weapons || 'error' in weapons
            ? undefined
            : isYellow === undefined
              ? 'no'
              : isYellow
                ? 'yellow'
                : 'yes';

    const membership = (member as Record<string, any>).membership;
    const mandate =
        membership && may(access, 'update memberships')
            ? ((await readMandates().catch(() => null))?.mandates?.[
                  membership.id
              ] ?? {
                  ref: membership.mandateReference,
                  signed:
                      membership.mandateAcceptedAt &&
                      new Date(membership.mandateAcceptedAt).toLocaleDateString(
                          'sv-SE',
                          { timeZone: 'Europe/Berlin' },
                      ),
              })
            : undefined;

    return (
        <CreateForm
            action={saveRecord.bind(null, id)}
            data={member}
            options={options}
            withMembership={
                may(access, 'view memberships') &&
                may(access, 'update memberships')
            }
            weaponCard={weaponCard}
            authorityEmail={
                weapons && !('error' in weapons)
                    ? weapons.emails[id]
                    : undefined
            }
            mandate={mandate}
            supervisor={'error' in supervisor ? undefined : supervisor}
            today={today()}
            club={{
                hasConsentedMediaPublicationDefaultValue:
                    club.hasConsentedMediaPublicationDefaultValue,
                allowVoluntaryContribution: club.allowVoluntaryContribution,
            }}
        />
    );
}
