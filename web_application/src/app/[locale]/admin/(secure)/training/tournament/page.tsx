import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import { redirect } from 'next/navigation';
import TournamentForm from './tournament-form';

export default async function Page() {
    if (!may(await getPermissions(), 'update trainings')) {
        redirect('/admin/training');
    }

    return <TournamentForm />;
}
