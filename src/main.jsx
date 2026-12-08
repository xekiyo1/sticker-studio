import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const api = window.studio;
const sizes = n => n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB';
const labels = { offline: 'Sin conexión', connecting: 'Conectando', pairing: 'Vinculando', online: 'Conectado', error: 'Error' };

function App() {
  const [wa, setWa] = useState({ status: 'offline', detail: 'Iniciando…' });
  const [phone, setPhone] = useState('');
  const [sticker, setSticker] = useState(null);
  const [audio, setAudio] = useState(null);
  const [animated, setAnimated] = useState(true);
  const [busy, setBusy] = useState(false);
  const [converting, setConverting] = useState(false);
  const [duration, setDuration] = useState(10);
  const [progress, setProgress] = useState('');
  const [ffmpeg, setFFmpeg] = useState({ ready: false, checking: true, canInstall: false, detail: 'Comprobando FFmpeg…' });
  const [ffmpegError, setFFmpegError] = useState('');
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    if (!api) return;
    const unsubscribe = api.onState(setWa);
    api.state().then(setWa).catch(error => setNotice({ error: true, text: error.message }));
    const unsubscribeProgress = api.onConversionProgress(setProgress);
    checkFFmpeg();
    return () => { unsubscribe(); unsubscribeProgress(); };
  }, []);
  async function action(fn) {
    setNotice(null);
    try { await fn(); }
    catch (error) { setNotice({ error: true, text: error.message }); }
  }
  const pick = (type, set) => action(async () => {
    const file = await api.pick(type);
    if (file) set(file);
  });
  async function checkFFmpeg(preserveError = false) {
    if (!preserveError) setFFmpegError('');
    setFFmpeg(previous => ({ ...previous, checking: true, installing: false }));
    try {
      setFFmpeg(await api.ffmpegStatus());
    } catch (error) {
      setFFmpeg({ ready: false, canInstall: false, detail: 'No se pudo comprobar FFmpeg.' });
      setFFmpegError(error.message);
    }
  }
  async function installFFmpeg() {
    setFFmpegError('');
    setFFmpeg(previous => ({ ...previous, installing: true, detail: 'Descargando e instalando FFmpeg con WinGet…' }));
    try {
      setFFmpeg(await api.installFFmpeg());
    } catch (error) {
      setFFmpegError(error.message);
      await checkFFmpeg(true);
    }
  }
  async function importVideo() {
    setConverting(true);
    setProgress('Selecciona un MP4…');
    await action(async () => {
      const result = await api.importVideo(Number(duration));
      if (!result) return;
      setSticker(result.sticker);
      setAudio(result.audio);
      setAnimated(result.animated);
      setNotice({ text: 'Video convertido: ' + result.video });
    });
    setConverting(false);
    setProgress('');
  }
  async function send() {
    setBusy(true);
    await action(async () => {
      const result = await api.send(animated);
      setNotice({ text: '¡Sticker enviado a tu propio chat! ID: ' + result.id });
    });
    setBusy(false);
  }
  const locked = !api || busy || converting;
  return <div className="app">
    <header>
      <div className="brand"><div className="logo">✦</div><div><strong>sticker<span>studio</span></strong><small>ESTUDIO CREATIVO</small></div></div>
      <div className={'badge ' + wa.status}><i/>{labels[wa.status]}</div>
    </header>
    <main>
      <div className="intro"><div className="eyebrow">01 / TU TALLER</div><h1>Haz que tus stickers<br/> <em>tengan voz.</em></h1><p>Combina una imagen WebP con audio OGG y envíala a WhatsApp.</p></div>
      <section className="workspace">
        <div className="card editor">
          <div className="sectionhead"><span className="step">01</span><div><h2>Diseña tu sticker</h2><p>Importa un video o elige tus archivos por separado.</p></div></div>
          <div className="video-import">
            <div className={'ffmpeg-status ' + (ffmpeg.ready ? 'ffmpeg-ready' : '')}>
              <span className="ffmpeg-dot" aria-hidden="true">{ffmpeg.ready ? '✓' : '○'}</span>
              <div>
                <strong>FFmpeg {ffmpeg.ready ? 'disponible' : ffmpeg.installing ? 'en instalación' : ffmpeg.checking ? 'en comprobación' : 'necesario'}</strong>
                {!ffmpeg.ready && <p role="status">{ffmpeg.detail}</p>}
                {ffmpegError && <p className="ffmpeg-error" role="alert">{ffmpegError}</p>}
                {!ffmpeg.ready && !ffmpeg.checking && !ffmpeg.installing && <>
                  {ffmpeg.canInstall && <><button className="secondary ffmpeg-action" disabled={locked} onClick={installFFmpeg}>Instalar FFmpeg</button><small className="hint">Descarga Gyan.FFmpeg mediante WinGet. Al continuar, aceptas los términos del paquete y de su fuente. Puede tardar unos minutos.</small></>}
                  <button className="text-button" disabled={locked} onClick={() => checkFFmpeg()}>Volver a comprobar</button>
                </>}
              </div>
            </div>
            <div className="video-options"><label htmlFor="duration">Duración máxima</label><select id="duration" value={duration} onChange={e => setDuration(Number(e.target.value))} disabled={locked}>{[1,2,3,4,5,6,7,8,9,10].map(n => <option key={n} value={n}>{n} s</option>)}</select></div>
            <button className="primary import-button" disabled={locked || !ffmpeg.ready || ffmpeg.checking || ffmpeg.installing} onClick={importVideo}><span>▣</span> {converting ? 'Convirtiendo video…' : 'Importar video MP4'}</button>
            <small className="hint">{converting ? progress : 'Se usan los primeros segundos del video. WebP animado (512 × 512) + OGG Opus.'}</small>
          </div>
          <div className="preview">{sticker ? <img src={'data:image/webp;base64,' + sticker.data} alt="Vista previa de tu sticker"/> : <div className="empty"><span>◇</span><strong>Tu sticker aquí</strong><small>WebP estático o animado</small></div>}</div>
          <button className="file" disabled={locked} onClick={() => pick('sticker', setSticker)}><span className="fileicon">▧</span><span><strong>{sticker?.name ?? 'Elegir imagen'}</strong><small>{sticker ? sizes(sticker.size) : 'Archivo .webp'}</small></span><b>↗</b></button>
          <button className="file" disabled={locked} onClick={() => pick('audio', setAudio)}><span className="fileicon">♫</span><span><strong>{audio?.name ?? 'Elegir audio'}</strong><small>{audio ? sizes(audio.size) : 'Archivo .ogg · Opus recomendado'}</small></span><b>↗</b></button>
          {audio && <audio controls preload="metadata" src={'data:audio/ogg;base64,' + audio.data}/>}
          <label className="toggle"><input type="checkbox" checked={animated} onChange={e => setAnimated(e.target.checked)} disabled={busy || converting}/><span>Sticker animado</span></label>
        </div>
        <div className="right">
          <div className="card connect">
            <div className="sectionhead"><span className="step">02</span><div><h2>Vincula WhatsApp</h2><p>Conecta tu cuenta de forma local.</p></div></div>
            <div className="status"><i className={wa.status}/>{wa.detail}</div>
            {wa.status === 'online' ? <button className="secondary" disabled={busy} onClick={() => action(() => api.disconnect())}>Desconectar</button> : <>
              <label htmlFor="phone">Número internacional</label><input id="phone" type="tel" value={phone} disabled={['connecting','pairing'].includes(wa.status)} onChange={e => setPhone(e.target.value)} placeholder="+56 9 1234 5678"/>
              {wa.code && <div className="pair"><small>CÓDIGO DE VINCULACIÓN</small><strong>{wa.code}</strong><p>En WhatsApp, abre Dispositivos vinculados → Vincular un dispositivo → Vincular con número de teléfono.</p></div>}
              {['connecting','pairing'].includes(wa.status) ? <button className="secondary" onClick={() => action(() => api.disconnect())}>Cancelar</button> : <button className="secondary" disabled={!api} onClick={() => action(() => api.connect(phone))}>Conectar WhatsApp →</button>}
              <small className="hint">Si ya tienes una sesión guardada, puedes conectar sin escribir tu número.</small>
            </>}
          </div>
          <div className="card send">
            <div className="sectionhead"><span className="step">03</span><div><h2>Listo para enviar</h2><p>El destino será tu propio chat.</p></div></div>
            <ul><li className={sticker ? 'done' : ''}>Imagen WebP seleccionada</li><li className={audio ? 'done' : ''}>Audio OGG seleccionado</li><li className={wa.status === 'online' ? 'done' : ''}>WhatsApp conectado</li></ul>
            <button className="primary" disabled={!api || !sticker || !audio || wa.status !== 'online' || busy || converting} onClick={send}>{busy ? 'Enviando…' : 'Enviar sticker ✦'}</button>
            {notice && <div role="status" className={'notice ' + (notice.error ? 'error' : '')}>{notice.text}</div>}
            {!api && <div className="notice error">Abre la aplicación con npm start para acceder a WhatsApp y tus archivos.</div>}
          </div>
        </div>
      </section>
      <footer>STICKER STUDIO <span>·</span> Archivos y sesión en tu equipo</footer>
    </main>
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
