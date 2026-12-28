import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/utils/shadcn';

const badgeVariants = cva(
    'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-slate-950 focus:ring-offset-2 ',
    {
        variants: {
            variant: {
                default: 'bg-slate-900 text-slate-50 hover:bg-slate-900/80 ',
                primary:
                    ' bg-btnBgPrimary text-white-solid hover:bg-btnBgPrimaryHover ',
                secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-100/80 ',
                destructive: 'bg-btnBgPrimaryDanger text-white-solid ',
                success:
                    'bg-bgSuccessSoft text-textSuccessSoft ring-1 ring-textSuccessSoft/15 ring-inset',
                warning:
                    'bg-bgWarningSoft text-textWarningSoft ring-1 ring-textWarningSoft/15 ring-inset',
                danger: 'bg-bgErrorSoft text-textErrorSoft ring-1 ring-textErrorSoft/15 ring-inset',
                muted: 'bg-slate-100 text-textSecondary ring-1 ring-textSecondary/15 ring-inset',
            },
            size: {
                sm: 'text-xs leading-4',
                md: 'text-xs leading-5',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'md',
        },
    },
);

export interface BadgeProps
    extends
        React.HTMLAttributes<HTMLDivElement>,
        VariantProps<typeof badgeVariants> {
    icon?: React.ReactNode;
}

function Badge({
    className,
    variant,
    size,
    icon,
    children,
    ...props
}: BadgeProps) {
    return (
        <div
            className={cn(badgeVariants({ variant, size }), className)}
            {...props}
        >
            {icon && <span className="shrink-0">{icon}</span>}
            {children}
        </div>
    );
}

export { Badge, badgeVariants };
