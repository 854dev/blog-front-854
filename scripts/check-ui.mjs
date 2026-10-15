import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

// Run against `pnpm dev` without PHCMS_API_BASE_URL: checks use the design fixtures.
const base = process.env.TEST_BASE_URL ?? 'http://localhost:3000';
const browser = await chromium.launch({ headless: true });
const errors = [];
await mkdir('artifacts', { recursive: true });
try {
  for (const [device, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } })) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, colorScheme: theme });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      const response = await page.goto(base, { waitUntil: 'networkidle' });
      assert.equal(response.status(), 200);
      await page.locator('.preview-note').waitFor();
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
      assert.match(await page.locator('meta[name="robots"]').getAttribute('content'), /noindex/);
      assert.equal(await page.locator('.post-row').count(), 4);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${device}/${theme} horizontal overflow`);
      await page.screenshot({ path: `artifacts/home-${device}-${theme}.png`, fullPage: true });
      await page.getByRole('button', { name: theme === 'light' ? '다크 테마로 전환' : '라이트 테마로 전환' }).click();
      await page.reload({ waitUntil: 'networkidle' });
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme === 'light' ? 'dark' : 'light');
      if (device === 'mobile') {
        const menu = page.locator('#menu-toggle');
        await menu.click();
        assert.equal(await menu.getAttribute('aria-expanded'), 'true');
        await page.getByRole('navigation').getByRole('link', { name: '프로젝트', exact: true }).click();
        await page.waitForURL('**/projects');
        await page.getByRole('heading', { name: '만드는 것들.' }).waitFor();
      }
      await context.close();
    }
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/posts?search=1`, { waitUntil: 'networkidle' });
  await page.locator('#post-search').waitFor();
  assert.equal(await page.locator('#post-search').evaluate(el => el === document.activeElement), true);
  await page.getByRole('button', { name: 'AI · 자동화', exact: true }).click();
  assert.equal(await page.locator('.post-row').count(), 1);
  await page.getByRole('button', { name: /^전체/ }).click();
  await page.locator('#post-search').fill('존재하지않는검색어');
  await page.getByText('찾으시는 기록이 없습니다.').waitFor();
  await page.getByRole('button', { name: /필터 초기화/ }).click();
  assert.equal(await page.locator('.post-row').count(), 4);
  await page.screenshot({ path: 'artifacts/posts-desktop-light.png', fullPage: true });
  await page.locator('.post-row').first().click();
  await page.waitForURL('**/posts/small-and-clear');
  await page.locator('.article-body').waitFor();
  assert.match(await page.locator('.article-body').innerText(), /실제 발행 콘텐츠가 아닙니다/);
  await page.screenshot({ path: 'artifacts/article-desktop-light.png', fullPage: true });
  for (const route of ['/about', '/projects']) {
    assert.equal((await page.goto(`${base}${route}`)).status(), 200);
    await page.locator('h1').waitFor();
  }
  const missing = await page.goto(`${base}/posts/does-not-exist`);
  assert.equal(missing.status(), 404);
  const rss = await page.request.get(`${base}/rss.xml`);
  assert.equal(rss.status(), 200);
  assert.ok(!(await rss.text()).includes('<item>'), 'Preview posts must not enter RSS');
  const sitemap = await page.request.get(`${base}/sitemap.xml`);
  assert.equal(sitemap.status(), 200);
  assert.ok(!(await sitemap.text()).includes('<loc>'), 'Preview must not enter sitemap');
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log('PASS: themes, persistence, mobile navigation, search, filters, details, 404, preview SEO and overflow. Screenshots saved to artifacts/.');
} finally {
  await browser.close();
}
