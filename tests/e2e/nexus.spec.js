const { test, expect } = require('@playwright/test');

const publicPages = [
  'liga-nexus.html',
  'torneos-nexus.html',
  'jugadores-nexus.html',
  'mercado-fichajes-nexus.html',
];

test.describe('NEXUS public end-to-end smoke tests', () => {
  test.beforeEach(async ({ page }) => {
    // Keep this suite strictly read-only: all Supabase traffic is intercepted.
    await page.route('https://phokjrbkdtmkpwqxrjte.supabase.co/**', async route => {
      const request = route.request();
      const url = request.url();
      if (request.method() === 'OPTIONS') {
        return route.fulfill({
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
            'access-control-allow-headers': '*',
          },
        });
      }
      if (url.includes('/auth/v1/user')) {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ message: 'No active test session', code: 'no_session' }),
        });
      }
      if (url.includes('/realtime/v1/')) return route.abort();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': '*',
          'content-range': '*/0',
        },
        body: '[]',
      });
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => page.evaluate(() => typeof window.supabase)).toBe('object');
    await expect.poll(() => page.evaluate(() => typeof window.nexusSupabase)).toBe('object');
  });

  test('loads the app and opens/closes the navigation drawer', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.locator('#nexusNavToggle').click();
    await expect(page.locator('#nexusNavToggle')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'false');
    await page.locator('#nexusNavClose').click();
    await expect(page.locator('#nexusNavToggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'true');
    await page.locator('#nexusNavToggle').click();
    await page.evaluate(() => {
      window.__nexusShowTrace = [];
      const originalShow = window.show;
      window.show = (id) => {
        const result = originalShow(id);
        const target = document.getElementById(id);
        window.__nexusShowTrace.push({ id, result, targetTag: target?.tagName, targetClass: target?.className, inMain: !!target?.closest('main'), views: [...document.querySelectorAll('.view')].map(v => v.id), active: [...document.querySelectorAll('.view.active')].map(v => v.id) });
        return result;
      };
    });
    await page.locator('#nav button[data-view="competiciones"]').first().click();
    const trace = await page.evaluate(() => window.__nexusShowTrace);
    expect(trace[0]?.result).toBe(true);
    expect(trace[0]?.active).toContain('competiciones');
    await expect(page.locator('#competiciones')).toHaveClass(/active/);
    await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'true');
    expect(pageErrors).toEqual([]);
  });

  test('navigates every visible visitor module to its own view', async ({ page }) => {
    await page.locator('#nexusNavToggle').click();
    const ids = await page.locator('#nav button[data-view]:visible').evaluateAll(buttons =>
      [...new Set(buttons.map(button => button.dataset.view))]
    );
    expect(ids.length).toBeGreaterThan(5);
    for (const id of ids) {
      await page.evaluate(() => nexusOpenNavigation());
      await page.locator(`#nav button[data-view="${id}"]:visible`).first().click({ force: true });
      await expect(page.locator(`#${id}`)).toHaveClass(/active/);
    }
  });

  test('keeps private views blocked for visitors, players and DTs', async ({ page }) => {
    const visitor = await page.evaluate(() => {
      window.eval("session = { role: 'visitor' }");
      return window.eval("show('liga')");
    });
    expect(visitor).toBe(false);

    const player = await page.evaluate(() => {
      window.eval("session = { role: 'player' }");
      return window.eval("show('liga')");
    });
    expect(player).toBe(false);

    const coachLeague = await page.evaluate(() => {
      window.eval("session = { role: 'dt' }");
      return window.eval("show('liga')");
    });
    expect(coachLeague).toBe(false);

    const coachTeam = await page.evaluate(() => window.eval("show('miEquipo')"));
    expect(coachTeam).toBe(true);

    const adminLeague = await page.evaluate(() => {
      window.eval("session = { role: 'admin' }");
      return window.eval("show('liga')");
    });
    expect(adminLeague).toBe(true);
  });

  test('DT navigation exposes team management without administration controls', async ({ page }) => {
    await page.evaluate(() => window.eval("session = { role: 'dt' }; applyPermissions();"));
    await expect(page.locator('#navMyTeam')).toBeVisible();
    await expect(page.locator('#nexusModulesNav')).toBeVisible();
    await expect(page.locator('#nexusAdminNav')).toBeHidden();
    await expect(page.locator('#nav button[data-view="bajas"]:visible').first()).toBeVisible();
    await expect(page.locator('#nav button[data-view="relampagos"]:visible')).toHaveCount(0);
    await expect(page.locator('#nav button[data-view="jugadores"]:visible')).toHaveCount(0);
  });

  test('administrator can see both public modules and administration navigation', async ({ page }) => {
    await page.evaluate(() => {
      window.eval("session = { role: 'admin' }; applyPermissions();");
    });
    await expect(page.locator('#nexusModulesNav')).toBeVisible();
    await expect(page.locator('#nexusAdminNav')).toBeVisible();
    for (const id of ['nexusNewsroom', 'nexusCards', 'nexusScouting', 'nexusCalendar', 'nexusNotifications']) {
      expect(await page.evaluate(viewId => show(viewId), id)).toBe(true);
      await expect(page.locator(`#${id}`)).toHaveClass(/active/);
    }
    expect(await page.evaluate(() => show('nexusAdminEntries'))).toBe(true);
    await expect(page.locator('#nexusAdminEntries')).toHaveClass(/active/);
  });

  test('uses the visitor residence for the live clock and Mexican timezone suggestions', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('nexus_visitor_residence_v1', JSON.stringify({
      city: 'Villahermosa',
      state: 'Tabasco',
      country: 'México',
      timezone: 'America/Mexico_City',
    })));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#nexusClockLocation')).toContainText('VILLAHERMOSA');
    await expect.poll(() => page.locator('#nexusMexicoClock').textContent()).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    const zones = await page.evaluate(() => ({
      tabasco: nexusSuggestTimezone('Villahermosa', 'Tabasco', 'México'),
      quintanaRoo: nexusSuggestTimezone('Cancún', 'Quintana Roo', 'México'),
      bajaCalifornia: nexusSuggestTimezone('Tijuana', 'Baja California', 'México'),
      sonora: nexusSuggestTimezone('Hermosillo', 'Sonora', 'México'),
      chihuahua: nexusSuggestTimezone('Chihuahua', 'Chihuahua', 'México'),
      sinaloa: nexusSuggestTimezone('Culiacán', 'Sinaloa', 'México'),
    }));
    expect(zones).toEqual({
      tabasco: 'America/Mexico_City',
      quintanaRoo: 'America/Cancun',
      bajaCalifornia: 'America/Tijuana',
      sonora: 'America/Hermosillo',
      chihuahua: 'America/Chihuahua',
      sinaloa: 'America/Mazatlan',
    });
  });

  test('hides admin-only controls from visitors, players and DTs', async ({ page }) => {
    for (const role of ['visitor', 'player', 'dt']) {
      await page.evaluate(async currentRole => {
        window.eval("session = { role: '" + currentRole + "' }");
        await Promise.all([renderMarket(), renderLeague(), renderRelampagos()]);
      }, role);
        const visibility = await page.evaluate(() => ({
        market: getComputedStyle(document.getElementById('marketAdminSettings')).display,
        league: getComputedStyle(document.getElementById('leagueAdminTools')).display,
        relamp: getComputedStyle(document.getElementById('relampAdminCreate')).display,
      }));
      expect(visibility).toEqual({ market: 'none', league: 'none', relamp: 'none' });
    }
    await page.evaluate(async () => {
      window.eval("session = { role: 'admin' }");
      await Promise.all([renderMarket(), renderLeague(), renderRelampagos()]);
    });
    const adminVisibility = await page.evaluate(() => ({
      market: getComputedStyle(document.getElementById('marketAdminSettings')).display,
      league: getComputedStyle(document.getElementById('leagueAdminTools')).display,
      relamp: getComputedStyle(document.getElementById('relampAdminCreate')).display,
    }));
    expect(adminVisibility.market).not.toBe('none');
    expect(adminVisibility.league).not.toBe('none');
    expect(adminVisibility.relamp).not.toBe('none');
    expect(await page.evaluate(() => show('liga'))).toBe(true);
  });

  for (const width of [360, 390, 420, 768, 1024, 1440]) {
    test(`has no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(page.locator('#nexusNavToggle')).toBeVisible();
      await expect(page.locator('#nexusHeaderLogin')).toBeVisible();
    });
  }

  for (const path of publicPages) {
    test(`${path} has one H1, canonical and description`, async ({ page }) => {
      await page.goto(`/${path}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toHaveCount(1);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical.endsWith(path)).toBe(true);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    });
  }
});
