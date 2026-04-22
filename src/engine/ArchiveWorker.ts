import { unzipSync, strFromU8, Unzip } from 'fflate';
import type { Unzipped } from 'fflate';

/**
 * Interface pour les messages reçus par le Worker
 */
export type ArchiveWorkerMessage =
    | { type: 'INIT'; payload: { file: File } }
    | { type: 'EXTRACT_COVER' }
    | { type: 'EXTRACT_PAGE'; payload: { index: number } }
    | { type: 'GET_METADATA' };

const IMAGE_EXT_REGEX = /\.(jpg|jpeg|png|webp|avif|gif)$/i;
const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

let archiveFile: File | null = null;
let isStreamingMode = false;
let unzippedData: Unzipped | null = null;
let imageEntries: string[] = [];
let metadataString: string | null = null;

// Edge Case: MIME Type Spoofing
function detectMimeType(bytes: Uint8Array): string {
    if (bytes.length < 4) return 'application/octet-stream';

    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';

    // WebP: RIFF (4) + Size (4) + WEBP (4)
    if (bytes.length >= 12 &&
        bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
        return 'image/webp';
    }

    // Default fallback if not spoofed standard header
    return 'image/jpeg';
}

/**
 * Lit le fichier via un stream pour éviter l'explosion RAM (>500MB)
 * et catalogue seulement les noms de fichiers.
 */
async function catalogArchiveStream(file: File): Promise<{ images: string[], xmlString: string | null }> {
    return new Promise((resolve, reject) => {
        const images: string[] = [];
        let xmlString: string | null = null;

        const unzipper = new Unzip();
        unzipper.onfile = (fileInfo) => {
            // Check for ComicInfo.xml
            if (fileInfo.name.toLowerCase().endsWith('comicinfo.xml')) {
                const chunks: Uint8Array[] = [];
                fileInfo.ondata = (err, data, final) => {
                    if (!err) chunks.push(data);
                    if (final) {
                        const sumLength = chunks.reduce((acc, val) => acc + val.length, 0);
                        const fullBytes = new Uint8Array(sumLength);
                        let ptr = 0;
                        for (const c of chunks) {
                            fullBytes.set(c, ptr);
                            ptr += c.length;
                        }
                        xmlString = strFromU8(fullBytes);
                    }
                };
                fileInfo.start();
            } else if (IMAGE_EXT_REGEX.test(fileInfo.name)) {
                images.push(fileInfo.name);
                // We do not call fileInfo.start(), so its data is skipped, saving memory!
            }
        };

        // Edge case: Corrupt Magic Numbers
        // Try to catch invalid signature from fflate chunk pushes
        try {
            const stream = file.stream();
            const reader = stream.getReader();

            const pump = async () => {
                try {
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) {
                            unzipper.push(new Uint8Array(0), true);
                            break;
                        }
                        unzipper.push(value, false);
                    }
                } catch (err: any) {
                    if (err.message?.includes('Invalid Signature') || err.message?.includes('invalid')) {
                        resolve({ images: [], xmlString: null }); // Fallback on corrupted archive
                    } else {
                        reject(err);
                    }
                }
            };

            pump().then(() => {
                resolve({ images, xmlString });
            });

        } catch (err: any) {
            if (err.message?.includes('Invalid Signature') || err.message?.includes('invalid')) {
                resolve({ images: [], xmlString: null }); // Fallback on corrupted archive
            } else {
                reject(err);
            }
        }
    });
}

/**
 * Extrait un fichier précis sans charger d'autres fichiers en RAM (Stream).
 */
async function extractFileStream(file: File, targetName: string): Promise<Uint8Array | null> {
    return new Promise((resolve, reject) => {
        const unzipper = new Unzip();
        let found = false;

        unzipper.onfile = (fileInfo) => {
            if (fileInfo.name === targetName) {
                found = true;
                const chunks: Uint8Array[] = [];
                fileInfo.ondata = (err, data, final) => {
                    if (err) return reject(err);
                    chunks.push(data);
                    if (final) {
                        const sumLength = chunks.reduce((acc, val) => acc + val.length, 0);
                        const fullBytes = new Uint8Array(sumLength);
                        let ptr = 0;
                        for (const c of chunks) {
                            fullBytes.set(c, ptr);
                            ptr += c.length;
                        }
                        resolve(fullBytes);
                    }
                };
                fileInfo.start();
            }
        };

        const stream = file.stream();
        const reader = stream.getReader();

        const pump = async () => {
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) {
                        unzipper.push(new Uint8Array(0), true);
                        if (!found) resolve(null); // File not found physically
                        break;
                    }
                    unzipper.push(value, false);
                    if (found) {
                        // We could potentially abort reader here if fflate supports early end 
                        // but fflate streaming requires reading sequentially until the file ends.
                        // We continue until the extracted file triggers resolve() internally.
                    }
                }
            } catch (err: any) {
                reject(err);
            }
        };
        pump();
    });
}

self.onmessage = async (e: MessageEvent<ArchiveWorkerMessage>) => {
    const msg = e.data;

    try {
        switch (msg.type) {
            case 'INIT': {
                archiveFile = msg.payload.file;
                const fileSizeMB = archiveFile.size / (1024 * 1024);

                // Edge Case: Memory Overload Limit (>500MB)
                if (fileSizeMB > 500) {
                    isStreamingMode = true;
                    const { images, xmlString } = await catalogArchiveStream(archiveFile);

                    imageEntries = images.sort((a, b) => naturalCollator.compare(a, b));
                    metadataString = xmlString;

                    self.postMessage({ type: 'INIT_SUCCESS', payload: { pageCount: imageEntries.length } });
                } else {
                    isStreamingMode = false;
                    const arrayBuffer = await archiveFile.arrayBuffer();
                    // Edge case: Corrupt Magic Numbers -> catch gracefully
                    try {
                        unzippedData = unzipSync(new Uint8Array(arrayBuffer));
                    } catch (err: any) {
                        if (err.message && (err.message.includes('Invalid Signature') || err.message.includes('invalid'))) {
                            unzippedData = null;
                            imageEntries = [];
                            self.postMessage({ type: 'INIT_SUCCESS', payload: { pageCount: 0 } });
                            return;
                        } else {
                            throw err;
                        }
                    }

                    imageEntries = Object.keys(unzippedData)
                        .filter((path) => IMAGE_EXT_REGEX.test(path))
                        .sort((a, b) => naturalCollator.compare(a, b));

                    const xmlPath = Object.keys(unzippedData).find((p) => p.toLowerCase().endsWith('comicinfo.xml'));
                    if (xmlPath) {
                        metadataString = strFromU8(unzippedData[xmlPath]);
                    } else {
                        metadataString = null;
                    }

                    self.postMessage({ type: 'INIT_SUCCESS', payload: { pageCount: imageEntries.length } });
                }
                break;
            }

            case 'EXTRACT_COVER': {
                if (!archiveFile || imageEntries.length === 0) {
                    self.postMessage({ type: 'COVER_EXTRACTED', payload: { blob: null } });
                    return;
                }

                const coverPath = imageEntries[0];
                let coverBytes: Uint8Array | null = null;

                if (isStreamingMode) {
                    coverBytes = await extractFileStream(archiveFile, coverPath);
                } else if (unzippedData) {
                    coverBytes = unzippedData[coverPath];
                }

                if (!coverBytes) {
                    throw new Error('Image de couverture introuvable ou illisible.');
                }

                // Edge case: MIME Type Spoofing checkout instead of extension
                const mimeType = detectMimeType(coverBytes);
                // @ts-expect-error TypeScript 5.5+ SharedArrayBuffer mismatch
                const blob = new Blob([coverBytes], { type: mimeType });
                const bitmap = await createImageBitmap(blob);

                const MAX_WIDTH = 600;
                let width = bitmap.width;
                let height = bitmap.height;

                if (width > MAX_WIDTH) {
                    const ratio = MAX_WIDTH / width;
                    width = MAX_WIDTH;
                    height = Math.round(height * ratio);
                }

                const canvas = new OffscreenCanvas(width, height);
                const ctx = canvas.getContext('2d');
                if (!ctx) throw new Error('Impossible de créer le contexte 2D Web Worker.');

                ctx.drawImage(bitmap, 0, 0, width, height);

                const webpBlob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.6 });
                bitmap.close();

                self.postMessage({ type: 'COVER_EXTRACTED', payload: { blob: webpBlob } });
                break;
            }

            case 'EXTRACT_PAGE': {
                if (!archiveFile || imageEntries.length === 0) {
                    throw new Error('Archive non initialisée ou vide.');
                }

                const index = msg.payload.index;
                if (index < 0 || index >= imageEntries.length) {
                    throw new Error(`Index de page invalide: ${index}`);
                }

                const path = imageEntries[index];
                let pageBytes: Uint8Array | null = null;

                if (isStreamingMode) {
                    pageBytes = await extractFileStream(archiveFile, path);
                } else if (unzippedData) {
                    pageBytes = unzippedData[path];
                }

                if (!pageBytes) {
                    throw new Error('Page introuvable ou impossible à lire.');
                }

                // Edge case: MIME Type Spoofing checkout instead of extension
                // @ts-expect-error TypeScript 5.5+ SharedArrayBuffer mismatch
                const blob = new Blob([pageBytes], { type: detectMimeType(pageBytes) });
                const bitmap = await createImageBitmap(blob);

                // Edge case: Memory Safety via Transferable Objects
                self.postMessage(
                    { type: 'PAGE_EXTRACTED', payload: { index, bitmap } },
                    { transfer: [bitmap] }
                );
                break;
            }

            case 'GET_METADATA': {
                if (!archiveFile) {
                    throw new Error('Archive non initialisée.');
                }

                // Gracefully handle missing metadata with an asynchronous null
                self.postMessage({ type: 'METADATA_EXTRACTED', payload: { metadata: metadataString } });
                break;
            }
        }
    } catch (error: any) {
        if (error.message && (error.message.includes('Invalid Signature') || error.message.includes('invalid'))) {
            // Fallback ultime sur erreur de signature corrupt zip
            self.postMessage({ type: 'ERROR_CORRUPT', payload: { message: 'Invalid Signature: ' + error.message, nullFallbackOut: true } });
        } else {
            self.postMessage({ type: 'ERROR', payload: { message: error.message } });
        }
    }
};
