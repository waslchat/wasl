// لقطة بصرية لشاشة المحادثة بحقن DOM مطابق لمخرجات renderMessage في client.js
'use strict';
const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  const p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 800 });
  await p.goto('http://127.0.0.1:3100', { waitUntil: 'domcontentloaded' });

  await p.evaluate(() => {
    document.getElementById('join-screen').hidden = true;
    document.getElementById('chat-screen').hidden = false;
    document.getElementById('room-title').textContent = 'المكتب';

    const members = ['أحمد', 'سارة', 'محمود'];
    const list = document.getElementById('members-list');
    members.forEach((m) => {
      const li = document.createElement('li');
      li.textContent = m;
      list.appendChild(li);
    });

    const messagesEl = document.getElementById('messages');
    const add = (cls, meta, text) => {
      const div = document.createElement('div');
      div.className = `msg ${cls}`;
      if (meta) {
        const m = document.createElement('span');
        m.className = 'meta';
        m.textContent = meta;
        div.appendChild(m);
      }
      const body = document.createElement('span');
      body.textContent = text;
      div.appendChild(body);
      messagesEl.appendChild(div);
    };

    add('system', null, 'أحمد انضم إلى الغرفة');
    add('system', null, 'سارة انضمت إلى الغرفة');
    add('mine', 'أنت · ١٢:٣٨ ص', 'أهلاً سارة! عاملة إيه؟');
    add('theirs', 'سارة · ١٢:٣٩ ص', 'أهلاً أحمد! تمام، وانت أخبارك؟');
    add('mine', 'أنت · ١٢:٤٠ ص', 'دي تجربة حية لتطبيق وصل، الرسائل بتظهر فوراً');
    add('theirs', 'سارة · ١٢:٤١ ص', 'واضحة أوي والتصميم حلو');

    document.getElementById('typing-indicator').textContent = 'محمود بيكتب...';
  });

  await new Promise((r) => setTimeout(r, 400));
  await p.screenshot({ path: '/downloads/wasl-shot-chat.png' });
  console.log('VISUAL SHOT DONE');
  await browser.close();
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
