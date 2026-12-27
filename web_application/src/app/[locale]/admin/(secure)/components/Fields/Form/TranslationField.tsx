'use client';

import RichTextInput from '@/app/components/Input/RichTextInput';
import TextInput from '@/app/components/Input/TextInput';
import { FieldProps } from '@/utils/form';
import { routing, type SupportedLocale } from '@/i18n/routing';

export interface TranslationValue {
    locale: SupportedLocale;
    value: string;
}

interface Props extends Omit<FieldProps, 'defaultValue'> {
    defaultValue: TranslationValue[];
    richText?: boolean;
}

export default function TranslationField({
    id,
    name,
    label,
    defaultValue,
    richText = false,
    ...props
}: Props) {
    return routing.locales.map((locale) => {
        const value =
            defaultValue?.find((item) => item.locale === locale)?.value ?? '';
        const field = {
            id: `${id}-${locale}`,
            name: `${name ?? id}[${locale}]`,
            label: routing.locales.length > 1 ? `${label} (${locale})` : label,
        };

        return richText ? (
            <RichTextInput
                key={locale}
                {...field}
                required={props.required}
                defaultValue={value}
            />
        ) : (
            <TextInput
                key={locale}
                {...props}
                {...field}
                type="text"
                defaultValue={value}
            />
        );
    });
}
