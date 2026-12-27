import type { Permissions } from '@/tools/access';

const resources: Record<string, string> = {
    'membership-types': 'membershipTypes',
    'tax-accounts': 'taxAccounts',
    contacts: 'financeContacts',
};
const actions: Record<string, string> = {
    create: 'create',
    edit: 'update',
    delete: 'delete',
};

export function may(access: Permissions | null, permission: string) {
    return (
        !access || access.superAdmin || access.permissions.includes(permission)
    );
}

/** Whether a page of the admin area, e.g. "/admin/members/create", can be used. */
export function mayOpen(access: Permissions | null, href: string) {
    const [area, ...rest] = href
        .split('/')
        .filter((part) => part && part !== 'admin' && part !== 'finances');

    if (area === 'dashboard') return true;
    if (area === 'backup' || area === 'update')
        return !access || access.superAdmin;
    if (area === 'tools') return may(access, 'view tools');
    if (area === 'age-classes')
        return may(access, 'view tools') && may(access, 'view members');
    if (area === 'supervisors')
        return may(access, 'view supervisors') || may(access, 'view members');
    if (area === 'work-hours') return may(access, 'view workHours');
    if (area === 'training') return may(access, 'view trainings');
    if (area === 'change-log') return may(access, 'view changeLog');
    if (area === 'club') return may(access, 'update own club');

    return may(
        access,
        `${actions[rest[0]] ?? 'view'} ${resources[area] ?? area}`,
    );
}
