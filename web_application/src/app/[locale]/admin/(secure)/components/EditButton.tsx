'use client';

import { useAccess } from '@/app/[locale]/admin/(secure)/components/AccessProvider';
import { mayOpen } from '@/utils/may';
import { useTranslations } from 'next-intl';
import Button from '@/app/components/Button/Button';
import { capitalizeFirstLetter } from '@/utils/strings';

interface Props {
    href: string;
    disabled?: boolean;
}

export default function EditButton({ href, disabled }: Props) {
    const t = useTranslations();
    const access = useAccess();

    if (!mayOpen(access, href)) return null;

    return (
        <Button className="self-start" href={href} disabled={disabled}>
            {capitalizeFirstLetter(t('general.edit'))}
        </Button>
    );
}
