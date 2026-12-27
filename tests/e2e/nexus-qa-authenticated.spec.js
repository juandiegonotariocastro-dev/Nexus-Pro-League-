const { test, expect } = require('@playwright/test');

const qaUrl = process.env.NEXUS_QA_SUPABASE_URL;
const qaKey = process.env.NEXUS_QA_SUPABASE_ANON_KEY;
const creds = role => ({
  email: process.env['NEXUS_QA_' + role.toUpperCase() + '_EMAIL'],
  password: process.env['NEXUS_QA_' + role.toUpperCase() + '_PASSWORD'],
});

async function prepareQa(page) {
  if (!qaUrl || !qaKey) throw new Error('Falta la configuración del proyecto QA.');
  await page.route('**/nexus-app.js*', async route => {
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
  await expect.poll(() => page.evaluate(() => window.nexusSupabase.supabaseUrl)).toBe(qaUrl);
  // Wait for dynamically injected navigation groups before testing role-based visibility.
  await expect(page.locator('#nexusAdminNav')).toBeAttached({ timeout: 15000 });
}

async function ensureQaAccountMetadata(page, credentialRole) {
  const account = creds(credentialRole);
  if (!account.email || !account.password) test.skip(true, 'Faltan credenciales QA para ' + credentialRole + '.');
  const prepared = await page.evaluate(async ({ email, password, role }) => {
    const auth = window.nexusSupabase.auth;
    const signed = await auth.signInWithPassword({ email, password });
    if (signed.error || !signed.data.user) {
      return { ok: false, reason: signed.error?.message || 'la cuenta no existe en QA' };
    }
    const current = signed.data.user.user_metadata || {};
    const metadata = { ...current, gamertag: current.gamertag || ('NEXUS QA ' + role.toUpperCase()), primary_position: current.primary_position || 'MC', secondary_position: current.secondary_position || null, jersey_number: current.jersey_number ?? null };
    const updated = await auth.updateUser({ data: metadata });
    if (updated.error) throw updated.error;
    const signedOut = await auth.signOut();
    if (signedOut.error) throw signedOut.error;
    return { ok: true };
  }, { email: account.email, password: account.password, role: credentialRole });
  if (!prepared.ok) test.skip(true, 'Cuenta QA ' + credentialRole.toUpperCase() + ' no autenticable: ' + prepared.reason + '. Requiere credenciales válidas dedicadas de QA.');
}

async function login(page, role, credentialRole = role) {
  const account = creds(credentialRole);
  if (!account.email || !account.password) test.skip(true, 'Faltan credenciales QA para ' + credentialRole + '.');
  await page.locator('#nexusHeaderLogin').click();
  await expect(page.locator('#loginGate')).toBeVisible();
  await page.locator('#accessType').selectOption(role);
  await page.locator('#accessUser').fill(account.email);
  await page.locator('#accessPass').fill(account.password);
  let authDialogMessage = '';
  const dialogHandler = async dialog => { authDialogMessage = dialog.message(); await dialog.accept(); };
  page.on('dialog', dialogHandler);
  try {
    await page.locator('#nexusPasswordLoginButton').click();
    await expect(page.locator('#loginGate')).toBeHidden({ timeout: 20000 });
  } catch (error) {
    if (authDialogMessage) throw new Error('La aplicación rechazó el acceso como ' + role + ': ' + authDialogMessage);
    throw error;
  } finally { page.off('dialog', dialogHandler); }
  await expect(page.locator('#nexusHeaderAccount')).toBeVisible();
  const roleInApp = await page.evaluate(() => window.eval('session?.role'));
  if (credentialRole === 'dt' && role === 'player') expect(['player', 'dt']).toContain(roleInApp);
  else expect(roleInApp).toBe(role);
}

async function ensureQaDtReady(page) {
  await ensureQaAccountMetadata(page, 'dt');
  await login(page, 'player', 'dt');
  const role = await page.evaluate(() => window.eval('session?.role'));
  if (role !== 'dt') {
    await expect(page.locator('#selfTeamName')).toBeVisible();
    await page.locator('#selfTeamName').fill('NEXUS QA DT CLUB');
    let creationMessage = '';
    page.once('dialog', async dialog => { creationMessage = dialog.message(); await dialog.accept(); });
    await page.getByRole('button', { name: 'Crear equipo y convertirme en DT' }).click();
    expect(creationMessage).toContain('¡Equipo creado!');
    await expect.poll(() => page.evaluate(() => window.eval('session?.role'))).toBe('dt');
  }
  await page.locator('#nexusHeaderLogout').click();
  await expect.poll(() => page.evaluate(async () => (await window.nexusSupabase.auth.getSession()).data.session)).toBeNull();
}
test.describe('NEXUS authenticated QA — real Supabase sessions', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!qaUrl || !qaKey, 'La suite autenticada solo se ejecuta en el workflow manual de QA.');
    await prepareQa(page);
    await openApp(page);
  });

  for (const role of ['player', 'dt']) {
    test(role + ': login, permissions and logout', async ({ page }) => {
      if (role === 'dt') await ensureQaDtReady(page);
      else await ensureQaAccountMetadata(page, role);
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
    await ensureQaAccountMetadata(page, 'player');
    await login(page, 'player');
    await page.locator('#nexusHeaderLogout').click();
    await expect.poll(() => page.evaluate(async () => (await window.nexusSupabase.auth.getSession()).data.session)).toBeNull();
    const account = creds('player');
    if (!account.email || !account.password) test.skip(true, 'Faltan credenciales QA de jugador.');
    await page.locator('#nexusHeaderLogin').click();
    await page.locator('#accessType').selectOption('dt');
    await page.locator('#accessUser').fill(account.email);
    await page.locator('#accessPass').fill(account.password);
    const dialogPromise = page.waitForEvent('dialog');
    await page.locator('#nexusPasswordLoginButton').click();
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
    await expect(page.locator('#nexusVerifyAdminEmail')).toBeVisible();
    await expect(page.locator('#nexusPasswordLoginButton')).toBeHidden();
  });

  test('admin-only UI permissions use a role fixture, not a password Auth session', async ({ page }) => {
    await page.evaluate(() => {
      window.eval("session={role:'admin',user:'QA admin fixture'};applyPermissions();window.nexusSyncAdminNavigation?.();");
    });
    expect(await page.evaluate(() => window.eval("show('nexusAdminAudit')"))).toBe(true);
    await expect(page.locator('#nexusAdminNav')).toBeVisible();

    await page.evaluate(() => {
      window.eval("session={role:'player',user:'QA player fixture'};applyPermissions();window.nexusSyncAdminNavigation?.();");
    });
    expect(await page.evaluate(() => window.eval("show('nexusAdminAudit')"))).toBe(false);
    await expect(page.locator('#nexusAdminNav')).toBeHidden();
  });

  test('DT uploads and downloads a real private match-evidence file', async ({ page }) => {
    const account = creds('dt');
    const matchId = process.env.NEXUS_QA_MATCH_ID;
    if (!account.email || !account.password || !matchId) {
      test.skip(true, 'Requiere cuenta DT QA y un partido reservado exclusivamente para E2E.');
    }
    await ensureQaDtReady(page);
    await login(page, 'dt');
    const matchTeams = await page.evaluate(async id => {
      const match = await window.nexusSupabase.from('matches').select('home_team_id,away_team_id').eq('id', id).single();
      if (match.error) throw match.error;
      return [match.data.home_team_id, match.data.away_team_id];
    }, matchId);
    const currentTeam = await page.evaluate(() => window.eval('session?.team'));
    test.skip(!matchTeams.includes(currentTeam), 'La cuenta DT de QA no pertenece a los equipos del partido reservado para evidencias.');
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
