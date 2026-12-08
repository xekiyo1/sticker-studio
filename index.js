
import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion
} from "@whiskeysockets/baileys";

import pino from "pino";
import readline from "node:readline/promises";

import { inspectMessage } from "./inspector.js";
import { sendAudioSticker } from "./sender.js";

let alreadySent = false;

async function connect() {
    const { state, saveCreds } =
        await useMultiFileAuthState("./auth");

    const { version } =
        await fetchLatestBaileysVersion();

    console.log("Versión de WhatsApp:", version);

    const sock = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: "silent" }),
        browser: ["Ubuntu", "Chrome", "22.04"],
        syncFullHistory: false
    });

    sock.ev.on("creds.update", saveCreds);

    let pairingRequested = false;

    sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (
            qr &&
            !state.creds.registered &&
            !pairingRequested
        ) {
            pairingRequested = true;

            const rl = readline.createInterface({
                input: process.stdin,
                output: process.stdout
            });

            const input = await rl.question(
                "Ingresa tu número de teléfono: "
            );

            rl.close();

            const phone = input.replace(/\D/g, "");

            try {
                const code =
                    await sock.requestPairingCode(phone);

                console.log("Código de vinculación:", code);

            } catch (error) {
                console.error("Error de vinculación:", error);
            }
        }

        if (connection === "open") {
            console.log("WhatsApp conectado.");
            console.log("Esperando mensajes...");

            if (
                process.argv.includes("--send") &&
                !alreadySent
            ) {
                alreadySent = true;

                try {
                    await sendAudioSticker(
                        sock,
                        sock.user.id,
                        "./media/sticker.webp",
                        "./media/audio.ogg",
                        true
                    );
                } catch (error) {
                    console.error("Error enviando:", error);
                }
            }
        }

        if (connection === "close") {
            const status =
                lastDisconnect?.error?.output?.statusCode;

            console.log("Conexión cerrada:", status);

            if (status !== DisconnectReason.loggedOut) {
                setTimeout(() => {
                    connect().catch(console.error);
                }, 3000);
            }
        }
    });

    sock.ev.on("messages.upsert", async (event) => {
        if (event.type !== "notify") return;

        for (const msg of event.messages) {
            try {
                await inspectMessage(msg, sock);
            } catch (error) {
                console.error(error);
            }
        }
    });
}

connect().catch(console.error);
