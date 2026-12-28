const letters = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });

const isEmpty = (value: unknown) =>
    value === null ||
    value === undefined ||
    value === '' ||
    Number.isNaN(value);

function compare(a: unknown, b: unknown) {
    return typeof a === 'number' && typeof b === 'number'
        ? a - b
        : letters.compare(String(a), String(b));
}

/** A text or number to compare, for a related record what it is called. */
function plain(value: unknown): unknown {
    if (Array.isArray(value)) {
        const names = value.map(plain).filter((name) => !isEmpty(name));

        // Files have no title, their number counts
        return names.length ? names.sort(compare)[0] : value.length || null;
    }
    if (typeof value === 'boolean') {
        return Number(value);
    }
    if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;

        return record.title || record.companyName || record.fullName || null;
    }

    return value;
}

/** Sorts a copy of the list. Entries without a value always come last. */
export function sortBy<T>(
    list: readonly T[],
    valueOf: (item: T) => unknown,
    isDescending = false,
): T[] {
    return list
        .map((item) => ({ item, value: plain(valueOf(item)) }))
        .sort((a, b) =>
            isEmpty(a.value) || isEmpty(b.value)
                ? Number(isEmpty(a.value)) - Number(isEmpty(b.value))
                : compare(a.value, b.value) * (isDescending ? -1 : 1),
        )
        .map(({ item }) => item);
}
