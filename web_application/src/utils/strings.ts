export function capitalizeFirstLetter(string: string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
}

const pluralizedEndings = {
    ves: 'fe',
    ies: 'y',
    i: 'us',
    zes: 'ze',
    ses: 's',
    es: 'e',
    s: '',
};

export function singularize(word: string) {
    for (const [plural, singular] of Object.entries(pluralizedEndings)) {
        if (word.endsWith(plural)) {
            return word.slice(0, -plural.length) + singular;
        }
    }

    return word;
}

export function camelCaseToSnakeCase(string: string) {
    return string.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

export function camelCaseToKebabCase(string: string) {
    return string.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

export function kebabToCamelCase(string: string) {
    return string.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

export function kebabToSnakeCase(string: string) {
    return string.replace(/-/g, '_');
}

export function toKebabCase(string: string) {
    return string
        .replace(/\W+/g, ' ')
        .split(/ |\B(?=[A-Z])/)
        .map((word) => word.toLowerCase())
        .join('-');
}

export function toCamelCase(string: string) {
    return string
        .replace(/\s/g, '_')
        .replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
        .replace(/^[a-z]/, (letter) => letter.toLowerCase());
}

export function getI18nNamespace(resourceName: string) {
    return kebabToSnakeCase(camelCaseToSnakeCase(singularize(resourceName)));
}

/** Readable text of an HTML snippet, for places without formatting. */
export function htmlToText(html: string | null | undefined, maxLength = 140) {
    const entities: Record<string, string> = {
        nbsp: ' ',
        lt: '<',
        gt: '>',
        quot: '"',
        amp: '&',
    };
    const text = String(html ?? '')
        .replace(/<br\s*\/?>|<\/(p|li|div|h\d|tr)>/gi, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(+code))
        .replace(/&(nbsp|lt|gt|quot|amp);/g, (_, name) => entities[name])
        .replace(/\s+/g, ' ')
        .trim();

    return text.length > maxLength
        ? `${text.slice(0, maxLength).replace(/\s+\S*$/, '')} …`
        : text;
}
