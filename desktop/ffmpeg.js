import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';

const exec = promisify(execFile);
const PACKAGE_ID = 'Gyan.FFmpeg';
const INSTALL_ARGS = Object.freeze([
  'install', '--id', PACKAGE_ID, '--exact', '--source', 'winget',
  '--scope', 'user', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'
]);
const options = { windowsHide: true, timeout: 10_000, maxBuffer: 1024 * 1024 };

async function directories(parent) {
  if (!parent) return [];
  try {
    return (await fs.readdir(parent, { withFileTypes: true })).filter(e => e.isDirectory()).map(e => path.join(parent, e.name));
  } catch { return []; }
}

export async function candidateDirectories(env = process.env, platform = process.platform) {
  const candidates = [];
  for (const entry of (env.PATH || env.Path || '').split(path.delimiter)) {
    const clean = entry.trim().replace(/^"|"$/g, '');
    if (path.isAbsolute(clean)) candidates.push(clean);
  }
  if (platform === 'win32') {
    for (const base of [env.LOCALAPPDATA, env.ProgramFiles]) {
      if (!base) continue;
      const winget = path.join(base, 'Microsoft', 'WinGet');
      // Machine-scope WinGet is also installed under Program Files/WinGet.
      for (const folder of [winget, path.join(base, 'WinGet')]) {
        candidates.push(path.join(folder, 'Links'));
        const packages = await directories(path.join(folder, 'Packages'));
        for (const pkg of packages.filter(p => path.basename(p).startsWith(PACKAGE_ID + '_'))) {
          candidates.push(pkg, path.join(pkg, 'bin'));
          for (const version of await directories(pkg)) candidates.push(path.join(version, 'bin'));
        }
      }
    }
  }
  return [...new Set(candidates)];
}

export async function findFFmpeg({ candidates, run = exec, platform = process.platform } = {}) {
  const dirs = candidates ?? await candidateDirectories(process.env, platform);
  const suffix = platform === 'win32' ? '.exe' : '';
  for (const dir of dirs) {
    const ffmpeg = path.join(dir, 'ffmpeg' + suffix);
    const ffprobe = path.join(dir, 'ffprobe' + suffix);
    try {
      const [encoders, probe] = await Promise.all([
        run(ffmpeg, ['-hide_banner', '-encoders'], options),
        run(ffprobe, ['-version'], options)
      ]);
      if (/\blibwebp_anim\b/.test(encoders.stdout) && /\blibopus\b/.test(encoders.stdout) && /ffprobe version/i.test(probe.stdout)) {
        return { ffmpeg, ffprobe };
      }
    } catch { /* Try the next installation. */ }
  }
  return null;
}

export async function findWinget({ run = exec, env = process.env, platform = process.platform } = {}) {
  if (platform !== 'win32' || !env.LOCALAPPDATA) return null;
  const binary = path.join(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'winget.exe');
  try {
    await run(binary, ['--version'], options);
    return binary;
  } catch { return null; }
}

export function createFFmpegManager({ detect = findFFmpeg, findInstaller = findWinget, run = exec } = {}) {
  let installing = false;
  async function status() {
    if (installing) return { ready: false, installing: true, canInstall: false, detail: 'Instalando FFmpeg…' };
    const tools = await detect();
    if (tools) return { ready: true, installing: false, canInstall: false, detail: 'FFmpeg listo para convertir videos.' };
    const winget = await findInstaller();
    return {
      ready: false, installing: false, canInstall: !!winget,
      detail: winget
        ? 'FFmpeg no está instalado o no incluye los códecs necesarios.'
        : 'FFmpeg no está disponible y WinGet no está instalado. Instala FFmpeg manualmente o actualiza App Installer y vuelve a comprobar.'
    };
  }
  async function install() {
    if (installing) throw new Error('La instalación ya está en curso.');
    installing = true;
    try {
      if (await detect()) return { ready: true, installing: false, canInstall: false, detail: 'FFmpeg ya está listo.' };
      const winget = await findInstaller();
      if (!winget) throw new Error('WinGet no está disponible. Instala o actualiza App Installer de Microsoft y vuelve a comprobar.');
      let failure;
      try {
        await run(winget, INSTALL_ARGS, { ...options, timeout: 600_000, maxBuffer: 4 * 1024 * 1024 });
      } catch (error) { failure = error; }
      // The installer may update PATH outside this process; search the actual WinGet directories again.
      if (await detect()) return { ready: true, installing: false, canInstall: false, detail: 'FFmpeg instalado correctamente.' };
      if (failure?.killed) throw new Error('La instalación tardó demasiado. Comprueba tu conexión y vuelve a intentar.');
      if (failure) throw new Error('WinGet no pudo instalar FFmpeg (código ' + (failure.code ?? 'desconocido') + '). Comprueba tu conexión o instala FFmpeg manualmente.');
      throw new Error('WinGet terminó, pero no encontramos una versión compatible de FFmpeg. Vuelve a comprobar o instala FFmpeg manualmente.');
    } finally { installing = false; }
  }
  return { status, install, isInstalling: () => installing };
}
