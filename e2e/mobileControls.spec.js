import { test, expect } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerMockApiRoutes } from './helpers/mockApi';

const loadApp = async (page) => {
  await registerMockApiRoutes(page, { timestamps: {
    'earliest-realtime-gauge': '2025-09-01T00:00:00-04:00',
    'earliest-realtime-radar': '2025-09-01T00:00:00-04:00',
    'realtime-gauge': '2025-10-01T03:00:00-04:00',
    'realtime-radar': '2025-10-01T03:00:00-04:00',
    'earliest-15min-calibrated-gauge': '2000-04-01T00:00:00-05:00',
    'latest-15min-calibrated-gauge': '2025-10-01T03:00:00-04:00',
    'earliest-15min-calibrated-radar': '2000-04-01T00:00:00-05:00',
    'latest-15min-calibrated-radar': '2025-10-01T03:00:00-04:00'
  } });
  await page.goto('/');
  await page.locator('.modal.show').getByRole('button', { name: 'Close', exact: true }).last().click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await page.waitForFunction(() => Boolean(window.__APP_STORE__));
};

const openControls = async (page, label = 'Real-Time Rainfall') => {
  await page.getByRole('button', { name: 'Toggle navigation' }).click();
  await page.locator('#basic-navbar-nav .nav-link').filter({ hasText: label }).click();
  const drawer = page.getByRole('dialog', { name: 'rainfall query', exact: true });
  await expect(drawer).toBeVisible();
  await expect(drawer).not.toHaveClass(/offcanvas-toggling/);
  await expect(page.locator('#basic-navbar-nav')).not.toHaveClass(/show/);
  return drawer;
};

const expectIntervalLayout = async (panel, vertical) => {
  const options = panel.locator('input[name^="intervalRadios-"]');
  const boxes = await options.evaluateAll((inputs) => inputs.map((input) => {
    const option = input.closest('.form-check');
    const { x, y, bottom } = option.getBoundingClientRect();
    return { x, y, bottom, display: getComputedStyle(option).display };
  }));
  expect(boxes.length).toBeGreaterThan(1);
  for (const box of boxes) expect(box.display).toBe(vertical ? 'block' : 'inline-block');
  if (vertical) {
    for (let index = 1; index < boxes.length; index += 1) {
      expect(boxes[index].x).toBeCloseTo(boxes[0].x, 0);
      expect(boxes[index].y).toBeGreaterThanOrEqual(boxes[index - 1].bottom);
    }
  } else {
    // Inline options may wrap at narrow desktop widths, but should share a row.
    expect(boxes[1].y).toBeCloseTo(boxes[0].y, 0);
    expect(boxes[1].x).toBeGreaterThan(boxes[0].x);
  }
};

for (const width of [375, 600, 767]) {
  test(`mobile controls open and close at ${width}px without overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await loadApp(page);
    await expect(page.getByRole('button', { name: 'Query controls', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Get Rainfall Data' })).not.toBeVisible();
    expect(await page.locator('.map-column').evaluate(el => el.getBoundingClientRect().width)).toBe(width);
    const drawer = await openControls(page);
    await expectIntervalLayout(drawer.getByRole('tabpanel', { name: 'Real-Time Rainfall', exact: true }), true);
    await expect(drawer.getByRole('button', { name: 'Get Rainfall Data' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width === 375) await page.screenshot({ path: join(tmpdir(), 'rainfall-mobile-open.png') });
    const box = await drawer.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.width).toBeLessThanOrEqual(width);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    await expect(drawer.locator('.offcanvas-body')).toHaveCSS('overflow-y', 'auto');
    await drawer.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Toggle navigation' })).toBeFocused();
    await openControls(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.offcanvas-backdrop')).toHaveCount(0);
  });
}

test('drawer supports pickers, requests, results and retained selections', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loadApp(page);
  let drawer = await openControls(page);
  await drawer.locator('#dtp-show-datepicker-realtime').click();
  const range = page.locator('.modal.show[role="dialog"]');
  await expect(range).toBeVisible();
  await range.locator('input').first().focus();
  await expect(range.locator('input').first()).toBeFocused();
  await range.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(range).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await page.evaluate(() => window.__APP_STORE__.dispatch({
    type: 'fetchKwargs/pickSensor',
    payload: { contextType: 'legacyRealtime', sensorLocationType: 'gauge', selectedOptions: [{ value: '8', label: '8: Mock Gauge' }] }
  }));
  await drawer.getByRole('radio', { name: 'Hourly', exact: true }).check();
  await drawer.getByRole('button', { name: 'Get Rainfall Data' }).click();
  const results = drawer.getByRole('button', { name: 'View and Download Results' }).first();
  await expect(results).toBeVisible();
  await drawer.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  drawer = await openControls(page);
  await expect(drawer.getByText('8: Mock Gauge', { exact: true }).first()).toBeVisible();
  await expect(drawer.getByRole('radio', { name: 'Hourly', exact: true })).toBeChecked();
  await expect(results).toBeVisible();
  await results.click();
  await expect(page.getByText('Download as:')).toBeVisible();
});

test('desktop sidebar and breakpoint changes leave no blocking backdrop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loadApp(page);
  await expect(page.getByRole('button', { name: 'Toggle navigation' })).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Query controls', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Get Rainfall Data' })).toBeVisible();
  expect(await page.locator('.map-column').evaluate(el => el.getBoundingClientRect().width)).toBeCloseTo(1280 * 7 / 12, 0);
  await expect(page.locator('#query-controls .offcanvas-body')).toHaveCSS('overflow-y', 'auto');
  await page.screenshot({ path: join(tmpdir(), 'rainfall-desktop-sidebar.png') });
  for (const label of ['Historical Rain Gauge', 'Calibrated Radar Rainfall', 'Real-Time Rainfall']) {
    await page.locator('#basic-navbar-nav .nav-link').filter({ hasText: label }).click();
    await expect(page.getByRole('tabpanel', { name: label, exact: true })).toBeVisible();
    await expectIntervalLayout(page.getByRole('tabpanel', { name: label, exact: true }), false);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.offcanvas-backdrop')).toHaveCount(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await openControls(page);
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.locator('.offcanvas-backdrop')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Get Rainfall Data' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Get Rainfall Data' })).not.toBeVisible();
  await expect(page.locator('.offcanvas-backdrop')).toHaveCount(0);
});

for (const [label, context] of [
  ['Real-Time Rainfall', 'legacyRealtime'],
  ['Historical Rain Gauge', 'legacyGauge'],
  ['Calibrated Radar Rainfall', 'legacyGarr']
]) {
  test(`mobile ${label} directly selects controls and reopens its active view`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loadApp(page);
    // The second click selects the already-active view and must still open it.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const drawer = await openControls(page, label);
      await expect(drawer.getByRole('tabpanel', { name: label, exact: true })).toBeVisible();
      await expectIntervalLayout(drawer.getByRole('tabpanel', { name: label, exact: true }), true);
      await expect(drawer.getByRole('button', { name: 'Get Rainfall Data' })).toBeVisible();
      expect(await page.evaluate(() => window.__APP_STORE__.getState().progress.tab)).toBe(context);
      await drawer.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Toggle navigation' })).toBeFocused();
    }
  });
}
