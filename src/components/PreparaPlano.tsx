import { Sparkles, Check, Lightbulb } from "lucide-react";
import { formatarDataHora } from "@/pages/Estudante";
import type { ValorPergunta } from "@/formularios/tipos";

// Sugestões para o Plano de aula com DUA (função "sintese", ação "plano_aula").
// Mesmo formato das sugestões do Estudo de Caso, para reaproveitar as caixas "Usar / Dispensar".
export interface SugestaoPlano {
  id: string;
  criado_em: string;
  modelo: string | null;
  prompt_versao: string | null;
  saida: {
    resumo: string;
    aviso?: string | null;
    campos: Record<string, ValorPergunta>;
    justificativas: Record<string, { porque: string; fonte?: { titulo: string; pagina: number | null } }>;
    aula?: { componente: string; objetivo: string };
  };
}

/** Cartão no topo do Plano de aula: pede as sugestões e mostra a ideia central da aula. */
export default function PreparaPlano({
  temBase, temAula, sugestao, ocupado, qtdPendentes, aoGerar, aoUsarTodas,
}: {
  temBase: boolean; // há Estudo de Caso, Documento Unificado ou Ficha concluídos
  temAula: boolean; // componente e objetivo já escritos
  sugestao: SugestaoPlano | null;
  ocupado: boolean;
  qtdPendentes: number;
  aoGerar: () => void;
  aoUsarTodas: () => void;
}) {
  const falta = !temBase
    ? "Conclua o Estudo de Caso (ou a Ficha de Observação) deste estudante para usar este recurso."
    : !temAula
      ? "Escreva primeiro o componente, o tema e o objetivo da aula, logo abaixo."
      : null;
  return (
    <section className="no-print card p-5 sm:p-6 mb-6">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-2xl bg-sol-fundo text-sol shrink-0">
          <Sparkles size={20} />
        </span>
        <div className="flex-1 min-w-[220px]">
          <h2 className="text-base sm:text-lg">Sugestões para esta aula</h2>
          <p className="text-sm text-tinta-suave mt-1">
            O sistema lê o que a equipe já registrou sobre o estudante e a aula que você descreveu, e sugere como preencher
            cada campo: potencialidades, barreiras, engajamento, representação, ação e expressão. Você usa ou dispensa cada uma.
          </p>
          {falta && <p className="text-xs text-tinta-fraca mt-1.5">{falta}</p>}
        </div>
        <button className="btn-primario shrink-0" disabled={!!falta || ocupado} onClick={aoGerar}>
          <Sparkles size={16} /> {ocupado ? "Preparando…" : sugestao ? "Sugerir de novo" : "Sugerir o plano"}
        </button>
      </div>

      {sugestao && (
        <div className="mt-5">
          <p className="text-xs text-tinta-fraca">
            Gerado em {formatarDataHora(sugestao.criado_em)} · {sugestao.prompt_versao === "ia" ? `redação por IA (${sugestao.modelo})` : "a partir dos documentos do estudante, sem redação por IA"}
          </p>
          {sugestao.saida.aviso && <p className="mt-2 text-xs rounded-2xl bg-sol-fundo text-sol px-3.5 py-2">{sugestao.saida.aviso}</p>}
          {sugestao.saida.resumo && <p className="mt-3 text-sm leading-relaxed">{sugestao.saida.resumo}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-papel-borda bg-white px-4 py-3">
            <Lightbulb size={18} className="text-sol shrink-0" />
            <div className="flex-1 min-w-[200px] text-sm">
              {qtdPendentes > 0 ? (
                <>
                  <span className="font-medium">{qtdPendentes} sugestão(ões) esperando você</span>
                  <span className="text-tinta-suave"> nos campos abaixo. Use ou dispense uma a uma, ou aceite todas e ajuste depois.</span>
                </>
              ) : (
                <span className="text-tinta-suave">Todas as sugestões já foram usadas ou dispensadas.</span>
              )}
            </div>
            {qtdPendentes > 0 && (
              <button type="button" className="btn-secundario !py-1.5 text-sm" onClick={aoUsarTodas}>
                <Check size={14} /> Usar todas
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
