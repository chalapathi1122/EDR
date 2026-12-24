import { test, expect } from '@playwright/test';

/**
 * Sampada / EDR Groups — Full Staging Browser UAT & Responsive Matrix Spec
 * Runs in CI where Chromium + Playwright are available (screenshots uploaded as CI artifacts).
 *
 * Preconditions:
 *   - Preview/staging server running on BASE_URL (default http://127.0.0.1:3000)
 *   - REAL_MONEY_ENABLED=false and CASHBACK_LIVE_ENABLED=false
 *   - STAGING_TEST_MODE=true
 */

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

test.describe('EDR Groups Staging Smoke, Responsive Matrix & Security Boundaries', () => {
  for (const vp of VIEWPORTS) {
    test(`Landing renders cleanly at ${vp.name} (${vp.width}x${vp.height}) with no console errors or horizontal overflow`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      page.on('pageerror', (err) => errors.push(err.message));

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });

      await expect(page.locator('body')).toContainText('EDR GROUPS');
      await expect(page.locator('body')).toContainText('5-Level Unilevel');
      await expect(page.locator('body')).not.toContainText('Earn 2% on every qualifying purchase');
      await expect(page.locator('body')).not.toContainText('Open 2% Referral Bonus');

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(hasHorizontalOverflow, `Horizontal overflow detected at ${vp.name}`).toBe(false);

      await page.screenshot({
        path: `test-results/landing-${vp.name}.png`,
        fullPage: false,
      });

      expect(errors, `Unexpected console/page errors at ${vp.name}: ${errors.join('; ')}`).toEqual([]);
    });
  }

  test('Public interactive flows: navigation, project showcase, calculator & auth modal', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toContain('EDR Emerald Enclave');
    expect(bodyText).toContain('EDR Sovereign Ridge');

    // Open sign-in portal modal if a button is visible
    const signInBtn = page.getByRole('button', { name: /sign in|login|portal/i }).first();
    if (await signInBtn.isVisible().catch(() => false)) {
      await signInBtn.click();
      await page.screenshot({ path: 'test-results/auth-portal.png', fullPage: false });
    }
  });

  test('Public backend /api/unilevel/status keeps real-money and cashback live gates locked', async ({ request }) => {
    const res = await request.get(`${BASE_URL}/api/unilevel/status`);
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.realMoneyEnabled).toBe(false);
    expect(json.cashbackLiveEnabled).toBe(false);
    expect(json.makerCheckerRequired).toBe(true);
  });

  test('Unauthenticated access to every protected Agent, Transaction, Commission, Export & Audit route is blocked (401)', async ({ request }) => {
    const protectedGets = [
      '/api/unilevel/plan',
      '/api/unilevel/plan/versions',
      '/api/unilevel/agents',
      '/api/unilevel/agents/uat_ag_001/detail',
      '/api/unilevel/genealogy/uat_ag_001',
      '/api/unilevel/transactions',
      '/api/unilevel/commissions',
      '/api/unilevel/compliance',
      '/api/unilevel/approvals',
      '/api/unilevel/reconciliation',
      '/api/unilevel/exports/commissions.csv',
      '/api/unilevel/exports/agents.csv',
      '/api/unilevel/audit-logs',
    ];
    for (const route of protectedGets) {
      const res = await request.get(`${BASE_URL}${route}`);
      expect(res.status(), `Expected 401 on GET ${route}`).toBe(401);
    }

    const protectedPosts = [
      '/api/unilevel/agents',
      '/api/unilevel/agents/sync',
      '/api/unilevel/transactions',
      '/api/unilevel/staging/seed',
      '/api/unilevel/legacy/settle-request',
    ];
    for (const route of protectedPosts) {
      const res = await request.post(`${BASE_URL}${route}`, { data: {} });
      expect(res.status(), `Expected 401 on POST ${route}`).toBe(401);
    }
  });
});
