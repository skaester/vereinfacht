import { getMembershipType } from '@/actions/membershipTypes/get';
import { updateMembershipTypeFormAction } from '@/actions/membershipTypes/update';
import { getRecordOptions } from '@/actions/members/record';
import { EditPageParams } from '@/types/params';
import { notFound } from 'next/navigation';
import CreateForm from '../../_components/create-form';

interface Props {
    params: EditPageParams;
}

export default async function Page({ params }: Props) {
    const { id } = await params;
    const [membershipType, { types }] = await Promise.all([
        getMembershipType({ id }),
        getRecordOptions(),
    ]);
    const extendedAction = updateMembershipTypeFormAction.bind(null, id);

    if (!membershipType) {
        notFound();
    }

    return (
        <CreateForm
            action={extendedAction}
            data={membershipType}
            types={types}
        />
    );
}
