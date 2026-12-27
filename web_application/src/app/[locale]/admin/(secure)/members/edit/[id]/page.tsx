import { getCurrentClub } from '@/actions/clubs/getCurrent';
import { getMember } from '@/actions/members/get';
import { getRecordOptions, saveRecord } from '@/actions/members/record';
import { getPermissions } from '@/tools/access';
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
    const [member, club, options, access] = await Promise.all([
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
    ]);

    if (!member) {
        notFound();
    }

    return (
        <CreateForm
            action={saveRecord.bind(null, id)}
            data={member}
            options={options}
            withMembership={
                may(access, 'view memberships') &&
                may(access, 'update memberships')
            }
            today={today()}
            club={{
                hasConsentedMediaPublicationDefaultValue:
                    club.hasConsentedMediaPublicationDefaultValue,
                allowVoluntaryContribution: club.allowVoluntaryContribution,
            }}
        />
    );
}
