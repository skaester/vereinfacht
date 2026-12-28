'use client';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

const tools = [
    'debit',
    'letters',
    'emails',
    'open',
    'jubilee',
    'donation',
    'export',
];

/**
 * All tools share one frame that stays loaded while switching between them,
 * so selected recipients and texts are kept.
 */
export default function ToolFrame({ title }: { title: string }) {
    const pathname = usePathname();
    const router = useRouter();
    const frame = useRef<HTMLIFrameElement>(null);
    const tool = pathname.split('/').pop() ?? '';
    const [first] = useState(tool);

    const tell = useCallback(() => {
        frame.current?.contentWindow?.postMessage(
            { tool },
            window.location.origin,
        );
    }, [tool]);

    useEffect(tell, [tell]);

    useEffect(() => {
        const onMessage = (event: MessageEvent) => {
            const target = event.data?.tool;

            if (
                event.origin === window.location.origin &&
                event.source === frame.current?.contentWindow &&
                tools.includes(target)
            ) {
                router.push(`/admin/tools/${target}`);
            }
        };
        window.addEventListener('message', onMessage);

        return () => window.removeEventListener('message', onMessage);
    }, [router]);

    return (
        <iframe
            ref={frame}
            src={`/api/tools/app#${first}`}
            onLoad={tell}
            title={title}
            className="col-span-2 min-h-[600px] w-full border-0"
            style={{ height: 'calc(100dvh - 170px)' }}
        />
    );
}
