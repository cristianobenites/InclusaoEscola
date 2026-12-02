// "Ver como" (pedido de 02/12): a administração da plataforma vê o sistema como uma pessoa vê.
// O banco continua respondendo como a administração (que enxerga tudo); a tela filtra pelo que a
// pessoa enxerga (função admin_ver_como, mesma regra de acesso do banco) e assume o papel dela.
// É SÓ LEITURA: enquanto o modo estiver ligado, o cliente do Supabase recusa qualquer gravação.
import type { Perfil } from "@/lib/tipos";

export interface VisaoDe {
  perfil: Perfil;
  escolas: string[];
  estudantes: string[];
}

const CHAVE = "inclusao:ver-como";
let atual: VisaoDe | null = (() => {
  try {
    const bruto = sessionStorage.getItem(CHAVE); // só nesta aba; fechar a aba encerra o modo
    return bruto ? (JSON.parse(bruto) as VisaoDe) : null;
  } catch {
    return null;
  }
})();

export const lerVerComo = () => atual;

export function definirVerComo(v: VisaoDe | null) {
  atual = v;
  try {
    if (v) sessionStorage.setItem(CHAVE, JSON.stringify(v));
    else sessionStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento: o modo vale até recarregar a página */
  }
}

// Funções do banco que só leem e podem ser chamadas no modo Ver como.
const RPC_DE_LEITURA = new Set([
  "admin_usuarios",
  "admin_atividade",
  "equipe_do_estudante",
  "colegas_para_equipe",
  "busca_conhecimento",
  "regras_do_instituto",
]);

/** No modo Ver como, recusa gravações (tabelas, funções que alteram e as funções de IA). */
export function bloqueadoNoVerComo(url: string, metodo: string): boolean {
  if (!atual) return false;
  if (metodo === "GET" || metodo === "HEAD" || metodo === "OPTIONS") return false;
  if (url.includes("/auth/v1/")) return false; // renovar a sessão continua valendo
  const rpc = url.match(/\/rest\/v1\/rpc\/([a-z_]+)/);
  if (rpc) return !RPC_DE_LEITURA.has(rpc[1]);
  return url.includes("/rest/v1/") || url.includes("/functions/v1/");
}
