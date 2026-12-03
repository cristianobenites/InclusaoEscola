async (page) => {
  // Varredura de layout em tablets, computadores e celular com letra grande (todas as telas).
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.setUserAgentOverride', { userAgent: UA });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const erros = [];
  page.on('pageerror', (e) => erros.push('pageerror ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push('console ' + m.text().slice(0, 160)); });
  const auditar = () => page.evaluate(() => {
    const W = innerWidth;
    const desc = (el) => {
      const t = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      return el.tagName.toLowerCase() + (t ? ` "${t}"` : '') + (el.className && typeof el.className === 'string' ? ' .' + el.className.split(' ').slice(0, 3).join('.') : '');
    };
    const rolavel = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (['auto', 'scroll', 'hidden', 'clip'].includes(s.overflowX)) return true; } return false; };
    const fora = new Set(), pequenos = new Set(), fontes = new Set(), cortados = new Set();
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') continue;
      if (r.right > W + 1 && !rolavel(el)) fora.add(desc(el) + ' (até ' + Math.round(r.right) + 'px)');
      if (el.matches('button, a[href], input[type=checkbox], input[type=radio], select, [role=button], summary') && !el.disabled && (r.height < 32 || r.width < 32)) pequenos.add(desc(el) + ` ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (el.matches('input:not([type=checkbox]):not([type=radio]), textarea, select') && parseFloat(cs.fontSize) < 16) fontes.add(desc(el) + ' ' + cs.fontSize);
      if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 2 && cs.overflowX !== 'visible' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && cs.textOverflow !== 'ellipsis') cortados.add(desc(el));
    }
    return { transborda: document.documentElement.scrollWidth - W, fora: [...fora].slice(0, 8), pequenos: [...pequenos].slice(0, 12), fontes_menores_16: [...fontes].slice(0, 6), texto_cortado: [...cortados].slice(0, 6) };
  });
  const telas = [
    ['lista', '/estudantes'],
    ['lista filtrada', '/estudantes?municipio=m2&escola=s2&docs=rascunho'],
    ['estudante', '/estudantes/e1'],
    ['estudante nome longo', '/estudantes/e9'],
    ['ficha concluida', '/estudantes/e1/preencher/ficha-observacao/r0'],
    ['entrevista nova', '/estudantes/e5/preencher/entrevista-familia'],
    ['estudo rascunho', '/estudantes/e1/preencher/estudo-de-caso/r2'],
    ['documento unificado novo', '/estudantes/e1/preencher/documento-unificado'],
    ['modelos', '/formularios'],
    ['perfil', '/perfil'],
    ['admin', '/admin'],
    ['estudante e1 360', '/estudantes/e2'],
  ];
  const larguras = [[768, 1024, true, 1], [820, 1180, true, 1], [1024, 768, true, 1], [1180, 820, true, 1], [1280, 800, false, 1], [1440, 900, false, 1], [1920, 1080, false, 1], [360, 780, true, 1.3], [390, 844, true, 1.5]];
  const res = {};
  for (const [w, h, toque, letra] of larguras) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: toque ? 2 : 1, mobile: toque && w < 700 });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: toque, maxTouchPoints: 5 });
    for (const [nome, url] of telas) {
      await page.goto('http://localhost:8090' + url); await page.waitForTimeout(1800);
      if (letra !== 1) await page.evaluate((f) => { document.documentElement.style.fontSize = (16 * f) + 'px'; }, letra);
      await page.waitForTimeout(150);
      const a = await auditar();
      if (!toque) a.pequenos = [];
      if (w >= 640 && !toque) a.fontes_menores_16 = [];
      if (w >= 640) a.fontes_menores_16 = [];
      const tem = a.transborda > 0 || a.fora.length || a.pequenos.length || a.fontes_menores_16.length || a.texto_cortado.length;
      if (tem) for (const k of ['fora', 'pequenos', 'fontes_menores_16', 'texto_cortado']) for (const it of a[k]) (res[k + ': ' + it.replace(/\d+x\d+$/, '').trim()] ??= []).push(`${w}x${h}${letra !== 1 ? ' letra ' + letra : ''}/${nome}`);
      if (a.transborda > 0) (res['transborda'] ??= []).push(`${w}${letra !== 1 ? ' letra ' + letra : ''}/${nome} +${a.transborda}px`);
    }
  }
  res.erros = [...new Set(erros)].slice(0, 15);
  return Object.entries(res).map(([k, v]) => k + '  <=  ' + (Array.isArray(v) ? (v.length > 8 ? v.length + ' telas: ' + v.slice(0, 4).join(', ') + '…' : v.join(', ')) : v)).join(String.fromCharCode(10));
}
