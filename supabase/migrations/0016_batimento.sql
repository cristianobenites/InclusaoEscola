-- Mantém o banco acordado (29/12): o plano gratuito do Supabase pausa o projeto quando há POUCA
-- atividade no banco em 7 dias ("algumas consultas por dia" costumam bastar). A rotina antiga fazia
-- uma leitura por dia sem login, que a regra de acesso devolvia vazia: não bastou no recesso escolar.
-- Agora cada batida faz consultas reais e grava uma linha, várias vezes por dia.

create table if not exists batimentos (
  id bigserial primary key,
  quando timestamptz not null default now(),
  origem text not null
);
alter table batimentos enable row level security;
-- sem políticas: ninguém lê nem grava direto; só a função abaixo

-- Chamável sem login (é o que a rotina usa). Não devolve nenhum dado de pessoas e tem freio:
-- grava no máximo uma linha a cada 10 minutos e guarda só os últimos 30 dias.
create or replace function manter_acordado(p_origem text default 'rotina')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_ultima timestamptz;
  v_gravou boolean := false;
  v_tabelas int;
begin
  select max(quando) into v_ultima from batimentos;
  if v_ultima is null or v_ultima < now() - interval '10 minutes' then
    insert into batimentos (origem) values (left(coalesce(p_origem, 'rotina'), 40));
    v_gravou := true;
  end if;
  delete from batimentos where quando < now() - interval '30 days';
  -- leituras reais em tabelas do sistema (só contagens, nada de conteúdo)
  perform count(*) from formularios;
  perform count(*) from estudantes;
  perform count(*) from respostas;
  select count(*) into v_tabelas from batimentos;
  return jsonb_build_object('ok', true, 'gravou', v_gravou, 'batidas_30_dias', v_tabelas, 'quando', now());
end $$;
revoke execute on function manter_acordado(text) from public;
grant execute on function manter_acordado(text) to anon, authenticated;
