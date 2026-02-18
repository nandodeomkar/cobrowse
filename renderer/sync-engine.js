// ── CoBrowse Sync Engine ──
// Manages real-time synchronization between co-browsing participants

(function () {
    const SERVER_URL = 'https://petiolar-aleena-drowsily.ngrok-free.dev';

    class SyncEngine {
        constructor() {
            this.socket = null;
            this.sessionId = null;
            this.userId = null;
            this.username = null;
            this.isHost = false;
            this.connected = false;
            this.participants = [];
            this.listeners = {};
        }

        connect() {
            if (this.socket) return;

            // Dynamically load socket.io client, bypassing the ngrok browser interstitial
            return new Promise((resolve, reject) => {
                fetch(SERVER_URL + '/socket.io/socket.io.js', {
                    headers: { 'ngrok-skip-browser-warning': '1' }
                })
                .then(res => {
                    if (!res.ok) throw new Error('Failed to fetch socket.io client: ' + res.status);
                    return res.text();
                })
                .then(code => {
                    const script = document.createElement('script');
                    script.textContent = code;
                    document.head.appendChild(script);

                    this.socket = io(SERVER_URL, {
                        transports: ['websocket', 'polling'],
                        reconnection: true,
                        reconnectionDelay: 1000,
                        extraHeaders: { 'ngrok-skip-browser-warning': '1' },
                    });

                    this.socket.on('connect', () => {
                        this.connected = true;
                        this.userId = this.socket.id;
                        console.log('[CoBrowse] Connected to server:', this.userId);
                        this.emit('connected');
                        resolve();
                    });

                    this.socket.on('disconnect', () => {
                        this.connected = false;
                        console.log('[CoBrowse] Disconnected from server');
                        this.stopDriftCorrection();
                        this.emit('disconnected');
                    });

                    this.socket.on('connect_error', (err) => {
                        console.error('[CoBrowse] Connection error:', err.message);
                        this.emit('error', 'Failed to connect to co-browse server. Make sure the server is running.');
                        reject(err);
                    });

                    // Session events
                    this.socket.on('session-created', (data) => {
                        this.sessionId = data.sessionId;
                        this.isHost = true;
                        this.participants = data.participants;
                        console.log('[CoBrowse] Session created:', data.sessionId);
                        this.emit('session-created', data);
                        this.startDriftCorrection();
                    });

                    this.socket.on('session-joined', (data) => {
                        this.sessionId = data.sessionId;
                        this.participants = data.participants;
                        console.log('[CoBrowse] Joined session:', data.sessionId);
                        this.emit('session-joined', data);
                    });

                    this.socket.on('session-error', (data) => {
                        console.error('[CoBrowse] Session error:', data.message);
                        this.emit('error', data.message);
                    });

                    this.socket.on('user-joined', (data) => {
                        this.participants = data.participants;
                        this.emit('user-joined', data);
                    });

                    this.socket.on('user-left', (data) => {
                        this.participants = data.participants;
                        this.emit('user-left', data);
                    });

                    // Sync events from other participants
                    this.socket.on('sync-navigate', (data) => {
                        if (!this.isHost) {
                            window.electronAPI.syncNavigate(data.url);
                        }
                        this.emit('sync-navigate', data);
                    });

                    this.socket.on('sync-scroll', (data) => {
                        if (!this.isHost) {
                            window.electronAPI.syncSetScroll(data);
                        }
                        this.emit('sync-scroll', data);
                    });

                    this.socket.on('sync-cursor', (data) => {
                        this.emit('sync-cursor', data);
                    });

                    this.socket.on('sync-click', (data) => {
                        this.emit('sync-click', data);
                    });

                    this.socket.on('sync-play',        (data) => { if (!this.isHost) window.electronAPI.syncSetVideoPlay(data); });
                    this.socket.on('sync-pause',       (data) => { if (!this.isHost) window.electronAPI.syncSetVideoPause(data); });
                    this.socket.on('sync-seek',        (data) => { if (!this.isHost) window.electronAPI.syncSetVideoSeek(data); });
                    this.socket.on('sync-video-state', (data) => { if (!this.isHost) window.electronAPI.syncSetVideoState(data); });

                    // Chat
                    this.socket.on('chat-message', (data) => {
                        this.emit('chat-message', data);
                    });

                    // Session state sync (when guest joins, host sends current state)
                    this.socket.on('request-state', () => {
                        if (this.isHost) {
                            Promise.all([
                                window.electronAPI.getCurrentUrl(),
                                window.electronAPI.getVideoState(),
                            ]).then(([url, videoState]) => {
                                this.socket.emit('sync-state', { url, videoState: videoState || null });
                            });
                        }
                    });

                    this.socket.on('sync-state', (data) => {
                        if (!this.isHost && data.url) {
                            window.electronAPI.syncNavigate(data.url);
                        }
                        if (!this.isHost && data.videoState && !data.videoState.ended) {
                            setTimeout(() => {
                                window.electronAPI.syncSetVideoState(data.videoState);
                            }, 2500);
                        }
                    });
                })
                .catch(err => {
                    reject(err);
                });
            });
        }

        createSession(username) {
            this.username = username || 'User';
            this.socket.emit('create-session', { username: this.username });
        }

        joinSession(sessionId, username) {
            this.username = username || 'User';
            this.socket.emit('join-session', { sessionId, username: this.username });
        }

        leaveSession() {
            if (this.socket && this.sessionId) {
                this.socket.emit('leave-session', { sessionId: this.sessionId });
                this.sessionId = null;
                this.isHost = false;
                this.participants = [];
                this.stopDriftCorrection();
                this.emit('session-left');
            }
        }

        sendNavigation(url) {
            if (this.socket && this.sessionId) {
                this.socket.emit('sync-navigate', {
                    sessionId: this.sessionId,
                    url: url,
                    userId: this.userId,
                    username: this.username,
                });
            }
        }

        sendScroll(data) {
            if (this.socket && this.sessionId) {
                this.socket.emit('sync-scroll', {
                    sessionId: this.sessionId,
                    ...data,
                    userId: this.userId,
                });
            }
        }

        sendCursor(data) {
            if (this.socket && this.sessionId) {
                this.socket.emit('sync-cursor', {
                    sessionId: this.sessionId,
                    ...data,
                    userId: this.userId,
                    username: this.username,
                });
            }
        }

        sendClick(data) {
            if (this.socket && this.sessionId) {
                this.socket.emit('sync-click', {
                    sessionId: this.sessionId,
                    ...data,
                    userId: this.userId,
                    username: this.username,
                });
            }
        }

        sendChat(message) {
            if (this.socket && this.sessionId) {
                this.socket.emit('chat-message', {
                    sessionId: this.sessionId,
                    message: message,
                    username: this.username,
                    userId: this.userId,
                });
            }
        }

        sendVideoPlay(data)  { if (this.isHost && this.socket && this.sessionId) this.socket.emit('sync-play',  { sessionId: this.sessionId, currentTime: data.currentTime }); }
        sendVideoPause(data) { if (this.isHost && this.socket && this.sessionId) this.socket.emit('sync-pause', { sessionId: this.sessionId, currentTime: data.currentTime }); }
        sendVideoSeek(data)  { if (this.isHost && this.socket && this.sessionId) this.socket.emit('sync-seek',  { sessionId: this.sessionId, currentTime: data.currentTime }); }

        startDriftCorrection() {
            this._driftInterval = setInterval(async () => {
                if (!this.socket || !this.sessionId) return;
                const state = await window.electronAPI.getVideoState();
                if (state && !state.ended) {
                    this.socket.emit('sync-video-state', { sessionId: this.sessionId, ...state });
                }
            }, 5000);
        }

        stopDriftCorrection() {
            clearInterval(this._driftInterval);
        }

        // Simple event emitter
        on(event, callback) {
            if (!this.listeners[event]) this.listeners[event] = [];
            this.listeners[event].push(callback);
        }

        emit(event, data) {
            if (this.listeners[event]) {
                this.listeners[event].forEach(cb => cb(data));
            }
        }

        destroy() {
            if (this.socket) {
                this.socket.disconnect();
                this.socket = null;
            }
        }
    }

    // Create global instance
    window.cobrowseSyncEngine = new SyncEngine();

    // Wire up content events to sync engine
    window.electronAPI.onContentScroll((data) => {
        if (window.cobrowseSyncEngine.isHost && window.cobrowseSyncEngine.sessionId) {
            window.cobrowseSyncEngine.sendScroll(data);
        }
    });

    window.electronAPI.onContentCursor((data) => {
        if (window.cobrowseSyncEngine.sessionId) {
            window.cobrowseSyncEngine.sendCursor(data);
        }
    });

    window.electronAPI.onContentClick((data) => {
        if (window.cobrowseSyncEngine.sessionId) {
            window.cobrowseSyncEngine.sendClick(data);
        }
    });

    window.electronAPI.onContentVideoPlay( (data) => window.cobrowseSyncEngine.sendVideoPlay(data));
    window.electronAPI.onContentVideoPause((data) => window.cobrowseSyncEngine.sendVideoPause(data));
    window.electronAPI.onContentVideoSeek( (data) => window.cobrowseSyncEngine.sendVideoSeek(data));
})();
