import Text from '@/app/components/Text/Text';
import type { ReactNode } from 'react';

export interface MessageBoxProps {
    message: ReactNode;
    preset?: keyof typeof presets;
    className?: string;
    allowHtml?: boolean;
}

const presets = {
    default: 'border-slate-200 bg-slate-50 text-slate-700',
    hint: 'border-blue-200 bg-blue-50 text-blue-700',
    error: 'border-red-200 bg-red-50 text-red-700',
};

export default function MessageBox({
    message,
    className,
    preset = 'default',
    allowHtml = false,
}: MessageBoxProps) {
    const presetClassNames = presets[preset];

    return (
        <div
            className={[
                'inline-flex rounded-xl border px-4 py-3 [&_p]:text-sm',
                presetClassNames,
                className,
            ].join(' ')}
            data-cy={`message-box-` + preset}
        >
            {allowHtml && typeof message === 'string' ? (
                <Text>
                    <span
                        dangerouslySetInnerHTML={{
                            __html: message,
                        }}
                    />
                </Text>
            ) : (
                <Text>{message}</Text>
            )}
        </div>
    );
}
