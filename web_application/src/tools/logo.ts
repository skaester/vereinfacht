import { createHash } from 'node:crypto';
import {
    mkdir,
    readdir,
    readFile,
    rename,
    rm,
    stat,
    writeFile,
} from 'node:fs/promises';
import path from 'node:path';

const DIR = path.join(process.env.TOOLS_DATA_DIR || '/data', 'logos');
const KEEP = 20;
const NAME = /^\d+-[0-9a-f]{16}\.png$/;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export const isPng = (data: Buffer) => data.subarray(0, 8).equals(PNG);

/** Stores a logo and returns its address. clubId only contains digits, see getAccess(). */
export async function saveLogo(clubId: string, data: Buffer) {
    const name = `${clubId}-${createHash('sha256').update(data).digest('hex').slice(0, 16)}.png`;
    await mkdir(DIR, { recursive: true });
    const temporary = path.join(DIR, `.${name}.${process.pid}`);
    await writeFile(temporary, data);
    await rename(temporary, path.join(DIR, name));

    // Uploads that were never saved must not pile up
    const own = (await readdir(DIR)).filter(
        (file) => NAME.test(file) && file.startsWith(`${clubId}-`),
    );
    const aged = await Promise.all(
        own.map(async (file) => ({
            file,
            time: (await stat(path.join(DIR, file))).mtimeMs,
        })),
    );
    aged.sort((a, b) => b.time - a.time);
    await Promise.all(
        aged
            .slice(KEEP)
            .map(({ file }) => rm(path.join(DIR, file), { force: true })),
    );

    return `/api/club-logo/${name}`;
}

export const readLogo = (name: string) =>
    NAME.test(name) ? readFile(path.join(DIR, name)).catch(() => null) : null;
