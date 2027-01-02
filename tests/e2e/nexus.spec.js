const { test, expect } = require('@playwright/test');

const publicPages = [
  'liga-nexus.html',
  'torneos-nexus.html',
  'jugadores-nexus.html',
  'mercado-fichajes-nexus.html',
  'clubes-nexus.html',
  'partidos-nexus.html',
  'records-nexus.html',
  'comparador-nexus.html',
  'ayuda-nexus.html',
  'buscar-nexus.html',
  'rivales-nexus.html',
  'tacticas-nexus.html',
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
    await page.evaluate(() => window.nexusScriptsReady);
  });

    test('keeps the public discovery links readable and the homepage heading unique', async ({ page }) => {
    await expect(page.locator('#inicio h1')).toHaveCount(1);
    const links = page.locator('#npl-search-discovery nav a');
    await expect(links).toHaveCount(7);
    for (const link of await links.all()) {
      await expect(link).toHaveCSS('color', 'rgb(255, 255, 255)');
      await expect(link).toHaveCSS('background-color', 'rgb(16, 34, 56)');
      await expect(link).toHaveCSS('border-top-width', '1px');
    }
  });

  test('diagnoses browser console errors on public pages and rejects uncaught exceptions', async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') {
        consoleErrors.push({ page: page.url(), text: message.text() });
      }
    });
    for (const path of ['/', ...publicPages]) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(900);
    }
    console.log('NEXUS_CONSOLE_ERROR_DIAGNOSTICS ' + JSON.stringify(consoleErrors));
    expect(pageErrors, 'Uncaught JavaScript exceptions on public pages').toEqual([]);
  });


test('renders the public historical records book from confirmed read-only data', async ({ page }) => {
  await page.goto('/records-nexus.html', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/Récords Históricos NEXUS/);
  await expect(page.getByRole('heading', { name: 'Libro de Récords' })).toBeVisible();
  await expect(page.locator('img[src="/assets/nexus-logo-records.svg"]')).toBeVisible();
  await expect(page.locator('#status')).toContainText('Archivo actualizado');
  await expect(page.locator('#clubPoints')).toContainText('Aún no hay registros confirmados.');
  await expect(page.locator('#playerGoals')).toContainText('Aún no hay registros confirmados.');
  await expect(page.locator('nav[aria-label="Navegación principal"] a[href="/records-nexus"]')).toBeVisible();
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

  test('restricts Google sign-in to administrators', async ({ page }) => {
    await page.locator('#nexusHeaderLogin').click();
    await expect(page.locator('#loginGate')).toBeVisible();
    for (const role of ['player', 'dt']) {
      await page.locator('#accessType').selectOption(role);
      await expect(page.locator('#nexusGoogleAccess')).toBeHidden();
      await expect(page.locator('#nexusContinueGoogle')).toBeHidden();
    }
    await page.locator('#accessType').selectOption('admin');
    await expect(page.locator('#nexusGoogleAccess')).toBeVisible();
    await expect(page.locator('#nexusContinueGoogle')).toBeVisible();
  });

  test('opens player registration from the header create-account button', async ({ page }) => {
    await page.locator('#nexusHeaderCreateAccount').click();
    await expect(page.locator('#perfilJugador')).toHaveClass(/active/);
    await expect(page.locator('#playerRegisterScreen')).toBeVisible();
    await expect(page.locator('#nexusPlayerRegisterSubmit')).toBeVisible();
  });

  test('returns the document to the top when changing navigation views', async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await page.evaluate(() => show('relampagos'));
    await expect(page.locator('#relampagos')).toHaveClass(/active/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('mobile navigation places every selected visitor view below the sticky header', async ({ page }) => {
    // Each show() performs a delayed mobile scroll correction; this test intentionally
    // visits every public route at three widths, so give the full matrix its own budget.
    test.setTimeout(90000);
    for (const width of [360, 390, 420]) {
      await page.setViewportSize({ width, height: 800 });
      const header = page.locator('#appShell > header');
      await expect(header).toHaveCSS('position', 'sticky');
      await page.evaluate(() => window.nexusOpenNavigation());
      await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'false');
      await expect(page.locator('#nexusNavOverlay nav#nav')).toHaveCSS('position', 'static');
      await expect(page.locator('#nexusNavOverlay nav#nav')).toHaveCSS('max-height', 'none');
      await expect(page.locator('#nexusNavOverlay nav#nav')).toHaveCSS('overflow-y', 'visible');
      await expect.poll(() => page.locator('#nexusNavOverlay').evaluate(el => el.parentElement === document.body)).toBe(true);
      const ids = await page.locator('#nexusNavOverlay nav#nav button[data-view]:visible').evaluateAll(buttons =>
        [...new Set(buttons.map(button => button.dataset.view))]
      );
      expect(ids.length).toBeGreaterThan(5);
      for (const id of ids) {
        const navButton = page.locator(`#nexusNavOverlay nav#nav button[data-view="${id}"]:visible`).first();
        await expect(navButton).toBeVisible();
        await navButton.scrollIntoViewIfNeeded();
        const receivesPointer = await navButton.evaluate(button => {
          const r = button.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!hit && (hit === button || button.contains(hit));
        });
        expect(receivesPointer, `Navigation button ${id} must be topmost and clickable`).toBe(true);
        await navButton.click();
        await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'true');
        const target = page.locator(`#${id}`);
        await expect(target).toHaveClass(/active/);
        await expect.poll(async () => target.evaluate(el => {
          const headerBottom = document.querySelector('#appShell>header').getBoundingClientRect().bottom;
          return el.getBoundingClientRect().top - headerBottom;
        })).toBeGreaterThanOrEqual(0);
        await expect.poll(async () => target.evaluate(el => {
          const headerBottom = document.querySelector('#appShell>header').getBoundingClientRect().bottom;
          return el.getBoundingClientRect().top - headerBottom;
        }), { message: `Vista ${id} no quedó debajo del encabezado en ${width}px` }).toBeLessThan(36);
        await expect(page.locator('#nexusNavToggle')).toBeVisible();
        if (id !== ids[ids.length - 1]) {
          await page.evaluate(() => window.nexusOpenNavigation());
          await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'false');
        }
      }
    }
  });

  test('loads public scouting, news, live and press room modules', async ({ page }) => {
    await expect(page.locator('#nexusCommunityStatus')).toContainText('Contenido actualizado');
    const modules = [
      ['scouting', '#nexusScoutingList'],
      ['noticias', '#nexusCommunityNewsList'],
      ['transmisiones', '#nexusLiveList'],
      ['prensa', '#nexusPressList'],
    ];
    for (const [view, list] of modules) {
      await page.evaluate(id => show(id), view);
      await expect(page.locator(`#${view}`)).toHaveClass(/active/);
      await expect(page.locator(list)).toBeVisible();
    }
    await expect(page.locator('#nexusScoutingList')).toContainText('Todavía no hay perfiles de scouting activos.');
    await expect(page.locator('#nexusCommunityNewsList')).toContainText('Aún no hay noticias ni comunicados publicados.');
    await expect(page.locator('#nexusCommunityNewsList')).toHaveCount(1);
    await expect(page.locator('#nexusLiveList')).toContainText('Todavía no hay transmisiones programadas.');
    await expect(page.locator('#nexusPressList')).toContainText('Todavía no hay ruedas de prensa ni comunicados audiovisuales publicados.');
    await expect(page.locator('#nexusMediaPublisher')).toBeHidden();
  });

  test('home content starts below the mobile header without a blank vertical gap', async ({ page }) => {
    for (const width of [360, 390, 420]) {
      await page.setViewportSize({ width, height: 844 });
      const geometry = await page.evaluate(() => {
        const header = document.querySelector('#appShell > header');
        const hero = document.querySelector('#inicio .npl-hero');
        const intro = document.querySelector('#inicio .home-intro');
        const firstContent = document.querySelector('#inicio .module-cards, #inicio .tournament-heading, #inicio .tournament-grid');
        const box = element => {
          const rect = element.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom, height: rect.height };
        };
        return { header: box(header), hero: box(hero), intro: box(intro), firstContent: firstContent ? box(firstContent) : null };
      });
      expect(geometry.hero.height).toBeGreaterThan(40);
      expect(geometry.hero.top - geometry.header.bottom).toBeGreaterThanOrEqual(0);
      expect(geometry.hero.top - geometry.header.bottom).toBeLessThan(36);
      expect(geometry.intro.top - geometry.hero.bottom).toBeLessThan(36);
      expect(geometry.firstContent).not.toBeNull();
      expect(geometry.firstContent.top - geometry.intro.bottom).toBeLessThan(48);
    }
  });

  test('official league crests load, animate and stay legible on mobile', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(() => page.locator('link[href*="nexus-motion.css"]').getAttribute('href')).toContain('v=5');
    await expect.poll(() => page.locator('script[src*="nexus-leagues.js"]').getAttribute('src')).toContain('v=4');
    await page.evaluate(() => show('competiciones'));
    const emblems = page.locator('#competiciones [data-nexus-league-card] .nexus-league-emblem img');
    await expect(emblems).toHaveCount(3);
    await expect.poll(() => emblems.evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0))).toBe(true);
    await expect(page.locator('#nexus-league-emblem-responsive-css')).toHaveCount(1);

    const desktopMotion = await emblems.first().evaluate(img => ({
      animationName: getComputedStyle(img).animationName,
      width: img.getBoundingClientRect().width,
      height: img.getBoundingClientRect().height,
    }));
    expect(desktopMotion.animationName).toContain('nplLeagueCrestFloat');
    expect(desktopMotion.width).toBeGreaterThan(100);
    expect(desktopMotion.height).toBeGreaterThan(120);

    for (const width of [360, 390, 420]) {
      await page.setViewportSize({ width, height: 844 });
      const mobile = await page.locator('#competiciones [data-nexus-league-card]').first().evaluate(card => {
        const emblem = card.querySelector('.nexus-league-emblem');
        const image = emblem.querySelector('img');
        const style = getComputedStyle(card);
        const rect = emblem.getBoundingClientRect();
        return {
          display: style.display,
          columns: style.gridTemplateColumns,
          emblemWidth: rect.width,
          emblemHeight: rect.height,
          animationName: getComputedStyle(image).animationName,
          horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
        };
      });
      expect(mobile.display).toBe('grid');
      expect(mobile.emblemWidth).toBeGreaterThanOrEqual(80);
      expect(mobile.emblemHeight).toBeGreaterThanOrEqual(100);
      expect(mobile.animationName).toContain('nplLeagueCrestFloat');
      expect(mobile.horizontalOverflow).toBe(false);
    }
  });

  test('league participants see top-three standings, scorers, assists and MVPs', async ({ page }) => {
    const competitionId = '10000000-0000-4000-8000-000000000001';
    const seasonId = '20000000-0000-4000-8000-000000000001';
    const matchId = '30000000-0000-4000-8000-000000000001';
    const teamIds = [1, 2, 3, 4].map(n => `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`);
    const playerIds = [1, 2, 3, 4].map(n => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`);
    const teams = teamIds.map((id, i) => ({ id, name: `Equipo ${i + 1}`, badge_url: null, approval_status: 'approved' }));
    const players = playerIds.map((id, i) => ({
      id, gamertag: `Jugador ${i + 1}`, primary_position: 'DC',
      team_id: teamIds[i], team_name: `Equipo ${i + 1}`, jersey_number: i + 1, avatar_url: null,
    }));
    const fixtures = {
      competitions: [
        { id: competitionId, name: 'Liga Mexicana Nexus', nexus_league_key: 'liga_mexicana_nexus', status: 'active', season_id: seasonId, competition_policy: {}, champion_team_id: null },
        { id: '10000000-0000-4000-8000-000000000002', name: 'Nexus Premier League', nexus_league_key: 'nexus_premier_league', status: 'active', season_id: null, competition_policy: {}, champion_team_id: null },
        { id: '10000000-0000-4000-8000-000000000003', name: 'Nexus Mundial', nexus_league_key: 'nexus_mundial', status: 'active', season_id: null, competition_policy: {}, champion_team_id: null },
      ],
      nexus_league_seasons: [{ id: seasonId, competition_id: competitionId, season_id: seasonId, season_label: 'Temporada E2E', status: 'active', starts_at: '2026-12-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z', champion_team_id: null }],
      seasons: [{ id: seasonId, name: 'Temporada E2E', status: 'active' }],
      competition_entries: [],
      league_fixtures: [],
      league_standings: teamIds.map((team_id, i) => ({ season_id: seasonId, team_id, played: 1, won: i === 0 ? 1 : 0, drawn: 0, lost: i === 0 ? 0 : 1, goals_for: 4 - i, goals_against: i, goal_difference: 4 - 2 * i, points: 3 - i, position: i + 1 })),
      competition_rounds: [],
      matches: [{ id: matchId, season_id: seasonId, competition_round_id: null, match_number: 1, home_team_id: teamIds[0], away_team_id: teamIds[1], home_goals: 2, away_goals: 1, home_penalties: null, away_penalties: null, winner_team_id: teamIds[0], status: 'finished', match_date: '2026-12-24T20:00:00Z', competition_id: competitionId }],
      teams,
      player_match_stats: playerIds.map((player_id, i) => ({ match_id: matchId, player_id, goals: 12 - i * 2, assists: 10 - i * 2, mvp: i < 3, clean_sheets_gk: 0, clean_sheets_def: 0 })),
      public_player_directory: players,
      match_team_lineups: [],
      match_team_reports: [],
    };
    await page.route('https://phokjrbkdtmkpwqxrjte.supabase.co/rest/v1/**', async route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': '*' } });
      const table = new URL(route.request().url()).pathname.split('/').pop();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '*/0' }, body: JSON.stringify(fixtures[table] || []) });
    });
    await page.evaluate(() => window.eval("session = { role: 'player' }; show('competiciones')"));
    await page.evaluate(async () => window.nexusLeaguesRefresh(true));
    const panel = page.locator('#nexusLeagueSeasonPanel');
    await expect(panel).toContainText('Clasificación');
    await expect(panel).toContainText('Goleadores');
    await expect(panel).toContainText('Asistidores');
    await expect(panel).toContainText('MVPs');
    await expect(panel).toContainText('Equipo 1');
    await expect(panel).toContainText('Equipo 3');
    await expect(panel).not.toContainText('Equipo 4');
    await expect(panel).toContainText('Jugador 1');
    await expect(panel).toContainText('Jugador 3');
    await expect(panel).not.toContainText('Jugador 4');

    await page.evaluate(() => window.eval("session = { role: 'dt' }; show('competiciones')"));
    await page.evaluate(async () => window.nexusLeaguesRefresh(true));
    await expect(panel).toContainText('Equipo 4');
    await expect(panel).toContainText('Jugador 4');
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
    await page.locator('#nexusNavToggle').click();
    await expect(page.locator('#navMyTeam')).toBeVisible();
    await expect(page.locator('#nexusModulesNav')).toBeVisible();
    await expect(page.locator('#nexusAdminNav')).toBeHidden();
    await expect(page.locator('#nav button[data-view="bajas"]:visible').first()).toBeVisible();
    await expect(page.locator('#nav button[data-view="relampagos"]:visible')).toHaveCount(1);
    expect(await page.evaluate(() => show('relampagos'))).toBe(true);
    await expect(page.locator('#relampagos')).toHaveClass(/active/);
    await expect(page.locator('#nav button[data-view="jugadores"]:visible')).toHaveCount(0);
  });

  test('administrator can see both public modules and administration navigation', async ({ page }) => {
    await page.evaluate(() => {
      window.eval("session = { role: 'admin' }; applyPermissions();");
    });
    await page.locator('#nexusNavToggle').click();
    await expect(page.locator('#nexusModulesNav')).toBeVisible();
    await expect(page.locator('#nexusAdminNav')).toBeVisible();
    for (const id of ['nexusNewsroom', 'nexusCards', 'nexusScouting', 'nexusCalendar', 'nexusNotifications']) {
      expect(await page.evaluate(viewId => show(viewId), id)).toBe(true);
      await expect(page.locator(`#${id}`)).toHaveClass(/active/);
    }
    expect(await page.evaluate(() => show('nexusAdminEntries'))).toBe(true);
    await expect(page.locator('#nexusAdminEntries')).toHaveClass(/active/);
  });

  test('admin audit center is restricted to administrators', async ({ page }) => {
    await page.evaluate(() => window.eval("session = { role: 'admin' }; applyPermissions();"));
    await page.locator('#nexusNavToggle').click();
    await expect(page.locator('#nexusAdminNav button[data-view="nexusAdminAudit"]')).toBeVisible();
    expect(await page.evaluate(() => show('nexusAdminAudit'))).toBe(true);
    await expect(page.locator('#nexusAdminAudit')).toHaveClass(/active/);
    for (const role of ['visitor', 'player', 'dt']) {
      const allowed = await page.evaluate(currentRole => {
        window.eval("session = { role: '" + currentRole + "' }; applyPermissions();");
        return show('nexusAdminAudit');
      }, role);
      expect(allowed).toBe(false);
      await expect(page.locator('#nexusAdminNav')).toBeHidden();
    }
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
      await expect(page.locator('#nexusHeaderCreateAccount')).toBeVisible();
    });
  }

  for (const path of publicPages) {
    test(`${path} has one H1, canonical and description`, async ({ page }) => {
      await page.goto(`/${path}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toHaveCount(1);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      const expectedCanonical = `https://nexus-pro-league-ewu.pages.dev/${path.split('.html')[0]}`;
      expect(canonical).toBe(expectedCanonical);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    });
  }

  for (const path of publicPages) {
    test(`mobile layout for ${path} has no horizontal overflow at 360/390/420px`, async ({ page }) => {
      for (const width of [360, 390, 420]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`/${path}`, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          'href',
          `https://nexus-pro-league-ewu.pages.dev/${path.split('.html')[0]}`
        );
        await expect.poll(
          () => page.evaluate(() => document.documentElement.scrollWidth),
          { message: `${path} no debe desbordarse horizontalmente a ${width}px` }
        ).toBeLessThanOrEqual(width);
      }
    });
  }

  test('all rendered button actions resolve to callable functions', async ({ page }) => {
    // Visit every view as an administrator to render lazy module controls.
    const renderErrors = await page.evaluate(async () => {
      window.eval("session = { role: 'admin' }; applyPermissions();");
      const errors = [];
      const ids = [...document.querySelectorAll('#nav button[data-view]')]
        .map(button => button.dataset.view)
        .filter((id, index, all) => id && all.indexOf(id) === index);
      for (const id of ids) {
        try {
          const opened = window.show(id);
          if (opened === false) errors.push({ view: id, error: 'View was rejected for admin role' });
          await new Promise(resolve => setTimeout(resolve, 25));
        } catch (error) {
          errors.push({ view: id, error: String(error?.message || error) });
        }
      }
      return errors;
    });
    expect(renderErrors).toEqual([]);

    const audit = await page.evaluate(() => {
      const builtins = new Set([
        'if', 'for', 'while', 'switch', 'catch', 'return', 'new',
        'alert', 'confirm', 'prompt', 'setTimeout', 'setInterval',
        'clearTimeout', 'clearInterval', 'requestAnimationFrame',
        'parseInt', 'parseFloat', 'Number', 'String', 'Boolean',
        'Array', 'Object', 'Date', 'Math', 'JSON', 'Promise',
        'Intl', 'URL', 'URLSearchParams', 'Map', 'Set', 'RegExp',
        'Error', 'Blob', 'File', 'FormData', 'fetch',
      ]);
      const missing = [];
      const unlabeled = [];
      const controls = [...document.querySelectorAll('button[onclick]')];
      for (const button of controls) {
        const expression = button.getAttribute('onclick') || '';
        const names = [...expression.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)]
          .map(match => match[1]);
        for (const name of new Set(names)) {
          if (!builtins.has(name) && typeof window[name] !== 'function') {
            missing.push({
              name,
              expression: expression.slice(0, 180),
              label: (button.innerText || button.getAttribute('aria-label') || '').trim().slice(0, 80),
              view: button.closest('.view')?.id || 'global',
            });
          }
        }
        const label = (button.innerText || button.getAttribute('aria-label') || button.title || '').trim();
        if (!label && !button.querySelector('svg[aria-label], img[alt]')) {
          unlabeled.push({ html: button.outerHTML.slice(0, 180), view: button.closest('.view')?.id || 'global' });
        }
      }
      return { checked: controls.length, missing, unlabeled };
    });
    expect(audit.checked).toBeGreaterThan(20);
    expect(audit.missing, 'Every rendered inline button action must point to a real global function').toEqual([]);
    expect(audit.unlabeled, 'Icon-only action buttons need an accessible name').toEqual([]);
  });

  test('homepage module tiles open their intended visitor destinations', async ({ page }) => {
    const tiles = [
      ['Liga Nexus', 'competiciones'],
      ['Mercado de Fichajes', 'mercado'],
      ['Equipo de la Semana', 'competiciones'],
      ['Premios Nexus', 'competiciones'],
      ['Vitrina de Leyendas', 'nexusCards'],
      ['Cartas Nexus', 'nexusCards'],
      ['Calendario Nexus', 'nexusCalendar'],
    ];
    for (const [label, destination] of tiles) {
      const tile = page.locator('#npl-approved-modules .npl-approved-tile').filter({ hasText: label });
      await expect(tile).toBeVisible();
      await tile.click();
      await expect(page.locator(`#${destination}`)).toHaveClass(/active/);
      await page.evaluate(() => show('inicio'));
    }
  });

  test('every visitor navigation control opens its own view', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.nexusOpenNavigation());
    await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'false');
      await expect(page.locator('#nexusNavOverlay nav#nav')).toHaveCSS('position', 'static');
      await expect(page.locator('#nexusNavOverlay nav#nav')).toHaveCSS('max-height', 'none');
      await expect(page.locator('#nexusNavOverlay nav#nav')).toHaveCSS('overflow-y', 'visible');
    const ids = await page.locator('#nexusNavOverlay nav#nav button[data-view]:visible').evaluateAll(buttons =>
      [...new Set(buttons.map(button => button.dataset.view))]
    );
    expect(ids.length).toBeGreaterThan(5);
    for (const id of ids) {
      const navButton = page.locator(`#nexusNavOverlay nav#nav button[data-view="${id}"]:visible`).first();
      await expect(navButton).toBeVisible();
      await navButton.scrollIntoViewIfNeeded();
      const receivesPointer = await navButton.evaluate(button => {
        const r = button.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!hit && (hit === button || button.contains(hit));
      });
      expect(receivesPointer, `Navigation button ${id} must be topmost and clickable`).toBe(true);
      await navButton.click();
      await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'true');
      await expect(page.locator(`#${id}`), `Navigation item ${id} must open its matching view`).toHaveClass(/active/);
      if (id !== ids[ids.length - 1]) {
        await page.evaluate(() => window.nexusOpenNavigation());
        await expect(page.locator('#nexusNavOverlay')).toHaveAttribute('aria-hidden', 'false');
      }
    }
  });

});


test('renders the public player and club comparator', async ({ page }) => {
  await page.goto('/comparador-nexus.html', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/Comparador NEXUS/);
  await expect(page.getByRole('heading', { name: 'Comparador NEXUS' })).toBeVisible();
  await expect(page.locator('img[src="/assets/nexus-logo-comparador.svg"]')).toBeVisible();
  await expect(page.locator('#status')).toContainText('Directorio actualizado');
  await expect(page.locator('#playerTab')).toBeVisible();
  await expect(page.locator('#teamTab')).toBeVisible();
});


test('renders the interactive NEXUS help center', async ({ page }) => {
  await page.goto('/ayuda-nexus.html', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/Centro de Ayuda NEXUS/);
  await expect(page.getByRole('heading', { name: 'Centro de Ayuda' })).toBeVisible();
  await expect(page.locator('img[src="/assets/nexus-logo-ayuda.svg"]')).toBeVisible();
  await expect(page.locator('#faq details')).toHaveCount(9);
  await page.getByRole('button', { name: 'Clubes' }).click();
  await expect(page.locator('#faq details')).toHaveCount(2);
});


test('renders the public global search', async ({ page }) => {
  await page.goto('/buscar-nexus.html', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/Buscador Global NEXUS/);
  await expect(page.getByRole('heading', { name: 'Buscador Global' })).toBeVisible();
  await expect(page.locator('img[src="/assets/nexus-logo-buscador.svg"]')).toBeVisible();
  await expect(page.locator('#status')).toContainText('Índice público listo');
  await expect(page.locator('#q')).toBeVisible();
});


test('renders the public rival report builder', async ({ page }) => {
  await page.goto('/rivales-nexus.html', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/Informe de Rivales NEXUS/);
  await expect(page.getByRole('heading', { name: 'Informe de Rivales' })).toBeVisible();
  await expect(page.locator('img[src="/assets/nexus-logo-rivales.svg"]')).toBeVisible();
  await expect(page.locator('#status')).toContainText('Informe listo');
  await expect(page.locator('#team')).toBeVisible();
});


test('renders the local NEXUS tactical viewer', async ({ page }) => {
  await page.goto('/tacticas-nexus.html', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/Visor Táctico NEXUS/);
  await expect(page.getByRole('heading', { name: 'Visor Táctico' })).toBeVisible();
  await expect(page.locator('img[src="/assets/nexus-logo-tacticas.svg"]')).toBeVisible();
  await expect(page.locator('#status')).toContainText('Plantillas públicas listas');
  await expect(page.locator('#formation')).toBeVisible();
});
