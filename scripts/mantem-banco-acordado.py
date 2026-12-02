"""Faz uma consulta leve ao banco para o plano gratuito do Supabase não pausar o projeto
(ele pausa após 7 dias sem requisições). Em produção, quem faz isso todo dia é a rota /api/ping da
Vercel (crons em vercel.json); este script é a versão manual, para conferir ou acordar o banco à mão.
Usa só a chave anon (pública) do .env. Registra cada execução em logs/ping-banco.log.
"""
import datetime
import pathlib
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
env = dict(l.split("=", 1) for l in (RAIZ / ".env").read_text().splitlines() if "=" in l)
url = env["VITE_SUPABASE_URL"].strip() + "/rest/v1/formularios?select=id&limit=1"
chave = env["VITE_SUPABASE_ANON_KEY"].strip()
req = urllib.request.Request(url, headers={"apikey": chave, "Authorization": "Bearer " + chave})
try:
    r = urllib.request.urlopen(req, timeout=30)
    msg = f"banco acordado: {r.status}"
except Exception as e:  # banco pausado costuma dar erro de DNS (getaddrinfo)
    msg = f"FALHOU: {e} (se for erro de DNS, o projeto está pausado: religar no painel do Supabase)"
print(msg)
pasta = RAIZ / "logs"
pasta.mkdir(exist_ok=True)
with open(pasta / "ping-banco.log", "a", encoding="utf-8") as f:
    f.write(f"{datetime.datetime.now():%Y-%m-%d %H:%M} {msg}" + "\n")
