const MAX_SIZE = 600;

/** Shrinks any picture the browser can read and turns it into a PNG file. */
export async function toPng(file: File) {
    const url = URL.createObjectURL(file);

    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        // SVG files without a size report 0
        const width = image.naturalWidth || MAX_SIZE;
        const height = image.naturalHeight || MAX_SIZE;
        const vector = file.type === 'image/svg+xml';
        const scale = Math.min(
            vector ? Infinity : 1,
            MAX_SIZE / Math.max(width, height),
        );
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        canvas
            .getContext('2d')!
            .drawImage(image, 0, 0, canvas.width, canvas.height);

        return await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/png'),
        );
    } finally {
        URL.revokeObjectURL(url);
    }
}
