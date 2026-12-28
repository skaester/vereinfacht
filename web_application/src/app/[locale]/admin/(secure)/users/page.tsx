import { listUsers } from '@/actions/users/list';
import { TUserDeserialized } from '@/types/resources';
import { deserialize, DocumentObject } from 'jsonapi-fractal';
import UserTable from './_components/users-table';

export default async function Page() {
    const response = (await listUsers({ include: ['roles'] })) || [];
    const users = deserialize(
        response as DocumentObject,
    ) as TUserDeserialized[];

    return <UserTable users={users} />;
}
