import { supabase } from "./supabase";

// Registro de ações do lado do app (o banco já registra sozinho inserts/updates/deletes).
// Use para "abriu", "imprimiu", "exportou" e afins. Nunca bloqueia a interface.
export async function registrar(acao: string, alvo?: string, detalhe?: Record<string, unknown>) {
  try {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.from("auditoria").insert({ quem: data.user.id, acao, alvo: alvo ?? null, detalhe: detalhe ?? null });
  } catch {
    /* auditoria nunca derruba a tela */
  }
}

// Rótulos em pt-BR para as ações (banco e app)
export function rotuloAcao(acao: string): string {
  const fixos: Record<string, string> = {
    "acesso.login": "Entrou no sistema",
    "acesso.sessao": "Entrou no sistema",
    "acesso.logout": "Saiu do sistema",
    "acesso.user_signedup": "Criou a própria conta",
    "acesso.user_recovery_requested": "Pediu recuperação de senha",
    "acesso.user_updated_password": "Trocou a própria senha",
    "acesso.token_revoked": "Sessão encerrada",
    "usuario.criou": "Criou usuário",
    "usuario.redefiniu_senha": "Redefiniu senha de usuário",
    "usuario.bloqueou": "Bloqueou usuário",
    "usuario.desbloqueou": "Desbloqueou usuário",
    "tela.abriu_estudante": "Abriu a página do estudante",
    "tela.imprimiu": "Imprimiu ou salvou em PDF",
    "tela.abriu_formulario": "Abriu um formulário",
    "feedback.gerou": "Pediu feedback dos materiais",
    "sintese.gerou": "Gerou a síntese (proposta de PAEE e PEI)",
    "estudo.sugeriu": "Gerou insights e sugestões para o Estudo de Caso",
    "estudo.usou_sugestao": "Usou sugestão do sistema no Estudo de Caso",
    "estudo.outra_sugestao": "Pediu outra sugestão para um campo do Estudo de Caso",
    "tela.abriu_comparacao": "Abriu a comparação equipe x sistema",
    "plano.sugeriu": "Pediu sugestões para o plano de aula",
    "plano.usou_sugestao": "Usou sugestão do sistema no plano de aula",
    "documento.reabriu": "Reabriu um documento concluído para edição",
  };
  if (fixos[acao]) return fixos[acao];
  const [tabela, op] = acao.split(".");
  const nomes: Record<string, string> = {
    estudantes: "estudante",
    estudantes_identidade: "identificação do estudante",
    respostas: "resposta de formulário",
    sinteses_ia: "síntese da IA",
    decisoes_comparacao: "decisão da comparação equipe x sistema",
    feedbacks: "feedback dos materiais",
    estudos_caso: "Estudo de Caso",
    perfis: "perfil de usuário",
    perfis_escolas: "vínculo de usuário com escola",
    estudantes_equipe: "pessoa na equipe do estudante",
    escolas: "escola",
    turmas: "turma",
    municipios: "município",
  };
  const verbo: Record<string, string> = { insert: "Cadastrou", update: "Alterou", delete: "Excluiu" };
  if (nomes[tabela] && verbo[op]) return `${verbo[op]} ${nomes[tabela]}`;
  return acao;
}
