import makeWASocket, { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } from '@whiskeysockets/baileys';
import pino from 'pino';
import { normalizePhone } from './validation.js';

export function createWhatsApp(authPath, publish) {
  let sock, timer, generation = 0;
  let current = { status: 'offline', code: null, detail: 'WhatsApp no conectado' };
  const update = (status, detail, code = null) => {
    current = { status, detail, code };
    publish(current);
  };
  function stop() {
    generation++;
    clearTimeout(timer);
    const old = sock;
    sock = null;
    old?.end(undefined);
  }
  async function connect(phone = '') {
    phone = normalizePhone(phone);
    stop();
    const session = generation;
    update('connecting', 'Conectando con WhatsApp…');
    try {
      const { state, saveCreds } = await useMultiFileAuthState(authPath);
      if (session !== generation) return;
      if (!state.creds.registered && !phone) {
        update('offline', 'Ingresa tu número para vincular WhatsApp.');
        return;
      }
      const { version } = await fetchLatestBaileysVersion();
      if (session !== generation) return;
      const connectionSocket = makeWASocket({
        version, auth: state, logger: pino({ level: 'silent' }),
        browser: ['Ubuntu', 'Chrome', '22.04'], syncFullHistory: false
      });
      sock = connectionSocket;
      connectionSocket.ev.on('creds.update', saveCreds);
      let pairing = false;
      connectionSocket.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
        if (session !== generation) return;
        if (connection === 'open') update('online', 'Conectado a WhatsApp');
        if (qr && !state.creds.registered && !pairing) {
          pairing = true;
          try {
            const code = await connectionSocket.requestPairingCode(phone);
            if (session === generation && current.status !== 'online') update('pairing', 'Introduce este código en WhatsApp.', code);
          } catch (error) {
            if (session === generation) { stop(); update('error', error.message); }
          }
        }
        if (connection === 'close') {
          sock = null;
          if (lastDisconnect?.error?.output?.statusCode === DisconnectReason.loggedOut) {
            update('error', 'Sesión cerrada. Vuelve a vincular tu cuenta.');
          } else {
            update('connecting', 'Reconectando…');
            timer = setTimeout(() => { if (session === generation) connect(phone); }, 3000);
          }
        }
      });
    } catch (error) {
      if (session === generation) update('error', error.message);
    }
  }
  return {
    state: () => current, connect, stop,
    socket: () => current.status === 'online' ? sock : null,
    disconnect: () => { stop(); update('offline', 'Desconectado. La sesión se conserva.'); }
  };
}
