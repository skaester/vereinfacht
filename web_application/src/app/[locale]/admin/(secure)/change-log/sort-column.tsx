'use client';

import SortButton, {
    nextSort,
    type SortState,
} from '@/app/components/Table/SortButton';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export default function SortColumn({
    name,
    label,
    state,
}: {
    name: string;
    label: string;
    state: SortState;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();

    const onSort = () => {
        const next = new URLSearchParams(params);
        const direction = nextSort(state);
        next.delete('page');
        next.delete('sort');
        if (direction) {
            next.set('sort', direction === 'ascending' ? name : `-${name}`);
        }
        router.replace(`${pathname}?${next}`, { scroll: false });
    };

    return <SortButton id={name} label={label} state={state} onSort={onSort} />;
}
