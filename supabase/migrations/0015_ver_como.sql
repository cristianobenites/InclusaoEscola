-- "Ver como" (pedido de 02/12): a administração da plataforma vê o sistema do jeito que uma pessoa vê,
-- para conferir rápido o que ela enxerga. É só leitura e só para superadmin.
-- A regra abaixo é a MESMA de vejo_estudante (migração 0013), escrita para uma pessoa qualquer em vez
-- de auth.uid(). Se a regra de acesso mudar, mudar aqui também (scripts/testa-governanca.py confere).

-- Interna: escolas e estudantes que uma pessoa enxerga. Não é chamável pelo app.
create or replace function _visao_de(p_perfil uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with p as (select * from perfis where id = p_perfil),
  esc as (
    select s.id from escolas s, p
    where p.papel = 'superadmin'
       or (p.papel = 'gestao' and s.municipio_id = p.municipio_id)
       or exists (select 1 from perfis_escolas pe where pe.perfil_id = p.id and pe.escola_id = s.id)
  ),
  est as (
    select e.id from estudantes e, p
    where p.papel = 'superadmin'
       or (p.papel = 'gestao' and exists (select 1 from escolas s where s.id = e.escola_id and s.municipio_id = p.municipio_id))
       or (
         exists (select 1 from perfis_escolas pe where pe.perfil_id = p.id and pe.escola_id = e.escola_id)
         and (
           p.papel in ('direcao', 'coordenacao', 'professor_aee')
           or e.criado_por = p.id
           or exists (select 1 from estudantes_equipe q where q.estudante_id = e.id and q.perfil_id = p.id)
         )
       )
  )
  select jsonb_build_object(
    'perfil', (select jsonb_build_object('id', id, 'nome', nome, 'papel', papel, 'municipio_id', municipio_id, 'escola_id', escola_id) from p),
    'escolas', coalesce((select jsonb_agg(id) from esc), '[]'::jsonb),
    'estudantes', coalesce((select jsonb_agg(id) from est), '[]'::jsonb)
  )
$$;
revoke execute on function _visao_de(uuid) from public, anon, authenticated;

-- Para o app: só superadmin; registra na auditoria quem olhou como quem.
create or replace function admin_ver_como(p_perfil uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r jsonb;
begin
  if not sou_superadmin() then raise exception 'sem permissão'; end if;
  if not exists (select 1 from perfis where id = p_perfil) then raise exception 'usuário não encontrado'; end if;
  r := _visao_de(p_perfil);
  insert into auditoria (quem, acao, alvo) values (auth.uid(), 'admin.ver_como', 'perfis:' || p_perfil);
  return r;
end $$;
revoke execute on function admin_ver_como(uuid) from public, anon;
grant execute on function admin_ver_como(uuid) to authenticated;
