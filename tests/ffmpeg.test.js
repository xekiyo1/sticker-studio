import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { candidateDirectories, findFFmpeg, createFFmpegManager } from '../desktop/ffmpeg.js';

const good = { ffmpeg: 'ffmpeg.exe', ffprobe: 'ffprobe.exe' };
const mockTools = async (file, args) => {
  if (file.endsWith('ffprobe.exe')) return { stdout: 'ffprobe version 8.1' };
  if (args.includes('-encoders')) return { stdout: 'V libwebp_anim\nA libopus\n' };
  throw new Error('Unexpected command');
};

test('detects compatible FFmpeg and ffprobe with both required encoders', async () => {
  const dir = path.resolve('fake-bin');
  const found = await findFFmpeg({ candidates: [dir], platform: 'win32', run: mockTools });
  assert.deepEqual(found, { ffmpeg: path.join(dir, 'ffmpeg.exe'), ffprobe: path.join(dir, 'ffprobe.exe') });
});
test('rejects missing or incompatible codecs', async () => {
  const dir = path.resolve('fake-bin');
  assert.equal(await findFFmpeg({ candidates: [dir], platform: 'win32', run: async () => ({ stdout: 'ffprobe version 8.1\nV libwebp_anim' }) }), null);
  assert.equal(await findFFmpeg({ candidates: [dir], platform: 'win32', run: async () => { throw new Error('missing'); } }), null);
});
test('discovers WinGet install directory even before PATH is refreshed', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sticker-ffmpeg-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const bin = path.join(root, 'Microsoft', 'WinGet', 'Packages', 'Gyan.FFmpeg_Microsoft.Winget.Source_test', 'ffmpeg-8.1-full_build', 'bin');
  await fs.mkdir(bin, { recursive: true });
  const result = await candidateDirectories({ LOCALAPPDATA: root, PATH: '' }, 'win32');
  assert.ok(result.includes(bin));
  const tools = await findFFmpeg({ candidates: result, platform: 'win32', run: async (file, args) => {
    if (path.dirname(file) !== bin) throw new Error('missing');
    return mockTools(file, args);
  }});
  assert.equal(tools.ffmpeg, path.join(bin, 'ffmpeg.exe'));
});
test('does not install when existing tools are compatible', async () => {
  const mgr = createFFmpegManager({ detect: async () => good, run: async () => assert.fail('Unexpected install') });
  assert.equal((await mgr.status()).ready, true);
  assert.equal((await mgr.install()).ready, true);
});
test('missing tools trigger exact WinGet package install and re-detection', async () => {
  let installed = false;
  const mgr = createFFmpegManager({
    detect: async () => installed ? good : null,
    findInstaller: async () => 'winget.exe',
    run: async (binary, args) => {
      assert.equal(binary, 'winget.exe');
      assert.deepEqual(args.slice(0, 6), ['install', '--id', 'Gyan.FFmpeg', '--exact', '--source', 'winget']);
      assert.ok(args.includes('--scope'));
      assert.ok(args.includes('user'));
      installed = true;
    }
  });
  assert.equal((await mgr.status()).canInstall, true);
  assert.equal((await mgr.install()).ready, true);
  assert.equal((await mgr.status()).ready, true);
});
test('unavailable installer and installation failure remain recoverable', async () => {
  const missing = createFFmpegManager({ detect: async () => null, findInstaller: async () => null });
  assert.equal((await missing.status()).canInstall, false);
  await assert.rejects(missing.install(), /WinGet no está disponible/);
  const failing = createFFmpegManager({
    detect: async () => null,
    findInstaller: async () => 'winget.exe',
    run: async () => { throw Object.assign(new Error('offline'), { code: 1 }); }
  });
  await assert.rejects(failing.install(), /WinGet no pudo instalar/);
  assert.equal((await failing.status()).canInstall, true);
});
test('blocks duplicate install requests while a job is in progress', async () => {
  let finish;
  const wait = new Promise(resolve => { finish = resolve; });
  let installed = false;
  const mgr = createFFmpegManager({ detect: async () => installed ? good : null, findInstaller: async () => 'winget.exe', run: async () => { await wait; installed = true; } });
  const pending = mgr.install();
  assert.equal((await mgr.status()).installing, true);
  await assert.rejects(mgr.install(), /ya está en curso/);
  finish();
  assert.equal((await pending).ready, true);
});
