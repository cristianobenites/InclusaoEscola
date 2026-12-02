# InclusaoEscola

> Responda sempre em português brasileiro (pt-BR).
> O usuário é diretor de arte / pesquisador, não técnico: todo trabalho técnico é feito pelo Claude via scripts, com evidência visual (prints 1440 e 375) para aprovação.

## Estado

- Projeto criado em 2026-09-14. Escopo e stack ainda a definir com o usuário.
- Pasta: `C:\Users\Benites\Desktop\Projetos em Andamento\InclusaoEscola` (1 pasta = 1 repositório GitHub = 1 projeto Vercel, na conta Vercel DO usuário).
- Repositório GitHub: ainda não criado.

## Banco de dados (decisão 2026-09-14)

- Supabase CRIADO em 2026-09-14: projeto **inclusao-escola**, ref `cmuynbifmywajjtbktpw`, URL `https://cmuynbifmywajjtbktpw.supabase.co`, região `sa-east-1` (São Paulo), plano gratuito, RLS automático ligado em tabelas novas.
- Fica na organização **cristiano.terrazul@gmail.com** (slug `zumkdorzldecnzisddtw`), cuja dona é a conta cristiano.terrazul@gmail.com. A conta benites_silva@hotmail.com (a do CLI `npx supabase`) é só Developer nessa org: consegue migrar e publicar funções, mas não cria nem apaga projetos.
- A senha do banco foi gerada pelo painel e NÃO está guardada; se precisar, redefinir em Project Settings → Database. Chaves anon/service ficam no painel (API Keys).
- Migrações: pela Management API / CLI (`supabase link --project-ref cmuynbifmywajjtbktpw`), nunca editar o banco na mão.

## Regras

- Conventional Commits em pt-BR; toda mudança nasce em branch, `main` = produção (push = deploy na Vercel).
- Nunca usar travessão (—) em texto voltado ao público.
- Nenhuma mudança visual sem print.

## Contexto do produto

Ler `docs/visao-do-sistema.md` antes de qualquer trabalho. Resumo: app para o Programa Decola AEE (Instituto Inclusão na Escola / Vinicius Costa) que digitaliza a Ficha de Observação e a Conversa com a Família, usa IA em modo rascunho para sintetizar e sugerir ações, e gera o Estudo de Caso (depois PAEE e PEI). Formulários são JSON versionado, nunca código. Dados de crianças: pseudonimizar antes de chamar IA.

## Como rodar e testar (estado em 2026-09-14)

- `npm run dev` sobe em http://localhost:8090 (no painel de preview do Claude, o servidor `inclusao-dev` usa a porta 8140).
- `.env` local tem VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (chave anon é pública; nunca colocar service_role no front).
- Migrações: `python scripts/migra.py` aplica `supabase/migrations/*.sql` pela Management API com o token do CLI; `--sql "select ..."` faz consulta avulsa. Formulários novos ou versões novas: rodar `python scripts/cadastra-formularios.py` (a tabela `respostas` tem FK para formularios(id, versao)).
- Conta de teste (fictícia, só no protótipo): coordenacao@teste.inclusao.local / Piloto-2026-teste (papel coordenação). Estudante de exemplo EST-393FC7. Apagar antes de qualquer piloto real.
- Confirmação de e-mail do Auth está DESLIGADA (protótipo sem SMTP). Sem SMTP não existe "esqueci minha senha": quem redefine é a Secretaria ou o superadmin no /admin.
- Prints de aprovação em `reports/prints/`.

## Identidade visual (REGRA, pedido de 2026-09-14)

O app segue o site do cliente, https://www.inclusaonaescola.com.br/ (Wix). Extraído do site em 14/09:
- **Fonte**: Ubuntu (Medium 500 nos títulos, Regular no corpo). Google Fonts no index.html. Poppins aparece pouco no site; não usar.
- **Cores**: texto e títulos azul-marinho `#233a55`; ação azul `#125dda` (botões em pílula, raio total); logo em azul `#2b5cd2`, verde `#47c249`, amarelo `#ffc803`; pastéis de bloco rosa `#ffd8d9`, amarelo `#ffe26c`, verde `#d0f7d9`, azul-claro `#d5e5ff`; fundo `#f6f8fc`; cinza de apoio `#5a6b80`. Tokens em `tailwind.config.js` (tinta, marca, verde, sol, rosa, papel).
- **Logo**: `public/logo-instituto.svg` (completo, extraído do SVG do site) e `public/marca-instituto.svg` (só o símbolo, usado como favicon e no celular).
- **Formas**: cantos bem arredondados (cards `rounded-3xl`, campos `rounded-2xl`), bolinhas coloridas como decoração de fundo (classe `.bolha`), cabeçalho branco com o logo à esquerda.
- Pesos: usar `font-medium`, nunca `font-bold`/`font-extrabold` (o site é leve).

## Administração e auditoria (2026-09-14)

- Rota `/admin` (só superadmin e gestão). Abas: Usuários (criar, editar, redefinir senha, bloquear), Atividade (tudo que cada pessoa fez, com filtro por período e pessoa, detalhe abre em sanfona na própria linha), Municípios e escolas (estrutura).
- REGRA (pedidos de 24/11): nunca mostrar JSON, UUID nem nome de coluna na tela. O detalhe da atividade (`DetalheAmigavel` em `Admin.tsx`) vira linhas em português: o alvo (`estudantes:<id>`, `respostas:<id>`, `sinteses_ia:<id>`, `perfis:<id>`) é resolvido para estudante, escola, turma, documento e situação; ids de pergunta viram o rótulo do formulário (`ROTULO_PERGUNTA`). Ação nova na auditoria: conferir se aparece legível ali (campos técnicos vão em `CAMPOS_OCULTOS`).
- Print do /admin sem login: `python scripts/simula-painel-atividade.py` gera `.playwright-mcp/simulacao-painel.js`; rodando esse arquivo no Playwright, o painel local abre com os registros dos casos fictícios (Antônio e Sofia), sem senha e sem gravar nada.
- Criação de usuário é por RPC `admin_cria_usuario` (SECURITY DEFINER, grava direto em auth.users + auth.identities com bcrypt, igual ao GoTrue). Não usa service_role nem edge function. Gestão só cria no próprio município; superadmin em qualquer um.
- Auditoria: gatilhos em todas as tabelas de dados gravam em `auditoria` (quem, ação `tabela.insert|update|delete`, antes/depois). Ações de tela (abriu estudante, abriu formulário, imprimiu, login, logout) são gravadas pelo app via `registrar()` em `src/lib/auditoria.ts`. O log do Auth (`auth.audit_log_entries`) está VAZIO neste projeto, por isso login/logout são registrados pelo app.
- Rótulos em pt-BR das ações em `rotuloAcao()`.
- Usuário de teste criado pelo painel: professora.teste@teste.inclusao.local / Teste-2026-aee (apagar antes do piloto).
- Página `/perfil` (botão com o nome da pessoa no cabeçalho, ao lado do Sair): edita o próprio nome, mostra e-mail/papel/município/escola e troca a senha conferindo a senha atual (re-login) antes de `auth.updateUser`. Registra `acesso.user_updated_password` na auditoria.
- Usuário do parceiro: vinicius@inclusaoescola.com.br (coordenação, Município Piloto), senha fraca escolhida por ele; criado direto no banco em 14/09.
- Ao abrir um usuário na aba Usuários, aparece "Histórico desta pessoa": entradas/saídas e ações com horário (RPC `admin_atividade` com `p_quem`). As entradas vêm do `acesso.login` do app e também de `auth.sessions` (migração 0005), sem duplicar.

## Base de conhecimento da IA (2026-10-30)

- Acervo recebido do Vinicius (14 Cadernos MEC, 14 artigos, 4 guias passo a passo, 25 fotos de respostas de professores). Original fica FORA do git em `C:\Users\Benites\Desktop\Vinicius\base-conhecimento`; texto extraído em `texto-extraido/` ali.
- Local (ignorado pelo git, porque o repositório é PÚBLICO e o material é do Instituto): `conhecimento/regras/*.md` (os 4 guias = REGRAS DE NEGÓCIO, prioridade máxima) e `conhecimento/exemplos-professores/*.md` (transcrições das fotos). No git só `conhecimento/README.md`, scripts e migração.
- Banco: migração 0006 (`conhecimento_fontes`, `conhecimento_trechos` com tsvector pt-BR + coluna `embedding vector(768)`), RPCs `busca_conhecimento` (texto) e `busca_conhecimento_vetor` (semântica). Carga: `python scripts/ingere-conhecimento.py` (com `GEMINI_API_KEY` no ambiente gera embeddings via gemini-embedding-001).
- REGRA: toda resposta da IA cita fonte e página; regras do Instituto > Cadernos MEC > exemplos > artigos. Nunca linguagem clínica.
- ARMADILHA: o plano gratuito PAUSA o projeto após 7 dias sem uso (aconteceu entre 14/09 e 30/10; religar exige login como terrazul no painel, o token do CLI é Developer e não pode). Falta um ping periódico para evitar; decidir com o usuário.
- Formulários v2 (30/10): Ficha de Observação v2 e Entrevista com a Família v2 reescritos a partir dos guias passo a passo do Instituto (checklists, exemplos em cada campo, "apoio permanente", 5 barreiras); NOVOS: `estudo-de-caso.v1.json` (4 etapas + validação) e `documento-unificado.v1.json` (PAEE + PEI, 6 seções). Versões antigas continuam no `TODAS_VERSOES` para abrir respostas já feitas.

## Feedback ao professor (2026-10-30)

- Edge function `supabase/functions/feedback` (deploy: `npx supabase functions deploy feedback --project-ref cmuynbifmywajjtbktpw`). Recebe `resposta_id`, roda com o JWT de quem pediu (RLS vale), pseudonimiza (troca o nome do estudante por "o estudante"), resume as respostas por seção, chama `busca_conhecimento` por seção (cadernos, exemplos, artigos) e lê `regras_do_instituto()`.
- Sem chave do Gemini: modo **busca** (trechos relevantes por seção, com fonte e página). Com a chave: modo **ia** (JSON com resumo, pontos fortes, alertas, sugestões e perguntas, cada item com fonte/página; regras: barreira é do contexto, nunca linguagem clínica, indicadores observáveis, nunca nome de pessoa). Ver seção "Gemini" abaixo.
- Resultado gravado em `feedbacks` (migração 0007) e mostrado pelo `PainelFeedback` na tela de preenchimento (aparece depois de salvar o rascunho). Ação auditada como `feedback.gerou`.
- Guia Prático "Estudo de Caso na Prática" (artefato claude.ai CH7YGDzsHa9UY2Uap8y4cS, feito pela filha do Vinicius): página interativa com as mesmas 4 etapas do guia passo a passo, que gera um texto para colar no relatório. O `estudo-de-caso.v2.json` tem EXATAMENTE as opções desse guia, e `src/lib/importaGuiaPratico.ts` + `ImportarGuia.tsx` ("Colar do Guia Prático", só no Estudo de Caso v2) convertem o texto copiado em respostas do formulário. Exemplo de texto no formato em `reports/exemplo-guia-pratico-sofia.txt`.

## Síntese: proposta de PAEE e PEI (2026-11-03)

- Pedido do Vinicius (02/11): a equipe preencheu os 4 documentos e quer comparar o PAEE/PEI gerado pela ferramenta com o preenchido à mão. Edge function `supabase/functions/sintese` (deploy com `--yes`): lê a última Ficha, Entrevista e Estudo de Caso concluídos, pseudonimiza, monta a proposta do Documento Unificado v1 campo a campo por REGRAS (mapeamento dos guias; função `regras()`), busca trechos dos Cadernos para as fontes e, se houver `GEMINI_API_KEY`, pede ao modelo para melhorar/completar no mesmo formato. Grava em `sinteses_ia` (prompt_versao = 'regras' | 'ia'), auditoria `sintese.gerou`.
- UI: `SinteseIA.tsx` na página do estudante (botão ativo com Ficha + Entrevista concluídas): resumo, proposta por seção com porquê e fonte, botão "Criar rascunho do Documento Unificado com esta proposta" (insere respostas com `_origem: sintese:<id>`) e "Comparar com o preenchido pela equipe" → `/estudantes/:id/comparar/:sinteseId/:respostaId` (`Comparar.tsx`: tabela por campo Equipe x Sistema com situação Coincide / em parte / Difere / Só equipe / Só sistema).
- Limite do modo regras: casa por palavras-chave (ex.: "prancha" aciona "não possui prancha"); a redação por IA corrige isso. Objeto de conhecimento e habilidade BNCC nunca são inferidos.

## Gemini: chave, modelos e segredos (2026-11-03)

- Chave recebida do usuário em 03/11 (projeto Google AI dele). Ela SÓ acessa modelos gemini-3.x: `gemini-2.5-flash` e `gemini-2.5-pro` devolvem 404 "no longer available to new users". O plano gratuito devolve 503 "high demand" com frequência nos 3.8/3.7/3.5 e 429 nos pro.
- Módulo `supabase/functions/_shared/gemini.ts` (usado por `feedback` e `sintese`): `gerarTexto()` tenta `GEMINI_MODELO` (padrão gemini-3.8-flash) e depois a reserva 3.7 → 3.6 → 3.5 → 3-flash-preview → 3.1-flash-lite, 75 s no máximo por tentativa, duas rodadas; só 404/429/5xx passam ao próximo. As tentativas (modelo, tempo) ficam em `auditoria.detalhe.tentativas`. `anonimizador(nome)` troca nome completo e cada parte com maiúscula (3+ letras), inclusive "o Nome", em objetos aninhados.
- Onde a chave fica: `chaveGemini()` lê o Secret `GEMINI_API_KEY` da função; se não houver, lê o Vault do banco pela RPC `public.segredo('GEMINI_API_KEY')` (migração 0008, só service_role). A conta do CLI (hotmail, Developer) NÃO consegue `supabase secrets set` ("necessary privileges") e o classificador do modo auto barra gravar a chave no Vault. Quem grava é o usuário, no painel logado como terrazul: Edge Functions → Secrets → `GEMINI_API_KEY` (e opcional `GEMINI_MODELO`). Enquanto não gravar, produção fica em modo busca/regras.
- Teste local das funções (sem Docker): `npx -y deno@2 run --allow-net --allow-env --allow-read supabase/functions/sintese/index.ts` com `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `GEMINI_API_KEY` no ambiente; sobe em http://localhost:8000 e grava no banco de produção (usei para gerar a síntese e o feedback do caso EST-C206EC em modo ia). `npx -y deno@2 check <arquivo>` confere tipos.
- Embeddings: `GEMINI_API_KEY=... python scripts/gera-embeddings.py` preenche `conhecimento_trechos.embedding` lendo os textos do banco (não precisa dos arquivos originais; a pasta `Desktop\Vinicius` sumiu em 03/11). `busca_conhecimento_vetor` ainda NÃO é usada pelas funções (só a textual).

## Decisões da comparação, versões e exemplos (2026-11-03)

- Página Comparar: em cada campo com diferença a equipe marca "Fica o da equipe", "Fica o do sistema" ou "Combinar os dois" e escreve o porquê (grava ao sair do campo). Tabela `decisoes_comparacao` (migração 0009; única por síntese + resposta + campo; auditada), barra "Decisões da equipe: X de Y campos com diferença". Na impressão, botões somem e decisão + comentário aparecem em texto (`.print-only`).
- `SinteseIA.tsx` lista TODAS as sínteses do estudante (botão "N versões"): data, quem gerou, modo (IA + modelo ou regras) e quantidade de campos; dá para abrir uma versão antiga e comparar a partir dela. Novo campo `saida.aviso` (síntese e feedback): quando o Google está indisponível em todos os modelos, a função NÃO falha: entrega o modo regras/busca e explica no aviso.
- Casos de exemplo: `python scripts/carrega-exemplos.py` (idempotente, apaga e recria pelo nome) cria em EMEF Piloto "Antônio (exemplo do Caderno 2 do MEC)" (Ficha, Entrevista, Estudo de Caso e Documento Unificado = Plano de AEE do Caderno 2, p. 44-45) e "Sofia (exemplo da formação de 13/10)" (enunciado + folhas dos professores). Os quatro documentos nascem concluídos; a síntese é gerada pelo botão. Validar opções contra os JSONs antes de mudar o script (os valores precisam ser EXATAMENTE os das opções).

## Apontamentos da Silvia (cliente), atendidos em 2026-11-05

Documento "Considerações plataforma.docx" (Desktop). O que mudou:
- **Turma**: no cadastro do estudante a turma virou campo de texto com lista (datalist); nome novo cria a turma (gestão/coordenação/superadmin) ou, se a RLS não deixar, vai para `ano_turma`. Antes só o /admin criava turmas.
- **Formulários v3** (`ficha-observacao.v3`, `entrevista-familia.v3`, `estudo-de-caso.v3`; v2 continua para respostas antigas): barreiras com explicação e exemplo por opção (`descricoes`, citando Caderno 2 p. 38 e guia do Estudo de Caso); `encaminhamentos` como múltipla escolha (Estudo de Caso, PEI/PAEE, saúde, serviço social, família, profissional de apoio, TA) + "Detalhes dos encaminhamentos"; Etapa 3 e Etapa 4 do Estudo de Caso com mais opções (tablet, intervalo ampliado, material concreto, mediação entre pares…) e "Outro"; `responsaveis_prazos` virou tipo **tabela** (ação, responsável, prazo, situação). Documento Unificado v1 ganhou `acoes_prazos` (tabela, opcional).
- **Novo tipo de pergunta `tabela`** (`colunas` em tipos.ts; valor = array de objetos; texto antigo vira a primeira linha). `valorEmTexto`, `preenchida`, feedback e síntese já tratam.
- **"Entender a pergunta"** em toda pergunta (botão ao lado do rótulo, `AjudaPergunta` em FormularioGuiado): mostra a orientação do guia e, se pedir, a IA explica com exemplos (`feedback` com `acao: "explica_pergunta"`; sem chave devolve `modo: "guia"`).
- **"Sugerir síntese a partir das respostas"** nas seções de síntese da Ficha e da Entrevista (`feedback` com `acao: "sintese_secao"`): IA escreve os campos; sem IA, `sinteseSimples()` junta os campos correspondentes. Nunca sobrescreve o que a equipe já escreveu.
- **Pré-preenchimento** (`src/lib/preenche.ts`): no Estudo de Caso, banner "Trazer respostas da Ficha e da Entrevista" (mapeia Ficha v2+/Entrevista v2+ → Estudo v3; só campos vazios); no Documento Unificado, "Começar pela proposta da síntese" (última síntese → campos vazios, `_origem: sintese:<id>`).
- Resposta às dúvidas dela: a síntese das seções NÃO é automática ao abrir; é por botão, e a equipe confere. O "2. Síntese do Estudo de Caso" do Documento Unificado é preenchido pela proposta do sistema (botão) ou à mão.
- Scripts que geraram as v3: `scratchpad/gera-v3.py` da sessão (não está no repo; os JSONs são a fonte).

## Segundo acervo (2026-11-07): curso e modelos

- 6 zips do Drive extraídos em `C:/Users/Benites/Desktop/Vinicius/base-conhecimento-2` (fora do git). Grupos novos `curso` (prioridade 15) e `modelo` (25), migração 0010; `scripts/extrai-texto-2.py` (MAPA de arquivo → grupo/título; PULAR para o que não entra) e `ingere-conhecimento.py --so-texto` com `CONHECIMENTO_TEXTO` apontando para a pasta. Carga: 9 fontes de curso (1.664 trechos) + 15 modelos (176). Total na base: 4.352 trechos.
- O curso dos roteiros se chama "Profissional de Apoio na Prática" (Instituto Autismo do Bem, 8 módulos, 180 h); há também a trilha "Decola AEE - Professor de AEE" (4 h) e o "Domine o PEI" (módulo 1). Os 3 roteiros por instrutora duplicam os cadernos de teleprompter e foram pulados.
- NÃO carregados: vídeos .mp4 (5 GB, sem transcrição), protocolo de conduta PREENCHIDO (dados de saúde de criança real), PDFs só imagem (precisam de OCR). Ver `conhecimento/README.md`.
- `feedback` e `sintese` buscam agora em regra, curso, caderno, modelo (+ exemplo e artigo no feedback).

## Anti-pausa do banco (2026-11-13)

- O projeto pausou de novo em 13/11 (6 dias sem requisições). Sintoma: DNS do `*.supabase.co` falha (getaddrinfo) e a Management API devolve status `INACTIVE`. Religar só no painel, logado como cristiano.terrazul@gmail.com ("Restore project"); API e MCP dão 403 para a conta do CLI.
- Proteção PREPARADA, AINDA NÃO COMMITADA (o modo automático barrou o commit e a tarefa agendada; falta o usuário autorizar): `api/ping.js` (consulta leve com a chave anon) + `crons` em `vercel.json` (todo dia às 09:00 UTC), arquivos alterados só na pasta local. Depois de commitado, só roda em deploy de produção (merge na main). O `rewrites` exclui `api/`.
- `python scripts/mantem-banco-acordado.py` faz o mesmo ping manualmente e registra em `logs/ping-banco.log` (ignorado pelo git). Tarefa agendada no Windows não foi criada (o modo automático barra).
- Definitivo: plano Pro do Supabase (não pausa).

## Insights para a reunião do Estudo de Caso e ditado por voz (2026-11-18)

Pedidos do Vinicius por áudio (transcritos com faster-whisper local, modelo small em cache).
- **Fluxo confirmado**: Ficha + Entrevista → Estudo de Caso (feito pela equipe em reunião) → síntese gera a proposta de PAEE/PEI no Documento Unificado.
- **Preparar a reunião do Estudo de Caso**: `supabase/functions/sintese/estudo.ts` (ação `acao: "estudo_de_caso"` da função `sintese`). Lê a última Ficha e/ou Entrevista concluídas, pseudonimiza, busca trechos (regra, curso, caderno, modelo) e devolve `insights` (resumo, potencialidades, barreiras do contexto, divergências escola x família, perguntas para a equipe, cuidados) + `campos` sugeridos para o Estudo de Caso v3 + `justificativas`. Valida a saída da IA contra o esquema (opções exatas, "Outro: ", linhas de tabela). Sem IA ou com o Google fora: usa a `base` por regras que o app envia (`preencherEstudoDeCaso` de `src/lib/preenche.ts`) e insights montados dos campos. Grava em `sinteses_ia` com `tipo = 'estudo-de-caso'` (migração 0011; `'documento'` é a proposta de PAEE/PEI, e as listas de síntese filtram por tipo). Auditoria `estudo.sugeriu` e `estudo.usou_sugestao`.
- **Tela** (`PreparaEstudo.tsx`, usado em `Preencher.tsx` só no Estudo de Caso): cartão "Preparar a reunião do Estudo de Caso" com os insights, e em cada campo uma caixa "Sugestão para a equipe avaliar" com Usar / Dispensar (prop `rodapeCampo` do `FormularioGuiado`), mais "Usar todas". NADA entra no formulário sem a equipe clicar. "Usar" soma à resposta existente (união nas múltiplas escolhas, nova linha nos textos). Dispensas ficam em `dados._dispensadas`; `dados._sugestao` guarda o id usado. Substituiu o banner antigo "Trazer respostas da Ficha e da Entrevista".
- **Ditado por voz** (`Ditado.tsx`, em todo campo `texto_longo`): botão "Ditar resposta" com a Web Speech API do navegador (pt-BR). Usa `continuous = false` e reinicia a cada pausa (o modo contínuo duplica frases no Chrome do Android); para sozinho após 3 pausas sem fala. Onde o navegador não tem o recurso (ex.: Firefox), aparece a dica do microfone do teclado. A conversão é feita pelo serviço do navegador (Google/Apple), não pelo nosso servidor. Testado com fala simulada; falta teste com voz real em celular.

## "Outra sugestão" por campo e ordem dos modelos (2026-11-18)

- No Estudo de Caso, cada caixa de sugestão tem "Outra sugestão": abre o campo opcional "O que você quer diferente?" e gera uma nova sugestão SÓ para aquele campo (`sintese` com `acao: "estudo_campo"`, função `regerarCampo` em `estudo.ts`). Limite de 3 por campo (`LIMITE_POR_CAMPO` no servidor, `LIMITE_OUTRA_SUGESTAO` na tela); a anterior fica em `saida.historico[campo]` e volta com "Voltar à anterior" (`voltar: true`); contagem em `saida.regeracoes`. Só aparece quando a geração foi por IA. Auditoria `estudo.outra_sugestao`. Erros de negócio voltam como `{ erro }` com status 200 para a tela mostrar a mensagem.
- Justificativas: campo reescrito pela IA sem porquê recebe "Redigido pela IA a partir do que foi registrado..." (antes mostrava, errado, "Trazido das respostas..."). O prompt agora exige justificativa para CADA campo. `nomeFonte()` troca o nome de arquivo dos guias ("03 estudo de caso") pelo nome de verdade.
- **Ordem dos modelos mudou** (`_shared/gemini.ts`): `gemini-3-flash-preview` vai primeiro, porque com a chave gratuita 3.8/3.7/3.5 quase sempre dão 503 ou travam 60 s. O módulo lembra o último modelo que respondeu enquanto a função está quente, e `gerarTexto` aceita `tempoMaximoMs` (25 a 30 s nos pedidos curtos). Medido: insights de 42 s para ~26 a 33 s; outra sugestão de 85 s para ~10 s.

## Governança: acesso por escola (2026-11-20)

Pedido do usuário ao cadastrar o primeiro município real (Santa Maria do Salto/MG): "cada usuário só vê o que cadastrou e não acessa outras escolas". Migrações 0012 (papel `direcao`) e 0013.
- **Quem enxerga o quê** (regra no banco, funções `vejo_estudante` / `posso_ver_estudante` / `atuo_na_escola`): superadmin = tudo; `gestao` (Secretaria) = todas as escolas do próprio município e administra os usuários dele; `direcao`, `coordenacao`, `professor_aee` = todos os estudantes das escolas em que atuam; `professor_regente` = só os estudantes que cadastrou ou em cuja equipe foi incluído, e só enquanto atuar na escola. Respostas, sínteses, feedbacks e decisões seguem o estudante (as políticas antigas chamam `estudante_do_meu_municipio`, que agora delega para `posso_ver_estudante`).
- **Tabelas novas**: `perfis_escolas` (pessoa x escola, várias por pessoa; `perfis.escola_id` ficou só como "primeira escola") e `estudantes_equipe` (colegas incluídos no caso). Escrita só por função: `admin_cria_usuario` / `admin_atualiza_usuario` (parâmetro `p_escolas uuid[]`), `equipe_adiciona`, `equipe_remove`. Leitura da equipe: `equipe_do_estudante`, `colegas_para_equipe`.
- **Telas**: cartão "Quem acompanha este estudante" na página do estudante (`EquipeEstudante.tsx`); /admin com várias escolas por pessoa (caixas de marcar), coluna "Onde atua", busca e filtros por município e escola, selos "senha inicial" e "sem escola"; lista de estudantes mostra a escola quando a pessoa tem mais de uma.
- **Brechas fechadas na 0013**: (1) qualquer pessoa alterava o próprio papel/município por UPDATE em `perfis` (agora só a coluna `nome`); (2) o cadastro aberto aceitava o papel escolhido e caía no primeiro município (agora nasce regente, sem município e sem escola, ou seja, sem enxergar nada; e o "Criar conta" saiu da tela de entrada); (3) coordenação lia a auditoria de todos os municípios; (4) `regras_do_instituto()` e `busca_conhecimento()` respondiam com a chave pública, sem login. REGRA: toda função nova termina com `revoke execute on function ... from public, anon`.
- **Senha inicial = o próprio e-mail** (decisão do usuário em 20/11, contra a minha recomendação de senha individual). `perfis.trocar_senha = true` mostra um lembrete não bloqueante ("Você ainda usa a senha inicial") até a pessoa trocar em Meu perfil (`senha_trocada()`); o /admin mostra o selo "senha inicial" em quem ainda não trocou.
- **Redefinir senha no /admin** (pedido de 24/11): abre uma janela (`RedefinirSenha` em `Admin.tsx`) em que quem administra digita a nova senha. Já vem preenchida com o e-mail da pessoa em minúsculas (o padrão combinado), com os atalhos "Usar o e-mail da pessoa" e "Gerar uma aleatória"; mínimo de 8 caracteres. Antes a senha saía sempre aleatória. A RPC `admin_redefine_senha` não mudou.
- **Carga por planilha**: `python scripts/cadastra-usuarios.py "<planilha.xlsx>" --municipio "Nome" --uf UF` simula; com `--aplicar` grava (idempotente) e salva "<planilha> - conferência.xlsx" ao lado dela. Blocos da planilha definem o papel (AEE, Regente, Secretaria, Diretor, Coordenador). A planilha tem dados pessoais: NUNCA no repositório. Usa `_cria_usuario` (função interna, não chamável pelo app).
- **Teste das regras**: `python scripts/testa-governanca.py` cria municípios e pessoas fictícias ("ZZ ..."), consulta o banco como cada papel (41 conferências) e apaga tudo. Rodar depois de qualquer mudança em política ou função de acesso.
- **Santa Maria do Salto (MG)**, cadastrado em 20/11: 5 escolas (EM Juscelino Kubitschek, EM Pindorama, EMM Castelo Branco, Creche Municipal Francisco de Assis, EE José Joaquim Cabral) e 66 usuários (4 Secretaria, 4 direção, 2 AEE, 56 regentes). Pendências com a Silvia: e-mail inválido de uma professora (com "ç", não cadastrada), um e-mail repetido com dois nomes (virou uma conta) e a escola ESTADUAL dentro do município (a Secretaria municipal enxerga).
- Prints com nomes reais ficam em `reports/privado/` (ignorado localmente em `.git/info/exclude`), nunca em `reports/prints/`.

## Página "Modelos" e menu do celular (2026-11-24)

- Na formação de 24/11 em Santa Maria do Salto, professoras abriram o menu "Formulários" (vitrine só de leitura, `/formularios`) e acharam que o celular "não deixava digitar" (dois vídeos da Silvia). Não era o aparelho: a vitrine usa `somenteLeitura`.
- Correção: o menu passou a se chamar **Modelos**, a página tem aviso no topo ("só para conhecer, aqui não dá para responder"), barra fixa embaixo com botão para Estudantes, e a barra pisca quando alguém toca num campo travado. No celular o menu mostra o nome embaixo de cada ícone (Estudantes, Modelos, Admin).
- REGRA: tela só de leitura precisa dizer que é só de leitura e apontar onde se preenche. Preenchimento é sempre Estudantes → estudante → documento.
- Travas que continuam de propósito: documento **concluído** fica fechado; professor regente não preenche as seções da equipe (Síntese da Ficha e da Entrevista, Validação do Estudo de Caso, Termo do Documento Unificado), com o aviso "Esta seção é preenchida pela equipe pedagógica".

## Ficha de Observação da Educação Infantil e creche (2026-11-30)

Origem: em 30/11 a Silvia mandou os exercícios em papel da formação de Santa Maria do Salto (casos fictícios Ana, 2 anos, e Nicolas, 1 ano; folha "Barreiras, potencialidades e apoios"). O sistema não tinha nada para creche, e o município tem uma creche cadastrada.
- Formulário novo `ficha-observacao-infantil.v1.json`, com as partes da folha dela: potencialidades, barreiras (os mesmos 5 tipos, com exemplos de creche), **participação na rotina** (7 momentos x como participa / o que atrapalha / apoios), **rede de apoios** (6 atores) e o checklist. Mantém a escala de nível de apoio, as verificações e a seção de síntese da equipe.
- **Mesmo lugar no fluxo que a Ficha de Observação**: uma OU outra alimenta o Estudo de Caso e a síntese. Os campos em comum usam os MESMOS ids da ficha v3 (`barreiras`, `barreiras_descricao`, `interesses`, `ja_aprendeu`, `relacao_colegas`, `facilitadores`, `nivel_apoio`, `verificacoes`, `sintese_*`, `encaminhamentos`, `proximas_acoes`), por isso as regras e as funções não precisam saber qual foi preenchida. Helper `ehFicha()` em `src/formularios/index.ts`; nas funções, `ultima("ficha-observacao", "ficha-observacao-infantil")`. As opções de `barreiras` precisam continuar começando por Arquitetônicas / Atitudinais / Comunicacionais / Metodológicas / Tecnológicas (as regras casam pelo começo do texto).
- **Página do estudante**: um cartão só de Ficha de Observação. A variante vem pela idade (até 5 anos = Educação Infantil; sem data de nascimento, pela turma ou escola com "creche", "berçário", "maternal", "pré"), com o link "Usar a ficha do Ensino Fundamental / da Educação Infantil e creche" para trocar. Quem já tem ficha feita continua na variante usada.
- **Tabela de linhas fixas**: `linhas_fixas` na pergunta do tipo `tabela` (tipos.ts). A primeira coluna vira o rótulo da linha, não há "Adicionar linha" e só são guardadas as linhas com algo escrito. Usada em `rotina` e `rede_apoios`.
- Regras (`preenche.ts`): a rotina entra nas observações de participação e de autonomia do Estudo de Caso; a rede de apoios vira linhas do quadro de ações; na creche, "alimentação/higiene autônoma" só é sugerida quando a ficha respondeu "Não" à pergunta de apoio (criança pequena sem resposta não é sinal de autonomia).
- Funções `feedback` e `sintese` publicadas em 30/11 com esse suporte (mudança compatível com o site anterior). Formulário cadastrado no banco por `scripts/cadastra-formularios.py`.
- Estudante de exemplo criado em EMEF Piloto: "Nicolas (exemplo da formação de novembro)", turma Berçário, com a ficha de creche concluída (respostas de um grupo da formação). Apagar antes de piloto real, como os demais exemplos.
- Os textos de ajuda e os exemplos da ficha são proposta minha a partir da folha da Silvia e das melhores respostas dos grupos: pedir a revisão dela.
- Transcrições das 9 folhas da formação: `conhecimento/exemplos-professores/santa-maria-2026-11/` (fora do git). Ainda NÃO carregadas na base da IA.
- Teste no navegador com login: `node scripts/sessao-teste.cjs` abre sessão da conta de teste fictícia por script e gera `.playwright-mcp/entra-teste.js` (não se digita senha em tela).

## Plano de aula com DUA (2026-11-30)

Origem: a outra folha da formação da Silvia, "Planejando com o DUA" (casos fictícios Beatriz, 3º ano, e Lucas, 5º ano). O fluxo do sistema acabava no Documento Unificado; faltava o passo seguinte, a aula.
- Formulário novo `plano-aula-dua.v1.json`: a aula (data, professor, componente e tema, objetivo/habilidade da BNCC), ponto de partida (tabelas de potencialidades e de barreiras que a aula elimina), os três princípios do DUA (engajamento, representação, ação e expressão), recursos, avaliação, apoio individual e o checklist da folha. É o único documento feito várias vezes por estudante (um por aula).
- **Página do estudante**: cartão "Plano de aula com DUA" depois da síntese, em largura inteira. Constante `PLANO_AULA` em `src/formularios/index.ts`.
- **Sugestões** (`supabase/functions/sintese/plano.ts`, ação `acao: "plano_aula"`): o professor escreve componente, tema e objetivo e pede as sugestões. A função lê o último Estudo de Caso, Documento Unificado, Ficha (qualquer variante) e Entrevista concluídos, pseudonimiza, monta uma base por regras e, com IA, redige cada campo PARA O TEMA DA AULA. Regras do prompt: objetivo igual para todos, nada de atividade à parte, estratégias para a turma toda, pelo menos uma potencialidade usada, barreira do contexto, sem linguagem clínica, sem nomes, fonte em cada justificativa. Sem IA, a base por regras é genérica (não conhece o tema) e o aviso diz isso. Grava em `sinteses_ia` com `tipo = 'plano-aula'` (migração 0014), auditoria `plano.sugeriu` e `plano.usou_sugestao`.
- **Tela** (`PreparaPlano.tsx` + `Preencher.tsx`): cartão "Sugestões para esta aula" e as mesmas caixas "Usar / Dispensar" do Estudo de Caso (`CaixaSugestao`). A sugestão é de UM plano, então o id fica no próprio rascunho (`dados._sugestao_plano`), não "a última do estudante". Não há "Outra sugestão" por campo no plano (só no Estudo de Caso); para refazer, "Sugerir de novo".
- Medido em 30/11 com o caso Sofia (aula de frações): 19 s, 8 campos sugeridos, aula construída em torno do interesse dela por culinária.
- Campos de texto e células de tabela agora crescem com o conteúdo (`[field-sizing:content]`; em navegador sem suporte continuam com rolagem). Tabela de duas colunas usa 2fr/3fr.
- Exemplo deixado em produção: plano de aula concluído no caso "Sofia (exemplo da formação de 13/10)".
- Pede o aval do Vinicius antes de ir ao ar: muda o fluxo do produto (novo documento depois do PAEE e PEI). PR empilhado sobre o da ficha de creche.

## Salvamento: dados que "se perdiam" e documento concluído sem querer (2026-12-02)

Relato da Silvia (áudio de 02/12): na oficina, professoras clicavam em salvar e "os dados se perdiam"; uma professora concluiu um Estudo de Caso sem querer e não conseguia mais editar.
- **Causa encontrada** (auditoria de Santa Maria, 24/11 a 02/12: 156 aberturas de formulário como novo, 26 salvamentos; 14 casos reabertos em branco depois de salvar): (1) a resposta era relida do servidor toda vez que a pessoa voltava ao navegador (react-query `refetchOnWindowFocus`) e a tela trocava o que estava escrito pela última versão salva, apagando o que foi digitado depois do salvamento; (2) documento novo não guardava o id no endereço depois do primeiro salvamento, e se o celular recarregasse a aba ele abria em branco; (3) o "Concluir" fica colado ao "Salvar rascunho" e não pedia confirmação.
- **Correção** (`Preencher.tsx`): a resposta é carregada UMA vez por documento (sem releitura ao voltar ao app); depois do primeiro salvamento o endereço passa a ter o id (`history.replaceState`); **salvamento automático** 12 s depois da última mudança e na hora em que a pessoa sai do app (`visibilitychange`/`pagehide`), sem duplicar rascunho (refs `idRef`, `valoresRef`, `salvandoRef`); linha de situação ("Alterações ainda não salvas / Salvo às HH:MM"); sem internet, barra fixa avisando e nova tentativa a cada 20 s e quando a conexão volta.
- **Cópia no aparelho** (`src/lib/rascunhoLocal.ts`): o que ainda não foi salvo fica no `localStorage` (`inclusao:rascunho:<estudante>:<form>:<id|novo>`); ao abrir, se a cópia for mais nova que o salvo, volta com o aviso "Recuperamos o que você tinha escrito neste aparelho" e o botão "Descartar". A cópia some depois que o servidor confirma e no "Sair".
- **Concluir pede confirmação** e lembra que o rascunho salva sozinho. **Reabrir para edição** em documento concluído, para quem preencheu e para direção, coordenação, AEE, Secretaria e superadmin (a regra de acesso do banco já permitia; a decisão é na tela). Registra `documento.reabriu` na auditoria.
- **Página do estudante**: quando há rascunho daquele documento, o botão principal vira "Continuar" (antes abria um documento em branco e a pessoa achava que tinha perdido tudo).
- PR #11 MESCLADO e no ar em 02/12. O Estudo de Caso da professora do relato (EST-BB2F5A) foi reaberto no banco em 02/12, com autorização do usuário (o modo automático tinha barrado a primeira tentativa); as 17 respostas ficaram como estavam.

