/* وصل — عميل المحادثة */
'use strict';

(function () {
  const socket = io();

  const joinScreen = document.getElementById('join-screen');
  const chatScreen = document.getElementById('chat-screen');
  const nameInput = document.getElementById('name-input');
  const roomInput = document.getElementById('room-input');
  const joinBtn = document.getElementById('join-btn');
  const joinError = document.getElementById('join-error');
  const roomTitle = document.getElementById('room-title');
  const membersList = document.getElementById('members-list');
  const messagesEl = document.getElementById('messages');
  const msgForm = document.getElementById('msg-form');
  const msgInput = document.getElementById('msg-input');
  const typingEl = document.getElementById('typing-indicator');

  let myName = '';
  const typingUsers = new Map(); // name -> timeoutId

  joinBtn.addEventListener('click', join);
  roomInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

  function join() {
    const name = nameInput.value.trim();
    const room = roomInput.value.trim() || 'عام';
    if (!name) {
      joinError.textContent = 'اكتب اسمك الأول';
      joinError.hidden = false;
      return;
    }
    joinError.hidden = true;
    socket.emit('join', { name, room }, (res) => {
      if (!res.ok) {
        joinError.textContent = res.error || 'حصلت مشكلة، جرّب تاني';
        joinError.hidden = false;
        return;
      }
      myName = name;
      roomTitle.textContent = res.room;
      messagesEl.innerHTML = '';
      res.history.forEach(renderMessage);
      renderMembers(res.members);
      joinScreen.hidden = true;
      chatScreen.hidden = false;
      msgInput.focus();
      scrollDown();
    });
  }

  msgForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = msgInput.value.trim();
    if (!text) return;
    socket.emit('message', { text }, () => {});
    msgInput.value = '';
    socket.emit('typing', false);
  });

  let typingSent = false;
  msgInput.addEventListener('input', () => {
    if (!typingSent && msgInput.value) {
      socket.emit('typing', true);
      typingSent = true;
    } else if (typingSent && !msgInput.value) {
      socket.emit('typing', false);
      typingSent = false;
    }
  });

  socket.on('message', (msg) => {
    renderMessage(msg);
    scrollDown();
  });

  socket.on('members', renderMembers);

  socket.on('typing', ({ from, isTyping }) => {
    if (isTyping) {
      typingUsers.set(from, setTimeout(() => {
        typingUsers.delete(from);
        renderTyping();
      }, 2500));
    } else {
      clearTimeout(typingUsers.get(from));
      typingUsers.delete(from);
    }
    renderTyping();
  });

  function renderTyping() {
    const names = [...typingUsers.keys()];
    typingEl.textContent = names.length ? `${names.join('، ')} بيكتب...` : '';
  }

  function renderMembers(members) {
    membersList.innerHTML = '';
    members.forEach((m) => {
      const li = document.createElement('li');
      li.textContent = m;
      membersList.appendChild(li);
    });
  }

  function renderMessage(msg) {
    const div = document.createElement('div');
    if (msg.type === 'system') {
      div.className = 'msg system';
      div.textContent = msg.text;
    } else {
      const mine = msg.from === myName;
      div.className = `msg ${mine ? 'mine' : 'theirs'}`;
      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = `${mine ? 'أنت' : msg.from} · ${formatTime(msg.ts)}`;
      const body = document.createElement('span');
      body.textContent = msg.text;
      div.appendChild(meta);
      div.appendChild(body);
    }
    messagesEl.appendChild(div);
  }

  function formatTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function scrollDown() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }
})();
