// ── CoBrowse Browser Logic ──

(function () {
    const urlBar = document.getElementById('url-bar');
    const btnBack = document.getElementById('btn-back');
    const btnForward = document.getElementById('btn-forward');
    const btnReload = document.getElementById('btn-reload');
    const reloadIcon = document.getElementById('reload-icon');
    const stopIcon = document.getElementById('stop-icon');
    const loadingBar = document.getElementById('loading-bar');

    // Window controls
    document.getElementById('btn-minimize').addEventListener('click', () => window.electronAPI.minimize());
    document.getElementById('btn-maximize').addEventListener('click', () => window.electronAPI.maximize());
    document.getElementById('btn-close').addEventListener('click', () => window.electronAPI.close());

    // Navigation
    btnBack.addEventListener('click', () => window.electronAPI.goBack());
    btnForward.addEventListener('click', () => window.electronAPI.goForward());

    let isLoading = false;
    btnReload.addEventListener('click', () => {
        window.electronAPI.reload();
    });

    // URL bar submit
    urlBar.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const url = urlBar.value.trim();
            if (url) {
                window.electronAPI.navigate(url);
                urlBar.blur();
            }
        }
    });

    // Select all on focus
    urlBar.addEventListener('focus', () => {
        setTimeout(() => urlBar.select(), 50);
    });

    // Listen for URL changes from main process
    window.electronAPI.onUrlChange((url) => {
        urlBar.value = url;
        // Notify sync engine of navigation
        if (window.cobrowseSyncEngine && window.cobrowseSyncEngine.isHost) {
            window.cobrowseSyncEngine.sendNavigation(url);
        }
    });

    window.electronAPI.onTitleChange((title) => {
        document.title = title ? `${title} — CoBrowse` : 'CoBrowse';
    });

    window.electronAPI.onLoadingState((loading) => {
        isLoading = loading;
        if (loading) {
            loadingBar.classList.add('active');
            reloadIcon.style.display = 'none';
            stopIcon.style.display = '';
        } else {
            loadingBar.classList.remove('active');
            reloadIcon.style.display = '';
            stopIcon.style.display = 'none';
        }
    });

    window.electronAPI.onNavigationState((state) => {
        btnBack.disabled = !state.canGoBack;
        btnForward.disabled = !state.canGoForward;
    });

    // ── Toast System ──
    window.showToast = function (message, type = 'info', duration = 3000) {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    };
})();
