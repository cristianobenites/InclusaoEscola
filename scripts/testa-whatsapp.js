async (page) => {
  // Bateria "link aberto pelo WhatsApp": navegador interno do app, sem estar conectado, links que não abrem.
  const B = 'http://localhost:8090';
  const R = [];
  const ok = (c, t) => R.push((c ? 'OK   ' : 'FALHA') + ' ' + t);
  const passo = async (n, f) => { try { await f(); } catch (e) { R.push('ERRO  ' + n + ': ' + String(e.message).split(String.fromCharCode(10))[0].slice(0, 150)); } };
  const cdp = await page.context().newCDPSession(page);
  // navegador interno do WhatsApp no Android (WebView: "; wv)" no nome do navegador)
  const UA_WHATSAPP = 'Mozilla/5.0 (Linux; Android 12; SM-A125M Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/158.0.0.0 Mobile Safari/537.36 WhatsApp/2.24';
  await cdp.send('Network.setUserAgentOverride', { userAgent: UA_WHATSAPP });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 700, deviceScaleFactor: 3, mobile: true });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const CHAVE = 'sb-cmuynbifmywajjtbktpw-auth-token';
  await page.goto(B + '/estudantes'); await page.waitForTimeout(1500);
  const sessao = await page.evaluate((k) => localStorage.getItem(k), CHAVE);
  // o login simulado devolve a mesma sessão de teste
  await page.route('**/auth/v1/token*', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: sessao }));

  await passo('W1 link sem estar conectado', async () => {
    await page.evaluate((k) => { localStorage.removeItem(k); sessionStorage.clear(); }, CHAVE);
    const link = '/estudantes/e1/preencher/estudo-de-caso/r2';
    await page.goto(B + link); await page.waitForTimeout(2000);
    ok(page.url().endsWith('/entrar'), 'W1 link recebido sem estar conectado leva à tela de entrada');
    ok(await page.getByText(/aplicativo de mensagens/).isVisible(), 'W1 dica para quem abriu dentro do WhatsApp aparece na entrada');
    await page.screenshot({ path: 'reports/prints/whatsapp-entrar-375.png', scale: 'css' });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 700, deviceScaleFactor: 3, mobile: true });
    await page.locator('input[type=email]').fill('ana.teste@teste.inclusao.local');
    await page.locator('input[type=password]').fill('senha-ficticia-teste');
    await page.getByRole('button', { name: 'Entrar' }).click(); await page.waitForTimeout(2500);
    ok(page.url().endsWith(link), 'W1 depois de entrar, abre o documento do link (e não a lista): ' + page.url().replace(B, ''));
  });

  await passo('W2 link sem estar conectado com recarga', async () => {
    await page.evaluate((k) => { localStorage.removeItem(k); }, CHAVE);
    const link = '/estudantes/e2';
    await page.goto(B + link); await page.waitForTimeout(1500);
    await page.reload(); await page.waitForTimeout(1500); // o navegador do app recarregou a página de entrada
    await page.locator('input[type=email]').fill('ana.teste@teste.inclusao.local');
    await page.locator('input[type=password]').fill('senha-ficticia-teste');
    await page.getByRole('button', { name: 'Entrar' }).click(); await page.waitForTimeout(2500);
    ok(page.url().endsWith(link), 'W2 mesmo se a página de entrada recarregar, volta ao link: ' + page.url().replace(B, ''));
    await page.goto(B + '/estudantes'); await page.waitForTimeout(1200);
    ok(page.url().endsWith('/estudantes'), 'W2 o link guardado é usado uma vez só (não volta para ele depois)');
  });

  await passo('W3 documento sem acesso', async () => {
    await page.route('**/rest/v1/respostas?*id=eq.sem-acesso*', (r) => r.fulfill({ status: 406, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' }) }));
    await page.goto(B + '/estudantes/e1/preencher/ficha-observacao/sem-acesso'); await page.waitForTimeout(2500);
    ok(await page.getByText('Não foi possível abrir este documento').isVisible(), 'W3 link de documento sem acesso explica o que houve (sem formulário vazio)');
    ok((await page.locator('textarea').count()) === 0, 'W3 não mostra campos para digitar à toa');
    await page.screenshot({ path: 'reports/prints/whatsapp-sem-acesso-375.png', scale: 'css' });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 700, deviceScaleFactor: 3, mobile: true });
    await page.getByRole('link', { name: 'Abrir o estudante' }).click(); await page.waitForTimeout(1500);
    ok(page.url().endsWith('/estudantes/e1'), 'W3 botão "Abrir o estudante" funciona');
  });

  await passo('W4 estudante sem acesso', async () => {
    await page.route('**/rest/v1/estudantes?*id=eq.sem-acesso*', (r) => r.fulfill({ status: 406, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'PGRST116', message: 'no rows' }) }));
    await page.goto(B + '/estudantes/sem-acesso'); await page.waitForTimeout(2500);
    ok(await page.getByText('Não foi possível abrir este estudante').isVisible(), 'W4 link de estudante sem acesso explica e oferece "Ver meus estudantes"');
  });

  await passo('W5 imprimir dentro do WhatsApp', async () => {
    await page.goto(B + '/estudantes/e1/preencher/ficha-observacao/r0'); await page.waitForTimeout(2200);
    await page.getByTitle('Imprimir ou salvar em PDF').click(); await page.waitForTimeout(400);
    ok(await page.getByText(/impressão não funciona dentro do WhatsApp/).isVisible(), 'W5 imprimir dentro do WhatsApp explica como abrir no navegador');
    await page.getByRole('alertdialog').getByRole('button').last().click();
  });

  await passo('W6 barras de baixo com margem de segurança', async () => {
    const pb = await page.evaluate(() => { const el = [...document.querySelectorAll('.embaixo-seguro')][0]; return el ? getComputedStyle(el).paddingBottom : null; });
    ok(pb === '12px', 'W6 barra de documento concluído tem margem para a barra de gestos: ' + pb);
  });

  await passo('W7 tela de carregamento', async () => {
    await page.route('**/src/main.tsx', async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); r.fallback(); });
    page.goto(B + '/entrar').catch(() => {});
    await page.waitForTimeout(1200);
    const txt = await page.evaluate(() => document.body.innerText).catch(() => '');
    ok(/Carregando/.test(txt), 'W7 enquanto o sistema carrega aparece "Carregando…" (antes: tela branca)');
    await page.screenshot({ path: 'reports/prints/whatsapp-carregando-375.png', scale: 'css' });
    await page.unroute('**/src/main.tsx');
    await page.waitForTimeout(3000);
    ok(await page.locator('input[type=email]').isVisible().catch(() => false) || page.url().includes('/estudantes'), 'W7 depois a tela normal substitui o "Carregando"');
  });

  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [CHAVE, sessao]);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await cdp.send('Network.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36' });
  return R.join(String.fromCharCode(10));
}
