'use client';

import {
    ChangeEvent,
    forwardRef,
    HTMLProps,
    ReactNode,
    useRef,
    useState,
} from 'react';
import DateInput from './DateInput';
import PasswordEye from './PasswordEye';
import InputIcon from './InputIcon';
import InputLabel from './InputLabel';
import HelpText from '../HelpText';

export interface TextInputProps extends HTMLProps<HTMLInputElement> {
    id: string;
    label?: string;
    help?: string;
    icon?: ReactNode;
    'data-cy'?: string;
    onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
}

export default forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
    { type = 'text', onChange: onChangeHandler, label, help, icon, ...props },
    forwardedRef,
) {
    const ref = useRef<HTMLInputElement | null>(null);
    const inputRef = forwardedRef ?? ref;
    const isPassword = type === 'password';
    const [isVisible, setIsVisible] = useState(false);

    function onChange(event: ChangeEvent<HTMLInputElement>) {
        if (!onChangeHandler) {
            return;
        }

        onChangeHandler(event);
    }

    const classes = [
        'appearance-none bg-white w-full h-10 px-3 py-2 rounded-lg shadow-input outline-hidden focus:ring-2 focus:ring-borderFocus md:text-sm placeholder:text-slate-600',
        props.className ? props.className : '',
        props.disabled ? 'bg-slate-50! text-textSecondary' : '',
        isPassword ? 'pr-12' : '',
    ];

    return (
        <div className="flex flex-col items-start">
            {label ? (
                <InputLabel
                    forInput={props.id}
                    value={label}
                    required={props.required}
                />
            ) : null}
            <div
                className="relative mt-1 w-full"
                onBlur={(event) => {
                    // Leaving the field hides the password again
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                        setIsVisible(false);
                    }
                }}
            >
                {type === 'date' ? (
                    <DateInput
                        {...props}
                        onChange={onChangeHandler}
                        className={classes.join(' ')}
                    />
                ) : (
                    <input
                        {...props}
                        type={isPassword && isVisible ? 'text' : type}
                        className={classes.join(' ')}
                        ref={inputRef}
                        onChange={onChange}
                        data-cy={props['data-cy'] ?? props.id}
                        aria-required={props.required}
                    />
                )}
                {isPassword ? (
                    <PasswordEye
                        isVisible={isVisible}
                        onToggle={() => setIsVisible(!isVisible)}
                        controls={props.id}
                    />
                ) : (
                    type !== 'date' && <InputIcon type={type} icon={icon} />
                )}
            </div>
            {help != null && <HelpText text={help} className="mt-0.5" />}
        </div>
    );
});
