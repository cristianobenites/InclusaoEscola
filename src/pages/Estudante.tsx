import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ClipboardList, MessageCircleHeart, Plus, FileCheck2, PencilLine, FolderSearch, FileSignature, Presentation } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Estudante as TEstudante, Resposta } from "@/lib/tipos";
import { DOCUMENTOS_DO_ESTUDANTE, FICHA, FICHA_INFANTIL, PLANO_AULA, acharFormulario, ehFicha } from "@/formularios";
import SinteseIA from "@/components/SinteseIA";
import EquipeEstudante from "@/components/EquipeEstudante";
import Aviso from "@/components/Aviso";
import Toast from "@/components/Toast";
import { registrar } from "@/lib/auditoria";

const ICONE: Record<string, typeof ClipboardList> = {
  "ficha-observacao": ClipboardList,
  "entrevista-familia": MessageCircleHeart,
  "estudo-de-caso": FolderSearch,
  "documento-unificado": FileSignature,
  "plano-aula-dua": Presentation,
};
const COR_ICONE: Record<string, string> = {
  "ficha-observacao": "bg-marca-suave text-marca",
  "entrevista-familia": "bg-rosa-suave text-rosa",
  "estudo-de-caso": "bg-verde-suave text-verde",
  "documento-unificado": "bg-sol-fundo text-sol",
  "plano-aula-dua": "bg-marca-fundo text-marca-forte",
};
const ROTULO_NOVO: Record<string, string> = {
  "ficha-observacao": "Nova observação",
  "entrevista-familia": "Nova conversa",
  "estudo-de-caso": "Novo estudo",
  "documento-unificado": "Novo plano",
  "plano-aula-dua": "Novo plano de aula",
};

// Qual ficha de observação oferecer primeiro: a da Educação Infantil e creche para crianças de até 5 anos
// (ou, sem data de nascimento, quando a turma ou a escola indicam creche ou pré-escola).
function fichaIndicada(e: TEstudante & { escolas?: { nome: string } | null }): string {
  const nasc = e.estudantes_identidade?.data_nascimento;
  if (nasc) return (Date.now() - new Date(nasc).getTime()) / (365.25 * 864e5) < 6 ? FICHA_INFANTIL : FICHA;
  const texto = [e.turmas?.nome, e.ano_turma, e.escolas?.nome].filter(Boolean).join(" ").toLowerCase();
  return /creche|ber[cç][aá]rio|maternal|infantil|pr[eé][- ]?escola|\bpr[eé]\b|jardim|cmei|emei/.test(texto) ? FICHA_INFANTIL : FICHA;
}

export default function Estudante() {
  const { id } = useParams();
  const [aviso, setAviso] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [fichaEscolhida, setFichaEscolhida] = useState<string | null>(null);

  const estudante = useQuery({
    queryKey: ["estudante", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("estudantes")
        .select("*, estudantes_identidade(nome, data_nascimento, responsavel_nome), turmas(nome), escolas(nome)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data as TEstudante & { escolas?: { nome: string } | null };
    },
  });

  const respostas = useQuery({
    queryKey: ["respostas", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("respostas")
        .select("*")
        .eq("estudante_id", id!)
        .order("atualizado_em", { ascending: false });
      if (error) throw error;
      return data as Resposta[];
    },
  });

  useEffect(() => {
    if (estudante.data) registrar("tela.abriu_estudante", "estudantes:" + estudante.data.id, { codigo: estudante.data.codigo });
  }, [estudante.data]);

  if (estudante.isLoading) return <p className="text-sm text-tinta-fraca">Carregando…</p>;
  if (!estudante.data) return <p className="text-sm text-erro">Estudante não encontrado.</p>;
  const e = estudante.data;
  // Ficha de Observação: a variante já usada com este estudante vem primeiro; senão, a indicada pela idade
  const fichaUsada = (respostas.data ?? []).find((r) => ehFicha(r.formulario_id))?.formulario_id;
  const fichaAtiva = fichaEscolhida ?? fichaUsada ?? fichaIndicada(e);

  return (
    <div>
      <Link to="/estudantes" className="btn-fantasma !px-2 -ml-2 mb-3 text-sm">
        <ArrowLeft size={16} /> Estudantes
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl">{e.estudantes_identidade?.nome}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-tinta-suave">
            <span className="chip bg-papel font-mono">{e.codigo}</span>
            {e.turmas?.nome && <span>{e.turmas.nome}</span>}
            {e.estudantes_identidade?.data_nascimento && (
              <span>· nascimento {formatarData(e.estudantes_identidade.data_nascimento)}</span>
            )}
          </div>
        </div>
      </div>

      <EquipeEstudante estudanteId={e.id} aoErro={setAviso} aoOk={setToast} />

      <div className="grid gap-4 lg:grid-cols-2">
        {[...DOCUMENTOS_DO_ESTUDANTE, null, PLANO_AULA].map((doc) => {
          // a síntese (proposta de PAEE e PEI) fica entre os quatro documentos e o plano de aula
          if (doc === null) return <SinteseIA key="sintese" estudanteId={e.id} respostas={respostas.data ?? []} aoErro={setAviso} aoOk={setToast} />;
          const daFicha = doc === FICHA;
          const doPlano = doc === PLANO_AULA;
          const f = acharFormulario(daFicha ? fichaAtiva : doc)!;
          const Icone = ICONE[doc] ?? ClipboardList;
          const doForm = (respostas.data ?? []).filter((r) => (daFicha ? ehFicha(r.formulario_id) : r.formulario_id === doc));
          return (
            <section key={doc} className={`card p-5 sm:p-6 ${doPlano ? "lg:col-span-2" : ""}`}>
              <div className="flex items-start gap-3">
                <span className={`grid place-items-center w-10 h-10 rounded-2xl shrink-0 ${COR_ICONE[doc] ?? "bg-marca-suave text-marca"}`}>
                  <Icone size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base sm:text-lg leading-tight">{f.titulo}</h2>
                  <p className="text-xs text-tinta-fraca mt-0.5">versão {f.versao}</p>
                  {doPlano && (
                    <p className="text-sm text-tinta-suave mt-1.5 max-w-2xl">
                      Uma aula para a turma toda, em que o estudante participa com os colegas. Faça um plano por aula; o sistema sugere
                      o preenchimento a partir do Estudo de Caso.
                    </p>
                  )}
                  {daFicha && (
                    <button
                      type="button"
                      className="mt-1 text-xs text-marca hover:underline text-left"
                      onClick={() => setFichaEscolhida(fichaAtiva === FICHA_INFANTIL ? FICHA : FICHA_INFANTIL)}
                    >
                      {fichaAtiva === FICHA_INFANTIL ? "Usar a ficha do Ensino Fundamental" : "Usar a ficha da Educação Infantil e creche"}
                    </button>
                  )}
                </div>
                {/* Rascunho em andamento: o botão principal continua de onde parou, em vez de abrir um documento em branco
                    (na Ficha de Observação o rascunho pode ser de qualquer uma das duas variantes) */}
                {(() => {
                  // no plano de aula (um por aula) o botão principal é sempre o de criar; os rascunhos seguem na lista abaixo
                  const rascunho = doPlano ? undefined : doForm.find((r) => r.status === "rascunho");
                  return rascunho ? (
                    <Link to={`/estudantes/${e.id}/preencher/${rascunho.formulario_id}/${rascunho.id}`} className="btn-primario !py-2 shrink-0">
                      <PencilLine size={16} /> Continuar
                    </Link>
                  ) : (
                    <Link to={`/estudantes/${e.id}/preencher/${f.id}`} className="btn-primario !py-2 shrink-0">
                      <Plus size={16} /> <span className="hidden sm:inline">{ROTULO_NOVO[doc] ?? "Novo"}</span>
                    </Link>
                  );
                })()}
              </div>
              <ul className="mt-4 divide-y divide-papel-borda">
                {doForm.length === 0 && <li className="py-3 text-sm text-tinta-fraca">Nenhum registro ainda.</li>}
                {doForm.map((r) => (
                  <li key={r.id} className="py-3 flex items-center gap-3">
                    {r.status === "concluido" ? (
                      <FileCheck2 size={18} className="text-verde shrink-0" />
                    ) : (
                      <PencilLine size={18} className="text-sol shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">
                        {r.status === "concluido" ? "Concluído" : "Rascunho"}
                        <span className="text-tinta-fraca font-normal"> · {formatarDataHora(r.atualizado_em)}</span>
                        {r.formulario_id === FICHA_INFANTIL && <span className="chip bg-marca-fundo text-marca ml-2">Educação Infantil</span>}
                      </div>
                      <div className="text-xs text-tinta-fraca">
                        {resumoResposta(r)}
                      </div>
                    </div>
                    <Link to={`/estudantes/${e.id}/preencher/${r.formulario_id}/${r.id}`} className="btn-secundario !py-1.5 text-xs">
                      {r.status === "concluido" ? "Ver" : "Continuar"}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <Aviso mensagem={aviso} aoFechar={() => setAviso(null)} />
      <Toast mensagem={toast} aoSumir={() => setToast(null)} />
    </div>
  );
}


function resumoResposta(r: Resposta) {
  const d = r.dados as Record<string, unknown>;
  const partes: string[] = [];
  if (typeof d.data === "string" && d.data) partes.push("data " + formatarData(d.data));
  if (typeof d.componente === "string" && d.componente) partes.push(d.componente);
  if (typeof d.profissional === "string" && d.profissional) partes.push(d.profissional);
  if (typeof d.familiar === "string" && d.familiar) partes.push("com " + d.familiar);
  if (Array.isArray(d.ambientes) && d.ambientes.length) partes.push(d.ambientes.length + " ambiente(s)");
  return partes.join(" · ") || "sem detalhes ainda";
}

export function formatarData(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}
export function formatarDataHora(iso: string) {
  const dt = new Date(iso);
  return dt.toLocaleDateString("pt-BR") + " " + dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
