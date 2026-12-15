import { test, expect } from '@playwright/test';
import { registerMockApiRoutes } from './helpers/mockApi';
import { rainfallGeometry } from './helpers/largeRainfall';

test.use({ hasTouch: true });
const lookups = { basin: {
  'North Basin': { pixel: ['100', '101'], gauge: ['8'] },
  'South Basin': { pixel: ['102', '103'], gauge: ['9'] },
  'Central Basin': { pixel: ['104'], gauge: ['10'] }
} };
const pickers = {
  gauge: { name: 'Rain Gauges', search: 'Beta', option: '9: Gauge Beta', field: 'gauge' },
  pixel: { name: 'Radar Pixels', search: '102', option: '102', field: 'pixel' },
  geography: { name: 'Basin, municipality, watershed, or region', search: 'South', option: 'South Basin', field: 'geographies' }
};
const contexts = [
  ['Real-Time Rainfall', 'legacyRealtime', ['gauge', 'pixel', 'geography']],
  ['Historical Rain Gauge', 'legacyGauge', ['gauge']],
  ['Calibrated Radar Rainfall', 'legacyGarr', ['pixel', 'geography']]
];

const loadApp = async (page, width = 390) => {
  await page.setViewportSize({ width, height: 844 });
  await registerMockApiRoutes(page, {
    gauges: { type: 'FeatureCollection', features: ['Alpha', 'Beta', 'Gamma'].map((name, index) => ({
      type: 'Feature', id: String(8 + index), properties: { web_id: String(8 + index), active: true, name: `Gauge ${name}` },
      geometry: { type: 'Point', coordinates: [-79.99 + index * 0.001, 40.44] }
    })) },
    pixels: rainfallGeometry(8),
    timestamps: {
      'earliest-realtime-gauge': '2025-09-01T00:00:00Z', 'earliest-realtime-radar': '2025-09-01T00:00:00Z',
      'realtime-gauge': '2025-10-01T00:00:00Z', 'realtime-radar': '2025-10-01T00:00:00Z',
      'earliest-15min-calibrated-gauge': '2025-09-01T00:00:00Z', 'latest-15min-calibrated-gauge': '2025-10-01T00:00:00Z',
      'earliest-15min-calibrated-radar': '2025-09-01T00:00:00Z', 'latest-15min-calibrated-radar': '2025-10-01T00:00:00Z'
    }
  });
  await page.route('**/static/data/geography-lookup.json', route => route.fulfill({ json: lookups }));
  await page.goto('/');
  await page.locator('.modal.show').getByRole('button', { name: 'Close', exact: true }).last().click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await page.waitForFunction(() => window.__APP_STORE__?.getState().refData.lookups?.basin?.['North Basin']);
};
const openView = async (page, label, mobile = true) => {
  if (mobile) await page.getByRole('button', { name: 'Toggle navigation' }).tap();
  await page.locator('#basic-navbar-nav .nav-link').filter({ hasText: label }).tap();
  if (mobile) {
    const drawer = page.getByRole('dialog', { name: 'rainfall query', exact: true });
    await expect(drawer).not.toHaveClass(/offcanvas-toggling/);
    return drawer;
  }
  const panel = page.getByRole('tabpanel', { name: label, exact: true });
  await expect(panel).toHaveCSS('opacity', '1');
  return panel;
};
const choosePicker = async (panel, type) => {
  const tabName = type === 'geography' ? 'By Geography' : 'By Sensor';
  await panel.getByRole('tab', { name: tabName, exact: true }).tap();
  await expect(panel.getByRole('tabpanel', { name: tabName, exact: true })).toHaveCSS('opacity', '1');
  return panel.getByRole('combobox', { name: pickers[type].name, exact: true });
};
const expectMenuReceivesHits = async (page, insideDrawer, minOptions = 3) => {
  const menu = page.getByRole('listbox');
  await expect(menu).toBeVisible();
  expect(await menu.getByRole('option').count()).toBeGreaterThanOrEqual(minOptions);
  expect(await menu.evaluate(el => Boolean(el.closest('.query-controls-panel[role="dialog"]')))).toBe(insideDrawer);
  await menu.getByRole('option').first().scrollIntoViewIfNeeded();
  await expect.poll(() => menu.getByRole('option').first().evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  })).toBe(true);
  return menu;
};
const expectSelection = async (page, context, type) => {
  const picker = pickers[type];
  await expect.poll(() => page.evaluate(({ context, field, option }) => (
    window.__APP_STORE__.getState().fetchKwargs[context].active.sensorLocations[field].some(item => item.label === option)
  ), { context, field: picker.field, option: picker.option })).toBe(true);
};

for (const [label, context, types] of contexts) {
  for (const type of types) {
    test(`mobile ${label} ${type} options are visible, searchable and tappable`, async ({ page }) => {
      await loadApp(page);
      const drawer = await openView(page, label);
      const input = await choosePicker(drawer, type);
      await input.tap();
      await expectMenuReceivesHits(page, true);
      await input.fill(pickers[type].search);
      const option = drawer.getByRole('option', { name: pickers[type].option, exact: true });
      await expect(option).toBeVisible();
      await option.tap();
      await expectSelection(page, context, type);
      await drawer.getByRole('button', { name: 'Close', exact: true }).tap();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await openView(page, label);
      await expectSelection(page, context, type);
    });
  }
}

test('mobile menus follow scroll, dismiss outside, support keyboard and stay below nested modals', async ({ page }) => {
  await loadApp(page);
  const drawer = await openView(page, 'Real-Time Rainfall');
  const input = await choosePicker(drawer, 'gauge');
  await input.tap();
  const menu = await expectMenuReceivesHits(page, true);
  await drawer.locator('.offcanvas-body').evaluate(el => { el.scrollTop += 60; });
  await expect.poll(() => menu.getByRole('option').first().evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  })).toBe(true);
  await drawer.locator('#query-controls-title').tap();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await input.tap();
  await input.fill('Beta');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expectSelection(page, 'legacyRealtime', 'gauge');
  await input.tap();
  await drawer.locator('#dtp-show-datepicker-realtime').tap();
  const modal = page.locator('.modal.show[role="dialog"]');
  await expect(modal).toBeVisible();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await modal.locator('input').first().focus();
  await expect(modal.locator('input').first()).toBeFocused();
  await modal.getByRole('button', { name: 'Cancel', exact: true }).tap();
  await expect(page.locator('.modal')).toHaveCount(0);
  await input.tap();
  await expectMenuReceivesHits(page, true, 2);
});

test('desktop keeps searchable body-portaled menus in each rainfall context', async ({ page }) => {
  await loadApp(page, 1280);
  for (const [label, context, types] of contexts) {
    const panel = await openView(page, label, false);
    for (const type of types) {
      const input = await choosePicker(panel, type);
      await input.tap();
      await expectMenuReceivesHits(page, false);
      await input.fill(pickers[type].search);
      await page.getByRole('option', { name: pickers[type].option, exact: true }).tap();
      await expectSelection(page, context, type);
    }
  }
});
