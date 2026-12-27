import { getAgeClasses } from '@/actions/members/record';
import MessageBox from '@/app/components/MessageBox';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import AgeClassSettings from './settings';

export default async function Page() {
    const [settings, access] = await Promise.all([
        getAgeClasses(),
        getPermissions(),
    ]);

    return 'error' in settings ? (
        <MessageBox preset="error" message={settings.error} />
    ) : (
        <AgeClassSettings
            initial={settings}
            mayChange={may(access, 'update members')}
        />
    );
}
