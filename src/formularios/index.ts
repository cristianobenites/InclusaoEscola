import type { Formulario } from "./tipos";
import fichaV1 from "./ficha-observacao.v1.json";
import fichaV2 from "./ficha-observacao.v2.json";
import fichaV3 from "./ficha-observacao.v3.json";
import fichaInfantilV1 from "./ficha-observacao-infantil.v1.json";
import entrevistaV1 from "./entrevista-familia.v1.json";
import entrevistaV2 from "./entrevista-familia.v2.json";
import entrevistaV3 from "./entrevista-familia.v3.json";
import estudoV1 from "./estudo-de-caso.v1.json";
import estudoV2 from "./estudo-de-caso.v2.json";
import estudoV3 from "./estudo-de-caso.v3.json";
import unificadoV1 from "./documento-unificado.v1.json";
import planoAulaV1 from "./plano-aula-dua.v1.json";

// Todas as versões ficam disponíveis (respostas antigas abrem na versão em que foram feitas);
// a lista de preenchimento usa sempre a versão mais nova de cada formulário.
export const TODAS_VERSOES: Formulario[] = [
  fichaV1, fichaV2, fichaV3, fichaInfantilV1, entrevistaV1, entrevistaV2, entrevistaV3, estudoV1, estudoV2, estudoV3, unificadoV1, planoAulaV1,
] as Formulario[];

// Ordem em que aparecem na página "Modelos"
const ORDEM = ["ficha-observacao", "ficha-observacao-infantil", "entrevista-familia", "estudo-de-caso", "documento-unificado", "plano-aula-dua"];

export const FORMULARIOS: Formulario[] = ORDEM.map((id) => acharFormulario(id)!).filter(Boolean);

export function acharFormulario(id: string, versao?: number): Formulario | undefined {
  const doId = TODAS_VERSOES.filter((f) => f.id === id);
  if (versao != null) return doId.find((f) => f.versao === versao);
  return [...doId].sort((a, b) => b.versao - a.versao)[0];
}

/* ---------- Ficha de Observação: duas variantes, um só lugar no fluxo ----------
   A ficha da Educação Infantil e creche (pedido de 30/11, a partir da folha de formação da Silvia)
   ocupa o mesmo passo da Ficha de Observação: uma ou outra alimenta o Estudo de Caso e a síntese.
   Os campos em comum usam os mesmos ids (barreiras, interesses, síntese…), por isso o resto do
   fluxo não precisa saber qual das duas foi preenchida. */
export const FICHA = "ficha-observacao";
export const FICHA_INFANTIL = "ficha-observacao-infantil";
export const ehFicha = (id: string | null | undefined) => id === FICHA || id === FICHA_INFANTIL;

/** Documentos que aparecem na página de cada estudante, na ordem do fluxo. */
export const DOCUMENTOS_DO_ESTUDANTE = ["ficha-observacao", "entrevista-familia", "estudo-de-caso", "documento-unificado"];

/** Plano de aula com DUA (pedido de 30/11, a partir da folha "Planejando com o DUA" da formação):
 *  vem depois do PAEE e PEI e pode ser feito várias vezes, um por aula. */
export const PLANO_AULA = "plano-aula-dua";
