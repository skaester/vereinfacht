import { listSupervisors, type Supervisor } from '@/actions/supervisors';
import MessageBox from '@/app/components/MessageBox';
import SortParamSelect from '@/app/components/Table/SortParamSelect';
import Text from '@/app/components/Text/Text';
import { getPermissions } from '@/tools/access';
import { may } from '@/utils/may';
import { sortBy } from '@/utils/sort';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import SupervisorDetails, { SupervisorState } from './supervisor-details';

const orders: Record<string, (member: Supervisor) => unknown> = {
    number: ({ number }) => number,
    issuedAt: ({ issuedAt }) => issuedAt,
    validUntil: ({ validUntil }) => validUntil,
    // Those without a proof first
    files: ({ files }) => Math.min(files.length, 1),
};

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ sort?: string }>;
}) {
    const { sort = '' } = await searchParams;
    const t = await getTranslations('supervisor');
    const [result, access] = await Promise.all([
        listSupervisors(),
        getPermissions(),
    ]);

    if ('error' in result) {
        return <MessageBox preset="error" message={result.error} />;
    }

    const members = orders[sort]
        ? sortBy(result.members, orders[sort])
        : result.members;
    const seesMembers = may(access, 'view members');
    const mayChange =
        may(access, 'update supervisors') || may(access, 'update members');

    return (
        <section className="shadow-card col-span-2 max-w-4xl rounded-3xl bg-white p-6">
            <Text preset="headline" tag="h2">
                {t('count', { count: result.members.length })}
            </Text>
            {may(access, 'update members') && (
                <Text className="mt-2">
                    {t('add')}{' '}
                    <Link className="underline" href="/admin/members">
                        {t('to_members')}
                    </Link>
                </Text>
            )}
            {members.length > 1 && (
                <div className="mt-4">
                    <SortParamSelect
                        value={orders[sort] ? sort : ''}
                        options={['', ...Object.keys(orders)].map((key) => [
                            key,
                            t(`sort.${key || 'name'}` as 'sort.name'),
                        ])}
                    />
                </div>
            )}
            <div className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
                {members.map((member) => (
                    <details key={member.id} data-cy="supervisor">
                        <summary className="cursor-pointer py-3">
                            <span className="ml-2 inline-flex flex-wrap items-center gap-x-4 gap-y-1 align-middle">
                                <span className="font-medium">
                                    {member.name}
                                </span>
                                {member.number && (
                                    <span className="text-textSecondary text-sm">
                                        {t('number', {
                                            number: String(member.number),
                                        })}
                                    </span>
                                )}
                                <SupervisorState member={member} />
                            </span>
                        </summary>
                        <div className="pb-4 pl-6">
                            <SupervisorDetails
                                initial={member}
                                mayChange={mayChange}
                            />
                            {seesMembers && (
                                <Link
                                    className="text-sm underline"
                                    href={`/admin/members/${member.id}`}
                                >
                                    {t('to_member')}
                                </Link>
                            )}
                        </div>
                    </details>
                ))}
            </div>
        </section>
    );
}
