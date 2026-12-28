import { getCleanup } from '@/actions/cleanup';
import MessageBox from '@/app/components/MessageBox';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import CleanupLists from './cleanup-lists';

export default async function Page() {
    const [cleanup, access] = await Promise.all([
        getCleanup(),
        getPermissions(),
    ]);

    return 'error' in cleanup ? (
        <MessageBox preset="error" message={cleanup.error} />
    ) : (
        <CleanupLists
            initial={cleanup}
            links={{
                claim: may(access, 'view tools') ? '/admin/tools/open' : '',
                weapon: may(access, 'view weapons') ? '/admin/weapons' : '',
            }}
        />
    );
}
