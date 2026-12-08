import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createWhatsApp } from './whatsapp.js';
import { sendAudioSticker } from '../sender.js';
import { validateMedia } from './validation.js';
import { convertMp4 } from './converter.js';
import { createFFmpegManager } from './ffmpeg.js';
import { randomUUID } from 'node:crypto';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let window;
let whatsapp;
let sending = false;
let converting = false;
const ffmpeg = createFFmpegManager();
const conversionDirs = new Set();
function isConversionDir(directory) {
  const name = path.basename(directory);
  return path.dirname(path.resolve(directory)) === path.resolve(app.getPath('temp'))
    && /^sticker-studio-[0-9a-f-]{36}$/i.test(name)
    && conversionDirs.has(directory);
}
async function removeConversionDir(directory) {
  if (!isConversionDir(directory)) return;
  try {
    await fs.rm(directory, { recursive: true, force: true });
    conversionDirs.delete(directory);
  } catch { /* Retry remaining directories when quitting. */ }
}
const picked = new Map();
const publish = state => {
  if (window && !window.isDestroyed()) window.webContents.send('wa:state', state);
};

function createWindow() {
  window = new BrowserWindow({
    width: 1080, height: 780, minWidth: 760, minHeight: 650,
    backgroundColor: '#10191b',
    title: 'Sticker Studio',
    webPreferences: { preload: path.join(root, 'desktop', 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', e => e.preventDefault());
  window.loadFile(path.join(root, 'dist', 'index.html'));
}

app.whenReady().then(() => {
  whatsapp = createWhatsApp(path.join(app.getPath('userData'), 'auth'), publish);
  ipcMain.handle('ffmpeg:status', () => ffmpeg.status());
  ipcMain.handle('ffmpeg:install', () => {
    if (converting || sending) throw new Error('Hay otra operación en curso.');
    return ffmpeg.install();
  });
  ipcMain.handle('wa:state', () => whatsapp.state());
  ipcMain.handle('wa:connect', (_, phone) => whatsapp.connect(phone));
  ipcMain.handle('wa:disconnect', () => whatsapp.disconnect());
  ipcMain.handle('file:pick', async (_, type) => {
    if (sending || converting) throw new Error('Hay una operación en curso.');
    if (!['sticker', 'audio'].includes(type)) throw new Error('Tipo inválido');
    const extension = type === 'sticker' ? 'webp' : 'ogg';
    const result = await dialog.showOpenDialog(window, {
      properties: ['openFile'], filters: [{ name: extension.toUpperCase(), extensions: [extension] }]
    });
    if (result.canceled) return null;
    const file = result.filePaths[0];
    const bytes = await fs.readFile(file);
    validateMedia(type, bytes);
    picked.set(type, file);
    return { name: path.basename(file), size: bytes.length, data: bytes.toString('base64') };
  });
  ipcMain.handle('video:import', async (_, duration) => {
    if (sending || converting || ffmpeg.isInstalling()) throw new Error('Hay una operación en curso.');
    converting = true;
    let directory;
    try {
      const result = await dialog.showOpenDialog(window, {
        properties: ['openFile'], filters: [{ name: 'Video MP4', extensions: ['mp4'] }]
      });
      if (result.canceled) return null;
      directory = path.join(app.getPath('temp'), 'sticker-studio-' + randomUUID());
      conversionDirs.add(directory);
      const input = result.filePaths[0];
      const converted = await convertMp4(input, directory, duration, progress => {
        if (window && !window.isDestroyed()) window.webContents.send('video:progress', progress);
      });
      const previous = Array.from(conversionDirs).filter(item => item !== directory);
      picked.set('sticker', converted.stickerPath);
      picked.set('audio', converted.audioPath);
      await Promise.all(previous.map(removeConversionDir));
      const media = (name, bytes) => ({ name, size: bytes.length, data: bytes.toString('base64') });
      const stem = path.basename(input, path.extname(input));
      return {
        video: path.basename(input), animated: converted.animated,
        sticker: media(stem + '.webp', converted.sticker),
        audio: media(stem + '.ogg', converted.audio)
      };
    } catch (error) {
      if (directory) await removeConversionDir(directory);
      throw error;
    } finally { converting = false; }
  });
  ipcMain.handle('sticker:send', async (_, animated) => {
    if (sending || converting) throw new Error('Ya hay una operación en curso.');
    const sock = whatsapp.socket();
    if (!sock || !picked.has('sticker') || !picked.has('audio')) throw new Error('Conecta WhatsApp y selecciona ambos archivos.');
    sending = true;
    try {
      const id = await sendAudioSticker(sock, sock.user.id, picked.get('sticker'), picked.get('audio'), animated === true);
      return { id };
    } finally { sending = false; }
  });
  createWindow();
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => {
  whatsapp?.stop();
  if (converting || sending) return;
  for (const directory of conversionDirs) {
    if (isConversionDir(directory)) {
      try { rmSync(directory, { recursive: true, force: true }); } catch { /* Best effort cleanup. */ }
    }
  }
});
