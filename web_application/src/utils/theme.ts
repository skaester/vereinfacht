export const themes = ['light', 'dark', 'system'] as const;
export type Theme = (typeof themes)[number];

const pattern = /(?:^|; )theme=(light|dark|system)/;

/**
 * Sets the class "dark" for the administration. The application form for new
 * members always stays light. A cookie instead of the local storage: the admin
 * console on the other port of the same address sees it, too.
 */
export const themeScript = `(() => {
    const root = document.documentElement;
    const query = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
        const mode = (document.cookie.match(${pattern}) || [])[1] || 'light';
        const isDark = /\\/admin(\\/|$)/.test(location.pathname) && (mode === 'dark' || (mode === 'system' && query.matches));
        root.classList.toggle('dark', isDark);
        for (const frame of document.querySelectorAll('iframe')) {
            const page = frame.contentDocument && frame.contentDocument.documentElement;
            if (page) page.classList.toggle('dark', isDark);
        }
    };
    apply();
    query.addEventListener('change', apply);
    addEventListener('theme-changed', apply);
    addEventListener('focus', apply);
})()`;

export function getTheme(): Theme {
    return (pattern.exec(document.cookie)?.[1] ?? 'light') as Theme;
}

export function setTheme(theme: Theme) {
    document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
    dispatchEvent(new Event('theme-changed'));
}
