const { contextBridge, ipcRenderer } = require('electron');

// This preload runs inside the BrowserView (the actual web content)
// It captures scroll, cursor, and click events and forwards them to main process

let scrollThrottle = null;
let cursorThrottle = null;

window.addEventListener('scroll', () => {
    if (!scrollThrottle) {
        scrollThrottle = setTimeout(() => {
            ipcRenderer.send('content-scroll', {
                x: window.scrollX,
                y: window.scrollY,
                maxX: document.documentElement.scrollWidth - window.innerWidth,
                maxY: document.documentElement.scrollHeight - window.innerHeight,
            });
            scrollThrottle = null;
        }, 66); // ~15fps
    }
}, { passive: true });

window.addEventListener('mousemove', (e) => {
    if (!cursorThrottle) {
        cursorThrottle = setTimeout(() => {
            ipcRenderer.send('content-cursor', {
                x: e.clientX / window.innerWidth,  // normalized 0-1
                y: e.clientY / window.innerHeight, // normalized 0-1
                pageX: e.pageX,
                pageY: e.pageY,
            });
            cursorThrottle = null;
        }, 33); // ~30fps
    }
}, { passive: true });

window.addEventListener('click', (e) => {
    ipcRenderer.send('content-click', {
        x: e.clientX / window.innerWidth,
        y: e.clientY / window.innerHeight,
        pageX: e.pageX,
        pageY: e.pageY,
    });
});

// Listen for scroll commands from sync engine (for guests)
ipcRenderer.on('set-scroll', (_, data) => {
    window.scrollTo(data.x, data.y);
});

// ── Video Sync ──

let isApplyingRemote = false;
let trackedVideo = null;

function throttle(fn, delay) {
    let timer = null;
    return function (...args) {
        if (!timer) {
            timer = setTimeout(() => {
                fn.apply(this, args);
                timer = null;
            }, delay);
        }
    };
}

function onVideoPlay() {
    if (isApplyingRemote) return;
    ipcRenderer.send('content-video-play', { currentTime: trackedVideo.currentTime });
}

function onVideoPause() {
    if (isApplyingRemote || trackedVideo.ended) return;
    ipcRenderer.send('content-video-pause', { currentTime: trackedVideo.currentTime });
}

const onVideoSeeked = throttle(() => {
    if (isApplyingRemote) return;
    ipcRenderer.send('content-video-seek', { currentTime: trackedVideo.currentTime });
}, 200);

function attachVideoListeners(video) {
    if (trackedVideo) {
        trackedVideo.removeEventListener('play', onVideoPlay);
        trackedVideo.removeEventListener('pause', onVideoPause);
        trackedVideo.removeEventListener('seeked', onVideoSeeked);
    }
    trackedVideo = video;
    trackedVideo.addEventListener('play', onVideoPlay);
    trackedVideo.addEventListener('pause', onVideoPause);
    trackedVideo.addEventListener('seeked', onVideoSeeked);
}

setInterval(() => {
    const v = document.querySelector('video');
    if (v && v !== trackedVideo) {
        attachVideoListeners(v);
    }
}, 500);

function applyRemote(fn) {
    isApplyingRemote = true;
    Promise.resolve(fn()).finally(() => setTimeout(() => { isApplyingRemote = false; }, 150));
}

ipcRenderer.on('set-video-play', (_, d) => {
    if (!trackedVideo) return;
    applyRemote(() => {
        if (Math.abs(trackedVideo.currentTime - d.currentTime) > 0.5) {
            trackedVideo.currentTime = d.currentTime;
        }
        return trackedVideo.play();
    });
});

ipcRenderer.on('set-video-pause', (_, d) => {
    if (!trackedVideo) return;
    applyRemote(() => {
        trackedVideo.pause();
        trackedVideo.currentTime = d.currentTime;
    });
});

ipcRenderer.on('set-video-seek', (_, d) => {
    if (!trackedVideo) return;
    applyRemote(() => {
        trackedVideo.currentTime = d.currentTime;
    });
});

ipcRenderer.on('set-video-state', (_, d) => {
    if (!trackedVideo) return;
    applyRemote(() => {
        if (Math.abs(trackedVideo.currentTime - d.currentTime) > 1) {
            trackedVideo.currentTime = d.currentTime;
        }
        if (d.paused && !trackedVideo.paused) {
            trackedVideo.pause();
        } else if (!d.paused && trackedVideo.paused) {
            return trackedVideo.play();
        }
    });
});
