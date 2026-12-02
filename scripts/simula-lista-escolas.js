async (page) => {
  // Simulação com dados FICTÍCIOS: superadmin vendo dois municípios e quatro escolas. Nada é gravado.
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
  const perfil = { id: UID, nome: 'Ana Souza (teste)', papel: 'superadmin', municipio_id: 'm1', escola_id: null, trocar_senha: false };
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const jwt = [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: UID, role: 'authenticated', aud: 'authenticated', exp: 4102444800 }), 'simulacao'].join('.');
  const usuario = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'ana.teste@teste.inclusao.local', app_metadata: {}, user_metadata: {}, created_at: '2026-09-14T12:00:00Z' };
  const sessao = { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'simulacao', user: usuario };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.context().unrouteAll();
  await page.context().route('https://cmuynbifmywajjtbktpw.supabase.co/**', async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (c, st = 200) => route.fulfill({ status: st, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(c) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (p.startsWith('/auth/v1/user')) return json(usuario);
    if (p.startsWith('/auth/v1/')) return json({});
    if (req.method() !== 'GET') return json([], 201);
    if (p === '/rest/v1/perfis') return (req.headers()['accept'] || '').includes('vnd.pgrst.object') ? json(perfil) : json([perfil]);
    if (p === '/rest/v1/estudantes') return json(E);
    if (p === '/rest/v1/escolas') return json(S);
    if (p === '/rest/v1/municipios') return json(M);
    if (p === '/rest/v1/respostas') return json(R);
    return json([]);
  });
  await page.goto('http://localhost:8090/entrar');
  await page.evaluate((s) => localStorage.setItem('sb-cmuynbifmywajjtbktpw-auth-token', JSON.stringify(s)), sessao);
  await page.goto('http://localhost:8090/estudantes');
  await page.waitForTimeout(2500);
  return 'simulação ativa';
}
