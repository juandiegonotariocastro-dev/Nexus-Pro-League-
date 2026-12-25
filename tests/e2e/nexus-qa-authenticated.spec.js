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
  await expect(page.locator('#loginGate')).toBeHidden({ timeout: 20000 });
  await expect(page.locator('#nexusHeaderAccount')).toBeVisible();
  const roleInApp = await page.evaluate(() => window.eval('session?.role'));
  expect(roleInApp).toBe(role);
}

test.describe('NEXUS authenticated QA — real Supabase sessions', () => {
  test.beforeEach(async ({ page }) => {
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
    let alertText = '';
    page.once('dialog', async dialog => {
      alertText = dialog.message();
      await dialog.accept();
    });
    await page.locator('#nexusHeaderLogin').click();
    await page.locator('#accessType').selectOption('dt');
    await page.locator('#accessUser').fill(account.email);
    await page.locator('#accessPass').fill(account.password);
    await page.locator('#nexusPasswordLoginButton').click();
    await expect.poll(async () => {
      return page.evaluate(async () => (await window.nexusSupabase.auth.getSession()).data.session);
    }).toBeNull();
    expect(alertText).toContain('No tienes un equipo asignado como DT');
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
    await expect(page.locator('#nexusVerifyAdminEmail')).toBeVisible();
    await expect(page.locator('#nexusPasswordLoginButton')).toBeHidden();
  });


  test('admin QA identity has admin role and admin-only UI (Google callback is tested separately)', async ({ page }) => {
    const account = creds('admin');
    if (!account.email || !account.password) test.skip(true, 'Faltan credenciales de administrador QA.');
    const result = await page.evaluate(async account => {
      const auth = await window.nexusSupabase.auth.signInWithPassword(account);
      if (auth.error || !auth.data.user) throw auth.error || new Error('No se pudo autenticar la cuenta QA.');
      const profile = await window.nexusSupabase.from('profiles').select('role').eq('id', auth.data.user.id).single();
      if (profile.error) throw profile.error;
      window.eval("session={role:'admin',user:'QA admin'};applyPermissions();");
      return { role: profile.data.role, userId: auth.data.user.id };
    }, account);
    expect(result.role).toBe('admin');
    expect(result.userId).toBeTruthy();
    expect(await page.evaluate(() => window.eval("show('nexusAdminAudit')"))).toBe(true);
    await expect(page.locator('#nexusAdminNav')).toBeVisible();
    await page.evaluate(() => window.nexusSupabase.auth.signOut());
  });

  test('DT uploads and downloads a real private match-evidence file', async ({ page }) => {
    const account = creds('dt');
    const matchId = process.env.NEXUS_QA_MATCH_ID;
    if (!account.email || !account.password || !matchId) {
      test.skip(true, 'Requiere cuenta DT QA y un partido reservado exclusivamente para E2E.');
    }
    await login(page, 'dt');
    await page.evaluate(async () => {
      await window.nexusLoadMyTeamData();
      await window.eval('renderDTMatchReports()');
    });
    const fileInput = page.locator('#mr-files-' + matchId);
    await expect(fileInput).toBeAttached({ timeout: 20000 });

    const lineup = await page.evaluate(async id => {
      const players = db.players.filter(player => player.team === session.team);
      if (players.length < 11) return { ok: false, reason: 'La plantilla QA no tiene once jugadores.' };
      const current = await window.nexusSupabase.from('match_team_lineups')
        .select('match_id').eq('match_id', id).eq('team_id', session.team).maybeSingle();
      if (current.error) return { ok: false, reason: current.error.message };
      if (current.data) return { ok: true };
      players.forEach((player, index) => {
        const slot = document.getElementById('ml-slot-' + id + '-' + player.id);
        const played = document.getElementById('ml-played-' + id + '-' + player.id);
        if (slot) slot.value = index < 11 ? 'starter' : 'none';
        if (played) played.checked = index < 11;
      });
      await window.eval('saveDTMatchLineup("' + id + '")');
      return { ok: true };
    }, matchId);
    expect(lineup.ok, lineup.reason).toBe(true);

    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/F0sAAAAASUVORK5CYII=', 'base64');
    await fileInput.setInputFiles({ name: 'nexus-qa-evidence.png', mimeType: 'image/png', buffer: png });
    page.once('dialog', dialog => dialog.accept());
    await page.evaluate(id => window.eval('submitDTMatchReport("' + id + '")'), matchId);

    const evidencePath = await page.evaluate(async id => {
      const auth = await window.nexusSupabase.auth.getUser();
      if (auth.error || !auth.data.user) throw new Error('No hay sesión QA autenticada.');
      const report = await window.nexusSupabase.from('match_team_reports')
        .select('evidence_files').eq('match_id', id)
        .eq('reported_by', auth.data.user.id).eq('status', 'submitted').single();
      if (report.error) throw report.error;
      const evidence = (report.data.evidence_files || [])[0];
      if (!evidence?.path) throw new Error('No se guardó la ruta de evidencia.');
      return evidence.path;
    }, matchId);

    try {
      const downloaded = await page.evaluate(async path => {
        const signed = await window.nexusSupabase.storage.from('match-evidence').createSignedUrl(path, 120);
        if (signed.error) throw signed.error;
        const response = await fetch(signed.data.signedUrl);
        const bytes = new Uint8Array(await response.arrayBuffer());
        return { status: response.status, size: bytes.length, type: response.headers.get('content-type') };
      }, evidencePath);
      expect(downloaded.status).toBe(200);
      expect(downloaded.size).toBeGreaterThan(20);
      expect(downloaded.type).toContain('image/png');
    } finally {
      await page.evaluate(async args => {
        const detached = await window.nexusSupabase.rpc('nexus_attach_match_evidence', {
          p_match_id: args.id, p_files: []
        });
        if (detached.error) throw detached.error;
        const removed = await window.nexusSupabase.storage.from('match-evidence').remove([args.path]);
        if (removed.error) throw removed.error;
      }, { id: matchId, path: evidencePath });
    }
  });
});
