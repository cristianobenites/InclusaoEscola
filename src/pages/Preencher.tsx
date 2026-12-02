import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save, CheckCircle2, Printer, Sparkles, LockOpen, History, CloudOff } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/Auth";
import { FICHA, FICHA_INFANTIL, PLANO_AULA, acharFormulario, ehFicha } from "@/formularios";
import type { Respostas } from "@/formularios/tipos";
import type { Resposta } from "@/lib/tipos";
import FormularioGuiado, { preenchida } from "@/components/FormularioGuiado";
import Aviso from "@/components/Aviso";
import Toast from "@/components/Toast";
import { registrar } from "@/lib/auditoria";
import PainelFeedback from "@/components/PainelFeedback";
import ImportarGuia from "@/components/ImportarGuia";
import { preencherEstudoDeCaso, preencherDocumentoUnificado } from "@/lib/preenche";
import type { Sintese } from "@/components/SinteseIA";
import { apagarCopia, chaveCopia, gravarCopia, lerCopia, mesmoConteudo } from "@/lib/rascunhoLocal";
import PreparaEstudo, { CaixaSugestao, LIMITE_OUTRA_SUGESTAO, aplicar, pendentes, type SugestaoEstudo } from "@/components/PreparaEstudo";
import PreparaPlano, { type SugestaoPlano } from "@/components/PreparaPlano";

export default function Preencher() {
  const { id: estudanteId, formularioId, respostaId } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const { perfil } = useAuth();
  const [valores, setValores] = useState<Respostas>({});
  const [sujo, setSujo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [idAtual, setIdAtual] = useState<string | undefined>(respostaId);
  // Salvamento: o id e os valores mais recentes ficam em refs para o salvamento automático
  // não usar uma versão velha (e nunca criar dois rascunhos do mesmo documento).
  const idRef = useRef<string | undefined>(respostaId);
  const valoresRef = useRef<Respostas>({});
  const salvandoRef = useRef(false);
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);
  const [falhaAuto, setFalhaAuto] = useState(false);
  const [confirmarConclusao, setConfirmarConclusao] = useState(false);
  const [confirmarReabrir, setConfirmarReabrir] = useState(false);
  const [recuperado, setRecuperado] = useState(false);
  useEffect(() => {
    valoresRef.current = valores;
  }, [valores]);

  const equipe = perfil?.papel !== "professor_regente";
  const [sugerindo, setSugerindo] = useState<string | null>(null);

  // Fontes para o pré-preenchimento (Ficha e Entrevista concluídas; última síntese)
  const fontes = useQuery({
    queryKey: ["fontes-prefill", estudanteId, formularioId],
    enabled: formularioId === "estudo-de-caso" || formularioId === "documento-unificado",
    queryFn: async () => {
      const { data } = await supabase.from("respostas").select("*").eq("estudante_id", estudanteId!).eq("status", "concluido").in("formulario_id", [FICHA, FICHA_INFANTIL, "entrevista-familia"]).order("atualizado_em", { ascending: false });
      const lista = (data ?? []) as Resposta[];
      const { data: sint } = await supabase.from("sinteses_ia").select("*").eq("estudante_id", estudanteId!).eq("tipo", "documento").order("criado_em", { ascending: false }).limit(1);
      return { ficha: lista.find((r) => ehFicha(r.formulario_id)) ?? null, entrevista: lista.find((r) => r.formulario_id === "entrevista-familia") ?? null, sintese: ((sint ?? []) as Sintese[])[0] ?? null };
    },
  });

  // Insights e sugestões para a reunião do Estudo de Caso (última geração deste estudante)
  const [preparando, setPreparando] = useState(false);
  const sugestaoEstudo = useQuery({
    queryKey: ["sugestao-estudo", estudanteId],
    enabled: formularioId === "estudo-de-caso",
    queryFn: async () => {
      const { data } = await supabase.from("sinteses_ia").select("*").eq("estudante_id", estudanteId!).eq("tipo", "estudo-de-caso").order("criado_em", { ascending: false }).limit(1);
      return ((data ?? []) as unknown as SugestaoEstudo[])[0] ?? null;
    },
  });

  // Plano de aula com DUA: a sugestão é de UM plano (a aula que o professor descreveu), por isso o id
  // dela fica guardado no próprio rascunho (_sugestao_plano), e não "a última do estudante".
  const ehPlano = formularioId === PLANO_AULA;
  const idSugestaoPlano = typeof valores._sugestao_plano === "string" ? valores._sugestao_plano : null;
  const sugestaoPlano = useQuery({
    queryKey: ["sugestao-plano", idSugestaoPlano],
    enabled: ehPlano && !!idSugestaoPlano,
    queryFn: async () => {
      const { data } = await supabase.from("sinteses_ia").select("*").eq("id", idSugestaoPlano!).maybeSingle();
      return (data as unknown as SugestaoPlano) ?? null;
    },
  });
  // o plano precisa de algo já concluído sobre o estudante para ter de onde sugerir
  const baseDoPlano = useQuery({
    queryKey: ["base-plano", estudanteId],
    enabled: ehPlano,
    queryFn: async () => {
      const { data } = await supabase.from("respostas").select("formulario_id").eq("estudante_id", estudanteId!).eq("status", "concluido").in("formulario_id", ["estudo-de-caso", "documento-unificado", FICHA, FICHA_INFANTIL]);
      return (data ?? []).length > 0;
    },
  });

  // sugestões ativas no formulário aberto (Estudo de Caso ou Plano de aula)
  const sugAtiva = (ehPlano ? sugestaoPlano.data : formularioId === "estudo-de-caso" ? sugestaoEstudo.data : null) as SugestaoEstudo | null | undefined;
  const sugPendentes = pendentes(sugAtiva, valores);

  async function gerarSugestoesPlano() {
    setPreparando(true);
    try {
      const { data, error } = await supabase.functions.invoke("sintese", { body: { acao: "plano_aula", estudante_id: estudanteId, dados: valores } });
      if (error) throw new Error(error.message);
      if (data?.erro) throw new Error(data.erro);
      qc.setQueryData(["sugestao-plano", data.id], { id: data.id, criado_em: data.criado_em, modelo: data.modelo ?? "regras-v1", prompt_versao: data.modo, saida: data.saida });
      // nova geração: as dispensas antigas deixam de valer
      setValores((atual) => {
        const { _dispensadas: _fora, ...resto } = atual;
        void _fora;
        return { ...resto, _sugestao_plano: data.id };
      });
      setSujo(true);
      setToast(data.modo === "ia" ? "Sugestões prontas para esta aula. Você decide o que usar." : "Sugestões montadas a partir dos documentos do estudante (sem redação por IA). Ajuste ao tema da aula.");
    } catch (err) {
      setAviso("Não foi possível sugerir o plano: " + (err as Error).message);
    } finally {
      setPreparando(false);
    }
  }

  async function gerarSugestoesEstudo() {
    setPreparando(true);
    try {
      const f = fontes.data;
      const base = preencherEstudoDeCaso((f?.ficha?.dados as Respostas) ?? null, (f?.entrevista?.dados as Respostas) ?? null, {}).respostas;
      const { data, error } = await supabase.functions.invoke("sintese", { body: { acao: "estudo_de_caso", estudante_id: estudanteId, base } });
      if (error) throw new Error(error.message);
      if (data?.erro) throw new Error(data.erro);
      // nova geração: as dispensas antigas deixam de valer
      setValores((atual) => {
        const { _dispensadas: _fora, ...resto } = atual;
        void _fora;
        return resto;
      });
      await qc.invalidateQueries({ queryKey: ["sugestao-estudo", estudanteId] });
      setToast(data.modo === "ia" ? "Insights e sugestões prontos. A equipe decide o que usar." : "Sugestões montadas a partir das respostas (sem redação por IA). A equipe decide o que usar.");
    } catch (err) {
      setAviso("Não foi possível preparar a reunião: " + (err as Error).message);
    } finally {
      setPreparando(false);
    }
  }
  function usarSugestao(ids: string[]) {
    const s = sugAtiva;
    if (!s || !ids.length) return;
    setValores((atual) => {
      const novo: Respostas = ehPlano ? { ...atual } : { ...atual, _sugestao: s.id };
      for (const id of ids) novo[id] = aplicar(atual[id], s.saida.campos[id]);
      return novo;
    });
    setSujo(true);
    registrar(ehPlano ? "plano.usou_sugestao" : "estudo.usou_sugestao", `sinteses_ia:${s.id}`, { campos: ids });
  }
  // Outra sugestão só para um campo (com orientação opcional da equipe) e volta à anterior
  async function outraSugestao(campo: string, orientacao: string, voltar = false) {
    const sg = sugestaoEstudo.data;
    if (!sg) return;
    try {
      const { data, error } = await supabase.functions.invoke("sintese", { body: { acao: "estudo_campo", sugestao_id: sg.id, campo, orientacao, voltar } });
      if (error) throw new Error(error.message);
      if (data?.erro) throw new Error(data.erro);
      await qc.invalidateQueries({ queryKey: ["sugestao-estudo", estudanteId] });
      setToast(voltar ? "Voltamos à sugestão anterior." : "Nova sugestão pronta para este campo.");
    } catch (err) {
      setAviso((voltar ? "Não foi possível voltar à sugestão anterior: " : "Não foi possível gerar outra sugestão: ") + (err as Error).message);
    }
  }
  function dispensarSugestao(id: string) {
    setValores((atual) => ({ ...atual, _dispensadas: [...new Set([...(Array.isArray(atual._dispensadas) ? (atual._dispensadas as string[]) : []), id])] }));
    setSujo(true);
  }

  function trazerRespostas() {
    const f = fontes.data;
    if (!f) return;
    if (formularioId === "estudo-de-caso") {
      const { respostas, origem } = preencherEstudoDeCaso((f.ficha?.dados as Respostas) ?? null, (f.entrevista?.dados as Respostas) ?? null, valores);
      setValores(respostas);
      setSujo(origem.campos > 0);
      setToast(origem.campos ? `${origem.campos} campo(s) preenchidos a partir de: ${origem.de.join(" e ")}. Confira e ajuste.` : "Nada novo para trazer: os campos já estão preenchidos.");
    } else if (formularioId === "documento-unificado" && f.sintese) {
      const { respostas, origem } = preencherDocumentoUnificado(f.sintese.saida.campos, valores, f.sintese.id);
      setValores(respostas);
      setSujo(origem.campos > 0);
      setToast(origem.campos ? `${origem.campos} campo(s) preenchidos com a proposta da síntese. Confira e ajuste: a decisão é da equipe.` : "Nada novo para trazer: os campos já estão preenchidos.");
    }
  }

  async function sugerirSintese(secaoId: string) {
    setSugerindo(secaoId);
    try {
      const { data, error } = await supabase.functions.invoke("feedback", {
        body: { acao: "sintese_secao", formulario_id: formulario!.id, formulario_versao: formulario!.versao, estudante_id: estudanteId, dados: valores, secao_id: secaoId },
      });
      if (error) throw new Error(error.message);
      if (data?.erro) throw new Error(data.erro);
      const campos = (data?.campos ?? {}) as Record<string, string>;
      let n = 0;
      const novo = { ...valores };
      for (const [k, v] of Object.entries(campos)) {
        if (typeof novo[k] === "string" && (novo[k] as string).trim()) continue; // não sobrescreve o que a equipe já escreveu
        novo[k] = v;
        n++;
      }
      setValores(novo);
      if (n) setSujo(true);
      setToast(n ? `Síntese sugerida em ${n} campo(s) (${data.modo === "ia" ? "redação por IA" : "montada a partir das respostas"}). Confira e ajuste antes de concluir.` : "Os campos da síntese já estão preenchidos; apague o que quiser refazer e peça de novo.");
      if (data?.aviso) setAviso(data.aviso);
    } catch (err) {
      setAviso("Não foi possível sugerir a síntese: " + (err as Error).message);
    } finally {
      setSugerindo(null);
    }
  }

  const existente = useQuery({
    queryKey: ["resposta", respostaId],
    enabled: !!respostaId,
    // Não reler do servidor ao voltar para o app: a releitura trocava o que estava na tela pela
    // última versão salva e apagava o que a pessoa tinha digitado depois (02/12).
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("respostas").select("*").eq("id", respostaId!).single();
      if (error) throw error;
      return data as Resposta;
    },
  });

  const estudante = useQuery({
    queryKey: ["estudante-cab", estudanteId],
    queryFn: async () =>
      (await supabase.from("estudantes").select("codigo, estudantes_identidade(nome)").eq("id", estudanteId!).single())
        .data as { codigo: string; estudantes_identidade: { nome: string } | null } | null,
  });

  const formulario = useMemo(
    () => acharFormulario(formularioId!, existente.data?.formulario_versao),
    [formularioId, existente.data?.formulario_versao],
  );

  useEffect(() => {
    registrar("tela.abriu_formulario", `respostas:${respostaId ?? "nova"}`, { formulario: formularioId, estudante: estudanteId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [respostaId, formularioId]);

  const carregadoRef = useRef<string | null>(null);
  useEffect(() => {
    const r = existente.data;
    if (!r || carregadoRef.current === r.id) return;
    carregadoRef.current = r.id;
    const doServidor = (r.dados as Respostas) ?? {};
    idRef.current = r.id;
    setIdAtual(r.id);
    // Cópia deste aparelho mais nova que o salvo no servidor: o texto não chegou a ser salvo
    const copia = r.status === "rascunho" ? lerCopia(chaveCopia(estudanteId!, formularioId!, r.id)) : null;
    if (copia && copia.em > Date.parse(r.atualizado_em) && !mesmoConteudo(copia.valores, doServidor)) {
      setValores(copia.valores);
      setSujo(true);
      setRecuperado(true);
    } else {
      setValores(doServidor);
      apagarCopia(chaveCopia(estudanteId!, formularioId!, r.id));
    }
  }, [existente.data, estudanteId, formularioId]);

  // Documento novo: recupera o que foi escrito neste aparelho e não chegou a ser salvo
  useEffect(() => {
    if (respostaId) return;
    const copia = lerCopia(chaveCopia(estudanteId!, formularioId!, null));
    if (copia && Object.keys(copia.valores).length) {
      setValores(copia.valores);
      setSujo(true);
      setRecuperado(true);
    }
  }, [respostaId, estudanteId, formularioId]);

  // Cópia de segurança no aparelho a cada mudança ainda não salva
  useEffect(() => {
    if (!sujo || !estudanteId || !formularioId) return;
    gravarCopia(chaveCopia(estudanteId, formularioId, idAtual ?? null), valores);
  }, [valores, sujo, idAtual, estudanteId, formularioId]);

  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [sujo]);

  const concluido = existente.data?.status === "concluido";
  // Quem pode reabrir um documento concluído: quem preencheu e a equipe pedagógica
  const podeReabrir =
    concluido &&
    (existente.data?.respondido_por === perfil?.id || ["superadmin", "gestao", "direcao", "coordenacao", "professor_aee"].includes(perfil?.papel ?? ""));

  async function salvar(status: "rascunho" | "concluido", automatico = false) {
    if (salvandoRef.current) return false;
    if (status === "concluido") {
      const faltando = formulario!.secoes
        .filter((s) => !s.somente_equipe || equipe)
        .flatMap((s) => s.perguntas)
        .filter((p) => p.obrigatoria && !preenchida(valores[p.id]));
      if (faltando.length) {
        return setAviso("Faltam campos obrigatórios:\n• " + faltando.map((p) => p.rotulo).join("\n• "));
      }
    }
    salvandoRef.current = true;
    if (!automatico) setOcupado(true);
    const enviados = valoresRef.current;
    try {
      const linha = {
        estudante_id: estudanteId,
        formulario_id: formulario!.id,
        formulario_versao: formulario!.versao,
        respondido_por: perfil?.id,
        status,
        dados: enviados,
      };
      const anterior = idRef.current;
      let id = anterior;
      if (anterior) {
        const { error } = await supabase.from("respostas").update(linha).eq("id", anterior);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("respostas").insert(linha).select("id, atualizado_em, respondido_por, status, dados").single();
        if (error) throw error;
        id = data.id;
        idRef.current = data.id;
        setIdAtual(data.id);
        // o endereço passa a ter o id: se a página recarregar, o documento abre com o que foi salvo
        window.history.replaceState(window.history.state, "", `/estudantes/${estudanteId}/preencher/${formulario!.id}/${data.id}`);
        apagarCopia(chaveCopia(estudanteId!, formulario!.id, null));
      }
      // só fica "sem alterações" se nada mudou enquanto salvava
      if (valoresRef.current === enviados) {
        setSujo(false);
        apagarCopia(chaveCopia(estudanteId!, formulario!.id, id));
      }
      setSalvoEm(new Date());
      setFalhaAuto(false);
      setRecuperado(false);
      qc.invalidateQueries({ queryKey: ["respostas", estudanteId] });
      if (status === "concluido") {
        qc.removeQueries({ queryKey: ["resposta", id] });
        navegar(`/estudantes/${estudanteId}`);
      } else if (!automatico) setToast("Rascunho salvo");
      return true;
    } catch (err) {
      if (automatico) setFalhaAuto(true);
      else setAviso("Não foi possível salvar: " + (err as Error).message + "\n\nO que você escreveu continua guardado neste aparelho. Confira a internet e tente de novo.");
      return false;
    } finally {
      salvandoRef.current = false;
      if (!automatico) setOcupado(false);
    }
  }

  const salvarRef = useRef(salvar);
  salvarRef.current = salvar;
  const salvarSozinho = useCallback(() => {
    void salvarRef.current("rascunho", true);
  }, []);
  useEffect(() => {
    if (!sujo || concluido) return;
    const t = window.setTimeout(salvarSozinho, 12_000);
    return () => window.clearTimeout(t);
  }, [valores, sujo, concluido, salvarSozinho]);
  useEffect(() => {
    if (!sujo || concluido) return;
    const aoSair = () => {
      if (document.visibilityState === "hidden") salvarSozinho();
    };
    document.addEventListener("visibilitychange", aoSair);
    window.addEventListener("pagehide", salvarSozinho);
    return () => {
      document.removeEventListener("visibilitychange", aoSair);
      window.removeEventListener("pagehide", salvarSozinho);
    };
  }, [sujo, concluido, salvarSozinho]);

  // Sem internet: tenta de novo a cada 20 s e assim que a conexão voltar
  useEffect(() => {
    if (!falhaAuto || !sujo || concluido) return;
    const t = window.setInterval(salvarSozinho, 20_000);
    window.addEventListener("online", salvarSozinho);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("online", salvarSozinho);
    };
  }, [falhaAuto, sujo, concluido, salvarSozinho]);

  async function reabrir() {
    const id = idRef.current;
    if (!id) return;
    setConfirmarReabrir(false);
    setOcupado(true);
    const { error } = await supabase.from("respostas").update({ status: "rascunho" }).eq("id", id);
    setOcupado(false);
    if (error) return setAviso("Não foi possível reabrir: " + error.message);
    registrar("documento.reabriu", `respostas:${id}`, { formulario: formulario!.id, estudante: estudanteId });
    qc.setQueryData(["resposta", respostaId], (r: Resposta | undefined) => (r ? { ...r, status: "rascunho" } : r));
    qc.invalidateQueries({ queryKey: ["respostas", estudanteId] });
    setToast("Documento reaberto para edição. Quando terminar, clique em Concluir de novo.");
  }

  if (!formulario) return <p className="text-sm text-erro">Formulário não encontrado.</p>;
  if (respostaId && existente.isLoading) return <p className="text-sm text-tinta-fraca">Carregando…</p>;

  return (
    <div>
      <div className="no-print flex flex-wrap items-center gap-3 mb-5">
        <Link to={`/estudantes/${estudanteId}`} className="btn-fantasma !px-2 -ml-2 text-sm">
          <ArrowLeft size={16} /> {estudante.data?.estudantes_identidade?.nome ?? "Estudante"}
        </Link>
        <span className="chip bg-papel font-mono">{estudante.data?.codigo}</span>
        <div className="ml-auto flex gap-2">
          <button
            className="btn-secundario"
            onClick={() => {
              registrar("tela.imprimiu", `respostas:${idAtual ?? "nova"}`, { formulario: formulario.id, estudante: estudanteId });
              window.print();
            }}
            title="Imprimir ou salvar em PDF"
          >
            <Printer size={16} /> <span className="hidden sm:inline">Imprimir</span>
          </button>
          {!concluido && formulario.id === "estudo-de-caso" && formulario.versao >= 2 && (
            <ImportarGuia
              aoImportar={(r) => {
                setValores((atual) => ({ ...atual, ...r }));
                setSujo(true);
                setToast("Formulário preenchido com o texto do guia. Confira e salve.");
              }}
              aoErro={setAviso}
            />
          )}
          {!concluido && (
            <>
              <button className="btn-secundario" disabled={ocupado} onClick={() => salvar("rascunho")}>
                <Save size={16} /> <span className="hidden sm:inline">Salvar rascunho</span>
              </button>
              <button className="btn-primario" disabled={ocupado} onClick={() => setConfirmarConclusao(true)}>
                <CheckCircle2 size={16} /> Concluir
              </button>
            </>
          )}
        </div>
        {!concluido && (
          <p className="w-full text-right text-xs text-tinta-fraca -mt-1">
            {falhaAuto ? (
              <span className="inline-flex items-center gap-1 text-erro">
                <CloudOff size={13} /> Sem conexão para salvar. O que você escreveu está guardado neste aparelho; o sistema tenta de novo.
              </span>
            ) : sujo ? (
              "Alterações ainda não salvas · o sistema salva sozinho em instantes"
            ) : salvoEm ? (
              `Salvo às ${salvoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
            ) : idAtual ? (
              "Tudo salvo"
            ) : null}
          </p>
        )}
      </div>

      <header className="mb-6">
        <h1 className="text-2xl sm:text-3xl">{formulario.titulo}</h1>
        <p className="text-sm text-tinta-suave mt-2 max-w-3xl">{formulario.finalidade}</p>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-marca">Instruções rápidas de preenchimento</summary>
          <ul className="mt-2 list-disc pl-5 text-tinta-suave space-y-1">
            {formulario.instrucoes.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </details>
        {concluido && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="chip bg-verde-suave text-tinta">Concluído. Registro fechado para edição.</p>
            {podeReabrir && (
              <button type="button" className="no-print btn-secundario !py-1.5 text-sm" disabled={ocupado} onClick={() => setConfirmarReabrir(true)}>
                <LockOpen size={15} /> Reabrir para edição
              </button>
            )}
          </div>
        )}
        {recuperado && !concluido && (
          <div className="no-print mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-sol/50 bg-sol-fundo/60 px-4 py-3">
            <History size={18} className="text-sol shrink-0" />
            <p className="text-sm flex-1 min-w-[14rem]">
              Recuperamos o que você tinha escrito neste aparelho e que ainda não estava salvo. Confira e continue; o sistema salva sozinho.
            </p>
            <button
              type="button"
              className="btn-secundario !py-1.5 text-sm"
              onClick={() => {
                apagarCopia(chaveCopia(estudanteId!, formulario.id, idAtual ?? null));
                setValores((existente.data?.dados as Respostas) ?? {});
                setSujo(false);
                setRecuperado(false);
              }}
            >
              Descartar e voltar ao que estava salvo
            </button>
          </div>
        )}
      </header>

      {!concluido && formulario.id === "estudo-de-caso" && (
        <PreparaEstudo
          temFicha={!!fontes.data?.ficha}
          temEntrevista={!!fontes.data?.entrevista}
          sugestao={sugestaoEstudo.data ?? null}
          ocupado={preparando}
          qtdPendentes={Object.keys(sugPendentes).length}
          aoGerar={gerarSugestoesEstudo}
          aoUsarTodas={() => usarSugestao(Object.keys(sugPendentes))}
        />
      )}
      {!concluido && ehPlano && (
        <PreparaPlano
          temBase={!!baseDoPlano.data}
          temAula={typeof valores.componente === "string" && !!valores.componente.trim() && typeof valores.objetivo === "string" && !!valores.objetivo.trim()}
          sugestao={sugestaoPlano.data ?? null}
          ocupado={preparando}
          qtdPendentes={Object.keys(sugPendentes).length}
          aoGerar={gerarSugestoesPlano}
          aoUsarTodas={() => usarSugestao(Object.keys(sugPendentes))}
        />
      )}
      {!concluido && formulario.id === "documento-unificado" && (
        <div className="no-print card p-4 sm:p-5 mb-6 flex flex-wrap items-center gap-3 bg-sol-fundo/50">
          <Sparkles size={20} className="text-sol shrink-0" />
          <div className="flex-1 min-w-[240px] text-sm">
            <div className="font-medium">Começar pela proposta da síntese</div>
            <div className="text-xs text-tinta-suave mt-0.5">
              {fontes.data?.sintese
                ? `Última síntese de ${new Date(fontes.data.sintese.criado_em).toLocaleDateString("pt-BR")} (${fontes.data.sintese.prompt_versao === "ia" ? "redação por IA" : "modo regras"}). Preenche só os campos vazios; a decisão é da equipe.`
                : "Gere a síntese na página do estudante (com a Ficha e a Entrevista concluídas) para usar este atalho."}
            </div>
          </div>
          <button className="btn-primario !py-2" disabled={!fontes.data?.sintese} onClick={trazerRespostas}>
            <Sparkles size={16} /> Trazer a proposta
          </button>
        </div>
      )}

      <FormularioGuiado
        formulario={formulario}
        valores={valores}
        somenteLeitura={concluido}
        equipe={equipe}
        extras={
          ehFicha(formulario.id) || formulario.id === "entrevista-familia"
            ? Object.fromEntries(
                formulario.secoes
                  .filter((sec) => sec.perguntas.some((p) => p.id.startsWith("sintese_")))
                  .map((sec) => [
                    sec.id,
                    <button key={sec.id} type="button" className="btn-secundario !py-1.5 text-sm" disabled={!!sugerindo} onClick={() => sugerirSintese(sec.id)}>
                      <Sparkles size={14} /> {sugerindo === sec.id ? "Montando a síntese…" : "Sugerir síntese a partir das respostas"}
                    </button>,
                  ]),
              )
            : undefined
        }
        rodapeCampo={(p) =>
          p.id in sugPendentes ? (
            <CaixaSugestao
              valor={sugPendentes[p.id]}
              porque={sugAtiva?.saida.justificativas?.[p.id]?.porque}
              fonte={sugAtiva?.saida.justificativas?.[p.id]?.fonte}
              aoUsar={() => usarSugestao([p.id])}
              aoDispensar={() => dispensarSugestao(p.id)}
              aoOutra={!ehPlano && sugestaoEstudo.data?.prompt_versao === "ia" ? (o) => outraSugestao(p.id, o) : undefined}
              aoVoltar={ehPlano ? undefined : () => outraSugestao(p.id, "", true)}
              restantes={LIMITE_OUTRA_SUGESTAO - (sugestaoEstudo.data?.saida.regeracoes?.[p.id] ?? 0)}
              temAnterior={(sugestaoEstudo.data?.saida.historico?.[p.id]?.length ?? 0) > 0}
            />
          ) : null
        }
        aoMudar={(k, v) => {
          setValores((atual) => ({ ...atual, [k]: v }));
          setSujo(true);
        }}
      />

      {idAtual && !sujo && <PainelFeedback respostaId={idAtual} aoErro={setAviso} />}
      {idAtual && sujo && (
        <p className="no-print mt-6 text-sm text-tinta-fraca">Salve o rascunho para pedir o feedback sobre o que preencheu.</p>
      )}

      {!concluido && (
        <div className="no-print mt-6 flex justify-end gap-2">
          <button className="btn-secundario" disabled={ocupado} onClick={() => salvar("rascunho")}>
            <Save size={16} /> Salvar rascunho
          </button>
          <button className="btn-primario" disabled={ocupado} onClick={() => setConfirmarConclusao(true)}>
            <CheckCircle2 size={16} /> Concluir
          </button>
        </div>
      )}
      {confirmarConclusao && (
        <Confirmacao
          titulo="Concluir o documento?"
          texto={"Depois de concluído, o documento fica fechado para edição e passa a valer para os próximos passos.\n\nSe você ainda vai mexer, não precisa concluir: o sistema salva o rascunho sozinho."}
          confirmar="Concluir"
          voltar="Continuar editando"
          aoConfirmar={() => {
            setConfirmarConclusao(false);
            void salvar("concluido");
          }}
          aoVoltar={() => setConfirmarConclusao(false)}
        />
      )}
      {confirmarReabrir && (
        <Confirmacao
          titulo="Reabrir para edição?"
          texto={"O documento volta a ser rascunho e pode ser alterado. A reabertura fica registrada no histórico.\n\nQuando terminar, clique em Concluir de novo."}
          confirmar="Reabrir"
          voltar="Cancelar"
          aoConfirmar={reabrir}
          aoVoltar={() => setConfirmarReabrir(false)}
        />
      )}
      {falhaAuto && sujo && !concluido && (
        <div className="no-print fixed inset-x-0 bottom-0 z-30 px-3 pb-3 pointer-events-none">
          <div role="status" className="pointer-events-auto mx-auto max-w-2xl flex items-center gap-3 rounded-3xl border border-sol bg-sol-fundo px-4 py-3 shadow-card">
            <CloudOff size={18} className="text-sol shrink-0" />
            <p className="flex-1 text-sm leading-snug">
              <span className="font-medium">Sem conexão para salvar.</span> O que você escreveu está guardado neste aparelho e o sistema tenta de novo sozinho.
            </p>
          </div>
        </div>
      )}
      <Aviso mensagem={aviso} aoFechar={() => setAviso(null)} />
      <Toast mensagem={toast} aoSumir={() => setToast(null)} />
    </div>
  );
}

function Confirmacao({
  titulo, texto, confirmar, voltar, aoConfirmar, aoVoltar,
}: {
  titulo: string;
  texto: string;
  confirmar: string;
  voltar: string;
  aoConfirmar: () => void;
  aoVoltar: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-tinta/40 p-4" role="alertdialog" aria-modal="true">
      <div className="card max-w-sm w-full p-6">
        <h3 className="text-lg font-medium mb-2">{titulo}</h3>
        <p className="text-sm text-tinta-suave whitespace-pre-line">{texto}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button className="btn-secundario" onClick={aoVoltar} autoFocus>
            {voltar}
          </button>
          <button className="btn-primario" onClick={aoConfirmar}>
            {confirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
