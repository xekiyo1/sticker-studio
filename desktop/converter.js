import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { validateMedia } from './validation.js';
import { findFFmpeg } from './ffmpeg.js';

const exec = promisify(execFile);
const MAX_WEBP_BYTES = 500 * 1024;
const MAX_DURATION = 10;

async function run(binary, args) {
  try {
    return await exec(binary, args, { windowsHide: true, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('FFmpeg no está disponible. Instala FFmpeg desde el asistente y vuelve a intentar.');
    if (error.killed) throw new Error('La conversión tardó demasiado. Prueba con un video más corto.');
    throw new Error('No se pudo procesar el MP4: ' + (error.stderr?.trim().split(/\r?\n/).slice(-3).join(' ') || error.message));
  }
}

export async function convertMp4(input, directory, duration = MAX_DURATION, onProgress = () => {}) {
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 1 || duration > MAX_DURATION) {
    throw new Error('La duración debe ser de 1 a 10 segundos.');
  }
  if (path.extname(input).toLowerCase() !== '.mp4') throw new Error('Selecciona un archivo MP4.');
  onProgress('Comprobando FFmpeg…');
  const tools = await findFFmpeg();
  if (!tools) throw new Error('FFmpeg no está disponible. Instálalo desde el asistente y vuelve a intentar.');
  onProgress('Analizando video…');
  const { stdout } = await run(tools.ffprobe, ['-v', 'error', '-show_streams', '-of', 'json', input]);
  const streams = JSON.parse(stdout).streams ?? [];
  if (!streams.some(s => s.codec_type === 'video' && !s.disposition?.attached_pic)) throw new Error('El MP4 no contiene video.');
  if (!streams.some(s => s.codec_type === 'audio')) throw new Error('El MP4 no contiene una pista de audio.');
  await fs.mkdir(directory, { recursive: true });
  const stickerPath = path.join(directory, 'sticker.webp');
  const audioPath = path.join(directory, 'audio.ogg');
  // Adapt quality and frame rate to keep the animated WebP reasonably small.
  const profiles = [[15, 72, 512], [12, 55, 512], [10, 45, 512], [8, 32, 384], [6, 25, 256], [5, 18, 192]];
  for (let i = 0; i < profiles.length; i++) {
    const [fps, quality, size] = profiles[i];
    onProgress(i === 0 ? 'Generando sticker animado…' : 'Optimizando tamaño del sticker…');
    const filter = `fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0,setsar=1`;
    await run(tools.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-t', String(duration), '-map', '0:V:0', '-an', '-vf', filter, '-c:v', 'libwebp_anim', '-quality', String(quality), '-compression_level', '4', '-loop', '0', stickerPath]);
    if ((await fs.stat(stickerPath)).size <= MAX_WEBP_BYTES) break;
    if (i === profiles.length - 1) throw new Error('El sticker supera 500 KB. Selecciona una duración menor.');
  }
  onProgress('Extrayendo audio Opus…');
  await run(tools.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-t', String(duration), '-map', '0:a:0', '-vn', '-c:a', 'libopus', '-b:a', '48k', '-ac', '1', '-ar', '48000', '-f', 'ogg', audioPath]);
  const [sticker, audio] = await Promise.all([fs.readFile(stickerPath), fs.readFile(audioPath)]);
  validateMedia('sticker', sticker);
  validateMedia('audio', audio);
  return { stickerPath, audioPath, sticker, audio, animated: sticker.includes(Buffer.from('ANIM')) && sticker.includes(Buffer.from('ANMF')) };
}
