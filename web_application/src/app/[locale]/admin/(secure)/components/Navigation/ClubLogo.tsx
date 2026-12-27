import Link from 'next/link';

interface Props {
    logoUrl?: string;
    title?: string;
}

export default function ClubLogo({ logoUrl, title }: Props) {
    return (
        <Link
            href="/admin/dashboard"
            className="flex min-w-0 items-center gap-3"
        >
            {logoUrl ? (
                <img
                    src={logoUrl}
                    alt={title ? '' : 'Logo'}
                    className="shrink-0 object-contain"
                    height={40}
                    width={36}
                />
            ) : (
                <div
                    className={`shrink-0 bg-blue-100 object-contain`}
                    style={{ width: '2rem' }}
                />
            )}
            {title && (
                <span
                    className="font-display text-textPrimary truncate text-base font-bold md:text-lg"
                    title={title}
                    data-cy="club-title"
                >
                    {title}
                </span>
            )}
        </Link>
    );
}
