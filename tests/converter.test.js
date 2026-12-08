import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import WebP from 'node-webpmux';
import { convertMp4 } from '../desktop/converter.js';
import { writeMetadata } from '../metadata.js';

const ffmpegAvailable = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore', windowsHide: true });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore', windowsHide: true });
    return true;
  } catch { return false; }
})();
const ffmpeg = args => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { windowsHide: true });

test('converts MP4 to animated padded 512px WebP and Opus OGG', { skip: !ffmpegAvailable }, async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sticker-converter-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const input = path.join(root, 'Vídeo de prueba.mp4');
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', input]);
  const stages = [];
  const result = await convertMp4(input, path.join(root, 'output'), 1, s => stages.push(s));
  const image = new WebP.Image();
  await image.load(result.stickerPath);
  assert.equal(image.width, 512);
  assert.equal(image.height, 512);
  assert.ok(result.animated);
  assert.ok(image.frames.length > 1);
  const enriched = await writeMetadata(result.stickerPath, { audioBuffer: result.audio });
  const enrichedImage = new WebP.Image();
  await enrichedImage.load(enriched);
  assert.equal(enrichedImage.frames.length, image.frames.length);
  assert.ok(result.sticker.length <= 500 * 1024);
  const metadata = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', result.audioPath], { encoding: 'utf8', windowsHide: true }));
  assert.equal(metadata.streams[0].codec_name, 'opus');
  assert.equal(metadata.streams[0].channels, 1);
  assert.ok(Number(metadata.streams[0].duration) < 1.1);
  assert.ok(stages.length >= 3);
  assert.ok((await fs.stat(input)).size > 0);
});

test('rejects invalid duration before invoking FFmpeg', async () => {
  await assert.rejects(convertMp4('sample.mp4', 'unused', 11), /duración/);
  await assert.rejects(convertMp4('sample.mp4', 'unused', NaN), /duración/);
});

test('reports MP4 without audio', { skip: !ffmpegAvailable }, async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sticker-converter-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const input = path.join(root, 'silent.mp4');
  ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=128x128:rate=10', '-t', '1', '-c:v', 'libx264', input]);
  await assert.rejects(convertMp4(input, path.join(root, 'output')), /pista de audio/);
});
