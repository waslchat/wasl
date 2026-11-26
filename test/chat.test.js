// اختبارات وظيفية: مستخدمان حقيقيان عبر Socket.IO ضد خادم فعلي
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../server');
const { io: ioClient } = require('socket.io-client');

let server;
let io;
let port;
let url;

function connect() {
  return new Promise((resolve, reject) => {
    const c = ioClient(url, { transports: ['websocket'], reconnection: false });
    c.on('connect', () => resolve(c));
    c.on('connect_error', reject);
  });
}

function join(c, name, room) {
  return new Promise((resolve) => c.emit('join', { name, room }, resolve));
}

function send(c, text) {
  return new Promise((resolve) => c.emit('message', { text }, resolve));
}

function waitFor(c, event, predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeoutMs);
    const handler = (data) => {
      if (!predicate || predicate(data)) {
        clearTimeout(timer);
        c.off(event, handler);
        resolve(data);
      }
    };
    c.on(event, handler);
  });
}

before(async () => {
  ({ server, io } = createApp());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
  url = `http://127.0.0.1:${port}`;
});

after(() => {
  io.close();
  server.close();
});

test('الانضمام يتطلب اسماً', async () => {
  const c = await connect();
  const res = await join(c, '', 'اختبار');
  assert.strictEqual(res.ok, false);
  c.close();
});

test('الانضمام الناجح يرجع الغرفة والأعضاء', async () => {
  const c = await connect();
  const res = await join(c, 'أحمد', 'غرفة-١');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.room, 'غرفة-١');
  assert.deepStrictEqual(res.members, ['أحمد']);
  c.close();
});

test('رسالة من مستخدم تصل لمستخدم آخر بنفس النص والوقت', async () => {
  const a = await connect();
  const b = await connect();
  await join(a, 'أحمد', 'غرفة-٢');
  await join(b, 'سارة', 'غرفة-٢');

  const received = waitFor(b, 'message', (m) => m.type === 'chat');
  const ack = await send(a, 'أهلاً سارة!');
  assert.strictEqual(ack.ok, true);

  const msg = await received;
  assert.strictEqual(msg.from, 'أحمد');
  assert.strictEqual(msg.text, 'أهلاً سارة!');
  assert.ok(typeof msg.ts === 'number' && msg.ts > 0);
  a.close(); b.close();
});

test('المنضم متأخراً يستلم سجل الرسائل السابق', async () => {
  const a = await connect();
  await join(a, 'أحمد', 'غرفة-٣');
  await send(a, 'رسالة قديمة');

  const b = await connect();
  const res = await join(b, 'سارة', 'غرفة-٣');
  const texts = res.history.map((m) => m.text);
  assert.ok(texts.includes('رسالة قديمة'), 'history should contain the earlier message');
  a.close(); b.close();
});

test('الرسالة الفارغة مرفوضة', async () => {
  const c = await connect();
  await join(c, 'أحمد', 'غرفة-٤');
  const res = await send(c, '   ');
  assert.strictEqual(res.ok, false);
  c.close();
});

test('الإرسال قبل الانضمام مرفوض', async () => {
  const c = await connect();
  const res = await send(c, 'hello');
  assert.strictEqual(res.ok, false);
  c.close();
});

test('مؤشر الكتابة يصل للطرف الآخر فقط', async () => {
  const a = await connect();
  const b = await connect();
  await join(a, 'أحمد', 'غرفة-٥');
  await join(b, 'سارة', 'غرفة-٥');

  let aGotTyping = false;
  a.on('typing', () => { aGotTyping = true; });
  const got = waitFor(b, 'typing', (t) => t.from === 'أحمد' && t.isTyping === true);
  a.emit('typing', true);
  await got;

  await new Promise((r) => setTimeout(r, 200));
  assert.strictEqual(aGotTyping, false, 'sender should not receive own typing echo');
  a.close(); b.close();
});

test('قائمة المتصلين تتحدث عند الدخول والخروج', async () => {
  const a = await connect();
  await join(a, 'أحمد', 'غرفة-٦');

  const b = await connect();
  const membersAfterJoin = waitFor(a, 'members', (m) => m.includes('سارة'));
  await join(b, 'سارة', 'غرفة-٦');
  const list = await membersAfterJoin;
  assert.ok(list.includes('أحمد') && list.includes('سارة'));

  const membersAfterLeave = waitFor(a, 'members', (m) => !m.includes('سارة'));
  b.close();
  const finalList = await membersAfterLeave;
  assert.deepStrictEqual(finalList, ['أحمد']);
  a.close();
});

test('الغرف معزولة: رسالة غرفة لا تصل لغرفة أخرى', async () => {
  const a = await connect();
  const b = await connect();
  await join(a, 'أحمد', 'غرفة-٧أ');
  await join(b, 'سارة', 'غرفة-٧ب');

  let leaked = false;
  b.on('message', (m) => { if (m.type === 'chat') leaked = true; });
  await send(a, 'سرية');
  await new Promise((r) => setTimeout(r, 300));
  assert.strictEqual(leaked, false);
  a.close(); b.close();
});

test('صفحة الواجهة وفحص الصحة يعملان عبر HTTP', async () => {
  const res = await fetch(url + '/health');
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.ok, true);

  const page = await fetch(url + '/');
  assert.strictEqual(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('وَصْل'));
  assert.ok(html.includes('dir="rtl"'));
});
