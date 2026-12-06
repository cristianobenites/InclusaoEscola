import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

/** Corrige nome, nascimento e responsável do estudante (o que foi digitado no cadastro). */
export default function CorrigirCadastro({
  estudanteId, atual, aoFechar, aoErro, aoOk,
}: {
  estudanteId: string;
  atual: { nome: string; data_nascimento: string | null; responsavel_nome: string | null };
  aoFechar: () => void;
  aoErro: (m: string) => void;
  aoOk: (m: string) => void;
}) {
  const qc = useQueryClient();
  const [nome, setNome] = useState(atual.nome ?? "");
  const [nascimento, setNascimento] = useState(atual.data_nascimento ?? "");
  const [responsavel, setResponsavel] = useState(atual.responsavel_nome ?? "");
  const [ocupado, setOcupado] = useState(false);

  async function salvar(ev: FormEvent) {
    ev.preventDefault();
    if (!nome.trim()) return aoErro("O nome do estudante não pode ficar em branco.");
    setOcupado(true);
    const { error } = await supabase
      .from("estudantes_identidade")
      .update({ nome: nome.trim(), data_nascimento: nascimento || null, responsavel_nome: responsavel.trim() || null })
      .eq("estudante_id", estudanteId);
    setOcupado(false);
    if (error) return aoErro("Não foi possível salvar: " + error.message);
    qc.invalidateQueries({ queryKey: ["estudante", estudanteId] });
    qc.invalidateQueries({ queryKey: ["estudante-cab", estudanteId] });
    qc.invalidateQueries({ queryKey: ["estudantes"] });
    aoOk("Cadastro corrigido");
    aoFechar();
  }

  return (
    <div className="janela-fundo" role="dialog" aria-modal="true">
      <form onSubmit={salvar} className="card m-auto w-full max-w-lg p-6 sm:p-8">
        <h2 className="text-xl">Corrigir cadastro</h2>
        <p className="text-sm text-tinta-suave mt-1">Os documentos já preenchidos não mudam.</p>
        <div className="mt-5 space-y-4">
          <div>
            <label className="rotulo">Nome completo</label>
            <input className="campo" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div>
            <label className="rotulo">Data de nascimento</label>
            <input className="campo" type="date" value={nascimento} onChange={(e) => setNascimento(e.target.value)} />
          </div>
          <div>
            <label className="rotulo">Responsável</label>
            <input className="campo" value={responsavel} onChange={(e) => setResponsavel(e.target.value)} />
            <p className="ajuda">Esse nome aparece pronto no início da Entrevista com a Família.</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secundario" onClick={aoFechar}>Cancelar</button>
          <button className="btn-primario" disabled={ocupado}>{ocupado ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </div>
  );
}
