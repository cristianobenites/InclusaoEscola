// Abre uma sessão da CONTA DE TESTE FICTÍCIA do protótipo (descrita no CLAUDE.md do projeto) e grava
// um roteiro do Playwright que coloca essa sessão no navegador de teste em http://localhost:8090.
// Nenhuma senha é digitada em tela nem escrita na saída. Uso: node scripts/sessao-teste.cjs
// Depois, no Playwright, rodar o arquivo .playwright-mcp/entra-teste.js (pasta ignorada pelo git).
const fs = require("fs");
const path = require("path");
const { createRequire } = require("module");

const RAIZ = path.resolve(__dirname, "..");
const requer = createRequire(path.join(RAIZ, "package.json"));
const { createClient } = requer("@supabase/supabase-js");

const env = Object.fromEntries(
  fs.readFileSync(path.join(RAIZ, ".env"), "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
// credenciais de teste: lidas do arquivo de instruções do projeto, linha "Conta de teste (fictícia…)"
const doc = fs.readFileSync(path.join(RAIZ, "CLAUDE.md"), "utf8");
const m = doc.match(/Conta de teste \(fict[^)]*\):\s*(\S+@teste\.inclusao\.local)\s*\/\s*(\S+)/);
if (!m) throw new Error("conta de teste não encontrada no CLAUDE.md");

(async () => {
  const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.signInWithPassword({ email: m[1], password: m[2] });
  if (error) throw new Error("não entrou: " + error.message);
  const ref = new URL(env.VITE_SUPABASE_URL).hostname.split(".")[0];
  const { data: perfil } = await sb.from("perfis").select("nome, papel, municipio_id").eq("id", data.user.id).maybeSingle();
  const roteiro = `async (page) => {
  await page.context().unrouteAll();
  await page.goto('http://localhost:8090/entrar');
  await page.evaluate((s) => localStorage.setItem('sb-${ref}-auth-token', JSON.stringify(s)), ${JSON.stringify(data.session)});
  await page.goto('http://localhost:8090/estudantes');
  await page.waitForTimeout(2500);
  return 'sessao de teste ativa em ' + page.url();
}
`;
  const destino = path.join(RAIZ, ".playwright-mcp", "entra-teste.js");
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, roteiro, "utf8");
  // guarda a sessão também para os testes das funções por script
  fs.writeFileSync(path.join(RAIZ, ".playwright-mcp", "sessao-teste.json"), JSON.stringify({ access_token: data.session.access_token, user_id: data.user.id }), "utf8");
  console.log("ok:", m[1], "|", perfil ? `${perfil.nome} (${perfil.papel})` : "sem perfil", "| roteiro em .playwright-mcp/entra-teste.js");
})().catch((e) => { console.error("FALHA:", e.message); process.exit(1); });
