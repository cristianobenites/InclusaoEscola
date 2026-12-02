-- A tabela sinteses_ia passa a guardar um terceiro tipo de saída do sistema:
--   'plano-aula' = sugestões para o Plano de aula com DUA (pedido de 30/11/2026, a partir da folha
--                  "Planejando com o DUA" usada na formação de Santa Maria do Salto)
-- Só amplia a lista de valores aceitos; as linhas existentes não mudam.
alter table sinteses_ia drop constraint if exists sinteses_ia_tipo_check;
alter table sinteses_ia add constraint sinteses_ia_tipo_check
  check (tipo in ('documento', 'estudo-de-caso', 'plano-aula'));
