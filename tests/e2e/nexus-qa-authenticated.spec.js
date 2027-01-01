const { test, expect } = require('@playwright/test');

const qaUrl = process.env.NEXUS_QA_SUPABASE_URL;
const qaKey = process.env.NEXUS_QA_SUPABASE_ANON_KEY;
const creds = role => ({
  email: process.env['NEXUS_QA_' + role.toUpperCase() + '_EMAIL'],
  password: process.env['NEXUS_QA_' + role.toUpperCase() + '_PASSWORD'],
});

async function prepareQa(page) {
  if (!qaUrl || !qaKey) throw new Error('Falta la configuración del proyecto QA.');
  await page.route('**/nexus-app.js', async route => {
    const response = await route.fetch();
    const source = (await response.text())
      .replace('https://phokjrbkdtmkpwqxrjte.supabase.co', qaUrl)
      .replace('sb_publishable_BtLK0F6EqqYxvasd6spxdw__N33rKvd', qaKey);
    await route.fulfill({ response, body: source });
  });
}

async function openApp(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => page.evaluate(() => typeof window.nexusSupabase)).toBe('object');
}

async function login(page, role) {
  const account = creds(role);
  if (!account.email || !account.password) test.skip(true, 'Faltan credenciales QA para ' + role + '.');
  await page.locator('#nexusHeaderLogin').click();
  await expect(page.locator('#loginGate')).toBeVisible();
  await page.locator('#accessType').selectOption(role);
  await page.locator('#accessUser').fill(account.email);
  await page.locator('#accessPass').fill(account.password);
  await page.locator('#nexusPasswordLoginButton').click();
  // Clear credentials immediately after the handler captures them so failure snapshots never retain them.
  await page.locator('#accessPass').fill('');
  await page.locator('#accessUser').fill('');
  await expect(page.locator('#loginGate')).toBeHidden({ timeout: 20000 });
  await expect(page.locator('#nexusHeaderAccount')).toBeVisible();
  const roleInApp = await page.evaluate(() => window.eval('session?.role'));
  expect(roleInApp).toBe(role);
}

test.describe('NEXUS authenticated QA — real Supabase sessions', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!qaUrl || !qaKey, 'La suite autenticada solo se ejecuta en el workflow manual de QA.');
    await prepareQa(page);
    await openApp(page);
  });

  for (const role of ['player', 'dt']) {
    test(role + ': login, permissions and logout', async ({ page }) => {
      await login(page, role);
      const identity = await page.evaluate(async () => {
        const auth = await window.nexusSupabase.auth.getUser();
        return { id: auth.data.user?.id || null, role: window.eval('session?.role') };
      });
      expect(identity.id).toBeTruthy();
      expect(identity.role).toBe(role);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect.poll(() => page.evaluate(() => window.eval('session?.role'))).toBe(role);
      await expect(page.locator('#nexusHeaderAccount')).toBeVisible();

      const adminAccess = await page.evaluate(() => window.eval("show('nexusAdminAudit')"));
      expect(adminAccess).toBe(false);
      await expect(page.locator('#nexusAdminNav')).toBeHidden();

      if (role === 'dt') await expect(page.locator('#navMyTeam')).toBeVisible();
      if (role === 'player') {
        page.once('dialog', dialog => {
          expect(dialog.message()).toContain('reservado');
          dialog.accept();
        });
        await page.evaluate(() => window.nexusSignInWithGoogle());
      }

      await page.locator('#nexusHeaderLogout').click();
      await expect.poll(() => page.evaluate(async () => (await window.nexusSupabase.auth.getSession()).data.session)).toBeNull();
      await expect(page.locator('#nexusHeaderLogin')).toBeVisible();
    });
  }

  test('registration blocks passwords shorter than 12 characters before contacting Auth', async ({ page }) => {
    await page.locator('#nexusHeaderCreateAccount').click();
    await expect(page.locator('#playerRegisterScreen')).toBeVisible();
    await page.locator('#playerRegName').fill('QA Password Validation');
    await page.locator('#playerRegEmail').fill('qa-password-validation@example.invalid');
    await page.locator('#playerRegPass').fill('ShortPass11');
    await page.locator('#playerRegPass2').fill('ShortPass11');
    page.once('dialog', dialog => {
      expect(dialog.message()).toContain('12 caracteres');
      dialog.accept();
    });
    await page.locator('#nexusPlayerRegisterSubmit').click();
    const session = await page.evaluate(async () => (await window.nexusSupabase.auth.getSession()).data.session);
    expect(session).toBeNull();
  });

  test('player account cannot authenticate through the DT role without team assignment', async ({ page }) => {
    const account = creds('player');
    if (!account.email || !account.password) test.skip(true, 'Faltan credenciales QA de jugador.');
    await page.locator('#nexusHeaderLogin').click();
    await page.locator('#accessType').selectOption('dt');
    await page.locator('#accessUser').fill(account.email);
    await page.locator('#accessPass').fill(account.password);
    const dialogPromise = page.waitForEvent('dialog');
    await page.locator('#nexusPasswordLoginButton').click();
    // Playwright failure artifacts must not contain QA credentials.
    await page.locator('#accessPass').fill('');
    await page.locator('#accessUser').fill('');
    const dialog = await dialogPromise;
    expect(dialog.message()).toContain('No tienes un equipo asignado como DT');
    await dialog.accept();
    await expect.poll(async () => {
      return page.evaluate(async () => (await window.nexusSupabase.auth.getSession()).data.session);
    }).toBeNull();
  });

  test('Google entry point is exclusive to administrator selection', async ({ page }) => {
    await page.locator('#nexusHeaderLogin').click();
    for (const role of ['player', 'dt']) {
      await page.locator('#accessType').selectOption(role);
      await expect(page.locator('#nexusGoogleAccess')).toBeHidden();
      await expect(page.locator('#nexusContinueGoogle')).toBeHidden();
    }
    await page.locator('#accessType').selectOption('admin');
    await expect(page.locator('#nexusGoogleAccess')).toBeVisible();
    await expect(page.locator('#nexusContinueGoogle')).toBeVisible();
    // The administrator email-verification link is an intentional fallback; Google remains admin-only.
    await expect(page.locator('#nexusVerifyAdminEmail')).toBeVisible();
    await expect(page.locator('#nexusPasswordLoginButton')).toBeHidden();
  });

  test('admin-only UI permissions use a role fixture, not a password Auth session', async ({ page }) => {
    await page.evaluate(() => {
      window.eval("session={role:'admin',user:'QA admin fixture'};applyPermissions();");
    });
    const adminCanOpen = await page.evaluate(() => {
      window.eval("session={role:'admin',user:'QA admin fixture'};applyPermissions();show('nexusAdminAudit');");
      return document.querySelector('#nexusAdminAudit')?.classList.contains('active') === true;
    });
    expect(adminCanOpen).toBe(true);

    const playerIsBlocked = await page.evaluate(() => {
      window.eval("session={role:'player',user:'QA player fixture'};applyPermissions();show('inicio');");
      const before = document.querySelector('#nexusAdminAudit')?.classList.contains('active') === true;
      const opened = window.eval("show('nexusAdminAudit')");
      const after = document.querySelector('#nexusAdminAudit')?.classList.contains('active') === true;
      return !before && opened === false && !after;
    });
    expect(playerIsBlocked).toBe(true);
  });

  test('DT can read existing private match evidence without mutating QA data', async ({ page }) => {
    const account = creds('dt');
    const matchId = process.env.NEXUS_QA_MATCH_ID;
    if (!account.email || !account.password || !matchId) {
      test.skip(true, 'Requiere cuenta DT QA y un partido reservado exclusivamente para E2E.');
    }
    await login(page, 'dt');

    const evidence = await page.evaluate(async id => {
      const auth = await window.nexusSupabase.auth.getUser();
      if (auth.error || !auth.data.user) throw new Error('No hay sesión QA autenticada.');
      const report = await window.nexusSupabase.from('match_team_reports')
        .select('evidence_files').eq('match_id', id)
        .eq('reported_by', auth.data.user.id).eq('status', 'submitted').maybeSingle();
      if (report.error) throw report.error;
      const file = (report.data?.evidence_files || []).find(item => item?.path);
      if (!file) return null;
      const signed = await window.nexusSupabase.storage.from('match-evidence')
        .createSignedUrl(file.path, 120);
      if (signed.error) throw signed.error;
      const response = await fetch(signed.data.signedUrl);
      return {
        status: response.status,
        size: Number(response.headers.get('content-length') || 0),
        type: response.headers.get('content-type') || ''
      };
    }, matchId);

    if (!evidence) test.skip(true, 'No hay evidencia QA previamente cargada para validar lectura privada.');
    expect(evidence.status).toBe(200);
    expect(evidence.type).toContain('image/');
  });
});
