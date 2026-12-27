'use client';

import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/app/components/ui/popover';
import { parseGermanDate, toGermanDate } from '@/utils/german-date';
import { format, parseISO } from 'date-fns';
import { de } from 'date-fns/locale/de';
import { CalendarDays } from 'lucide-react';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/dist/style.css';
import type { TextInputProps } from './TextInput';

/**
 * German date whatever the language of the browser is. To the outside it works
 * like <input type="date">: value and onChange use the form 2027-02-01.
 */
export default function DateInput({
    name,
    value,
    defaultValue,
    onChange,
    className,
    ...props
}: Omit<TextInputProps, 'type' | 'label' | 'help' | 'icon' | 'ref'>) {
    const input = useRef<HTMLInputElement>(null);
    const [text, setText] = useState(
        toGermanDate(String(value ?? defaultValue ?? '')),
    );
    const [isOpen, setIsOpen] = useState(false);
    const iso = parseGermanDate(text);
    const outer = value === undefined ? undefined : String(value ?? '');
    const [known, setKnown] = useState(outer);

    // The form has set another date
    if (outer !== known) {
        setKnown(outer);
        if (outer !== undefined && outer.slice(0, 10) !== iso) {
            setText(toGermanDate(outer));
        }
    }

    useEffect(() => {
        input.current?.setCustomValidity(
            text.trim() && !iso
                ? 'Bitte ein gültiges Datum eingeben, zum Beispiel 01.02.2027.'
                : '',
        );
    }, [text, iso]);

    function change(next: string) {
        setText(next);
        const date = parseGermanDate(next);
        if (date !== iso) {
            const target = { id: props.id, name, value: date, type: 'date' };
            onChange?.({
                target,
                currentTarget: target,
            } as unknown as ChangeEvent<HTMLInputElement>);
        }
    }

    function type(next: string) {
        const isLonger = next.length > text.length;
        // Dots appear by themselves, number pads of phones often have none
        change(
            isLonger && /^(\d{2}|\d{1,2}\.\d{2})$/.test(next)
                ? `${next}.`
                : next.replace('..', '.'),
        );
    }

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <input
                {...props}
                ref={input}
                type="text"
                inputMode="numeric"
                placeholder="TT.MM.JJJJ"
                maxLength={10}
                className={`${className ?? ''} pr-12`}
                value={text}
                onChange={(event) => type(event.target.value)}
                onBlur={() => iso && setText(toGermanDate(iso))}
                data-cy={props['data-cy'] ?? props.id}
                aria-required={props.required}
            />
            {name && <input type="hidden" name={name} value={iso} />}
            <PopoverTrigger
                type="button"
                disabled={props.disabled}
                aria-label="Kalender öffnen"
                data-cy={`${props.id}-calendar`}
                className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-md text-slate-600 outline-hidden hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-slate-600"
            >
                <CalendarDays className="h-5 w-5" />
            </PopoverTrigger>
            <PopoverContent className="w-auto p-3" align="end">
                <DayPicker
                    mode="single"
                    locale={de}
                    weekStartsOn={1}
                    captionLayout="dropdown"
                    reverseYears
                    startMonth={new Date(1910, 0)}
                    endMonth={new Date(new Date().getFullYear() + 10, 11)}
                    defaultMonth={iso ? parseISO(iso) : undefined}
                    selected={iso ? parseISO(iso) : undefined}
                    autoFocus
                    onSelect={(date) => {
                        if (date) change(format(date, 'dd.MM.yyyy'));
                        setIsOpen(false);
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}
