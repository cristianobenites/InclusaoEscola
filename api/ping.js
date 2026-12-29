// Mantém o banco acordado: o plano gratuito do Supabase pausa o projeto quando há pouca atividade no
// banco em 7 dias. Esta rota é chamada pela Vercel (1 vez por dia, crons em vercel.json) e pelo
// GitHub (a cada 3 horas, .github/workflows/manter-banco.yml). Cada chamada roda a função
// manter_acordado(), que faz consultas reais e grava uma linha em `batimentos` (migração 0016).
// Se falhar, responde 502: o GitHub marca a execução como falha e manda e-mail ao dono do repositório.
export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL;
  const chave = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !chave) return res.status(500).json({ ok: false, erro: "variáveis do Supabase ausentes" });
  const origem = String(req.query?.origem || "vercel").slice(0, 40);
  const cabecalhos = { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json" };
  try {
    const r = await fetch(`${url}/rest/v1/rpc/manter_acordado`, {
      method: "POST",
      headers: cabecalhos,
      body: JSON.stringify({ p_origem: origem }),
    });
    const corpo = await r.json().catch(() => null);
    const ok = r.ok && corpo?.ok === true;
    return res.status(ok ? 200 : 502).json({ ok, status: r.status, banco: corpo, quando: new Date().toISOString() });
  } catch (e) {
    return res.status(502).json({ ok: false, erro: String(e), dica: "se o erro for de conexão, o banco está pausado: religar no painel do Supabase", quando: new Date().toISOString() });
  }
}
