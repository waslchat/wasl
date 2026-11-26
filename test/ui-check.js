// فحص بصري end-to-end: مستخدمان في متصفحين، رسالة حقيقية، ولقطات شاشة
'use strict';
const puppeteer = require('puppeteer-core');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3100';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  // المستخدم أ: أحمد — وتُلتقط من صفحته لقطة شاشة الدخول أولاً
  const a = await browser.newPage();
  await a.setViewport({ width: 1280, height: 800 });
  await a.goto(BASE, { waitUntil: 'domcontentloaded' });
  await sleep(300);
  await a.screenshot({ path: '/downloads/wasl-shot-join.png' });
  console.log('step: join shot done');

  await a.type('#name-input', 'أحمد');
  await a.type('#room-input', 'المكتب');
  await a.click('#join-btn');
  await a.waitForSelector('#chat-screen:not([hidden])', { timeout: 5000 });
  console.log('step: A joined');

  // المستخدم ب: سارة
  const b = await browser.newPage();
  await b.setViewport({ width: 1280, height: 800 });
  await b.goto(BASE, { waitUntil: 'domcontentloaded' });
  await b.type('#name-input', 'سارة');
  await b.type('#room-input', 'المكتب');
  await b.click('#join-btn');
  await b.waitForSelector('#chat-screen:not([hidden])', { timeout: 5000 });
  console.log('step: B joined');

  // أحمد يرسل رسالتين
  await a.type('#msg-input', 'أهلاً سارة! عاملة إيه؟');
  await a.click('#send-btn');
  await sleep(400);
  await a.type('#msg-input', 'دي تجربة حية لتطبيق وصل');
  await a.click('#send-btn');
  console.log('step: A sent 2 msgs');

  // سارة تكتب (لإظهار مؤشر الكتابة عند أحمد) ثم ترد
  await b.type('#msg-input', 'أهلاً أحمد! واضحة أوي');
  await sleep(600);
  await a.screenshot({ path: '/downloads/wasl-shot-typing.png' });
  console.log('step: typing shot done');
  await b.click('#send-btn');

  // انتظار وصول الرسائل عند الطرفين
  await b.waitForFunction(
    () => document.querySelectorAll('#messages .msg.theirs').length >= 2,
    { timeout: 5000 }
  );
  await a.waitForFunction(
    () => [...document.querySelectorAll('#messages .msg')].some((m) => m.textContent.includes('واضحة أوي')),
    { timeout: 5000 }
  );
  await sleep(400);
  console.log('step: waits done');

  // لقطة شاشة المحادثة من جهة سارة (رسائل أحمد عندها "منهم")
  await b.screenshot({ path: '/downloads/wasl-shot-chat.png' });

  // تحققات على DOM
  const checks = await b.evaluate(() => {
    const msgs = [...document.querySelectorAll('#messages .msg')].map((m) => m.textContent);
    const members = [...document.querySelectorAll('#members-list li')].map((li) => li.textContent);
    return {
      hasMsg1: msgs.some((t) => t.includes('أهلاً سارة! عاملة إيه؟')),
      hasMsg2: msgs.some((t) => t.includes('دي تجربة حية لتطبيق وصل')),
      hasReply: msgs.some((t) => t.includes('أهلاً أحمد! واضحة أوي')),
      hasJoinNotice: msgs.some((t) => t.includes('انضم إلى الغرفة')),
      members,
      roomTitle: document.getElementById('room-title').textContent,
      dirRtl: document.documentElement.dir === 'rtl',
    };
  });
  console.log(JSON.stringify(checks, null, 2));

  const pass = checks.hasMsg1 && checks.hasMsg2 && checks.hasReply && checks.hasJoinNotice &&
    checks.members.includes('أحمد') && checks.members.includes('سارة') &&
    checks.roomTitle === 'المكتب' && checks.dirRtl;
  console.log(pass ? 'UI-CHECK PASS' : 'UI-CHECK FAIL');

  await browser.close();
  process.exit(pass ? 0 : 1);
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
