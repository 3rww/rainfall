import { test, expect } from '@playwright/test';
import { registerMockApiRoutes } from './helpers/mockApi';

const registerGeocoderSuggestions = async (page) => {
  await page.route('https://api.mapbox.com/geocoding/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({
      type: 'FeatureCollection', query: ['pittsburgh'],
      features: [1, 2, 3].map((index) => ({
        id: `place.test-${index}`, type: 'Feature', place_type: ['place'], relevance: 1,
        properties: {}, text: `Pittsburgh ${index}`,
        place_name: `Pittsburgh ${index}, Pennsylvania, United States`,
        center: [-79.9959, 40.4406],
        geometry: { type: 'Point', coordinates: [-79.9959, 40.4406] }
      })), attribution: 'Test fixture'
    })
  }));
};

// Check actual pointer hit testing, including the ancestor stacking context.
const hitWithin = async (locator, point) => locator.evaluate((element, coordinates) => {
  return element.contains(document.elementFromPoint(coordinates.x, coordinates.y));
}, point);

const overlapPoint = async (first, second) => {
  const a = await first.boundingBox();
  const b = await second.boundingBox();
  const left = Math.max(a.x, b.x), right = Math.min(a.x + a.width, b.x + b.width);
  const top = Math.max(a.y, b.y), bottom = Math.min(a.y + a.height, b.y + b.height);
  expect(right).toBeGreaterThan(left);
  expect(bottom).toBeGreaterThan(top);
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
};

for (const width of [375, 600, 1280]) {
  test(`geocoder input and suggestions receive pointer hits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await registerMockApiRoutes(page);
    await registerGeocoderSuggestions(page);
    await page.goto('/');
    await page.locator('.modal.show').getByRole('button', { name: 'Close', exact: true }).last().click();
    await expect(page.locator('.modal')).toHaveCount(0);
    const geocoder = page.locator('.mapboxgl-ctrl-geocoder');
    const input = geocoder.locator('input');
    await expect(input).toBeAttached();
    await input.focus();
    await expect(geocoder).not.toHaveClass(/--collapsed/);
    await expect.poll(async () => (await geocoder.boundingBox()).width).toBeGreaterThanOrEqual(240);
    await input.pressSequentially('Pittsburgh', { delay: 20 });
    const suggestion = geocoder.locator('.suggestions li').first();
    await expect(suggestion).toBeVisible();
    const legend = page.locator('.map-legend-card');
    let inputPoint, suggestionPoint;
    if (width === 375) {
      // These points sit inside the custom legend too: a z-index regression
      // must fail even when the text input/dropdown are technically visible.
      inputPoint = await overlapPoint(input, legend);
      suggestionPoint = await overlapPoint(suggestion, legend);
    } else {
      const center = async (locator) => {
        const box = await locator.boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      inputPoint = await center(input);
      suggestionPoint = await center(suggestion);
    }
    expect(await hitWithin(input, inputPoint)).toBe(true);
    expect(await hitWithin(suggestion, suggestionPoint)).toBe(true);
    await page.mouse.click(suggestionPoint.x, suggestionPoint.y);
    await expect(input).toHaveValue(/Pittsburgh 1/);

    if (width < 768) {
      // The local control stacking must remain below Bootstrap's drawer layer.
      await page.getByRole('button', { name: 'Toggle navigation' }).click();
      await page.locator('#basic-navbar-nav .nav-link').filter({ hasText: 'Real-Time Rainfall' }).click();
      const drawer = page.getByRole('dialog', { name: 'rainfall query', exact: true });
      await expect(drawer).not.toHaveClass(/offcanvas-toggling/);
      expect(await hitWithin(drawer, inputPoint)).toBe(true);
      if (width === 600) {
        const drawerBox = await drawer.boundingBox();
        const point = { x: drawerBox.x / 2, y: inputPoint.y };
        expect(point.x).toBeGreaterThan(0);
        expect(await hitWithin(page.locator('.offcanvas-backdrop'), point)).toBe(true);
        await page.mouse.click(point.x, point.y);
      } else {
        await drawer.getByRole('button', { name: 'Close', exact: true }).click();
      }
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await input.focus();
    await input.press('Escape');
    await expect(geocoder).toHaveClass(/--collapsed/);
    await page.locator('#legend-scale-dropdown-button').click();
    await expect(legend.locator('.dropdown-menu')).toBeVisible();
  });
}
