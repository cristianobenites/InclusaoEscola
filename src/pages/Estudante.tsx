import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ClipboardList, MessageCircleHeart, Plus, FileCheck2, PencilLine, FolderSearch, FileSignature } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Estudante as TEstudante, Resposta } from "@/lib/tipos";
import { FORMULARIOS } from "@/formularios";
import SinteseIA from "@/components/SinteseIA";
import EquipeEstudante from "@/components/EquipeEstudante";
import Aviso from "@/components/Aviso";
import Toast from "@/components/Toast";
import Confirmacao from "@/components/Confirmacao";
import SemAcesso from "@/components/SemAcesso";
import CorrigirCadastro from "@/components/CorrigirCadastro";
import { registrar } from "@/lib/auditoria";
import { useAuth } from "@/contexts/Auth";

const ICONE: Record<string, typeof ClipboardList> = {
  "ficha-observacao": ClipboardList,
  "entrevista-familia": MessageCircleHeart,
  "estudo-de-caso": FolderSearch,
  "documento-unificado": FileSignature,
};
const COR_ICONE: Record<string, string> = {
  "ficha-observacao": "bg-marca-suave text-marca",
  "entrevista-familia": "bg-rosa-suave text-rosa",
  "estudo-de-caso": "bg-verde-suave text-verde",
  "documento-unificado": "bg-sol-fundo text-sol",
};
const ROTULO_NOVO: Record<string, string> = {
  "ficha-observacao": "Nova observação",
  "entrevista-familia": "Nova conversa",
  "estudo-de-caso": "Novo estudo",
  "documento-unificado": "Novo plano",
};

export default function Estudante() {
  const { id } = useParams();
  const [aviso, setAviso] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const { verComo } = useAuth();
  const navegar = useNavigate();
  // "Novo" num documento que já está concluído: na maioria das vezes a pessoa quer corrigir o
  // concluído (relato de 02/12), então a janela aponta para ele antes de abrir um em branco.
  const [corrigindo, setCorrigindo] = useState(false);
  const [novoComConcluido, setNovoComConcluido] = useState<{ formId: string; titulo: string; concluidoId: string } | null>(null);

  const estudante = useQuery({
    queryKey: ["estudante", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("estudantes")
        .select("*, estudantes_identidade(nome, data_nascimento, responsavel_nome), turmas(nome)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data as TEstudante;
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
  if (!estudante.data) return <SemAcesso oque="estudante" semInternet={/Failed to fetch|NetworkError|Load failed/i.test(String(estudante.error))} />;
  if (verComo && !verComo.estudantes.includes(estudante.data.id)) {
    return (
      <div className="card p-8 text-center">
        <p className="font-medium">{verComo.perfil.nome} não enxerga este estudante.</p>
        <p className="text-sm text-tinta-suave mt-1">No acesso dela, este estudante não aparece.</p>
        <Link to="/estudantes" className="btn-secundario mt-4 inline-flex">
          <ArrowLeft size={16} /> Voltar à lista
        </Link>
      </div>
    );
  }
  const e = estudante.data;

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
            {!e.turmas?.nome && e.ano_turma && <span>{e.ano_turma}</span>}
            {e.estudantes_identidade?.data_nascimento && (
              <span>· nascimento {formatarData(e.estudantes_identidade.data_nascimento)}</span>
            )}
            {e.estudantes_identidade?.responsavel_nome && <span>· responsável {e.estudantes_identidade.responsavel_nome}</span>}
          </div>
        </div>
        {!verComo && (
          <button type="button" className="btn-secundario !py-2 text-sm" onClick={() => setCorrigindo(true)}>
            <PencilLine size={15} /> Corrigir cadastro
          </button>
        )}
      </div>
      {corrigindo && e.estudantes_identidade && (
        <CorrigirCadastro
          estudanteId={e.id}
          atual={e.estudantes_identidade}
          aoFechar={() => setCorrigindo(false)}
          aoErro={setAviso}
          aoOk={setToast}
        />
      )}

      <EquipeEstudante estudanteId={e.id} aoErro={setAviso} aoOk={setToast} somenteLeitura={!!verComo} />

      <div className="grid gap-4 lg:grid-cols-2">
        {FORMULARIOS.map((f) => {
          const Icone = ICONE[f.id] ?? ClipboardList;
          const doForm = (respostas.data ?? []).filter((r) => r.formulario_id === f.id);
          return (
            <section key={f.id} className="card p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className={`grid place-items-center w-10 h-10 rounded-2xl shrink-0 ${COR_ICONE[f.id] ?? "bg-marca-suave text-marca"}`}>
                  <Icone size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base sm:text-lg leading-tight">{f.titulo}</h2>
                  <p className="text-xs text-tinta-fraca mt-0.5">versão {f.versao}</p>
                </div>
                {/* Rascunho em andamento: o botão principal continua de onde parou, em vez de abrir um documento em branco */}
                {verComo ? null : doForm.find((r) => r.status === "rascunho") ? (
                  <Link to={`/estudantes/${e.id}/preencher/${f.id}/${doForm.find((r) => r.status === "rascunho")!.id}`} className="btn-primario !py-2 shrink-0">
                    <PencilLine size={16} /> Continuar
                  </Link>
                ) : doForm.find((r) => r.status === "concluido") ? (
                  <button
                    type="button"
                    className="btn-primario !py-2 shrink-0"
                    aria-label={ROTULO_NOVO[f.id] ?? "Novo"}
                    onClick={() => setNovoComConcluido({ formId: f.id, titulo: f.titulo, concluidoId: doForm.find((r) => r.status === "concluido")!.id })}
                  >
                    <Plus size={16} /> <span className="hidden sm:inline">{ROTULO_NOVO[f.id] ?? "Novo"}</span>
                  </button>
                ) : (
                  <Link to={`/estudantes/${e.id}/preencher/${f.id}`} className="btn-primario !py-2 shrink-0" aria-label={ROTULO_NOVO[f.id] ?? "Novo"}>
                    <Plus size={16} /> <span className="hidden sm:inline">{ROTULO_NOVO[f.id] ?? "Novo"}</span>
                  </Link>
                )}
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
                      </div>
                      <div className="text-xs text-tinta-fraca">
                        {resumoResposta(r)}
                      </div>
                    </div>
                    <Link to={`/estudantes/${e.id}/preencher/${f.id}/${r.id}`} className="btn-secundario !py-2.5 mouse:!py-1.5 text-xs">
                      {verComo ? "Ver" : r.status === "concluido" ? "Abrir" : "Continuar"}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <SinteseIA estudanteId={e.id} respostas={respostas.data ?? []} aoErro={setAviso} aoOk={setToast} somenteLeitura={!!verComo} />
      </div>
      {novoComConcluido && (
        <Confirmacao
          titulo="Este documento já está concluído"
          texto={`Este estudante já tem um documento concluído: ${novoComConcluido.titulo}.

Para corrigir ou completar o que já foi preenchido, abra o documento concluído e toque em "Reabrir para edição".

Comece um novo só se for um registro novo, por exemplo uma nova observação em outro período.`}
          voltar="Abrir o concluído"
          confirmar="Começar um novo"
          destacarVoltar
          aoVoltar={() => navegar(`/estudantes/${e.id}/preencher/${novoComConcluido.formId}/${novoComConcluido.concluidoId}`)}
          aoConfirmar={() => navegar(`/estudantes/${e.id}/preencher/${novoComConcluido.formId}`)}
          aoFechar={() => setNovoComConcluido(null)}
        />
      )}
      <Aviso mensagem={aviso} aoFechar={() => setAviso(null)} />
      <Toast mensagem={toast} aoSumir={() => setToast(null)} />
    </div>
  );
}


function resumoResposta(r: Resposta) {
  const d = r.dados as Record<string, unknown>;
  const partes: string[] = [];
  if (typeof d.data === "string" && d.data) partes.push("data " + formatarData(d.data));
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
