import { getCurrentClub } from '@/actions/clubs/getCurrent';
import { getRecordOptions, saveRecord } from '@/actions/members/record';
import { getPermissions } from '@/tools/access';
import { today } from '@/utils/dates';
import { may } from '@/utils/may';
import CreateForm from '../_components/create-form';

export default async function Page() {
    const [club, options, access] = await Promise.all([
        getCurrentClub(),
        getRecordOptions(),
        getPermissions(),
    ]);

    return (
        <CreateForm
            action={saveRecord.bind(null, null)}
            options={options}
            withMembership={may(access, 'create memberships')}
            today={today()}
            club={{
                hasConsentedMediaPublicationDefaultValue:
                    club.hasConsentedMediaPublicationDefaultValue,
                allowVoluntaryContribution: club.allowVoluntaryContribution,
            }}
        />
    );
}
