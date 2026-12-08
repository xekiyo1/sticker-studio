
import fs from "node:fs/promises";

import {
    prepareWAMessageMedia,
    proto,
    jidNormalizedUser
} from "@whiskeysockets/baileys";

import { writeMetadata } from "./metadata.js";
import { randomUUID } from "node:crypto";

export async function sendAudioSticker(
    sock,
    jid,
    stickerPath,
    audioPath,
    isAnimated = true
) {
    const audioBuffer = await fs.readFile(audioPath);

    const stickerBuffer = await writeMetadata(
        stickerPath,
        {
            id: randomUUID(),
            pack: "Gato",
            emojis: [],
            audioBuffer
        }
    );

    // Validar cabecera WebP.
    if (
        stickerBuffer.toString("ascii", 0, 4) !== "RIFF" ||
        stickerBuffer.toString("ascii", 8, 12) !== "WEBP"
    ) {
        throw new Error("El sticker no es un WebP válido");
    }

    // Validar cabecera OGG.
    if (
        audioBuffer.toString("ascii", 0, 4) !== "OggS"
    ) {
        throw new Error("El audio no es un OGG válido");
    }

    console.log("\n==========================");
    console.log("CREANDO STICKER CON AUDIO");
    console.log("==========================");

    console.log("Sticker:", stickerBuffer.length, "bytes");
    console.log("Audio:", audioBuffer.length, "bytes");

    // Subir sticker.
    console.log("Subiendo sticker...");

    const stickerMedia = await prepareWAMessageMedia(
        {
            sticker: stickerBuffer
        },
        {
            upload: sock.waUploadToServer
        }
    );

    // Subir audio.
    console.log("Subiendo audio...");

    const audioMedia = await prepareWAMessageMedia(
        {
            audio: audioBuffer,
            mimetype: "audio/ogg; codecs=opus",
            ptt: false
        },
        {
            upload: sock.waUploadToServer
        }
    );

    if (!stickerMedia.stickerMessage) {
        throw new Error("No se pudo preparar el sticker");
    }

    if (!audioMedia.audioMessage) {
        throw new Error("No se pudo preparar el audio");
    }

    // Construir la estructura descubierta.
    const payload = proto.Message.fromObject({
        audioStickerMessage: {
            message: {
                stickerMessage: {
                    ...stickerMedia.stickerMessage,
                    isAnimated,
                    audioMessage: audioMedia.audioMessage
                }
            }
        }
    });

    // Verificar que Protobuf conserve el audio.
    const encoded = proto.Message.encode(payload).finish();
    const decoded = proto.Message.decode(encoded);

    if (
        !decoded.audioStickerMessage
            ?.message
            ?.stickerMessage
            ?.audioMessage
    ) {
        throw new Error(
            "La estructura no sobrevivió a la codificación Protobuf"
        );
    }

    console.log("Estructura Protobuf verificada.");
    console.log("Enviando sticker con audio...");

    const messageId = await sock.relayMessage(
        jidNormalizedUser(jid),
        payload,
        {}
    );

    console.log("Solicitud de envío completada.");
    console.log("ID:", messageId);

    return messageId;
}
