'use client';

import { useTranslations } from 'next-intl';
import { ClipboardEvent, useState } from 'react';
import { BoldIcon, ListIcon } from 'lucide-react';
import InputLabel from './InputLabel';

interface Props {
    id: string;
    name: string;
    label: string;
    defaultValue?: string;
    required?: boolean;
}

/** Small editor for texts stored as HTML: paragraphs, bold and lists. */
export default function RichTextInput({
    id,
    name,
    label,
    defaultValue = '',
    required,
}: Props) {
    const t = useTranslations();
    // The browser owns the content, so React must not render it again
    const [initial] = useState({ __html: defaultValue });
    const [value, setValue] = useState(defaultValue);

    const format = (command: string) => document.execCommand(command);

    const paste = (event: ClipboardEvent<HTMLDivElement>) => {
        event.preventDefault();
        document.execCommand(
            'insertText',
            false,
            event.clipboardData.getData('text/plain'),
        );
    };

    const actions = [
        { command: 'bold', label: t('general.bold'), Icon: BoldIcon },
        {
            command: 'insertUnorderedList',
            label: t('general.list'),
            Icon: ListIcon,
        },
    ];

    return (
        <div className="flex flex-col items-start">
            <InputLabel forInput={id} value={label} required={required} />
            <div className="shadow-input mt-1 w-full rounded-md bg-slate-300">
                <div className="flex gap-1 border-b border-slate-400 p-1">
                    {actions.map(({ command, label, Icon }) => (
                        <button
                            key={command}
                            type="button"
                            title={label}
                            aria-label={label}
                            className="rounded p-2 hover:bg-slate-400"
                            // Keeps the selection in the text
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => format(command)}
                        >
                            <Icon size={16} />
                        </button>
                    ))}
                </div>
                <div
                    id={id}
                    role="textbox"
                    aria-multiline
                    aria-label={label}
                    contentEditable
                    suppressContentEditableWarning
                    className="min-h-32 p-3 outline-hidden focus:ring-2 focus:ring-slate-600 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-6"
                    dangerouslySetInnerHTML={initial}
                    onFocus={() =>
                        document.execCommand(
                            'defaultParagraphSeparator',
                            false,
                            'p',
                        )
                    }
                    onPaste={paste}
                    onInput={({ currentTarget }) =>
                        setValue(
                            currentTarget.textContent?.trim()
                                ? currentTarget.innerHTML
                                : '',
                        )
                    }
                />
            </div>
            <input type="hidden" name={name} value={value} readOnly />
        </div>
    );
}
