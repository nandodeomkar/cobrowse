const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // Navigation
    navigate: (url) => ipcRenderer.send('navigate', url),
    goBack: () => ipcRenderer.send('go-back'),
    goForward: () => ipcRenderer.send('go-forward'),
    reload: () => ipcRenderer.send('reload'),
    getCurrentUrl: () => ipcRenderer.invoke('get-current-url'),

    // URL/title change listeners
    onUrlChange: (callback) => ipcRenderer.on('url-changed', (_, url) => callback(url)),
    onTitleChange: (callback) => ipcRenderer.on('title-changed', (_, title) => callback(title)),
    onLoadingState: (callback) => ipcRenderer.on('loading-state', (_, loading) => callback(loading)),
    onNavigationState: (callback) => ipcRenderer.on('navigation-state', (_, state) => callback(state)),

    // Window controls
    minimize: () => ipcRenderer.send('window-minimize'),
    maximize: () => ipcRenderer.send('window-maximize'),
    close: () => ipcRenderer.send('window-close'),

    // Co-browse sync
    syncNavigate: (url) => ipcRenderer.send('sync-navigate', url),
    syncSetScroll: (data) => ipcRenderer.send('sync-set-scroll', data),
    syncSetVideoPlay:  (data) => ipcRenderer.send('sync-set-video-play',  data),
    syncSetVideoPause: (data) => ipcRenderer.send('sync-set-video-pause', data),
    syncSetVideoSeek:  (data) => ipcRenderer.send('sync-set-video-seek',  data),
    syncSetVideoState: (data) => ipcRenderer.send('sync-set-video-state', data),
    getVideoState:     ()     => ipcRenderer.invoke('get-video-state'),
    updateViewBounds: (data) => ipcRenderer.send('update-view-bounds', data),

    // Content event listeners (from BrowserView content-preload)
    onContentScroll: (callback) => ipcRenderer.on('content-scroll', (_, data) => callback(data)),
    onContentCursor: (callback) => ipcRenderer.on('content-cursor', (_, data) => callback(data)),
    onContentClick: (callback) => ipcRenderer.on('content-click', (_, data) => callback(data)),
    onContentVideoPlay:  (cb) => ipcRenderer.on('content-video-play',  (_, d) => cb(d)),
    onContentVideoPause: (cb) => ipcRenderer.on('content-video-pause', (_, d) => cb(d)),
    onContentVideoSeek:  (cb) => ipcRenderer.on('content-video-seek',  (_, d) => cb(d)),
});
