// ── CoBrowse Signaling Server ──

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
    },
});

// ── Session Store ──
const sessions = new Map();

function generateInviteCode() {
    // Generate a 6-character alphanumeric code
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No I, O, 0, 1 to avoid confusion
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
}

io.on('connection', (socket) => {
    console.log(`[Server] Client connected: ${socket.id}`);

    // ── Create Session ──
    socket.on('create-session', (data) => {
        const inviteCode = generateInviteCode();
        const session = {
            id: uuidv4(),
            inviteCode: inviteCode,
            hostId: socket.id,
            participants: [{
                id: socket.id,
                username: data.username || 'Host',
                isHost: true,
            }],
            createdAt: Date.now(),
        };

        sessions.set(inviteCode, session);
        socket.join(inviteCode);

        console.log(`[Server] Session created: ${inviteCode} by ${data.username}`);

        socket.emit('session-created', {
            sessionId: inviteCode,
            inviteCode: inviteCode,
            participants: session.participants,
        });
    });

    // ── Join Session ──
    socket.on('join-session', (data) => {
        const code = data.sessionId.toUpperCase();
        const session = sessions.get(code);

        if (!session) {
            socket.emit('session-error', { message: `Session "${code}" not found. Check the invite code.` });
            return;
        }

        // Check if already in session
        if (session.participants.find(p => p.id === socket.id)) {
            socket.emit('session-error', { message: 'You are already in this session.' });
            return;
        }

        const participant = {
            id: socket.id,
            username: data.username || 'Guest',
            isHost: false,
        };

        session.participants.push(participant);
        socket.join(code);

        console.log(`[Server] ${data.username} joined session: ${code}`);

        // Notify the joiner
        socket.emit('session-joined', {
            sessionId: code,
            inviteCode: code,
            participants: session.participants,
        });

        // Notify others
        socket.to(code).emit('user-joined', {
            userId: socket.id,
            username: participant.username,
            participants: session.participants,
        });

        // Request current state from host
        const hostSocket = io.sockets.sockets.get(session.hostId);
        if (hostSocket) {
            hostSocket.emit('request-state');
        }
    });

    // ── Leave Session ──
    socket.on('leave-session', (data) => {
        leaveSession(socket, data.sessionId);
    });

    // ── Sync Events ──
    socket.on('sync-navigate', (data) => {
        socket.to(data.sessionId).emit('sync-navigate', data);
    });

    socket.on('sync-scroll', (data) => {
        socket.to(data.sessionId).emit('sync-scroll', data);
    });

    socket.on('sync-cursor', (data) => {
        socket.to(data.sessionId).emit('sync-cursor', data);
    });

    socket.on('sync-click', (data) => {
        socket.to(data.sessionId).emit('sync-click', data);
    });

    socket.on('sync-play',        (data) => socket.to(data.sessionId).emit('sync-play',        data));
    socket.on('sync-pause',       (data) => socket.to(data.sessionId).emit('sync-pause',       data));
    socket.on('sync-seek',        (data) => socket.to(data.sessionId).emit('sync-seek',        data));
    socket.on('sync-video-state', (data) => socket.to(data.sessionId).emit('sync-video-state', data));

    socket.on('sync-state', (data) => {
        // Broadcast state to all guests when a new user joins
        for (const [code, session] of sessions) {
            if (session.hostId === socket.id) {
                socket.to(code).emit('sync-state', data);
                break;
            }
        }
    });

    // ── Chat ──
    socket.on('chat-message', (data) => {
        socket.to(data.sessionId).emit('chat-message', data);
    });

    // ── Disconnect ──
    socket.on('disconnect', () => {
        console.log(`[Server] Client disconnected: ${socket.id}`);

        // Remove from all sessions
        for (const [code, session] of sessions) {
            const idx = session.participants.findIndex(p => p.id === socket.id);
            if (idx !== -1) {
                leaveSession(socket, code);
            }
        }
    });
});

function leaveSession(socket, code) {
    const session = sessions.get(code);
    if (!session) return;

    const participant = session.participants.find(p => p.id === socket.id);
    if (!participant) return;

    session.participants = session.participants.filter(p => p.id !== socket.id);
    socket.leave(code);

    console.log(`[Server] ${participant.username} left session: ${code}`);

    // Notify others
    socket.to(code).emit('user-left', {
        userId: socket.id,
        username: participant.username,
        participants: session.participants,
    });

    // If host left or no participants, clean up session
    if (session.participants.length === 0 || socket.id === session.hostId) {
        // Notify remaining participants
        if (socket.id === session.hostId && session.participants.length > 0) {
            io.to(code).emit('session-error', { message: 'The host has ended the session.' });
        }
        sessions.delete(code);
        console.log(`[Server] Session ${code} ended`);
    }
}

// ── Health Check ──
app.get('/', (req, res) => {
    res.json({
        status: 'ok',
        activeSessions: sessions.size,
        connectedClients: io.engine.clientsCount,
    });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`\n  ┌──────────────────────────────────────┐`);
    console.log(`  │  CoBrowse Signaling Server           │`);
    console.log(`  │  Running on http://localhost:${PORT}     │`);
    console.log(`  └──────────────────────────────────────┘\n`);
});
