import { createClient } from "@supabase/supabase-js";
import { bloqueadoNoVerComo } from "@/lib/verComo";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!url || !anon) {
  throw new Error("Faltam VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env");
}

export const supabase = createClient(url, anon, {
  auth: { persistSession: true, autoRefreshToken: true },
  global: {
    // No modo "Ver como" nada é gravado: a tela é só leitura e este filtro garante isso.
    fetch: (entrada: RequestInfo | URL, opcoes?: RequestInit) => {
      const endereco = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      const metodo = (opcoes?.method ?? (entrada instanceof Request ? entrada.method : "GET")).toUpperCase();
      if (bloqueadoNoVerComo(endereco, metodo)) {
        return Promise.resolve(
          new Response(JSON.stringify({ message: "Modo Ver como: só leitura. Volte ao seu acesso para alterar." }), {
            status: 403,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      return fetch(entrada, opcoes);
    },
  },
});
