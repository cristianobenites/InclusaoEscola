import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save, CheckCircle2, Printer, Sparkles, LockOpen, Lock, History, CloudOff } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/Auth";
import { acharFormulario } from "@/formularios";
import type { Respostas } from "@/formularios/tipos";
import type { Resposta } from "@/lib/tipos";
import FormularioGuiado, { preenchida } from "@/components/FormularioGuiado";
import Aviso from "@/components/Aviso";
import Confirmacao from "@/components/Confirmacao";
import SemAcesso from "@/components/SemAcesso";
import { DICA_ABRIR_NO_NAVEGADOR, dentroDeAplicativo } from "@/lib/navegador";
import Toast from "@/components/Toast";
import { registrar } from "@/lib/auditoria";
import PainelFeedback from "@/components/PainelFeedback";
import ImportarGuia from "@/components/ImportarGuia";
import { preencherEstudoDeCaso, preencherDocumentoUnificado } from "@/lib/preenche";
import type { Sintese } from "@/components/SinteseIA";
import { apagarCopia, chaveCopia, gravarCopia, lerCopia, mesmoConteudo } from "@/lib/rascunhoLocal";
import PreparaEstudo, { CaixaSugestao, LIMITE_OUTRA_SUGESTAO, aplicar, pendentes, type SugestaoEstudo } from "@/components/PreparaEstudo";

// Documentos que têm um só por estudante (o plano de aula pode ter vários)
const UM_POR_ESTUDANTE = new Set(["ficha-observacao", "ficha-observacao-infantil", "entrevista-familia", "estudo-de-caso", "documento-unificado"]);

export default function Preencher() {
  const { id: estudanteId, formularioId, respostaId } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const { perfil, verComo } = useAuth();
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
  const digitouRef = useRef(false);
  // Entrevista com a Família: o nome do responsável já digitado no cadastro do estudante vem para o
  // cabeçalho (caso de 06/12: a professora digitou o nome da mãe no cadastro, a Entrevista pedia de
  // novo em branco e ela achou que o sistema tinha apagado).
  const trouxeCadastroRef = useRef(false);
  const [veioDoCadastro, setVeioDoCadastro] = useState(false);
  // Versão do servidor que esta tela conhece (atualizado_em) e o conteúdo dela. Ao salvar, se o
  // servidor tiver uma versão mais nova (outra tela, outro aparelho), junta campo a campo em vez de
  // gravar por cima: o que foi mudado nesta tela entra, o resto fica como está no servidor.
  const versaoRef = useRef<string | null>(null);
  const baseRef = useRef<Respostas>({});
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
      const { data } = await supabase.from("respostas").select("*").eq("estudante_id", estudanteId!).eq("status", "concluido").in("formulario_id", ["ficha-observacao", "entrevista-familia"]).order("atualizado_em", { ascending: false });
      const lista = (data ?? []) as Resposta[];
      const { data: sint } = await supabase.from("sinteses_ia").select("*").eq("estudante_id", estudanteId!).eq("tipo", "documento").order("criado_em", { ascending: false }).limit(1);
      return { ficha: lista.find((r) => r.formulario_id === "ficha-observacao") ?? null, entrevista: lista.find((r) => r.formulario_id === "entrevista-familia") ?? null, sintese: ((sint ?? []) as Sintese[])[0] ?? null };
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
  const sugPendentes = pendentes(formularioId === "estudo-de-caso" ? sugestaoEstudo.data : null, valores);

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
    const s = sugestaoEstudo.data;
    if (!s || !ids.length) return;
    setValores((atual) => {
      const novo: Respostas = { ...atual, _sugestao: s.id };
      for (const id of ids) novo[id] = aplicar(atual[id], s.saida.campos[id]);
      return novo;
    });
    setSujo(true);
    registrar("estudo.usou_sugestao", `sinteses_ia:${s.id}`, { campos: ids });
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
    // Mas toda vez que o documento é ABERTO, lê do servidor: guardar a leitura antiga fazia a tela
    // reabrir com uma versão velha e o salvamento automático apagava o que foi escrito depois (03/12).
    refetchOnMount: "always",
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("respostas").select("*").eq("id", respostaId!).single();
      if (error) throw error;
      return data as Resposta;
    },
  });

  const estudante = useQuery({
    queryKey: ["estudante-cab", estudanteId],
    queryFn: async () =>
      (await supabase.from("estudantes").select("codigo, estudantes_identidade(nome, responsavel_nome)").eq("id", estudanteId!).single())
        .data as { codigo: string; estudantes_identidade: { nome: string; responsavel_nome: string | null } | null } | null,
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
    versaoRef.current = r.atualizado_em;
    baseRef.current = doServidor;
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

  useEffect(() => {
    if (trouxeCadastroRef.current || formularioId !== "entrevista-familia" || verComo) return;
    const responsavel = estudante.data?.estudantes_identidade?.responsavel_nome?.trim();
    if (!responsavel) return;
    if (respostaId && carregadoRef.current !== existente.data?.id) return; // espera o documento carregar
    if (existente.data?.status === "concluido") return;
    trouxeCadastroRef.current = true;
    if (preenchida(valoresRef.current.familiar)) return;
    // não marca como "não salvo": só abrir não cria rascunho; o nome entra na primeira gravação
    setValores((v) => (preenchida(v.familiar) ? v : { ...v, familiar: responsavel }));
    setVeioDoCadastro(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estudante.data, existente.data, respostaId, formularioId, verComo]);

  // "Novo" documento quando já existe um rascunho dele (botão antigo, voltar do navegador, link
  // guardado): abre o rascunho em vez de começar outro em branco. Em 02/12 uma professora refez a
  // Ficha do zero assim e ficaram dois rascunhos do mesmo estudante.
  const local = useLocation();
  const avisoAbertura = (local.state as { aviso?: string } | null)?.aviso;
  useEffect(() => {
    if (respostaId || verComo || !UM_POR_ESTUDANTE.has(formularioId!)) return;
    let vivo = true;
    void supabase
      .from("respostas")
      .select("id")
      .eq("estudante_id", estudanteId!)
      .eq("formulario_id", formularioId!)
      .eq("status", "rascunho")
      .order("atualizado_em", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (!vivo || !data?.[0] || idRef.current) return; // já salvou um novo nesta tela
        if (digitouRef.current || lerCopia(chaveCopia(estudanteId!, formularioId!, null))) return;
        navegar(`/estudantes/${estudanteId}/preencher/${formularioId}/${data[0].id}`, {
          replace: true,
          state: { aviso: "Este documento já tinha um rascunho. Abrimos o rascunho para você continuar de onde parou." },
        });
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [respostaId, formularioId, estudanteId]);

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

  // no modo Ver como tudo é só leitura, como num documento concluído
  const concluido = existente.data?.status === "concluido" || !!verComo;
  // Quem pode reabrir um documento concluído: quem preencheu e a equipe pedagógica
  const podeReabrir =
    concluido &&
    !verComo &&
    (existente.data?.respondido_por === perfil?.id || ["superadmin", "gestao", "direcao", "coordenacao", "professor_aee"].includes(perfil?.papel ?? ""));

  /**
   * Grava só se o servidor ainda estiver na versão que esta tela conhece. Se outra tela ou outro
   * aparelho salvou antes, junta: campos mudados aqui entram, os outros ficam como estão no servidor.
   */
  async function gravarSemAtropelar(id: string, linha: Record<string, unknown>, enviados: Respostas) {
    const tentar = async (versao: string | null, dados: Respostas) => {
      let q = supabase.from("respostas").update({ ...linha, dados }).eq("id", id);
      if (versao) q = q.eq("atualizado_em", versao);
      const { data, error } = await q.select("atualizado_em");
      if (error) throw error;
      return data?.[0]?.atualizado_em as string | undefined;
    };
    const nova = await tentar(versaoRef.current, enviados);
    if (nova) {
      versaoRef.current = nova;
      baseRef.current = enviados;
      return { dados: enviados, juntou: false };
    }
    const { data: atual, error } = await supabase.from("respostas").select("status, dados, atualizado_em").eq("id", id).single();
    if (error) throw error;
    if (atual.status === "concluido" && linha.status !== "concluido") {
      // concluído em outro lugar: a tela passa a mostrar o documento concluído e para de salvar sozinha
      qc.setQueryData(["resposta", respostaId], (r: Resposta | undefined) => (r ? { ...r, status: "concluido", dados: atual.dados, atualizado_em: atual.atualizado_em } : r));
      throw new Error("Este documento foi concluído em outra tela ou aparelho e ficou fechado para edição. Se precisar mudar algo, toque em Reabrir para edição.");
    }
    const juntos: Respostas = { ...((atual.dados as Respostas) ?? {}) };
    const chaves = new Set([...Object.keys(enviados), ...Object.keys(baseRef.current)]);
    for (const k of chaves) {
      if (iguais(enviados[k], baseRef.current[k])) continue; // não foi mexido nesta tela
      if (enviados[k] === undefined) delete juntos[k];
      else juntos[k] = enviados[k];
    }
    const segunda = await tentar(atual.atualizado_em, juntos);
    if (!segunda) throw new Error("O documento está sendo alterado em outro lugar agora. Tente de novo em instantes.");
    versaoRef.current = segunda;
    baseRef.current = juntos;
    return { dados: juntos, juntou: true };
  }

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
      let gravados = enviados;
      if (anterior) {
        const r = await gravarSemAtropelar(anterior, linha, enviados);
        gravados = r.dados;
        if (r.juntou) {
          // traz para a tela o que veio da outra versão, sem perder o que foi digitado enquanto salvava
          setValores((atual) => {
            const juntos = { ...gravados };
            for (const k of Object.keys(atual)) if (!iguais(atual[k], enviados[k])) juntos[k] = atual[k];
            return juntos;
          });
          setToast("Este documento tinha sido salvo em outra tela. Juntamos as duas versões.");
        }
      } else {
        const { data, error } = await supabase.from("respostas").insert(linha).select("id, atualizado_em, respondido_por, status, dados").single();
        if (error) throw error;
        id = data.id;
        idRef.current = data.id;
        versaoRef.current = data.atualizado_em;
        baseRef.current = enviados;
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
      qc.invalidateQueries({ queryKey: ["situacao-documentos"] });
      if (status === "concluido") {
        qc.removeQueries({ queryKey: ["resposta", id] });
        navegar(`/estudantes/${estudanteId}`);
      } else if (!automatico) setToast("Rascunho salvo");
      return true;
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.startsWith("Este documento foi concluído em outra tela")) setAviso(msg);
      else if (automatico) setFalhaAuto(true);
      else setAviso("Não foi possível salvar: " + msg + "\n\nO que você escreveu continua guardado neste aparelho. Confira a internet e tente de novo.");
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
    const { data, error } = await supabase.from("respostas").update({ status: "rascunho" }).eq("id", id).select("atualizado_em");
    setOcupado(false);
    if (error) return setAviso("Não foi possível reabrir: " + error.message);
    if (data?.[0]?.atualizado_em) versaoRef.current = data[0].atualizado_em;
    registrar("documento.reabriu", `respostas:${id}`, { formulario: formulario!.id, estudante: estudanteId });
    qc.setQueryData(["resposta", respostaId], (r: Resposta | undefined) => (r ? { ...r, status: "rascunho" } : r));
    qc.invalidateQueries({ queryKey: ["respostas", estudanteId] });
    qc.invalidateQueries({ queryKey: ["situacao-documentos"] });
    setToast("Documento reaberto para edição. Quando terminar, clique em Concluir de novo.");
  }

  if (!formulario) return <p className="text-sm text-erro">Formulário não encontrado.</p>;
  if (respostaId && existente.isLoading) return <p className="text-sm text-tinta-fraca">Carregando…</p>;
  // link de documento que não abre: não mostra formulário vazio (salvar ali não iria a lugar nenhum)
  if (respostaId && (existente.isError || !existente.data))
    return <SemAcesso oque="documento" semInternet={/Failed to fetch|NetworkError|Load failed/i.test(String(existente.error))} voltarPara={`/estudantes/${estudanteId}`} />;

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
              if (dentroDeAplicativo) return setAviso(`A impressão não funciona dentro do WhatsApp.\n\n${DICA_ABRIR_NO_NAVEGADOR} Depois, abra o documento e toque em Imprimir.`);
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
              {/* no topo, Concluir não é o botão azul: no celular ele era o mais chamativo da tela e foi
                  tocado sem querer (relatos de 01 e 02/12). O azul fica no fim do documento. */}
              <button className="btn-secundario" disabled={ocupado} onClick={() => setConfirmarConclusao(true)}>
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
          <summary className="cursor-pointer py-1.5 font-medium text-marca">Instruções rápidas de preenchimento</summary>
          <ul className="mt-2 list-disc pl-5 text-tinta-suave space-y-1">
            {formulario.instrucoes.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </details>
        {concluido && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="chip bg-verde-suave text-tinta">
              {verComo ? (existente.data?.status === "concluido" ? "Concluído." : existente.data ? "Rascunho." : "Documento não iniciado.") + " Modo Ver como: só leitura." : "Concluído. Registro fechado para edição."}
            </p>
            {podeReabrir && (
              <button type="button" className="no-print btn-secundario !py-1.5 text-sm" disabled={ocupado} onClick={() => setConfirmarReabrir(true)}>
                <LockOpen size={15} /> Reabrir para edição
              </button>
            )}
          </div>
        )}
        {veioDoCadastro && !concluido && (
          <p className="no-print mt-4 flex items-start gap-2 rounded-2xl border border-marca/30 bg-marca-suave/60 px-4 py-3 text-sm">
            <History size={18} className="text-marca shrink-0 mt-0.5" />
            O nome do responsável foi trazido do cadastro do estudante. Confira no início da entrevista e corrija se precisar.
          </p>
        )}
        {avisoAbertura && !concluido && (
          <p className="no-print mt-4 flex items-start gap-2 rounded-2xl border border-marca/30 bg-marca-suave/60 px-4 py-3 text-sm">
            <History size={18} className="text-marca shrink-0 mt-0.5" />
            {avisoAbertura}
          </p>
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
          formulario.id === "ficha-observacao" || formulario.id === "entrevista-familia"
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
              porque={sugestaoEstudo.data?.saida.justificativas?.[p.id]?.porque}
              fonte={sugestaoEstudo.data?.saida.justificativas?.[p.id]?.fonte}
              aoUsar={() => usarSugestao([p.id])}
              aoDispensar={() => dispensarSugestao(p.id)}
              aoOutra={sugestaoEstudo.data?.prompt_versao === "ia" ? (o) => outraSugestao(p.id, o) : undefined}
              aoVoltar={() => outraSugestao(p.id, "", true)}
              restantes={LIMITE_OUTRA_SUGESTAO - (sugestaoEstudo.data?.saida.regeracoes?.[p.id] ?? 0)}
              temAnterior={(sugestaoEstudo.data?.saida.historico?.[p.id]?.length ?? 0) > 0}
            />
          ) : null
        }
        aoMudar={(k, v) => {
          digitouRef.current = true;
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
      {/* Documento concluído: a barra fica sempre à vista embaixo, para quem rolou até os campos
          travados saber por que não dá para digitar e onde reabrir (relato de 02/12) */}
      {concluido && !verComo && (
        <div className="no-print sticky bottom-0 z-20 mt-6 embaixo-seguro">
          <div className="mx-auto max-w-2xl flex flex-wrap items-center gap-3 rounded-3xl border border-verde/50 bg-white px-4 py-3 shadow-card">
            <Lock size={18} className="text-verde shrink-0" />
            <p className="flex-1 min-w-[12rem] text-sm leading-snug">
              <span className="font-medium">Documento concluído, fechado para edição.</span>{" "}
              {podeReabrir
                ? "Para corrigir alguma coisa, toque em Reabrir para edição."
                : "Para corrigir alguma coisa, peça a quem preencheu, à coordenação ou ao AEE para reabrir."}
            </p>
            {podeReabrir && (
              <button type="button" className="btn-primario !py-2 text-sm" disabled={ocupado} onClick={() => setConfirmarReabrir(true)}>
                <LockOpen size={15} /> Reabrir para edição
              </button>
            )}
          </div>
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
        <div className="no-print fixed inset-x-0 bottom-0 z-30 px-3 embaixo-seguro pointer-events-none">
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

/** Compara dois valores de resposta (texto, lista, tabela) pelo conteúdo. */
function iguais(a: unknown, b: unknown) {
  const vazio = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
  if (vazio(a) && vazio(b)) return true;
  return JSON.stringify(a) === JSON.stringify(b);
}
