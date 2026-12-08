
import WebP from "node-webpmux";
import { randomUUID, createHash } from "node:crypto";

export async function readMetadata(source) {
    const img = new WebP.Image();

    await img.load(source);

    if (!img.exif) return null;

    const raw = img.exif.toString("utf8");
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");

    if (start === -1 || end === -1) {
        return null;
    }

    return JSON.parse(raw.slice(start, end + 1));
}

export async function writeMetadata(source, options = {}) {
    const img = new WebP.Image();

    await img.load(source);

    const original = await readMetadata(source) ?? {};

    const metadata = {
        ...original,

        "sticker-pack-id":
            options.id ??
            original["sticker-pack-id"] ??
            randomUUID(),

        "sticker-pack-name":
            options.pack ??
            original["sticker-pack-name"] ??
            "Mis stickers",

        "emojis":
            options.emojis ??
            original.emojis ??
            ["😂"]
    };

    // Autor opcional.
    if (options.author !== undefined) {
        metadata["sticker-pack-publisher"] = options.author;
    }

    // Actualizar el hash del audio.
    if (options.audioBuffer) {
        metadata["sound-sha256"] = createHash("sha256")
            .update(options.audioBuffer)
            .digest("base64");
    }

    const json = Buffer.from(
        JSON.stringify(metadata),
        "utf8"
    );

    const header = Buffer.from([
        0x49, 0x49, 0x2A, 0x00,
        0x08, 0x00, 0x00, 0x00,
        0x01, 0x00, 0x41, 0x57,
        0x07, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x16, 0x00,
        0x00, 0x00
    ]);

    header.writeUInt32LE(json.length, 14);

    img.exif = Buffer.concat([header, json]);

    return await img.save(null);
}
