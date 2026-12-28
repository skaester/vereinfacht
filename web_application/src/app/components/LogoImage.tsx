'use client';

import { ImgHTMLAttributes, useEffect, useState } from 'react';

interface Props extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
    src: string;
}

type Dark = { src: string } | 'plate';

/** Own uploads by their path: they load under any address of the application. */
const localPath = (url: string) =>
    url.replace(/^https?:\/\/[^/]+(?=\/api\/club-logo\/)/, '');

/**
 * Takes the white paper around a logo away. Logos that are too dark for a dark
 * page keep a white plate, and so do those of other servers: browsers do not
 * let us look at their pixels.
 */
function forDarkPage(image: HTMLImageElement): Dark {
    const scale = Math.min(1, 512 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    const width = (canvas.width = Math.round(image.width * scale));
    const height = (canvas.height = Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context || !width || !height) return 'plate';
    context.drawImage(image, 0, 0, width, height);
    const picture = context.getImageData(0, 0, width, height);
    const { data } = picture;

    // From the edge inwards, as long as it is white or empty
    const seen = new Uint8Array(width * height);
    const next: number[] = [];
    const visit = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        const at = y * width + x;
        if (seen[at]) return;
        seen[at] = 1;
        const lightness = Math.min(
            data[at * 4],
            data[at * 4 + 1],
            data[at * 4 + 2],
        );
        if (data[at * 4 + 3] > 16 && lightness < 200) return;
        // Soft edges fade out instead of leaving a white fringe
        data[at * 4 + 3] = Math.min(
            data[at * 4 + 3],
            Math.max(0, (240 - lightness) * 6),
        );
        if (lightness >= 235 || data[at * 4 + 3] <= 16) next.push(at);
    };
    for (let x = 0; x < width; x++) {
        visit(x, 0);
        visit(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
        visit(0, y);
        visit(width - 1, y);
    }
    while (next.length) {
        const at = next.pop()!;
        const x = at % width;
        const y = (at - x) / width;
        visit(x - 1, y);
        visit(x + 1, y);
        visit(x, y - 1);
        visit(x, y + 1);
    }

    let visible = 0;
    let bright = 0;
    for (let at = 0; at < data.length; at += 4) {
        if (data[at + 3] < 128) continue;
        visible++;
        if (Math.max(data[at], data[at + 1], data[at + 2]) > 130) bright++;
    }
    if (!visible || bright / visible < 0.15) return 'plate';
    context.putImageData(picture, 0, 0);

    return { src: canvas.toDataURL() };
}

/** A club logo that also looks right on dark pages. */
export default function LogoImage({ src, className = '', ...props }: Props) {
    const url = localPath(src);
    const [dark, setDark] = useState<Dark>();

    useEffect(() => {
        const image = new Image();
        let isCurrent = true;
        image.onload = () => {
            if (!isCurrent) return;
            try {
                setDark(forDarkPage(image));
            } catch {
                setDark('plate');
            }
        };
        image.onerror = () => isCurrent && setDark('plate');
        image.src = url;

        return () => {
            isCurrent = false;
        };
    }, [url]);

    const hasOwn = typeof dark === 'object';

    return (
        <>
            <img
                {...props}
                src={url}
                className={`${className} ${
                    dark === 'plate'
                        ? 'dark:bg-white-solid dark:rounded-md dark:p-0.5'
                        : hasOwn
                          ? 'dark:hidden'
                          : 'dark:invisible'
                }`}
            />
            {hasOwn && (
                <img
                    {...props}
                    src={dark.src}
                    className={`${className} not-dark:hidden`}
                    data-cy="logo-dark"
                />
            )}
        </>
    );
}
