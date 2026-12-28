'use client';

import { ChangeEvent, HTMLProps, ReactNode, useState } from 'react';
import Text from '../Text/Text';
import IconCheck from '/public/svg/check.svg';
import HelpText from '../HelpText';

interface Props extends Omit<HTMLProps<HTMLInputElement>, 'defaultValue'> {
    id: string;
    help?: string;
    label?: string;
    errors?: string;
    children?: ReactNode;
    defaultValue?: boolean;
    handleChange?: (event: ChangeEvent<HTMLInputElement>) => void;
}

export default function Checkbox({
    id,
    help,
    label,
    children,
    handleChange,
    defaultValue,
    ...props
}: Props) {
    const [checked, setChecked] = useState(defaultValue);

    function onChange(event: ChangeEvent<HTMLInputElement>) {
        if (handleChange) {
            handleChange(event);
        }

        setChecked(Boolean(event.target.checked));
    }

    return (
        <>
            <label
                className="relative flex cursor-pointer items-start"
                htmlFor={id}
            >
                <input
                    id={id}
                    {...props}
                    data-cy={id}
                    value={checked ? 'true' : 'false'}
                    checked={checked}
                    type="checkbox"
                    className="focus-visible:ring-borderFocus checked:border-btnBgPrimary checked:bg-btnBgPrimary h-5 w-5 cursor-pointer appearance-none rounded-md border border-slate-500 bg-white outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed"
                    onChange={onChange}
                />
                {Boolean(checked) && (
                    <IconCheck className="animate-move-up stroke-white-solid pointer-events-none absolute inset-0 h-5 w-5 border-2 border-transparent stroke-2 [stroke-linecap:round] [stroke-linejoin:round]" />
                )}
                {children || label ? (
                    <Text
                        preset="body-sm"
                        className="ml-3 flex-1"
                        data-cy={`${id}-label`}
                    >
                        {props.required && '* '}
                        {children || label || ''}
                    </Text>
                ) : null}
            </label>
            {help != null && <HelpText text={help} className="mt-0.5" />}
        </>
    );
}
