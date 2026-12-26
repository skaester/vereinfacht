type Translate = { (key: any): string; has: (key: any) => boolean };

/** Only the built-in roles are translated, clubs name their own ones. */
export function roleName(t: Translate, name: string) {
    const key = `role.${name}`;

    return name.startsWith('club ') && t.has(key) ? t(key) : name;
}
