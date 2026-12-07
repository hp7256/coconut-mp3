// 광고 등록 창에서 쓸 수 있는 기능 목록

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('adm', {
    load: () => ipcRenderer.invoke('adm:load'),
    save: (list, notice, uploads) => ipcRenderer.invoke('adm:save', list, notice, uploads),
    pick: (kind) => ipcRenderer.invoke('adm:pick', kind),
    newId: () => ipcRenderer.invoke('adm:new-id'),
    link: (url) => ipcRenderer.send('adm:link', url),
    dirty: (on) => ipcRenderer.send('adm:dirty', !!on)
});
