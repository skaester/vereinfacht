/** Reads what people type: 1.2.2027, 01022027 or 2027-02-01. Empty if it is no date. */
export function parseGermanDate(text: string): string {
    const value = text.trim();
    const german =
        value.match(/^(\d{1,2})[.,/ ]\s?(\d{1,2})[.,/ ]\s?(\d{4})$/) ??
        value.match(/^(\d{2})(\d{2})(\d{4})$/);
    const [year, month, day] = german
        ? [german[3], german[2], german[1]]
        : (value.match(/^(\d{4})-(\d{2})-(\d{2})/)?.slice(1) ?? []);
    if (!year || Number(year) < 1000) return '';

    const iso = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
    const date = new Date(`${iso}T00:00:00Z`);

    return !isNaN(date.getTime()) && date.toISOString().startsWith(iso)
        ? iso
        : '';
}

export function toGermanDate(iso?: string | null): string {
    return iso ? iso.slice(0, 10).split('-').reverse().join('.') : '';
}
