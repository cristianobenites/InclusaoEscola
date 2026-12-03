async (page) => {
  // Simulação para testes de CELULAR, com dados FICTÍCIOS (respostas com estado, estudante de nome longo, cadastro de estudante, atividade do /admin): superadmin vendo dois municípios e quatro escolas, com usuários
  // fictícios para o painel e o "Ver como". Nada é gravado. Gravações que chegarem à rede ficam em __escritasSimuladas().
  const UID = '00000000-0000-4000-8000-000000000001';
  const M = [{ id: 'm1', nome: 'Município Piloto', uf: 'SP' }, { id: 'm2', nome: 'Município Exemplo', uf: 'MG' }];
  const S = [
    { id: 's1', nome: 'EMEF Piloto', municipio_id: 'm1' },
    { id: 's2', nome: 'EM Jardim das Flores', municipio_id: 'm2' },
    { id: 's3', nome: 'EM Vale Verde', municipio_id: 'm2' },
    { id: 's4', nome: 'Creche Municipal Arco-Íris', municipio_id: 'm2' },
  ];
  const nomes = [
    ['Ana Beatriz (fictício)', 's4', 'Berçário'], ['Bruno Lima (fictício)', 's2', '3º ano A'], ['Carla Souza (fictício)', 's2', '5º ano B'],
    ['Davi Rocha (fictício)', 's3', '2º ano'], ['Elisa Prado (fictício)', 's3', '4º ano'], ['Felipe Nunes (fictício)', 's1', '1º ano'],
    ['Gabi Torres (fictício)', 's4', 'Maternal'], ['Heitor Dias (fictício)', 's2', '1º ano'], ['Isis Melo (fictício)', 's1', '3º ano'],
    ['Maria Eduarda Cristina dos Santos Albuquerque de Oliveira Figueiredo (fictício)', 's2', '5º ano B do período integral vespertino'],
  ];
  const E = nomes.map(([nome, escola, turma], i) => ({
    id: `e${i}`, escola_id: escola, turma_id: null, codigo: 'EST-' + (100000 + i * 7919).toString(16).toUpperCase().slice(-6), ano_turma: turma, arquivado: false,
    criado_em: new Date(Date.now() - i * 864e5).toISOString(), estudantes_identidade: { nome, data_nascimento: null, responsavel_nome: null }, turmas: null,
  }));
  const R = [
    ['e1', 'ficha-observacao', 'concluido'], ['e1', 'entrevista-familia', 'concluido'], ['e1', 'estudo-de-caso', 'rascunho'],
    ['e2', 'ficha-observacao', 'concluido'], ['e2', 'entrevista-familia', 'concluido'], ['e2', 'estudo-de-caso', 'concluido'], ['e2', 'documento-unificado', 'concluido'],
    ['e3', 'ficha-observacao', 'rascunho'], ['e0', 'ficha-observacao-infantil', 'concluido'], ['e4', 'ficha-observacao', 'concluido'], ['e4', 'entrevista-familia', 'rascunho'],
    ['e7', 'ficha-observacao', 'rascunho'],
  ].map(([estudante_id, formulario_id, status]) => ({ estudante_id, formulario_id, status }));
  const U = [
    { id: UID, nome: 'Ana Souza (teste)', email: 'ana.teste@teste.inclusao.local', papel: 'superadmin', municipio_id: 'm1', municipio: 'Município Piloto', escola_id: null, escola: null, ultimo_acesso: null, criado_em: '2026-09-14T12:00:00Z', bloqueado: false, escolas_ids: [], escolas_nomes: [], trocar_senha: false },
    { id: 'u2', nome: 'Beatriz Regente (fictício)', email: 'beatriz@teste.inclusao.local', papel: 'professor_regente', municipio_id: 'm2', municipio: 'Município Exemplo', escola_id: 's2', escola: 'EM Jardim das Flores', ultimo_acesso: null, criado_em: '2026-11-20T12:00:00Z', bloqueado: false, escolas_ids: ['s2'], escolas_nomes: ['EM Jardim das Flores'], trocar_senha: true },
    { id: 'u3', nome: 'Carlos Secretaria (fictício)', email: 'carlos@teste.inclusao.local', papel: 'gestao', municipio_id: 'm2', municipio: 'Município Exemplo', escola_id: null, escola: null, ultimo_acesso: null, criado_em: '2026-11-20T12:00:00Z', bloqueado: false, escolas_ids: [], escolas_nomes: [], trocar_senha: false },
  ];
  const VISAO = {
    u2: { perfil: { id: 'u2', nome: 'Beatriz Regente (fictício)', papel: 'professor_regente', municipio_id: 'm2', escola_id: 's2' }, escolas: ['s2'], estudantes: ['e1', 'e7'] },
    u3: { perfil: { id: 'u3', nome: 'Carlos Secretaria (fictício)', papel: 'gestao', municipio_id: 'm2', escola_id: null }, escolas: ['s2', 's3', 's4'], estudantes: ['e0', 'e1', 'e2', 'e3', 'e4', 'e6', 'e7'] },
  };
  const perfil = { id: UID, nome: 'Ana Souza (teste)', papel: 'superadmin', municipio_id: 'm1', escola_id: null, trocar_senha: false };
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const jwt = [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: UID, role: 'authenticated', aud: 'authenticated', exp: 4102444800 }), 'simulacao'].join('.');
  const usuario = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'ana.teste@teste.inclusao.local', app_metadata: {}, user_metadata: {}, created_at: '2026-09-14T12:00:00Z' };
  const sessao = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'simulacao', user: usuario };
  const escritas = [];
  const STORE = R.map((r, i) => ({ id: 'r' + i, ...r, formulario_versao: r.formulario_id === 'ficha-observacao-infantil' ? 1 : 3, respondido_por: 'u2', criado_em: '2026-11-25T12:00:00Z', atualizado_em: '2026-11-26T12:00:00.000001+00:00', dados: { data: '2026-11-25', profissional: 'Beatriz Regente (fictício)', interesses: 'Gosta de música e de histórias.' } }));
  let relogio = 1;
  const carimbo = () => new Date(Date.UTC(2026, 11, 3, 12, 0, relogio++)).toISOString().replace('Z', '123456+00:00');
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.context().unrouteAll();
  await page.context().route('https://cmuynbifmywajjtbktpw.supabase.co/**', async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (c, st = 200) => route.fulfill({ status: st, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(c) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (p.startsWith('/auth/v1/user')) return json(usuario);
    if (p.startsWith('/auth/v1/')) return json({});
    if (p === '/rest/v1/rpc/admin_ver_como') { const corpo = JSON.parse(req.postData() || '{}'); return json(VISAO[corpo.p_perfil]); }
    if (p === '/rest/v1/rpc/admin_usuarios') return json(U);
    // apoio ao teste: ler o "servidor" e simular outra tela/aparelho salvando
    if (p === '/rest/v1/__store') return json({ store: STORE, escritas });
    if (p === '/rest/v1/__outra_tela') {
      const c = JSON.parse(req.postData() || '{}');
      const r = STORE.find((x) => x.id === c.id);
      Object.assign(r.dados, c.dados || {}); if (c.status) r.status = c.status; r.atualizado_em = carimbo();
      return json({ ok: true });
    }
    if (p === '/rest/v1/estudantes' && req.method() === 'POST') {
      const corpo = JSON.parse(req.postData() || '{}');
      const e = { id: 'novo' + relogio++, codigo: 'EST-NOVO' + relogio, arquivado: false, criado_em: new Date().toISOString(), turmas: null, estudantes_identidade: { nome: '(novo)', data_nascimento: null, responsavel_nome: null }, ...corpo };
      E.unshift(e); escritas.push('POST estudantes ' + e.id);
      return (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? json({ id: e.id }) : json([{ id: e.id }]);
    }
    if (p === '/rest/v1/estudantes_identidade' && req.method() === 'POST') {
      const c = JSON.parse(req.postData() || '{}'); const e = E.find((x) => x.id === c.estudante_id);
      if (e) e.estudantes_identidade = { nome: c.nome, data_nascimento: c.data_nascimento, responsavel_nome: c.responsavel_nome };
      escritas.push('POST estudantes_identidade'); return json([], 201);
    }
    if (p === '/rest/v1/rpc/admin_atividade') return json([
      { quando: new Date(Date.now() - 6e5).toISOString(), quem: 'u2', quem_nome: 'Beatriz Regente (fictício)', quem_email: 'beatriz@teste.inclusao.local', acao: 'respostas.update', alvo: 'respostas:r2', detalhe: { antes: { status: 'rascunho', dados: {} }, depois: { status: 'rascunho', formulario_id: 'estudo-de-caso', estudante_id: 'e1', dados: { participacao_obs: 'Participa das rodas de conversa com apoio de imagens.' } } }, origem: 'app' },
      { quando: new Date(Date.now() - 9e5).toISOString(), quem: 'u2', quem_nome: 'Beatriz Regente (fictício)', quem_email: 'beatriz@teste.inclusao.local', acao: 'tela.abriu_estudante', alvo: 'estudantes:e1', detalhe: { codigo: 'EST-1A58F' }, origem: 'app' },
      { quando: new Date(Date.now() - 2e6).toISOString(), quem: 'u3', quem_nome: 'Carlos Secretaria (fictício)', quem_email: 'carlos@teste.inclusao.local', acao: 'acesso.login', alvo: null, detalhe: null, origem: 'auth' },
    ]);
    if (p.startsWith('/functions/v1/')) { escritas.push('FUNCAO ' + p); return json({ modo: 'guia', texto: 'Orientação do guia (simulada).', aviso: null }); }
    if (p === '/rest/v1/respostas' && req.method() === 'PATCH') {
      const u = new URL(req.url());
      const id = (u.searchParams.get('id') || '').replace('eq.', '');
      const ver = u.searchParams.get('atualizado_em');
      escritas.push('PATCH respostas ' + id + (ver ? ' se versao=' + ver.replace('eq.', '') : ' sem versao'));
      const r = STORE.find((x) => x.id === id);
      if (!r || (ver && ver.replace('eq.', '') !== r.atualizado_em)) return json([]);
      Object.assign(r, JSON.parse(req.postData() || '{}'), { atualizado_em: carimbo() });
      return json([{ atualizado_em: r.atualizado_em }]);
    }
    if (p === '/rest/v1/respostas' && req.method() === 'POST') {
      const corpo = JSON.parse(req.postData() || '{}');
      const r = { id: 'n' + relogio, criado_em: carimbo(), atualizado_em: carimbo(), ...corpo };
      STORE.push(r); escritas.push('POST respostas ' + r.id);
      return (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? json(r) : json([r]);
    }
    if (req.method() !== 'GET') { escritas.push(req.method() + ' ' + p); return json([], 201); }
    if (p === '/rest/v1/perfis') return (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? json(perfil) : json([perfil]);
    if (p === '/rest/v1/escolas') return json(S);
    if (p === '/rest/v1/municipios') return json(M);
    if (p === '/rest/v1/respostas') {
      const u = new URL(req.url());
      const id = (u.searchParams.get('id') || '').replace('eq.', '');
      const est = (u.searchParams.get('estudante_id') || '').replace('eq.', '');
      const completas = STORE;
      const st = (u.searchParams.get('status') || '').replace('eq.', '');
      const fm = (u.searchParams.get('formulario_id') || '').replace('eq.', '');
      if (id) { const r = completas.find((x) => x.id === id); return (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? json(r) : json(r ? [r] : []); }
      if (est) return json(completas.filter((x) => x.estudante_id === est && (!st || x.status === st) && (!fm || x.formulario_id === fm)));
      return json(STORE.map(({ estudante_id, formulario_id, status }) => ({ estudante_id, formulario_id, status })));
    }
    if (p === '/rest/v1/estudantes' && new URL(req.url()).searchParams.get('id')) {
      const id = new URL(req.url()).searchParams.get('id').replace('eq.', '');
      const e = E.find((x) => x.id === id);
      return (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? json(e) : json(e ? [e] : []);
    }
    if (p === '/rest/v1/estudantes') return json(E);
    return json([]);
  });
  await page.goto('http://localhost:8090/entrar');
  await page.evaluate((s) => localStorage.setItem('sb-cmuynbifmywajjtbktpw-auth-token', JSON.stringify(s)), sessao);
  await page.goto('http://localhost:8090/estudantes');
  await page.waitForTimeout(2500);
  await page.exposeFunction('__escritasSimuladas', () => escritas).catch(() => {});
  return 'simulação ativa';
}
