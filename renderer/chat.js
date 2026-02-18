// ── Chat System ──

(function () {
    const chatMessages = document.getElementById('chat-messages');
    const chatInput = document.getElementById('chat-input');
    const btnSendChat = document.getElementById('btn-send-chat');

    function addMessage(author, text, color, isSystem = false) {
        const msg = document.createElement('div');

        if (isSystem) {
            msg.className = 'chat-msg chat-msg-system';
            msg.textContent = text;
        } else {
            msg.className = 'chat-msg';
            msg.innerHTML = `
        <div class="chat-msg-author" style="color: ${color || '#60a5fa'}">${author}</div>
        <div class="chat-msg-text">${escapeHtml(text)}</div>
      `;
        }

        chatMessages.appendChild(msg);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function sendMessage() {
        const text = chatInput.value.trim();
        if (!text) return;

        const engine = window.cobrowseSyncEngine;
        if (!engine.sessionId) {
            window.showToast('Not in a session', 'error');
            return;
        }

        engine.sendChat(text);
        addMessage(engine.username + ' (You)', text, '#60a5fa');
        chatInput.value = '';
    }

    btnSendChat.addEventListener('click', sendMessage);
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') sendMessage();
    });

    // ── Sync Engine Events ──

    const engine = window.cobrowseSyncEngine;

    engine.on('chat-message', (data) => {
        if (data.userId === engine.userId) return; // Already added locally
        addMessage(data.username, data.message, '#a78bfa');
    });

    engine.on('user-joined', (data) => {
        addMessage(null, `${data.username} joined the session`, null, true);
    });

    engine.on('user-left', (data) => {
        addMessage(null, `${data.username} left the session`, null, true);
    });

    engine.on('session-created', () => {
        chatMessages.innerHTML = '';
        addMessage(null, 'Session started. Share the invite code to co-browse together!', null, true);
    });

    engine.on('session-joined', () => {
        chatMessages.innerHTML = '';
        addMessage(null, 'You joined the session.', null, true);
    });

    engine.on('session-left', () => {
        chatMessages.innerHTML = '';
    });
})();
