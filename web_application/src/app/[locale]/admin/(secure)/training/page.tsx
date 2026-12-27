import { getTrainingDay } from '@/actions/club-areas';
import MessageBox from '@/app/components/MessageBox';
import { getPermissions } from '@/tools/access';
import { today } from '@/utils/dates';
import { may } from '@/utils/may';
import TrainingDayForm from './training-day';

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const asked = (await searchParams).date ?? '';
    const date = /^\d{4}-\d\d-\d\d$/.test(asked) ? asked : today();
    const [result, access] = await Promise.all([
        getTrainingDay(date),
        getPermissions(),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    return (
        <TrainingDayForm
            data={result}
            date={date}
            mayChange={may(access, 'update trainings')}
        />
    );
}
