
import fs from "node:fs/promises";
import path from "node:path";

import {
    downloadMediaMessage,
    normalizeMessageContent,
    areJidsSameUser
} from "@whiskeysockets/baileys";

const CAPTURES_DIR = "./captures";

const IGNORED_TYPES = [
    "protocolMessage",
    "senderKeyDistributionMessage",
    "messageContextInfo"
];

async function downloadMedia(msg, media, type, destination) {
    try {
        const buffer = await downloadMediaMessage(
            {
                ...msg,
                message: {
                    [type]: media
                }
            },
            "buffer",
            {}
        );

        await fs.writeFile(destination, buffer);

        console.log(
            "Archivo descargado:",
            destination
        );

        console.log("Tamaño:", buffer.length, "bytes");

        console.log(
            "Cabecera hexadecimal:",
            buffer.subarray(0, 32).toString("hex")
        );

    } catch (error) {
        console.error(
            `Error descargando ${type}:`,
            error.message
        );
    }
}

export async function inspectMessage(msg, sock) {
    if (!msg.message) return;

    const jid = msg.key.remoteJid;

    const ownJids = [
        sock.user?.id,
        sock.user?.lid
    ].filter(Boolean);

    // Capturar solo mensajes del chat propio.
    if (!jid || !ownJids.some(
        own => areJidsSameUser(jid, own)
    )) return;

    const content = normalizeMessageContent(msg.message)
        ?? msg.message;

    const types = Object.keys(content);

    const relevantTypes = types.filter(
        type => !IGNORED_TYPES.includes(type)
    );

    if (relevantTypes.length === 0) return;

    const id = `${Date.now()}-${msg.key.id}`
        .replace(/[^a-zA-Z0-9_-]/g, "_");

    const folder = path.join(CAPTURES_DIR, id);

    await fs.mkdir(folder, { recursive: true });

    console.log("\n==========================");
    console.log("MENSAJE CAPTURADO");
    console.log("Tipos:", relevantTypes);
    console.log("==========================");

    await fs.writeFile(
        path.join(folder, "message.json"),
        JSON.stringify(msg.message, null, 2)
    );

    await fs.writeFile(
        path.join(folder, "content.json"),
        JSON.stringify(content, null, 2)
    );

    // Reconocer stickers normales y sonoros.
    const sticker =
        msg.message.audioStickerMessage
            ?.message?.stickerMessage
        ?? content.audioStickerMessage
            ?.message?.stickerMessage
        ?? content.stickerMessage;

    // Reconocer audio asociado o independiente.
    const audio =
        sticker?.audioMessage
        ?? content.audioMessage;

    if (sticker) {
        console.log("Sticker detectado.");
        console.log("Animado:", sticker.isAnimated);
        console.log("Con audio:", Boolean(sticker.audioMessage));
        console.log("Formato:", sticker.mimetype);
        console.log("Campos:", Object.keys(sticker));

        await fs.writeFile(
            path.join(folder, "sticker.json"),
            JSON.stringify(sticker, null, 2)
        );

        await downloadMedia(
            msg,
            sticker,
            "stickerMessage",
            path.join(folder, "sticker.webp")
        );
    }

    if (audio) {
        console.log("Audio detectado.");
        console.log("Formato:", audio.mimetype);
        console.log("Duración:", audio.seconds);
        console.log("Campos:", Object.keys(audio));

        await fs.writeFile(
            path.join(folder, "audio.json"),
            JSON.stringify(audio, null, 2)
        );

        await downloadMedia(
            msg,
            audio,
            "audioMessage",
            path.join(folder, "audio.ogg")
        );
    }

    console.log("Guardado en:", folder);
}
