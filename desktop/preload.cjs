const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('studio', {
  state: () => ipcRenderer.invoke('wa:state'),
  connect: phone => ipcRenderer.invoke('wa:connect', phone),
  disconnect: () => ipcRenderer.invoke('wa:disconnect'),
  pick: type => ipcRenderer.invoke('file:pick', type),
  ffmpegStatus: () => ipcRenderer.invoke('ffmpeg:status'),
  installFFmpeg: () => ipcRenderer.invoke('ffmpeg:install'),
  importVideo: duration => ipcRenderer.invoke('video:import', duration),
  onConversionProgress: callback => {
    const listener = (_, value) => callback(value);
    ipcRenderer.on('video:progress', listener);
    return () => ipcRenderer.removeListener('video:progress', listener);
  },
  send: animated => ipcRenderer.invoke('sticker:send', animated),
  onState: callback => {
    const listener = (_, value) => callback(value);
    ipcRenderer.on('wa:state', listener);
    return () => ipcRenderer.removeListener('wa:state', listener);
  }
});
