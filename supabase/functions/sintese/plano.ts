// Plano de aula com DUA: a partir do que já foi registrado sobre o estudante (Estudo de Caso,
// Documento Unificado, Ficha de Observação e Entrevista com a Família) e da aula que o professor
// descreveu (componente, tema e objetivo), sugere como preencher cada campo do plano.
// Nada é gravado no formulário: o professor usa ou dispensa cada sugestão.
// Sem IA (ou com o Google fora do ar): as sugestões vêm por regras, direto dos documentos.
import { anonimizador, chaveGemini, gerarTexto } from "../_shared/gemini.ts";
import { nomeFonte, validar } from "./estudo.ts";

type Dados = Record<string, unknown>;
type Fonte = { titulo: string; pagina: number | null };
type Just = { porque: string; fonte?: Fonte };
type Trecho = { trecho_id: number; grupo: string; titulo: string; pagina: number | null; texto: string; relevancia: number };
type Coluna = { id: string; rotulo: string; tipo: string; opcoes?: string[] };
type Pergunta = { id: string; rotulo: string; tipo: string; opcoes?: string[]; permite_outro?: boolean; colunas?: Coluna[]; ajuda?: string };
type Esquema = { titulo: string; versao: number; secoes: { id: string; titulo: string; perguntas: Pergunta[] }[] };

const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const arr = (v: unknown) => (Array.isArray(v) ? (v.filter((x) => typeof x === "string") as string[]) : []);
const frases = (s: string) => s.split(/[\n;]+/).map((x) => x.trim()).filter((x) => x.length > 3);
const semOutro = (xs: string[]) => xs.map((x) => x.replace(/^Outro:\s*/, "").replace(/\s*\([^)]*\)\s*$/, "").trim()).filter(Boolean);
const lista = (xs: string[]) => [...new Set(xs)].slice(0, 6).map((x) => "- " + x).join("\n");

// deno-lint-ignore no-explicit-any
export async function sugerirPlanoDeAula(sb: any, quemId: string, corpo: { estudante_id: string; dados?: Dados }) {
  const estudante_id = corpo.estudante_id;
  const { data: resps, error } = await sb.from("respostas").select("*").eq("estudante_id", estudante_id).eq("status", "concluido").order("atualizado_em", { ascending: false });
  if (error) return { erro: error.message };
  const ultima = (...ids: string[]) => (resps ?? []).find((r: { formulario_id: string }) => ids.includes(r.formulario_id));
  const estudo = ultima("estudo-de-caso"), unificado = ultima("documento-unificado");
  const ficha = ultima("ficha-observacao", "ficha-observacao-infantil"), entrevista = ultima("entrevista-familia");
  if (!estudo && !unificado && !ficha) return { erro: "Conclua o Estudo de Caso (ou a Ficha de Observação) deste estudante para receber sugestões." };

  const { data: ident } = await sb.from("estudantes_identidade").select("nome").eq("estudante_id", estudante_id).maybeSingle();
  const anon = anonimizador(ident?.nome ?? null);
  const limpa = (r: { dados: unknown } | undefined) => (r ? (anon.fundo(r.dados) as Dados) : {});
  const C = limpa(estudo), U = limpa(unificado), F = limpa(ficha), E = limpa(entrevista);
  const atual = anon.fundo(corpo.dados ?? {}) as Dados;
  const componente = txt(atual.componente), objetivo = txt(atual.objetivo);
  if (!componente || !objetivo) return { erro: "Escreva o componente curricular, o tema e o objetivo da aula antes de pedir as sugestões." };

  const { data: forms } = await sb.from("formularios").select("versao, esquema").eq("id", "plano-aula-dua").order("versao", { ascending: false }).limit(1);
  const esquema = forms?.[0]?.esquema as Esquema | undefined;
  if (!esquema) return { erro: "formulário do Plano de aula não encontrado" };
  const fora = new Set(["data", "profissional", "componente", "objetivo", "checklist"]);
  const perguntas = esquema.secoes.flatMap((s) => s.perguntas).filter((p) => !fora.has(p.id));

  // 1. base por regras (sempre; serve de ponto de partida para a IA e de saída quando ela não responde)
  const origem = estudo ? "Estudo de Caso" : ficha ? "Ficha de Observação" : "Documento Unificado";
  const { campos: base, justificativas: justBase } = regras(C, U, F, E, origem);
  const baseValida = validar(base, perguntas);

  // 2. trechos da base de conhecimento sobre DUA e sobre o tema da aula
  const temas = [
    "desenho universal para a aprendizagem engajamento representação ação e expressão planejamento da aula",
    (componente + " " + objetivo).slice(0, 220),
    arr(C.barreiras).join(" ").slice(0, 200) || arr(F.barreiras).join(" ").slice(0, 200),
    txt(C.hiperfocos).slice(0, 160) || txt(F.interesses).slice(0, 160),
  ].filter((t) => t.length >= 12);
  const mapa = new Map<number, Trecho>();
  for (const t of temas) {
    const { data } = await sb.rpc("busca_conhecimento", { p_consulta: t, p_limite: 3, p_grupos: ["regra", "curso", "caderno", "modelo"] });
    for (const x of (data ?? []) as Trecho[]) if (!mapa.has(x.trecho_id)) mapa.set(x.trecho_id, x);
  }
  const trechos = [...mapa.values()].sort((a, b) => b.relevancia - a.relevancia).slice(0, 8);

  let modo = "regras", modelo: string | null = null, aviso: string | null = null, tentativas: string[] = [];
  let campos = baseValida, justificativas: Record<string, Just> = justBase;
  let resumo = `Sugestões montadas a partir do ${origem}, sem redação por IA: elas trazem o que já foi registrado sobre o estudante, mas não foram pensadas para o tema desta aula. Use como ponto de partida e ajuste ao que você vai ensinar.`;

  const chave = await chaveGemini();
  if (chave) {
    try {
      const { data: regrasTxt } = await sb.rpc("regras_do_instituto");
      const r = await comGemini(chave, perguntas, { componente, objetivo, ja_escrito: jaEscrito(atual, perguntas) }, { C, U, F, E }, baseValida, regrasTxt ?? "", trechos);
      modelo = r.modelo; tentativas = r.tentativas;
      if (r.ok) {
        modo = "ia";
        const daIa = validar(r.campos, perguntas);
        campos = { ...baseValida, ...daIa };
        justificativas = { ...justBase };
        for (const id of Object.keys(daIa)) {
          justificativas[id] = r.justificativas[id]?.porque
            ? r.justificativas[id]
            : { porque: "Redigido pela IA para o tema desta aula, a partir do que foi registrado sobre o estudante.", fonte: { titulo: origem, pagina: null } };
        }
        resumo = r.resumo;
      } else aviso = "A IA respondeu em um formato que não deu para ler; estas sugestões vieram direto dos documentos do estudante.";
    } catch (e) {
      aviso = "A IA estava indisponível neste momento (" + (e as Error).message.slice(0, 140) + "). Estas sugestões vieram direto dos documentos do estudante; peça de novo mais tarde.";
    }
  }

  const saida = {
    resumo, aviso, campos, justificativas,
    aula: { componente, objetivo },
    base: { estudo: estudo?.id ?? null, unificado: unificado?.id ?? null, ficha: ficha?.id ?? null, entrevista: entrevista?.id ?? null },
    trechos: trechos.map((t) => ({ grupo: t.grupo, titulo: t.titulo, pagina: t.pagina, texto: t.texto })),
  };
  const { data: salvo, error: e2 } = await sb.from("sinteses_ia").insert({
    estudante_id, tipo: "plano-aula", respostas_ids: [estudo?.id, unificado?.id, ficha?.id, entrevista?.id].filter(Boolean),
    modelo: modelo ?? "regras-v1", prompt_versao: modo, saida, criado_por: quemId,
  }).select("id, criado_em").single();
  if (e2) return { erro: e2.message };
  await sb.from("auditoria").insert({ quem: quemId, acao: "plano.sugeriu", alvo: "estudantes:" + estudante_id, detalhe: { modo, modelo, campos: Object.keys(campos).length, tentativas } });
  return { id: salvo.id, criado_em: salvo.criado_em, modo, modelo, saida };
}

// O que o professor já escreveu nos campos do plano (a IA respeita e completa, não repete).
function jaEscrito(atual: Dados, perguntas: Pergunta[]): Dados {
  const out: Dados = {};
  for (const p of perguntas) {
    const v = atual[p.id];
    if (typeof v === "string" ? v.trim() : Array.isArray(v) && v.length) out[p.id] = v;
  }
  return out;
}

/* ---------------- regras: documentos do estudante → plano de aula ---------------- */

function regras(C: Dados, U: Dados, F: Dados, E: Dados, origem: string) {
  const campos: Dados = {};
  const J: Record<string, Just> = {};
  const fonte = (titulo: string): Fonte => ({ titulo, pagina: null });
  const j = (porque: string, titulo = origem): Just => ({ porque, fonte: fonte(titulo) });

  // potencialidades: interesses viram porta de entrada; habilidades viram um papel na aula
  const interesses = frases([txt(C.hiperfocos), txt(F.interesses), txt(E.interesses), ...semOutro(arr(U.interesses))].join("; "));
  const habilidades = frases([txt(C.habilidades), txt(F.pontos_fortes), txt(E.pontos_fortes), txt(F.ja_aprendeu), ...semOutro(arr(U.habilidades))].join("; "));
  const pot = [
    ...[...new Set(interesses)].slice(0, 2).map((x) => ({ potencialidade: "Interesse: " + x, uso: "Usar como tema ou porta de entrada da atividade" })),
    ...[...new Set(habilidades)].slice(0, 3).map((x) => ({ potencialidade: x, uso: "Dar ao estudante um papel na aula que use esta habilidade" })),
  ];
  if (pot.length) { campos.potencialidades = pot; J.potencialidades = j("Interesses e habilidades já registrados sobre o estudante. A coluna \"como usar\" é genérica: ajuste ao tema da aula."); }

  // barreiras: os tipos marcados, com a descrição de como aparecem no dia a dia
  const tipos: [RegExp, string, string][] = [
    [/Arquitet/i, "Arquitetônica", txt(C.b_arquitetonica)],
    [/Pedag|Metodol/i, "Metodológica", txt(C.b_pedagogica)],
    [/Tecnol/i, "Tecnológica", txt(C.b_tecnologica)],
    [/Atitud/i, "Atitudinal", txt(C.b_atitudinal)],
    [/Comunica/i, "Comunicacional", txt(C.b_comunicacao)],
  ];
  const marcadas = [...arr(C.barreiras), ...arr(F.barreiras)];
  const barr = tipos
    .filter(([re]) => marcadas.some((b) => re.test(b)))
    .map(([re, tipo, desc]) => ({ tipo, acontece: (desc || (marcadas.find((b) => re.test(b)) ?? "").replace(/^[^:]+:\s*/, "")).slice(0, 220) }))
    .filter((l) => l.acontece);
  if (barr.length) { campos.barreiras = barr; J.barreiras = j("Barreiras do contexto escolar já identificadas. Falta dizer, na última coluna, o que muda nesta aula."); }

  const eng = [...semOutro(arr(U.dua_engajar)), ...(interesses.length ? ["Trazer para a aula os interesses do estudante: " + interesses.slice(0, 2).join(", ")] : []), ...semOutro(arr(C.pedagogica)).filter((x) => /interesse|dupla|grupo/i.test(x))];
  if (eng.length) { campos.engajamento = lista(eng); J.engajamento = j("Formas de engajar já definidas para o estudante.", unificadoOu(U, origem)); }

  const rep = [...semOutro(arr(U.dua_apresentar)), ...semOutro(arr(C.pedagogica)).filter((x) => /imagen|texto|frase|concreto|material/i.test(x)), ...semOutro(arr(C.apoio_comunicacao))];
  if (rep.length) { campos.representacao = lista(rep); J.representacao = j("Formas de apresentar o conteúdo e apoios de comunicação já definidos para o estudante.", unificadoOu(U, origem)); }

  const exp = [...semOutro(arr(U.dua_demonstrar)), ...semOutro(arr(C.registro))];
  if (exp.length) { campos.acao_expressao = lista(exp); J.acao_expressao = j("Formas de registro e de demonstrar o aprendizado já definidas para o estudante.", unificadoOu(U, origem)); }

  const rec = [...semOutro(arr(C.apoio_material)), ...semOutro(arr(U.recursos_ta)), ...semOutro(arr(U.equipamentos))];
  if (rec.length) { campos.recursos = lista(rec); J.recursos = j("Materiais e recursos de acessibilidade já indicados para o estudante."); }

  const ava = [...semOutro(arr(U.formatos)), ...semOutro(arr(U.condicoes)), ...semOutro(arr(C.apoio_tempo)).filter((x) => /avalia|tempo/i.test(x))];
  if (ava.length) { campos.avaliacao = lista(ava); J.avaliacao = j("Formatos e condições de avaliação já definidos para o estudante.", unificadoOu(U, origem)); }

  const apo = [...semOutro(arr(C.apoio_humano)), ...(txt(U.colaborativo) ? [txt(U.colaborativo)] : [])];
  if (apo.length) { campos.apoio_individual = lista(apo); J.apoio_individual = j("Apoios humanos já previstos para o estudante. Combine com o AEE e o profissional de apoio o que cada um faz nesta aula."); }

  return { campos, justificativas: J };
}

const unificadoOu = (U: Dados, origem: string) => (Object.keys(U).length ? "Documento Unificado (PAEE e PEI)" : origem);

/* ---------------- modo IA ---------------- */

async function comGemini(chave: string, perguntas: Pergunta[], aula: Dados, caso: Dados, base: Dados, regrasTxt: string, trechos: Trecho[]) {
  const sistema = `Você apoia professores da rede pública brasileira a planejar UMA AULA para a turma toda usando o Desenho Universal para a Aprendizagem (DUA), dentro do Programa Decola AEE do Instituto Inclusão na Escola. Na turma há um estudante da educação especial; a equipe já registrou o que sabe sobre ele. O professor escreveu o componente, o tema e o objetivo da aula. Seu papel é o de um colega experiente: sugere como preencher cada campo do plano. O professor decide o que usar.
Você recebe a AULA, o CASO (C = Estudo de Caso, U = Documento Unificado PAEE e PEI, F = Ficha de Observação, E = Entrevista com a Família; sem nome do estudante) e uma PROPOSTA BASE feita por regras.
Devolva APENAS JSON: {"resumo": string, "campos": {<id>: valor}, "justificativas": {<id>: {"porque": string, "fonte": {"titulo": string, "pagina": number|null}}}}.
"resumo": 2 a 4 frases dizendo a ideia central da aula e como o estudante participa dela com os colegas.
CAMPOS: use os ids do ESQUEMA. Para texto_longo, tópicos curtos, um por linha, começando com "- ". Para o tipo tabela, um array de objetos com as colunas do esquema: em "potencialidades", 2 a 4 linhas com "potencialidade" e "uso" (como entra NESTA aula); em "barreiras", 2 a 4 linhas com "acontece" (o que ocorre na escola), "tipo" (texto EXATO de uma das opções) e "eliminar" (o que muda nesta aula).
REGRAS:
1) O objetivo é o MESMO para o estudante e para a turma. Não crie atividade à parte, tarefa mais fácil em separado nem conteúdo diferente para ele.
2) As estratégias são para a turma toda e precisam servir também a outros estudantes; o apoio só para ele fica no campo "apoio_individual".
3) Tudo concreto e ligado ao tema e ao objetivo desta aula: diga o que o professor faz, com que material, em que momento. Nada de frases genéricas como "aula lúdica" ou "material interativo".
4) Use pelo menos uma potencialidade ou interesse do estudante como porta de entrada. Baseie-se só no CASO, nas REGRAS DO INSTITUTO e nos TRECHOS; não invente fatos sobre o estudante.
5) Barreira é o que está na escola (espaço, método, recursos, atitudes, comunicação), nunca característica do estudante. Se o caso descrever a barreira como déficit do aluno, reescreva como barreira do contexto.
6) Nunca use linguagem clínica, diagnóstico ou rótulos, nem sugira medicação. Linguagem Simples, pt-BR, frases curtas. Nunca escreva nome de pessoa: diga "o estudante", "a turma", "o professor".
7) Recursos simples e de baixo custo, possíveis em escola pública. Avaliação pelas mesmas vias da ação e expressão.
8) Se o professor já escreveu algo em um campo (JA_ESCRITO), não repita: complete com o que falta ou deixe o campo de fora.
9) "justificativas" precisa ter uma entrada para CADA id de "campos": uma frase curta dizendo em que registro do caso a sugestão se apoia, e a fonte: o documento ("Estudo de Caso", "Documento Unificado (PAEE e PEI)", "Ficha de Observação" ou "Entrevista com a Família", pagina null) ou um TRECHO (titulo e pagina).
10) Melhore, corrija e complete a PROPOSTA BASE; ela é genérica e não conhece o tema da aula.`;
  const esq = perguntas.map((p) => ({ id: p.id, rotulo: p.rotulo, tipo: p.tipo, colunas: p.colunas, exemplo: p.ajuda }));
  const usuario = [
    "AULA:", JSON.stringify(aula), "",
    "ESQUEMA DO PLANO:", JSON.stringify(esq), "",
    "CASO:", JSON.stringify(caso), "",
    "PROPOSTA BASE POR REGRAS:", JSON.stringify(base), "",
    "REGRAS DO INSTITUTO:", regrasTxt.slice(0, 30000), "",
    "TRECHOS:", trechos.map((t, i) => `[${i + 1}] ${t.titulo}${t.pagina ? ", página " + t.pagina : ""}:` + "\n" + t.texto).join("\n\n"),
  ].join("\n");
  const { texto, modelo, tentativas } = await gerarTexto(chave, sistema, usuario, { maxOutputTokens: 6144, tempoMaximoMs: 60_000 });
  try {
    const r = JSON.parse(texto);
    const just: Record<string, Just> = {};
    for (const [k, x] of Object.entries((r.justificativas ?? {}) as Record<string, unknown>)) {
      if (typeof x === "string") just[k] = { porque: x };
      else if (x && typeof x === "object") {
        const f = (x as { fonte?: { titulo?: unknown; pagina?: unknown } }).fonte;
        just[k] = { porque: String((x as { porque?: unknown }).porque ?? "") };
        if (f && typeof f === "object" && f.titulo) just[k].fonte = { titulo: nomeFonte(String(f.titulo)), pagina: typeof f.pagina === "number" ? f.pagina : null };
      }
    }
    const resumo = String(r.resumo ?? "").trim();
    return { ok: !!resumo && !!r.campos, modelo, tentativas, resumo, campos: (r.campos ?? {}) as Dados, justificativas: just };
  } catch {
    return { ok: false, modelo, tentativas, resumo: "", campos: {} as Dados, justificativas: {} as Record<string, Just> };
  }
}
