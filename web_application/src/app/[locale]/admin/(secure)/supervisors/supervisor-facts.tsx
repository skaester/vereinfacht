import type { Supervisor } from '@/actions/supervisors';
import Text from '@/app/components/Text/Text';
import { formatDate } from '@/utils/dates';
import { FileTextIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import BooleanField from '../components/Fields/Detail/BooleanField';
import { stateOf } from './state';
import { SupervisorState } from './supervisor-details';

/** Only shows it, changes are made in the form of the member. */
export default function SupervisorFacts({
    member,
    row,
}: {
    member: Supervisor;
    row: (label: string, content: ReactNode) => ReactNode;
}) {
    const t = useTranslations('supervisor');
    const date = (iso: string | null) => (iso ? formatDate(iso, 'de') : '–');

    return (
        <>
            {row(
                t('is'),
                <div
                    className="flex flex-wrap items-center gap-x-3 gap-y-2"
                    data-cy="supervisor-facts"
                >
                    <BooleanField value={Number(member.isSupervisor)} />
                    {member.isSupervisor &&
                        member.files.map((file) => (
                            <a
                                key={file.id}
                                className="inline-flex items-center gap-1.5 break-all underline"
                                href={`/api/supervisors/${member.id}/proofs/${file.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <FileTextIcon className="text-textSecondary h-4 w-4 shrink-0" />
                                {file.name}
                            </a>
                        ))}
                    {member.isSupervisor && stateOf(member) !== 'fine' && (
                        <SupervisorState member={member} />
                    )}
                </div>,
            )}
            {member.isSupervisor && (
                <>
                    {row(t('issuedAt'), <Text>{date(member.issuedAt)}</Text>)}
                    {row(
                        t('valid_until'),
                        <Text>
                            {member.validUntil
                                ? date(member.validUntil)
                                : t('unlimited')}
                        </Text>,
                    )}
                </>
            )}
        </>
    );
}
