// Cópia de segurança do que a pessoa está escrevendo, guardada no próprio aparelho.
// Pedido de 02/12 (formação de Santa Maria do Salto): "clicavam em salvar, mas os dados se perdiam".
// Se a página recarregar (o celular descarta a aba quando a pessoa vai ao WhatsApp) ou a internet
// cair na hora de salvar, o texto volta. A cópia some quando o servidor confirma o salvamento
// e também quando a pessoa sai do sistema (o aparelho pode ser compartilhado).
import type { Respostas } from "@/formularios/tipos";

const PREFIXO = "inclusao:rascunho:";

export interface Copia {
  valores: Respostas;
  em: number; // quando foi escrita (ms)
}

export const chaveCopia = (estudanteId: string, formularioId: string, respostaId?: string | null) =>
  `${PREFIXO}${estudanteId}:${formularioId}:${respostaId ?? "novo"}`;

export function lerCopia(chave: string): Copia | null {
  try {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return null;
    const c = JSON.parse(bruto) as Copia;
    return c && typeof c === "object" && c.valores && typeof c.em === "number" ? c : null;
  } catch {
    return null;
  }
}

export function gravarCopia(chave: string, valores: Respostas) {
  try {
    localStorage.setItem(chave, JSON.stringify({ valores, em: Date.now() } satisfies Copia));
  } catch {
    /* aparelho sem espaço ou navegação privada: segue só com o salvamento no servidor */
  }
}

export function apagarCopia(...chaves: string[]) {
  try {
    for (const c of chaves) localStorage.removeItem(c);
  } catch {
    /* nada a fazer */
  }
}

/** Ao sair do sistema: apaga todas as cópias deste aparelho. */
export function apagarTodasAsCopias() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIXO)) localStorage.removeItem(k);
    }
  } catch {
    /* nada a fazer */
  }
}

/** Compara só o conteúdo (ignora a ordem das chaves). */
export function mesmoConteudo(a: Respostas, b: Respostas): boolean {
  const ordena = (o: Respostas) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  return ordena(a) === ordena(b);
}
