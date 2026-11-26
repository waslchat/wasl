// وصل — خادم محادثة فوري
// Express يقدّم الواجهة + Socket.IO للرسائل اللحظية
'use strict';

const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const MAX_NAME_LEN = 30;
const MAX_MSG_LEN = 1000;
const HISTORY_LIMIT = 200;

// الحالة في الذاكرة: لكل غرفة رسائلها وأعضاؤها
const rooms = new Map(); // name -> { messages: [], members: Map(socketId -> userName) }

function getRoom(name) {
  if (!rooms.has(name)) rooms.set(name, { messages: [], members: new Map() });
  return rooms.get(name);
}

function sanitizeText(s, max) {
  if (typeof s !== 'string') return '';
  // إزالة محارف التحكم غير المرئية مع الإبقاء على السطر الجديد والتاب
  let out = '';
  for (const ch of s) {
    const code = ch.codePointAt(0);
    if (code >= 32 || ch === '\n' || ch === '\t') out += ch;
  }
  return out.trim().slice(0, max);
}

function roomMembers(room) {
  return [...room.members.values()];
}

function trimHistory(room) {
  if (room.messages.length > HISTORY_LIMIT) {
    room.messages = room.messages.slice(-HISTORY_LIMIT);
  }
}

function createApp() {
  const app = express();
  app.use(express.static(path.join(__dirname, 'public')));
  app.get('/health', (req, res) => res.json({ ok: true, rooms: rooms.size }));

  const server = http.createServer(app);
  const io = new Server(server);

  io.on('connection', (socket) => {
    let joinedRoom = null;
    let userName = null;

    socket.on('join', (payload, ack) => {
      const name = sanitizeText(payload && payload.name, MAX_NAME_LEN);
      const roomName = sanitizeText(payload && payload.room, MAX_NAME_LEN) || 'عام';
      if (!name) {
        if (typeof ack === 'function') ack({ ok: false, error: 'الاسم مطلوب' });
        return;
      }

      // مغادرة غرفة سابقة إن وُجدت
      if (joinedRoom) leaveRoom();

      const room = getRoom(roomName);
      joinedRoom = roomName;
      userName = name;
      room.members.set(socket.id, name);
      socket.join(roomName);

      const sysMsg = { type: 'system', text: `${name} انضم إلى الغرفة`, ts: Date.now() };
      room.messages.push(sysMsg);
      trimHistory(room);
      socket.to(roomName).emit('message', sysMsg);

      if (typeof ack === 'function') {
        ack({
          ok: true,
          room: roomName,
          history: room.messages.slice(-HISTORY_LIMIT),
          members: roomMembers(room),
        });
      }
      io.to(roomName).emit('members', roomMembers(room));
    });

    socket.on('message', (payload, ack) => {
      if (!joinedRoom || !userName) {
        if (typeof ack === 'function') ack({ ok: false, error: 'انضم لغرفة أولاً' });
        return;
      }
      const text = sanitizeText(payload && payload.text, MAX_MSG_LEN);
      if (!text) {
        if (typeof ack === 'function') ack({ ok: false, error: 'الرسالة فارغة' });
        return;
      }
      const room = getRoom(joinedRoom);
      const msg = {
        type: 'chat',
        id: `${Date.now()}-${socket.id}`,
        from: userName,
        text,
        ts: Date.now(),
      };
      room.messages.push(msg);
      trimHistory(room);
      io.to(joinedRoom).emit('message', msg);
      if (typeof ack === 'function') ack({ ok: true, id: msg.id });
    });

    socket.on('typing', (isTyping) => {
      if (!joinedRoom || !userName) return;
      socket.to(joinedRoom).emit('typing', { from: userName, isTyping: !!isTyping });
    });

    socket.on('disconnect', () => {
      if (joinedRoom) leaveRoom();
    });

    function leaveRoom() {
      const room = rooms.get(joinedRoom);
      if (room) {
        room.members.delete(socket.id);
        const sysMsg = { type: 'system', text: `${userName} غادر الغرفة`, ts: Date.now() };
        room.messages.push(sysMsg);
        trimHistory(room);
        socket.to(joinedRoom).emit('message', sysMsg);
        io.to(joinedRoom).emit('members', roomMembers(room));
        if (room.members.size === 0) rooms.delete(joinedRoom);
      }
      socket.leave(joinedRoom);
      joinedRoom = null;
    }
  });

  return { app, server, io };
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  const { server } = createApp();
  server.listen(port, () => {
    console.log(`وصل شغال على http://localhost:${port}`);
  });
}

module.exports = { createApp };
