/** Sends the report about a departure, the date is stored by the server. */
export async function sendReport(
    id: string,
    report: { email: string; subject: string; text: string; files?: File[] },
    failed: string,
): Promise<{ error?: string }> {
    const body = new FormData();
    body.append('email', report.email);
    body.append('subject', report.subject);
    body.append('text', report.text);
    report.files?.forEach((file) => body.append('files', file, file.name));
    const response = await fetch(`/api/weapons/${id}/mail`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'vereinfacht' },
        body,
    }).catch(() => null);
    if (response?.ok) return {};
    const data = await response?.json().catch(() => null);

    return { error: data?.error || failed };
}
