// 광고 등록 창에서 쓸 수 있는 기능 목록

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('adm', {
    tokenHas: () => ipcRenderer.invoke('adm:token-has'),
    tokenSet: (tok) => ipcRenderer.invoke('adm:token-set', tok),
    tokenClear: () => ipcRenderer.invoke('adm:token-clear'),
    load: () => ipcRenderer.invoke('adm:load'),
    save: (list, uploads) => ipcRenderer.invoke('adm:save', list, uploads),
    pick: (kind) => ipcRenderer.invoke('adm:pick', kind),
    newId: () => ipcRenderer.invoke('adm:new-id'),
    link: (url) => ipcRenderer.send('adm:link', url),
    dirty: (on) => ipcRenderer.send('adm:dirty', !!on)
});
