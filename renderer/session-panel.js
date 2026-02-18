// ── Session Panel Logic ──

(function () {
    const sidebar = document.getElementById('session-sidebar');
    const btnCobrowse = document.getElementById('btn-cobrowse');
    const btnCloseSidebar = document.getElementById('btn-close-sidebar');
    const btnCreateSession = document.getElementById('btn-create-session');
    const btnJoinSession = document.getElementById('btn-join-session');
    const joinCodeInput = document.getElementById('join-code-input');
    const btnLeaveSession = document.getElementById('btn-leave-session');
    const btnCopyCode = document.getElementById('btn-copy-code');
    const inviteCodeText = document.getElementById('invite-code-text');
    const sessionIndicator = document.getElementById('session-indicator');
    const noSessionView = document.getElementById('no-session');
    const activeSessionView = document.getElementById('active-session');
    const participantsList = document.getElementById('participants-list');

    const COLORS = ['#60a5fa', '#a78bfa', '#f472b6', '#34d399', '#fbbf24', '#fb923c', '#f87171', '#2dd4bf'];

    let sidebarOpen = false;

    // Generate a random username
    function generateUsername() {
        const adjectives = ['Swift', 'Bold', 'Clever', 'Bright', 'Eager', 'Keen', 'Noble', 'Quick'];
        const nouns = ['Fox', 'Hawk', 'Wolf', 'Bear', 'Lion', 'Eagle', 'Tiger', 'Falcon'];
        return adjectives[Math.floor(Math.random() * adjectives.length)] +
            nouns[Math.floor(Math.random() * nouns.length)];
    }

    const myUsername = generateUsername();

    function toggleSidebar() {
        sidebarOpen = !sidebarOpen;
        sidebar.classList.toggle('hidden', !sidebarOpen);

        // Update BrowserView bounds
        const sidebarWidth = sidebarOpen ? 320 : 0;
        window.electronAPI.updateViewBounds({ sidebarWidth });
    }

    function showActiveSession() {
        noSessionView.classList.add('hidden');
        activeSessionView.classList.remove('hidden');
        sessionIndicator.classList.remove('hidden');
        btnCobrowse.classList.add('active');
    }

    function showNoSession() {
        noSessionView.classList.remove('hidden');
        activeSessionView.classList.add('hidden');
        sessionIndicator.classList.add('hidden');
        btnCobrowse.classList.remove('active');
    }

    function renderParticipants(participants) {
        participantsList.innerHTML = '';
        participants.forEach((p, i) => {
            const color = COLORS[i % COLORS.length];
            const initials = p.username.substring(0, 2).toUpperCase();
            const isMe = p.id === window.cobrowseSyncEngine.userId;
            const role = p.isHost ? 'Host' : 'Guest';

            const el = document.createElement('div');
            el.className = 'participant-item';
            el.innerHTML = `
        <div class="participant-avatar" style="background: ${color}">${initials}</div>
        <div class="participant-info">
          <div class="participant-name">${p.username}${isMe ? ' (You)' : ''}</div>
          <div class="participant-role">${role}</div>
        </div>
      `;
            participantsList.appendChild(el);
        });
    }

    // ── Event Handlers ──

    btnCobrowse.addEventListener('click', toggleSidebar);
    btnCloseSidebar.addEventListener('click', toggleSidebar);

    btnCreateSession.addEventListener('click', async () => {
        try {
            btnCreateSession.textContent = 'Connecting...';
            btnCreateSession.disabled = true;

            await window.cobrowseSyncEngine.connect();
            window.cobrowseSyncEngine.createSession(myUsername);
        } catch (e) {
            window.showToast('Failed to connect to server. Run: npm run dev:server', 'error');
            btnCreateSession.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        Start Session
      `;
            btnCreateSession.disabled = false;
        }
    });

    btnJoinSession.addEventListener('click', async () => {
        const code = joinCodeInput.value.trim().toUpperCase();
        if (!code) {
            window.showToast('Please enter an invite code', 'error');
            return;
        }
        try {
            await window.cobrowseSyncEngine.connect();
            window.cobrowseSyncEngine.joinSession(code, myUsername);
        } catch (e) {
            window.showToast('Failed to connect to server. Run: npm run dev:server', 'error');
        }
    });

    joinCodeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') btnJoinSession.click();
    });

    btnLeaveSession.addEventListener('click', () => {
        window.cobrowseSyncEngine.leaveSession();
    });

    btnCopyCode.addEventListener('click', () => {
        navigator.clipboard.writeText(inviteCodeText.textContent).then(() => {
            window.showToast('Invite code copied!', 'success');
        });
    });

    // ── Sync Engine Events ──

    const engine = window.cobrowseSyncEngine;

    engine.on('session-created', (data) => {
        inviteCodeText.textContent = data.inviteCode;
        renderParticipants(data.participants);
        showActiveSession();
        window.showToast('Session started! Share the invite code.', 'success');

        btnCreateSession.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      Start Session
    `;
        btnCreateSession.disabled = false;
    });

    engine.on('session-joined', (data) => {
        inviteCodeText.textContent = data.inviteCode;
        renderParticipants(data.participants);
        showActiveSession();
        window.showToast('Joined co-browse session!', 'success');
    });

    engine.on('user-joined', (data) => {
        renderParticipants(data.participants);
        window.showToast(`${data.username} joined the session`, 'info');
    });

    engine.on('user-left', (data) => {
        renderParticipants(data.participants);
        window.showToast(`${data.username} left the session`, 'info');
    });

    engine.on('session-left', () => {
        showNoSession();
        window.showToast('Left the session', 'info');
        participantsList.innerHTML = '';
        joinCodeInput.value = '';
    });

    engine.on('error', (msg) => {
        window.showToast(msg, 'error');
    });

    engine.on('disconnected', () => {
        if (engine.sessionId) {
            showNoSession();
            engine.sessionId = null;
            engine.isHost = false;
            window.showToast('Disconnected from server', 'error');
        }
    });
})();
