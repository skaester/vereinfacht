import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
    locales: ['de'],
    defaultLocale: 'de',
    localePrefix: 'always',
    localeDetection: true,
});

export type SupportedLocale = (typeof routing.locales)[number];
