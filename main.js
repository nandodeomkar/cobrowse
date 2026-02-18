const { app, BrowserWindow, BrowserView, ipcMain, session } = require('electron');
const path = require('path');

let mainWindow = null;
let browserView = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 800,
        minHeight: 600,
        frame: false,
        backgroundColor: '#0a0a0f',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

    // Create BrowserView for web content
    browserView = new BrowserView({
        webPreferences: {
            preload: path.join(__dirname, 'content-preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    mainWindow.setBrowserView(browserView);

    // Position BrowserView below the toolbar
    const TOOLBAR_HEIGHT = 88;
    const updateBounds = () => {
        if (mainWindow && browserView) {
            const bounds = mainWindow.getContentBounds();
            browserView.setBounds({
                x: 0,
                y: TOOLBAR_HEIGHT,
                width: bounds.width,
                height: bounds.height - TOOLBAR_HEIGHT,
            });
        }
    };

    mainWindow.on('resize', updateBounds);
    mainWindow.on('maximize', () => setTimeout(updateBounds, 50));
    mainWindow.on('unmaximize', () => setTimeout(updateBounds, 50));

    // Initial bounds
    updateBounds();

    // Load default page
    browserView.webContents.loadURL('https://www.google.com');

    // Track URL changes
    browserView.webContents.on('did-navigate', (event, url) => {
        mainWindow.webContents.send('url-changed', url);
        mainWindow.webContents.send('navigation-state', {
            canGoBack: browserView.webContents.canGoBack(),
            canGoForward: browserView.webContents.canGoForward(),
        });
    });

    browserView.webContents.on('did-navigate-in-page', (event, url) => {
        mainWindow.webContents.send('url-changed', url);
    });

    browserView.webContents.on('page-title-updated', (event, title) => {
        mainWindow.webContents.send('title-changed', title);
    });

    browserView.webContents.on('did-start-loading', () => {
        mainWindow.webContents.send('loading-state', true);
    });

    browserView.webContents.on('did-stop-loading', () => {
        mainWindow.webContents.send('loading-state', false);
    });

    // New window requests (e.g. target="_blank") open in same view
    browserView.webContents.setWindowOpenHandler(({ url }) => {
        browserView.webContents.loadURL(url);
        return { action: 'deny' };
    });
}

// ── IPC Handlers ──

ipcMain.on('navigate', (event, url) => {
    if (browserView) {
        let fullUrl = url;
        if (!/^https?:\/\//i.test(url) && !/^file:\/\//i.test(url)) {
            // Check if it looks like a URL or a search query
            if (/^[a-zA-Z0-9][\w.-]*\.[a-zA-Z]{2,}/.test(url)) {
                fullUrl = 'https://' + url;
            } else {
                fullUrl = 'https://www.google.com/search?q=' + encodeURIComponent(url);
            }
        }
        browserView.webContents.loadURL(fullUrl);
    }
});

ipcMain.on('go-back', () => {
    if (browserView && browserView.webContents.canGoBack()) {
        browserView.webContents.goBack();
    }
});

ipcMain.on('go-forward', () => {
    if (browserView && browserView.webContents.canGoForward()) {
        browserView.webContents.goForward();
    }
});

ipcMain.on('reload', () => {
    if (browserView) {
        browserView.webContents.reload();
    }
});

ipcMain.on('window-minimize', () => {
    if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-maximize', () => {
    if (mainWindow) {
        if (mainWindow.isMaximized()) {
            mainWindow.unmaximize();
        } else {
            mainWindow.maximize();
        }
    }
});

ipcMain.on('window-close', () => {
    if (mainWindow) mainWindow.close();
});

ipcMain.handle('get-current-url', () => {
    if (browserView) {
        return browserView.webContents.getURL();
    }
    return '';
});

ipcMain.handle('get-video-state', async () => {
    if (!browserView) return null;
    try {
        return await browserView.webContents.executeJavaScript(`
            (function() {
                const v = document.querySelector('video');
                return v ? { currentTime: v.currentTime, paused: v.paused, ended: v.ended } : null;
            })()`);
    } catch { return null; }
});

// ── Co-Browse Sync Handlers ──

// Relay scroll commands from sync engine to content
ipcMain.on('sync-set-scroll', (event, data) => {
    if (browserView) {
        browserView.webContents.send('set-scroll', data);
    }
});

ipcMain.on('sync-set-video-play',  (_, data) => { if (browserView) browserView.webContents.send('set-video-play',  data); });
ipcMain.on('sync-set-video-pause', (_, data) => { if (browserView) browserView.webContents.send('set-video-pause', data); });
ipcMain.on('sync-set-video-seek',  (_, data) => { if (browserView) browserView.webContents.send('set-video-seek',  data); });
ipcMain.on('sync-set-video-state', (_, data) => { if (browserView) browserView.webContents.send('set-video-state', data); });

// Relay navigation commands from sync engine
ipcMain.on('sync-navigate', (event, url) => {
    if (browserView) {
        browserView.webContents.loadURL(url);
    }
});

// Forward content events (scroll, cursor, click) from content-preload to renderer
ipcMain.on('content-scroll', (event, data) => {
    if (mainWindow) {
        mainWindow.webContents.send('content-scroll', data);
    }
});

ipcMain.on('content-cursor', (event, data) => {
    if (mainWindow) {
        mainWindow.webContents.send('content-cursor', data);
    }
});

ipcMain.on('content-click', (event, data) => {
    if (mainWindow) {
        mainWindow.webContents.send('content-click', data);
    }
});

ipcMain.on('content-video-play',  (_, data) => { if (mainWindow) mainWindow.webContents.send('content-video-play',  data); });
ipcMain.on('content-video-pause', (_, data) => { if (mainWindow) mainWindow.webContents.send('content-video-pause', data); });
ipcMain.on('content-video-seek',  (_, data) => { if (mainWindow) mainWindow.webContents.send('content-video-seek',  data); });

// Update BrowserView bounds when sidebar toggles
ipcMain.on('update-view-bounds', (event, { sidebarWidth }) => {
    if (mainWindow && browserView) {
        const TOOLBAR_HEIGHT = 88;
        const bounds = mainWindow.getContentBounds();
        browserView.setBounds({
            x: 0,
            y: TOOLBAR_HEIGHT,
            width: bounds.width - sidebarWidth,
            height: bounds.height - TOOLBAR_HEIGHT,
        });
    }
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    app.quit();
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});
