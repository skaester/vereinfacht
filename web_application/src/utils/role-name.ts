/** Clubs can rename every role, the internal name stays the same. */
export function roleName(role: { name?: string; displayName?: string | null }) {
    return role.displayName || role.name || '';
}
