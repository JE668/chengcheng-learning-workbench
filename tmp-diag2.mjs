import { chromium } from '@playwright/test';
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage();
  const bad = [];
  p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  p.on('request', (r) => { if (r.redirectedFrom()) bad.push('redir ' + r.redirectedFrom().url() + ' -> ' + r.url()); });
  p.on('console', (m) => { if (m.type() === 'error') bad.push('C ' + m.text().slice(0, 200)); });
  await p.goto('http://127.0.0.1:3001/login');
  await p.fill('input[name="username"]', 'cara');
  await p.fill('input[name="password"]', '0000');
  await p.click('button[type="submit"]');
  await p.waitForURL(/home/);
  bad.length = 0;
  await p.goto('http://127.0.0.1:3001/study/chinese/pinyin');
  await p.waitForTimeout(5000);
  console.log(bad.slice(0, 25).join('\n'));
  await b.close();
})();