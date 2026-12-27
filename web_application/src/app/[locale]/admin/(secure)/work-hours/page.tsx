import { getWorkYear } from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import WorkHours from './work-hours';

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const asked = (await searchParams).year ?? '';
    const [result, access] = await Promise.all([
        getWorkYear(/^20\d\d$/.test(asked) ? asked : undefined),
        getPermissions(),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    return (
        <WorkHours
            key={result.year}
            data={result}
            mayChange={may(access, 'update workHours')}
        />
    );
}
