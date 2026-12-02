import { useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, ChevronRight, Check, PencilLine, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/Auth";
import { type Escola, type Estudante, type Papel, type Turma } from "@/lib/tipos";
import Aviso from "@/components/Aviso";
import clsx from "clsx";

export default function Estudantes() {
  const { perfil, verComo } = useAuth();
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  // Filtros ficam no endereço (?municipio=&escola=&docs=): ao voltar da página do estudante, a lista
  // continua filtrada do mesmo jeito (pedido de 02/12: quem enxerga várias escolas escolhe uma para ler).
  const [filtros, setFiltros] = useSearchParams();
  const fMunicipio = filtros.get("municipio") ?? "";
  const fEscola = filtros.get("escola") ?? "";
  const fDocs = (filtros.get("docs") ?? "") as FiltroDocs;
  const mudarFiltro = (chave: string, valor: string) => {
    const novo = new URLSearchParams(filtros);
    if (valor) novo.set(chave, valor);
    else novo.delete(chave);
    if (chave === "municipio") novo.delete("escola");
    setFiltros(novo, { replace: true });
  };
  const [abrirNovo, setAbrirNovo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const estudantes = useQuery({
    queryKey: ["estudantes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("estudantes")
        .select("*, estudantes_identidade(nome, data_nascimento, responsavel_nome), turmas(nome)")
        .eq("arquivado", false)
        .order("criado_em", { ascending: false });
      if (error) throw error;
      return data as Estudante[];
    },
  });

  const escolas = useQuery({
    queryKey: ["escolas"],
    queryFn: async () => (await supabase.from("escolas").select("*").order("nome")).data as Escola[],
  });
  const municipios = useQuery({
    queryKey: ["municipios"],
    queryFn: async () => (await supabase.from("municipios").select("*").order("nome")).data as { id: string; nome: string; uf: string }[],
  });
  // situação dos documentos de cada estudante (só id, documento e situação: leve, e a regra de acesso vale)
  const docs = useQuery({
    queryKey: ["situacao-documentos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("respostas").select("estudante_id, formulario_id, status");
      if (error) throw error;
      const mapa = new Map<string, Record<string, "concluido" | "rascunho">>();
      for (const r of (data ?? []) as { estudante_id: string; formulario_id: string; status: "concluido" | "rascunho" }[]) {
        const doc = DOCUMENTO_DA_LISTA[r.formulario_id];
        if (!doc) continue;
        const m = mapa.get(r.estudante_id) ?? {};
        if (m[doc] !== "concluido") m[doc] = r.status; // concluído vence rascunho
        mapa.set(r.estudante_id, m);
      }
      return mapa;
    },
  });
  const turmas = useQuery({
    queryKey: ["turmas"],
    queryFn: async () => (await supabase.from("turmas").select("*").order("nome")).data as Turma[],
  });

  // Ver como: a administração enxerga tudo; a tela mostra só o que a pessoa enxerga
  const escolasVisiveis = useMemo(
    () => (verComo ? (escolas.data ?? []).filter((x) => verComo.escolas.includes(x.id)) : escolas.data ?? []),
    [escolas.data, verComo],
  );
  const estudantesVisiveis = useMemo(
    () => (verComo ? (estudantes.data ?? []).filter((x) => verComo.estudantes.includes(x.id)) : estudantes.data ?? []),
    [estudantes.data, verComo],
  );
  const nomeEscola = new Map((escolas.data ?? []).map((s) => [s.id, s.nome]));
  const variasEscolas = escolasVisiveis.length > 1;
  const semEscola = escolas.isSuccess && escolasVisiveis.length === 0;

  const municipioDaEscola = new Map((escolas.data ?? []).map((s) => [s.id, s.municipio_id]));
  const variosMunicipios = new Set(escolasVisiveis.map((s) => s.municipio_id)).size > 1;
  const escolasDoFiltro = escolasVisiveis.filter((s) => !fMunicipio || s.municipio_id === fMunicipio);
  const situacao = (id: string) => docs.data?.get(id) ?? {};

  // quantos estudantes cada escola tem (para mostrar no seletor)
  const porEscola = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of estudantesVisiveis) m.set(e.escola_id, (m.get(e.escola_id) ?? 0) + 1);
    return m;
  }, [estudantesVisiveis]);

  const lista = estudantesVisiveis.filter((e) => {
    if (fMunicipio && municipioDaEscola.get(e.escola_id) !== fMunicipio) return false;
    if (fEscola && e.escola_id !== fEscola) return false;
    if (fDocs) {
      const sit = Object.values(situacao(e.id));
      if (fDocs === "concluido" && !sit.includes("concluido")) return false;
      if (fDocs === "rascunho" && !sit.includes("rascunho")) return false;
      if (fDocs === "nenhum" && sit.length > 0) return false;
    }
    const t = busca.trim().toLowerCase();
    if (!t) return true;
    return (e.estudantes_identidade?.nome ?? "").toLowerCase().includes(t) || e.codigo.toLowerCase().includes(t);
  });
  const filtrando = !!(fMunicipio || fEscola || fDocs || busca.trim());

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl">Estudantes</h1>
          <p className="text-sm text-tinta-suave mt-1">
            {perfil ? QUEM_APARECE[perfil.papel] : ""} O nome fica guardado à parte e nunca vai para a IA.
          </p>
        </div>
        {!verComo && (
          <button className="btn-primario" onClick={() => setAbrirNovo(true)} disabled={semEscola}>
            <Plus size={16} /> Novo estudante
          </button>
        )}
      </div>

      {semEscola && (
        <div className="card p-5 mb-4 border-sol/50 bg-sol-fundo/40">
          <p className="font-medium">O seu usuário ainda não está ligado a uma escola.</p>
          <p className="text-sm text-tinta-suave mt-1">
            Peça à Secretaria de Educação do seu município para incluir a escola em que você atua. Depois disso você
            consegue cadastrar e acompanhar estudantes.
          </p>
        </div>
      )}

      <div className={clsx("grid gap-2 mb-3", variasEscolas ? (variosMunicipios ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3") : "sm:grid-cols-2 max-w-3xl")}>
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-tinta-fraca" />
          <input
            className="campo !pl-10"
            placeholder="Buscar por nome ou código"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar estudante"
          />
        </div>
        {variosMunicipios && (
          <select className="campo" value={fMunicipio} onChange={(e) => mudarFiltro("municipio", e.target.value)} aria-label="Filtrar por município">
            <option value="">Todos os municípios</option>
            {(municipios.data ?? []).filter((m) => escolasVisiveis.some((x) => x.municipio_id === m.id)).map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        )}
        {variasEscolas && (
          <select className="campo" value={fEscola} onChange={(e) => mudarFiltro("escola", e.target.value)} aria-label="Filtrar por escola">
            <option value="">Todas as escolas</option>
            {escolasDoFiltro.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome} ({porEscola.get(s.id) ?? 0})
              </option>
            ))}
          </select>
        )}
        <select className="campo" value={fDocs} onChange={(e) => mudarFiltro("docs", e.target.value)} aria-label="Filtrar pela situação dos documentos">
          <option value="">Documentos: qualquer situação</option>
          <option value="concluido">Com documento concluído</option>
          <option value="rascunho">Com rascunho em andamento</option>
          <option value="nenhum">Sem nenhum documento</option>
        </select>
      </div>
      {!estudantes.isLoading && estudantesVisiveis.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-4 text-xs text-tinta-fraca">
          <span>
            {filtrando ? `${lista.length} de ${estudantesVisiveis.length} estudantes` : `${lista.length} estudante${lista.length === 1 ? "" : "s"}`}
          </span>
          {filtrando && (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-marca hover:underline"
              onClick={() => {
                setBusca("");
                setFiltros(new URLSearchParams(), { replace: true });
              }}
            >
              <X size={12} /> Limpar filtros
            </button>
          )}
          <span className="inline-flex items-center gap-3 sm:ml-auto">
            <span className="inline-flex items-center gap-1"><Check size={12} className="text-verde" /> concluído</span>
            <span className="inline-flex items-center gap-1"><PencilLine size={12} className="text-sol" /> rascunho</span>
          </span>
        </div>
      )}

      {estudantes.isLoading ? (
        <p className="text-sm text-tinta-fraca">Carregando…</p>
      ) : lista.length === 0 ? (
        <div className="card p-10 text-center">
          {filtrando ? (
            <>
              <p className="font-medium">Nenhum estudante com esses filtros.</p>
              <p className="text-sm text-tinta-suave mt-1">Troque a escola ou a situação dos documentos, ou limpe os filtros.</p>
            </>
          ) : (
            <>
              <p className="font-medium">Nenhum estudante ainda.</p>
              <p className="text-sm text-tinta-suave mt-1">Cadastre o primeiro para começar a Ficha de Observação.</p>
            </>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((e) => (
            <li key={e.id}>
              <Link to={`/estudantes/${e.id}`} className="card block p-5 hover:border-marca transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{e.estudantes_identidade?.nome ?? "(sem nome)"}</div>
                    <div className="text-xs text-tinta-fraca mt-0.5">
                      {e.turmas?.nome ?? e.ano_turma ?? "Turma não informada"}
                      {variasEscolas && nomeEscola.get(e.escola_id) ? " · " + nomeEscola.get(e.escola_id) : ""}
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-tinta-fraca shrink-0" />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="chip bg-papel text-tinta-suave font-mono">{e.codigo}</span>
                  {DOCUMENTOS.map(([doc, curto]) => {
                    const st = situacao(e.id)[doc];
                    return (
                      <span
                        key={doc}
                        title={`${curto}: ${st === "concluido" ? "concluído" : st === "rascunho" ? "rascunho em andamento" : "não iniciado"}`}
                        className={clsx(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]",
                          st === "concluido" ? "bg-verde-suave text-tinta" : st === "rascunho" ? "bg-sol-fundo text-tinta" : "bg-papel text-tinta-fraca",
                        )}
                      >
                        {st === "concluido" ? <Check size={11} className="text-verde" /> : st === "rascunho" ? <PencilLine size={11} className="text-sol" /> : null}
                        {curto}
                      </span>
                    );
                  })}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {abrirNovo && (
        <NovoEstudante
          escolas={escolas.data ?? []}
          turmas={turmas.data ?? []}
          escolaPadrao={(escolas.data ?? []).find((s) => s.id === perfil?.escola_id)?.id ?? escolas.data?.[0]?.id ?? ""}
          aoFechar={() => setAbrirNovo(false)}
          aoSalvar={() => {
            setAbrirNovo(false);
            qc.invalidateQueries({ queryKey: ["estudantes"] });
            qc.invalidateQueries({ queryKey: ["turmas"] });
          }}
          aoErro={setAviso}
        />
      )}
      <Aviso mensagem={aviso} aoFechar={() => setAviso(null)} />
    </div>
  );
}

type FiltroDocs = "" | "concluido" | "rascunho" | "nenhum";

// documentos que aparecem como selos em cada estudante (a ficha da creche conta como Ficha)
const DOCUMENTOS: [string, string][] = [
  ["ficha", "Ficha"],
  ["entrevista", "Entrevista"],
  ["estudo", "Estudo de Caso"],
  ["unificado", "PAEE e PEI"],
];
const DOCUMENTO_DA_LISTA: Record<string, string> = {
  "ficha-observacao": "ficha",
  "ficha-observacao-infantil": "ficha",
  "entrevista-familia": "entrevista",
  "estudo-de-caso": "estudo",
  "documento-unificado": "unificado",
};

// frase do topo: quem aparece na lista para cada papel
const QUEM_APARECE: Record<Papel, string> = {
  superadmin: "Você enxerga os estudantes de todos os municípios.",
  gestao: "Você enxerga os estudantes de todas as escolas do município.",
  direcao: "Você enxerga os estudantes da sua escola.",
  coordenacao: "Você enxerga os estudantes da sua escola.",
  professor_aee: "Você enxerga os estudantes das escolas em que atua.",
  professor_regente: "Aqui aparecem os estudantes que você cadastrou ou acompanha.",
};

function NovoEstudante({
  escolas,
  turmas,
  escolaPadrao,
  aoFechar,
  aoSalvar,
  aoErro,
}: {
  escolas: Escola[];
  turmas: Turma[];
  escolaPadrao: string;
  aoFechar: () => void;
  aoSalvar: () => void;
  aoErro: (m: string) => void;
}) {
  const { perfil } = useAuth();
  const [nome, setNome] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [escolaId, setEscolaId] = useState(escolaPadrao);
  const [turmaNome, setTurmaNome] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const turmasDaEscola = turmas.filter((t) => t.escola_id === escolaId);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return aoErro("Informe o nome do estudante.");
    if (!escolaId) return aoErro("Escolha a escola.");
    setOcupado(true);
    try {
      // Turma: usa a existente com o mesmo nome; se não houver, tenta criar (gestão e coordenação podem);
      // se não puder criar, guarda o nome em ano_turma para não travar o cadastro.
      const nomeTurma = turmaNome.trim();
      let turmaId: string | null = null;
      let anoTurma: string | null = null;
      if (nomeTurma) {
        const existente = turmasDaEscola.find((t) => t.nome.trim().toLowerCase() === nomeTurma.toLowerCase());
        if (existente) turmaId = existente.id;
        else {
          const { data: nova } = await supabase.from("turmas").insert({ nome: nomeTurma, escola_id: escolaId, ano_letivo: new Date().getFullYear() }).select("id").single();
          if (nova) turmaId = nova.id;
          else anoTurma = nomeTurma;
        }
      }
      const { data, error } = await supabase
        .from("estudantes")
        .insert({ escola_id: escolaId, turma_id: turmaId, ano_turma: anoTurma, criado_por: perfil?.id })
        .select("id")
        .single();
      if (error) throw error;
      const { error: e2 } = await supabase.from("estudantes_identidade").insert({
        estudante_id: data.id,
        nome: nome.trim(),
        data_nascimento: nascimento || null,
        responsavel_nome: responsavel.trim() || null,
      });
      if (e2) throw e2;
      aoSalvar();
    } catch (err) {
      aoErro("Não foi possível salvar: " + (err as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-tinta/40 p-4">
      <form onSubmit={salvar} className="card w-full max-w-lg p-6 sm:p-8">
        <h2 className="text-xl">Novo estudante</h2>
        <p className="text-sm text-tinta-suave mt-1 mb-5">Só o necessário para começar. Nada de laudo aqui.</p>
        <label className="rotulo">Nome completo</label>
        <input className="campo mb-4" value={nome} onChange={(e) => setNome(e.target.value)} autoFocus />
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="rotulo">Data de nascimento</label>
            <input className="campo" type="date" value={nascimento} onChange={(e) => setNascimento(e.target.value)} />
          </div>
          <div>
            <label className="rotulo">Responsável</label>
            <input className="campo" value={responsavel} onChange={(e) => setResponsavel(e.target.value)} />
          </div>
          <div>
            <label className="rotulo">Escola</label>
            <select
              className="campo"
              value={escolaId}
              onChange={(e) => {
                setEscolaId(e.target.value);
                setTurmaNome("");
              }}
            >
              <option value="">Escolha…</option>
              {escolas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="rotulo">Turma</label>
            <input
              className="campo"
              list="lista-turmas"
              placeholder="Ex.: 5º ano B"
              value={turmaNome}
              onChange={(e) => setTurmaNome(e.target.value)}
            />
            <datalist id="lista-turmas">
              {turmasDaEscola.map((t) => (
                <option key={t.id} value={t.nome} />
              ))}
            </datalist>
            <p className="ajuda">Escolha uma turma da lista ou digite uma nova.</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn-secundario" onClick={aoFechar}>
            Cancelar
          </button>
          <button className="btn-primario" disabled={ocupado}>
            {ocupado ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </div>
  );
}
