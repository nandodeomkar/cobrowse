// ── Cursor Overlay ──
// Renders remote participants' cursors and click indicators

(function () {
    const overlay = document.getElementById('cursor-overlay');
    const cursors = {};

    const COLORS = ['#60a5fa', '#a78bfa', '#f472b6', '#34d399', '#fbbf24', '#fb923c', '#f87171', '#2dd4bf'];
    let colorIndex = 0;

    function getColor(userId) {
        if (!cursors[userId]) return COLORS[colorIndex++ % COLORS.length];
        return cursors[userId].color;
    }

    function getOrCreateCursor(userId, username) {
        if (cursors[userId]) return cursors[userId];

        const color = COLORS[colorIndex++ % COLORS.length];

        const el = document.createElement('div');
        el.className = 'remote-cursor';

        const pointer = document.createElement('div');
        pointer.className = 'cursor-pointer';
        pointer.style.borderTopColor = color;

        const label = document.createElement('div');
        label.className = 'cursor-label';
        label.style.background = color;
        label.textContent = username || 'User';

        el.appendChild(pointer);
        el.appendChild(label);
        overlay.appendChild(el);

        cursors[userId] = { el, color, timeout: null };
        return cursors[userId];
    }

    function removeCursor(userId) {
        if (cursors[userId]) {
            cursors[userId].el.remove();
            delete cursors[userId];
        }
    }

    // ── Sync Engine Events ──

    const engine = window.cobrowseSyncEngine;

    engine.on('sync-cursor', (data) => {
        if (data.userId === engine.userId) return; // Don't show own cursor
        const cursor = getOrCreateCursor(data.userId, data.username);

        // Convert normalized coords to overlay pixel coords
        const overlayRect = overlay.getBoundingClientRect();
        const x = data.x * overlayRect.width;
        const y = data.y * overlayRect.height;

        cursor.el.style.left = x + 'px';
        cursor.el.style.top = y + 'px';
        cursor.el.style.display = 'block';

        // Auto-hide cursor after 5s of inactivity
        clearTimeout(cursor.timeout);
        cursor.timeout = setTimeout(() => {
            cursor.el.style.display = 'none';
        }, 5000);
    });

    engine.on('sync-click', (data) => {
        if (data.userId === engine.userId) return;
        const cursor = getOrCreateCursor(data.userId, data.username);

        const overlayRect = overlay.getBoundingClientRect();
        const x = data.x * overlayRect.width;
        const y = data.y * overlayRect.height;

        // Create ripple
        const ripple = document.createElement('div');
        ripple.className = 'click-ripple';
        ripple.style.left = x + 'px';
        ripple.style.top = y + 'px';
        ripple.style.borderColor = cursor.color;
        overlay.appendChild(ripple);
        setTimeout(() => ripple.remove(), 600);
    });

    engine.on('user-left', (data) => {
        if (data.userId) removeCursor(data.userId);
    });

    engine.on('session-left', () => {
        Object.keys(cursors).forEach(removeCursor);
        colorIndex = 0;
    });
})();
