import { createMembershipTypeFormAction } from '@/actions/membershipTypes/create';
import { getRecordOptions } from '@/actions/members/record';
import CreateForm from '../_components/create-form';

export default async function Page() {
    const { types } = await getRecordOptions();

    return <CreateForm action={createMembershipTypeFormAction} types={types} />;
}
