// Mantém o banco acordado: o plano gratuito do Supabase pausa o projeto após 7 dias sem requisições.
// A Vercel chama esta rota uma vez por dia (crons em vercel.json). Faz uma consulta leve com a chave
// anon (pública); a RLS devolve lista vazia para anônimo, mas a consulta chega ao banco e conta como uso.
export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL;
  const chave = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !chave) return res.status(500).json({ ok: false, erro: "variáveis do Supabase ausentes" });
  try {
    const r = await fetch(`${url}/rest/v1/formularios?select=id&limit=1`, {
      headers: { apikey: chave, Authorization: `Bearer ${chave}` },
    });
    return res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, quando: new Date().toISOString() });
  } catch (e) {
    return res.status(502).json({ ok: false, erro: String(e), quando: new Date().toISOString() });
  }
}
