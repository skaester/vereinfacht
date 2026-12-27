import { useTranslations } from 'next-intl';
import type { membershipStatusOptions } from '@/actions/memberships/list.schema';
import { Badge } from '@/app/components/ui/badge';
import TextCell from './TextCell';

type Status = (typeof membershipStatusOptions)[number];

const variants = {
    applied: 'warning',
    active: 'success',
    inactive: 'muted',
    cancelled: 'danger',
    deceased: 'muted',
} as const;

export default function MembershipStatusBadge({
    status,
}: {
    status?: string | null;
}) {
    const t = useTranslations();

    if (!status || !(status in variants)) return <TextCell>–</TextCell>;

    return (
        <Badge variant={variants[status as Status]}>
            {t(`membership.status.${status as Status}`)}
        </Badge>
    );
}
