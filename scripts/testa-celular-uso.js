async (page) => {
  // Fase B: fluxos de uso no celular (Android, toque), com a simulação ativa (scripts/simula-celular.js).
  const B = 'http://localhost:8090';
  const R = [];
  let s; let idNovo; let atual = [360, 780];
  const ok = (cond, txt) => R.push((cond ? 'OK   ' : 'FALHA') + ' ' + txt);
  const cdp = await page.context().newCDPSession(page);
  const tela = (w, h) => { atual = [w, h]; return cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 3, mobile: true }); };
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await tela(360, 780);
  const servidor = () => page.evaluate(() => fetch('https://cmuynbifmywajjtbktpw.supabase.co/rest/v1/__store').then((r) => r.json()));
  // o print do Playwright desfaz o tamanho simulado: refaz depois de cada print
  const foto = async (n) => { await page.screenshot({ path: `.playwright-mcp/celB-${n}.png`, scale: 'css' }); await tela(...atual); await page.waitForTimeout(150); };
  const dentro = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { esq: Math.round(r.left), dir: Math.round(r.right), topo: Math.round(r.top), base: Math.round(r.bottom), W: innerWidth, H: innerHeight }; });
  const visivel = (d) => d && d.esq >= 0 && d.dir <= d.W && d.topo >= 0 && d.base <= d.H;
  const passo = async (nome, f) => { try { await f(); } catch (e) { R.push('ERRO  ' + nome + ': ' + String(e.message).split(String.fromCharCode(10))[0].slice(0, 150)); await page.keyboard.press('Escape').catch(() => {}); } };
  await page.context().setOffline(false);
  // o aviso "sair sem salvar?" do navegador trava a automação: nos testes ele é desligado
  await page.addInitScript(() => { const o = window.addEventListener; window.addEventListener = function (t, ...a) { if (t === 'beforeunload') return; return o.call(this, t, ...a); }; });
  await page.goto(B + '/estudantes'); await page.waitForTimeout(1000);
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('inclusao:rascunho')) localStorage.removeItem(k); });

  await passo('B1 ficha nova', async () => {
    await page.goto(B + '/estudantes/e5'); await page.waitForTimeout(1500);
    await page.getByRole('link', { name: /Nova observação/ }).first().click(); await page.waitForTimeout(2000);
    ok(/preencher\/ficha-observacao$/.test(page.url()), 'B1 "+" da Ficha abre documento novo');
    await page.locator('input[type=date]').first().fill('2026-12-03');
    await page.locator('input.campo[type=text]').first().fill('Professora Teste (fictício)');
    const pilula = page.locator('section button[aria-pressed]').first();
    await pilula.click(); ok((await pilula.getAttribute('aria-pressed')) === 'true', 'B1 opção (pílula) marca ao toque: "' + (await pilula.innerText()) + '"');
    const label = page.locator('section label:has(input[type=checkbox])').first();
    if (await label.count()) { await label.click(); ok(await label.locator('input').isChecked(), 'B1 caixa de marcar responde ao toque no texto da opção'); }
    const sim = page.locator('section button[aria-pressed]', { hasText: /^Sim$/ }).first();
    if (await sim.count()) { await sim.click(); await page.waitForTimeout(200); ok(await page.getByPlaceholder('Detalhes e observações').first().isVisible(), 'B1 "Sim" na verificação abre o campo de detalhes'); }
    await page.locator('textarea').first().fill('Observação longa digitada no celular. '.repeat(8));
    await page.waitForTimeout(14500);
    ok(/ficha-observacao\/n\d+/.test(page.url()), 'B1 salvamento automático gravou e o endereço ganhou o id: ' + page.url().replace(B, ''));
    ok((await page.getByText(/Salvo às|Tudo salvo/).count()) > 0, 'B1 aparece a situação "Salvo"');
    idNovo = page.url().split('/').pop();
    const fs = await page.locator('textarea').first().evaluate((el) => getComputedStyle(el).fontSize);
    ok(fs === '16px', 'B1 letra dos campos no celular é 16px (sem zoom automático do iPhone): ' + fs);
  });

  await passo('B2 recarregar', async () => {
    await page.reload(); await page.waitForTimeout(2500);
    ok((await page.locator('textarea').first().inputValue()).startsWith('Observação longa'), 'B2 depois de recarregar a aba, o texto continua');
  });

  await passo('B3 sem conexao', async () => {
    await page.route('**/rest/v1/respostas?*', (r) => (r.request().method() === 'PATCH' ? r.abort('internetdisconnected') : r.fallback()));
    await page.locator('textarea').nth(1).fill('Escrito sem internet.');
    await page.waitForTimeout(14000);
    ok(await page.getByText('Sem conexão para salvar.').first().isVisible(), 'B3 sem conexão aparece a barra "Sem conexão para salvar"');
    await foto('sem-internet');
    await page.unroute('**/rest/v1/respostas?*');
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(2500);
    s = await servidor();
    const doc = s.store.find((x) => x.id === idNovo);
    ok(doc && Object.values(doc.dados).includes('Escrito sem internet.'), 'B3 com a conexão de volta, salvou sozinho');
    ok(!(await page.getByText('Sem conexão para salvar.').first().isVisible()), 'B3 a barra some depois de salvar');
  });

  await passo('B4 copia no aparelho', async () => {
    await page.route('**/rest/v1/respostas?*', (r) => (r.request().method() === 'PATCH' ? r.abort() : r.fallback()));
    await page.locator('textarea').nth(2).fill('Texto que não chegou ao servidor.');
    await page.waitForTimeout(800);
    await page.reload(); await page.waitForTimeout(2500);
    ok(await page.getByText(/Recuperamos o que você tinha escrito/).isVisible(), 'B4 ao reabrir, avisa que recuperou o texto guardado no aparelho');
    ok((await page.locator('textarea').nth(2).inputValue()) === 'Texto que não chegou ao servidor.', 'B4 o texto recuperado está no campo');
    await page.unroute('**/rest/v1/respostas?*');
  });

  await passo('B5 entender a pergunta', async () => {
    await tela(320, 640);
    const ajuda = page.locator('button[title="Entender a pergunta"]').nth(1);
    await ajuda.scrollIntoViewIfNeeded();
    const tam = await dentro(ajuda);
    ok(tam.dir - tam.esq >= 36 && tam.base - tam.topo >= 36, `B5 botão "Entender a pergunta" com tamanho de dedo: ${tam.dir - tam.esq}x${tam.base - tam.topo}`);
    await ajuda.click(); await page.waitForTimeout(300);
    const caixa = page.locator('div.fixed.inset-x-3').first();
    ok(visivel(await dentro(caixa)), 'B5 explicação da pergunta aparece inteira na tela de 320 px: ' + JSON.stringify(await dentro(caixa)));
    await foto('ajuda-320');
    await caixa.getByLabel('Fechar').click();
    ok(!(await caixa.isVisible().catch(() => false)), 'B5 fecha pelo X');
  });

  await passo('B6 secoes', async () => {
    await tela(360, 780);
    await page.goto(B + '/estudantes/e9/preencher/entrevista-familia'); await page.waitForTimeout(2000);
    const sec3 = page.locator('aside a').nth(2);
    await sec3.click(); await page.waitForTimeout(900);
    const alvo = await sec3.getAttribute('href');
    const d = await dentro(page.locator(alvo + ' h2'));
    ok(d.topo >= 56 && d.topo < 300, `B6 tocar na seção 3 leva ao título dela, abaixo do cabeçalho (topo ${d.topo})`);
  });

  await passo('B7 faltam obrigatorios', async () => {
    await tela(320, 560);
    await page.locator('textarea').first().fill('um campo só');
    const topo = page.getByRole('button', { name: 'Concluir' }).first();
    ok(!(await topo.getAttribute('class')).includes('btn-primario'), 'B7 "Concluir" do topo não é mais o botão azul');
    await topo.click(); await page.waitForTimeout(300);
    const dlg = page.getByRole('alertdialog');
    ok(await dlg.isVisible(), 'B7 Concluir pede confirmação');
    await dlg.getByRole('button', { name: 'Concluir' }).click(); await page.waitForTimeout(500);
    ok(await page.getByText('Faltam campos obrigatórios').isVisible(), 'B7 lista os campos obrigatórios que faltam');
    await foto('faltam-320');
    const btn = page.getByRole('alertdialog').getByRole('button').last();
    await btn.scrollIntoViewIfNeeded();
    ok(visivel(await dentro(btn)), 'B7 com a lista longa, dá para rolar até o botão de fechar em 320x560: ' + JSON.stringify(await dentro(btn)));
    await btn.click(); await page.waitForTimeout(300);
    ok((await page.getByRole('alertdialog').count()) === 0, 'B7 o aviso fecha');
  });

  await passo('B8 tabela', async () => {
    await tela(360, 780);
    await page.goto(B + '/estudantes/e1/preencher/estudo-de-caso/r2'); await page.waitForTimeout(2500);
    const add = page.getByRole('button', { name: 'Adicionar linha' }).first();
    await add.scrollIntoViewIfNeeded(); await add.click(); await page.waitForTimeout(200);
    const cel = page.getByPlaceholder('Ação').first();
    await cel.fill('Organizar rotina visual');
    ok((await dentro(cel)).dir <= 360, 'B8 linha da tabela cabe na largura');
    await foto('tabela-360');
    const lixo = page.getByRole('button', { name: 'Remover linha' }).first();
    const t = await dentro(lixo);
    ok(t.dir - t.esq >= 36 && t.base - t.topo >= 36, `B8 botão remover linha com tamanho de dedo: ${t.dir - t.esq}x${t.base - t.topo}`);
    await lixo.click(); await page.waitForTimeout(200);
    ok((await page.getByPlaceholder('Ação').count()) === 0, 'B8 remover linha funciona');
  });

  await passo('B9 voltar', async () => {
    await page.goto(B + '/estudantes/e1'); await page.waitForTimeout(1500);
    await page.getByRole('link', { name: 'Continuar' }).first().click(); await page.waitForTimeout(1800);
    await page.goBack(); await page.waitForTimeout(1500);
    ok(page.url() === B + '/estudantes/e1', 'B9 botão voltar do celular leva do documento ao estudante');
  });

  await passo('B10 novo estudante com teclado', async () => {
    await page.goto(B + '/estudantes'); await page.waitForTimeout(1500);
    await tela(360, 380);
    await page.getByRole('button', { name: /Novo estudante/ }).click(); await page.waitForTimeout(500);
    const btn = page.locator('form').getByRole('button').last();
    await btn.scrollIntoViewIfNeeded();
    ok(visivel(await dentro(btn)), 'B10 com o teclado aberto (360x380) dá para rolar até o último botão do cadastro: ' + (await btn.innerText()));
    await foto('novo-estudante-teclado');
    await page.locator('form input').first().fill('Estudante Teste Celular (fictício)');
    const sel = page.locator('form select').first();
    if (await sel.count()) { const v = await sel.locator('option').nth(1).getAttribute('value'); if (v) await sel.selectOption(v); }
    await page.locator('form').getByRole('button', { name: /Salvar|Cadastrar/ }).last().click(); await page.waitForTimeout(1500);
    s = await servidor();
    ok(s.escritas.some((e) => e.startsWith('POST estudantes')), 'B10 cadastrar estudante pelo celular funciona');
  });

  await passo('B11 janela concluido', async () => {
    await tela(320, 480);
    await page.goto(B + '/estudantes/e1'); await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Nova observação' }).click(); await page.waitForTimeout(400);
    const botoes = page.getByRole('alertdialog').getByRole('button');
    let tudo = true;
    for (let i = 0; i < await botoes.count(); i++) { await botoes.nth(i).scrollIntoViewIfNeeded(); if (!visivel(await dentro(botoes.nth(i)))) tudo = false; }
    ok(tudo, 'B11 janela "documento já concluído" alcança todos os botões em 320x480');
    await foto('janela-320x480');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  });

  await passo('B12 admin', async () => {
    await tela(360, 640);
    await page.goto(B + '/admin'); await page.waitForTimeout(2000);
    const ed = page.getByRole('button', { name: /Editar Beatriz/ });
    const t = await dentro(ed);
    ok(t.base - t.topo >= 36, `B12 botão de editar usuário com tamanho de dedo: ${t.dir - t.esq}x${t.base - t.topo}`);
    await ed.click(); await page.waitForTimeout(600);
    await foto('admin-editar');
    const red = page.getByRole('button', { name: /Redefinir senha/ }).first();
    await red.scrollIntoViewIfNeeded(); await red.click(); await page.waitForTimeout(500);
    await tela(360, 400);
    const conf = page.locator('form').filter({ hasText: 'Redefinir senha' }).getByRole('button').last();
    await conf.scrollIntoViewIfNeeded();
    ok(visivel(await dentro(conf)), 'B12 janela de redefinir senha alcança o botão com o teclado aberto: ' + (await conf.innerText()));
    await foto('admin-redefinir');
    await page.keyboard.press('Escape');
  });

  await passo('B13 ver como', async () => {
    await tela(320, 640);
    await page.goto(B + '/admin'); await page.waitForTimeout(2000);
    await page.getByRole('button', { name: /Ver como Beatriz/ }).click(); await page.waitForTimeout(2000);
    const larg = await page.evaluate(() => document.documentElement.scrollWidth);
    ok(larg <= 320, 'B13 faixa "Vendo como" cabe em 320 px (largura da página ' + larg + ')');
    ok(await page.getByRole('button', { name: /Voltar ao meu acesso/ }).isVisible(), 'B13 botão "Voltar ao meu acesso" visível no celular');
    await foto('ver-como-320');
    await page.getByRole('button', { name: /Voltar ao meu acesso/ }).click(); await page.waitForTimeout(1200);
  });

  await passo('B14 celular deitado', async () => {
    await tela(740, 360);
    await page.goto(B + '/estudantes/e1/preencher/ficha-observacao/r0'); await page.waitForTimeout(2200);
    await page.evaluate(() => window.scrollTo(0, 1500)); await page.waitForTimeout(300);
    const cab = await page.locator('header').first().evaluate((el) => el.getBoundingClientRect().height);
    const barra = await page.getByText('Documento concluído, fechado para edição.').evaluate((el) => el.closest('.sticky').getBoundingClientRect().height);
    ok(cab + barra < 360 * 0.5, `B14 celular deitado: cabeçalho (${Math.round(cab)}px) + barra de concluído (${Math.round(barra)}px) ocupam menos da metade da tela`);
    await foto('deitado');
  });

  await passo('B15 modelos', async () => {
    await tela(360, 780);
    await page.goto(B + '/formularios'); await page.waitForTimeout(2000);
    await page.locator('textarea').first().scrollIntoViewIfNeeded();
    await page.locator('textarea').first().click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
    ok(await page.getByText(/só para conhecer|aqui não dá para responder/i).first().isVisible(), 'B15 Modelos: aviso de só leitura visível ao tocar num campo');
  });

  s = await servidor();
  R.push('gravações simuladas (nenhuma vai ao banco real): ' + s.escritas.filter((e) => !e.includes('auditoria')).length);
  return R.join('\n');
}
