-- Funções da API. SECURITY DEFINER porque as tabelas não têm privilégio algum para os
-- papéis da API; por isso cada função confere quem chama e fixa o search_path.
-- Códigos: 28000 sem login, 42501 sem permissão, P0001 regra de negócio.

create schema if not exists internal;
revoke all on schema internal from public;

create function internal.require_user() returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'Entre na sua conta para continuar.' using errcode = '28000'; end if;
  return v;
end $$;

create function internal.require_staff(p_admin boolean default false) returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid := internal.require_user(); r public.staff_role;
begin
  select role into r from public.staff_roles where user_id = v;
  if r is null or (p_admin and r <> 'admin') then
    raise exception 'Você não tem permissão para esta ação.' using errcode = '42501';
  end if;
  return v;
end $$;

create function internal.has_consent(p_user uuid, p_purpose public.consent_purpose) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.consents where user_id = p_user and purpose = p_purpose and revoked_at is null)
$$;

-- ============================================================ titular

create function public.consent_documents_current() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(purpose, jsonb_build_object('version', version, 'body', body, 'sha256', encode(sha256(convert_to(body, 'UTF8')), 'hex'))), '{}'::jsonb)
  from (select distinct on (purpose) * from public.consent_documents where effective_at <= now() order by purpose, effective_at desc, version desc) d
$$;

create function public.my_account() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := internal.require_user();
begin
  return jsonb_build_object(
    'role', (select role from public.staff_roles where user_id = u),
    'consents', (select coalesce(jsonb_object_agg(purpose, version), '{}'::jsonb) from public.consents where user_id = u and revoked_at is null),
    'demographics', (select jsonb_build_object('sex', sex, 'education', education, 'region', region, 'nativeLanguage', native_language) from public.participants where user_id = u),
    'externalScores', (select coalesce(jsonb_agg(jsonb_build_object('instrument', instrument, 'score', score, 'year', year) order by id), '[]'::jsonb) from public.external_scores where user_id = u),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'mode', s.mode, 'status', s.status, 'startedAt', s.started_at, 'completedAt', s.completed_at, 'kind', r.kind) order by s.started_at desc), '[]'::jsonb)
                 from public.sessions s left join public.results r on r.session_id = s.id where s.user_id = u));
end $$;

create function public.save_consent(p_purpose public.consent_purpose, p_granted boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_user(); v text;
begin
  select version into v from public.consent_documents where purpose = p_purpose and effective_at <= now() order by effective_at desc, version desc limit 1;
  update public.consents set revoked_at = now() where user_id = u and purpose = p_purpose and revoked_at is null and (not p_granted or version <> v);
  if p_granted then
    insert into public.consents (user_id, purpose, version) values (u, p_purpose, v) on conflict (user_id, purpose) where revoked_at is null do nothing;
    if p_purpose = 'research' then insert into public.participants (user_id) values (u) on conflict do nothing; end if;
  elsif p_purpose = 'research' then
    -- A revogação apaga o que só existia para a pesquisa. Exportações futuras deixam de incluir a pessoa.
    delete from public.external_scores where user_id = u;
    delete from public.participants where user_id = u;
  end if;
end $$;

create function public.save_demographics(p_sex text, p_education text, p_region text, p_native_language text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_user();
begin
  if not internal.has_consent(u, 'research') then raise exception 'Estes dados só são guardados com o consentimento de pesquisa.' using errcode = 'P0001'; end if;
  update public.participants set sex = nullif(p_sex, ''), education = nullif(p_education, ''), region = nullif(p_region, ''), native_language = nullif(p_native_language, ''), updated_at = now() where user_id = u;
end $$;

create function public.add_external_score(p_instrument text, p_score numeric, p_year integer) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_user();
begin
  if not internal.has_consent(u, 'research') then raise exception 'Estes dados só são guardados com o consentimento de pesquisa.' using errcode = 'P0001'; end if;
  if (select count(*) from public.external_scores where user_id = u) >= 10 then raise exception 'Limite de 10 resultados atingido.' using errcode = 'P0001'; end if;
  insert into public.external_scores (user_id, instrument, score, year) values (u, trim(p_instrument), p_score, p_year);
end $$;

create function public.my_result(p_session uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := internal.require_user(); r jsonb;
begin
  select x.report into r from public.results x join public.sessions s on s.id = x.session_id where s.id = p_session and s.user_id = u;
  if r is null then raise exception 'Resultado não encontrado.' using errcode = 'P0002'; end if;
  return r;
end $$;

-- Portabilidade (LGPD, art. 18). Não inclui o estado interno do motor: ele revelaria o banco de itens.
create function public.export_my_data() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := internal.require_user();
begin
  return jsonb_build_object(
    'generatedAt', now(),
    'account', public.my_account(),
    'consentHistory', (select coalesce(jsonb_agg(jsonb_build_object('purpose', purpose, 'version', version, 'grantedAt', granted_at, 'revokedAt', revoked_at) order by id), '[]'::jsonb) from public.consents where user_id = u),
    'researchId', (select research_id from public.participants where user_id = u),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'mode', s.mode, 'ageYears', s.age_years, 'extendedTime', s.extended_time, 'startedAt', s.started_at, 'completedAt', s.completed_at,
        'report', (select report from public.results where session_id = s.id),
        'responses', (select coalesce(jsonb_agg(jsonb_build_object('seq', r.seq, 'domain', r.domain, 'answer', r.answer, 'rtMs', r.rt_ms, 'at', r.created_at) order by r.seq), '[]'::jsonb) from public.responses r where r.session_id = s.id)
      ) order by s.started_at), '[]'::jsonb) from public.sessions s where s.user_id = u));
end $$;

-- ============================================================ motor (só service_role)

create function public.engine_parameters() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_array(i.id, p.a, p.b, p.c, p.status, i.status) order by i.id), '[]'::jsonb) from public.items i join public.item_parameters p on p.item_id = i.id and p.valid_to is null),
    'norms', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'mode', n.mode, 'ageMin', n.age_min, 'ageMax', n.age_max, 'n', n.n, 'scales', n.scales, 'calibrationId', n.calibration_id)), '[]'::jsonb) from public.norms n where n.active))
$$;

create function public.engine_open_session(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'version', version, 'state', state) from public.sessions
  where user_id = p_user and status = 'open' and updated_at > now() - interval '7 days'
$$;

create function public.engine_seen_items(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(distinct r.item_id), '[]'::jsonb) from public.responses r join public.sessions s on s.id = r.session_id where s.user_id = p_user
$$;

create function public.engine_create_session(p_user uuid, p_mode public.session_mode, p_age integer, p_extended boolean, p_bank_version text, p_state jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not internal.has_consent(p_user, 'assessment') then raise exception 'É preciso aceitar o termo de avaliação antes de começar.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  if (select count(*) from public.sessions where user_id = p_user and started_at > now() - interval '1 day') >= 5 then
    raise exception 'Limite de 5 avaliações por dia. A repetição no mesmo dia mede treino, não habilidade.' using errcode = 'P0001';
  end if;
  update public.sessions set status = 'abandoned', updated_at = now() where user_id = p_user and status = 'open';
  insert into public.sessions (user_id, mode, age_years, extended_time, bank_version, state) values (p_user, p_mode, p_age, p_extended, p_bank_version, p_state) returning id into v;
  return v;
end $$;

create function public.engine_load_session(p_user uuid, p_session uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  select jsonb_build_object('id', id, 'version', version, 'state', state, 'status', status) into v from public.sessions where id = p_session and user_id = p_user;
  if v is null then raise exception 'Sessão não encontrada.' using errcode = 'P0002'; end if;
  return v;
end $$;

-- Grava uma transição do motor. A versão esperada impede que duas abas sobrescrevam uma à outra.
create function public.engine_save_session(p_user uuid, p_session uuid, p_version integer, p_state jsonb, p_response jsonb default null, p_report jsonb default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  update public.sessions set state = p_state, version = version + 1, updated_at = now(),
    status = case when p_report is null then status else 'completed' end, completed_at = case when p_report is null then null else now() end
  where id = p_session and user_id = p_user and status = 'open' and version = p_version returning version into v;
  if v is null then raise exception 'Esta avaliação foi atualizada em outra janela.' using errcode = '40001'; end if;
  if p_response is not null then
    insert into public.responses (session_id, seq, item_id, domain, answer, correct, valid, invalid_reason, rt_ms, theta_before, theta_after, se_after, params)
    values (p_session, (p_response ->> 'seq')::integer, p_response ->> 'itemId', p_response ->> 'domain', p_response -> 'answer', (p_response ->> 'correct')::boolean,
      (p_response ->> 'valid')::boolean, p_response ->> 'invalidReason', (p_response ->> 'rtMs')::integer, (p_response ->> 'thetaBefore')::double precision,
      (p_response ->> 'thetaAfter')::double precision, (p_response ->> 'seAfter')::double precision, p_response -> 'params');
  end if;
  if p_report is not null then insert into public.results (session_id, kind, report) values (p_session, p_report ->> 'kind', p_report); end if;
  return v;
end $$;

-- ============================================================ pesquisa

create function public.research_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform internal.require_staff();
  return jsonb_build_object(
    'completed', (select count(*) from public.sessions where status = 'completed'),
    'abandoned', (select count(*) from public.sessions where status = 'abandoned'),
    'consenting', (select count(*) from public.consents where purpose = 'research' and revoked_at is null),
    'responses', (select count(*) from public.responses r join public.sessions s on s.id = r.session_id where internal.has_consent(s.user_id, 'research')),
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'domain', i.domain, 'level', i.level, 'family', i.family, 'model', i.model, 'status', i.status, 'a', p.a, 'b', p.b, 'c', p.c, 'params', p.status,
        'n', coalesce(q.n, 0), 'correct', q.p, 'medianRt', q.rt) order by i.id)
      from public.items i join public.item_parameters p on p.item_id = i.id and p.valid_to is null
      left join (select r.item_id, count(*) n, round(avg(r.correct::int), 3) p, percentile_cont(0.5) within group (order by r.rt_ms) rt
                 from public.responses r join public.sessions s on s.id = r.session_id where r.valid and internal.has_consent(s.user_id, 'research') group by 1) q on q.item_id = i.id),
    'calibrations', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'status', c.status, 'source', c.source, 'participants', c.participants, 'importedAt', c.imported_at, 'mine', c.imported_by = auth.uid(),
        'calibratedItems', (select count(*) from jsonb_array_elements(c.payload -> 'items') x where x ->> 'status' = 'calibrated'),
        'flaggedItems', (select count(*) from jsonb_array_elements(c.payload -> 'items') x where jsonb_array_length(x -> 'flags') > 0),
        'difItems', jsonb_array_length(c.payload -> 'dif'),
        'sufficientNorms', (select count(*) from jsonb_array_elements(c.payload -> 'norms') x where (x ->> 'sufficient')::boolean)) order by c.imported_at desc), '[]'::jsonb) from public.calibrations c));
end $$;

-- Exportação pseudonimizada: só consentimento de pesquisa vigente; nem e-mail, nem data, nem id de conta ou de sessão.
create function public.research_export(p_after bigint default 0, p_limit integer default 5000) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_staff(); v jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) into v from (
    select r.id, encode(sha256(convert_to(s.id::text || pt.research_id::text, 'UTF8')), 'hex') as session_id, pt.research_id,
      (select count(*) from public.sessions s2 where s2.user_id = s.user_id and s2.started_at < s.started_at) as session_order,
      s.mode, s.age_years, s.extended_time, pt.sex, pt.education, pt.region, pt.native_language, r.item_id, r.domain, r.seq, r.correct::int as correct, r.valid, r.rt_ms
    from public.responses r join public.sessions s on s.id = r.session_id join public.participants pt on pt.user_id = s.user_id
    where r.id > p_after and s.status = 'completed' and internal.has_consent(s.user_id, 'research')
    order by r.id limit least(greatest(p_limit, 1), 5000)) x;
  if p_after = 0 then insert into public.audit_log (actor, action) values (u, 'research_export'); end if;
  return v;
end $$;

create function public.research_export_external() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_staff();
begin
  insert into public.audit_log (actor, action) values (u, 'research_export_external');
  return (select coalesce(jsonb_agg(jsonb_build_object('research_id', pt.research_id, 'instrument', e.instrument, 'score', e.score, 'year', e.year)), '[]'::jsonb)
    from public.external_scores e join public.participants pt on pt.user_id = e.user_id where internal.has_consent(e.user_id, 'research'));
end $$;

create function public.research_set_item_status(p_item text, p_status public.item_status, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_staff();
begin
  if length(trim(p_reason)) < 10 then raise exception 'Escreva a justificativa da decisão (ao menos 10 caracteres).' using errcode = 'P0001'; end if;
  update public.items set status = p_status where id = p_item;
  if not found then raise exception 'Item não encontrado.' using errcode = 'P0002'; end if;
  insert into public.item_reviews (item_id, status, reason, reviewer) values (p_item, p_status, trim(p_reason), u);
end $$;

create function public.research_import_calibration(p_payload jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_staff(); v uuid; bv text := p_payload ->> 'bankVersion';
begin
  if jsonb_typeof(p_payload -> 'items') is distinct from 'array' or jsonb_typeof(p_payload -> 'norms') is distinct from 'array' or jsonb_typeof(p_payload -> 'dif') is distinct from 'array' then
    raise exception 'O arquivo não é uma saída de calibração válida.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.items where bank_version = bv) then raise exception 'A calibração é de outra versão do banco de itens (%).', coalesce(bv, '?') using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(p_payload -> 'items') x where not exists (select 1 from public.items i where i.id = x ->> 'itemId')) then
    raise exception 'A calibração contém itens desconhecidos.' using errcode = 'P0001'; end if;
  insert into public.calibrations (bank_version, source, participants, payload, imported_by) values (bv, coalesce(p_payload ->> 'source', 'não informada'), coalesce((p_payload ->> 'participants')::integer, 0), p_payload, u) returning id into v;
  insert into public.audit_log (actor, action, detail) values (u, 'calibration_import', jsonb_build_object('id', v));
  return v;
end $$;

create function public.research_decide_calibration(p_id uuid, p_approve boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_staff(true); c public.calibrations;
begin
  select * into c from public.calibrations where id = p_id for update;
  if c.id is null then raise exception 'Calibração não encontrada.' using errcode = 'P0002'; end if;
  if c.status <> 'draft' then raise exception 'Esta calibração já foi decidida.' using errcode = 'P0001'; end if;
  if p_approve then
    if c.imported_by = u then raise exception 'Quem importou a calibração não pode aprová-la. Peça a outro administrador.' using errcode = '42501'; end if;
    if c.source <> 'dados reais' then raise exception 'Só calibrações com dados reais podem entrar em uso.' using errcode = 'P0001'; end if;
    update public.calibrations set status = 'superseded' where status = 'approved';
    update public.norms set active = false where active;
    update public.item_parameters p set valid_to = now() from jsonb_array_elements(c.payload -> 'items') x where p.valid_to is null and p.item_id = x ->> 'itemId' and x ->> 'status' = 'calibrated';
    insert into public.item_parameters (item_id, a, b, c, se_a, se_b, se_c, n, status, calibration_id)
      select x ->> 'itemId', (x ->> 'a')::float8, (x ->> 'b')::float8, (x ->> 'c')::float8, (x ->> 'seA')::float8, (x ->> 'seB')::float8, (x ->> 'seC')::float8, (x ->> 'n')::int, 'calibrated', c.id
      from jsonb_array_elements(c.payload -> 'items') x where x ->> 'status' = 'calibrated';
    -- DIF classe C: o item sai de uso até a análise de conteúdo.
    with bad as (update public.items i set status = 'under_review' where i.status = 'active' and exists (select 1 from jsonb_array_elements(c.payload -> 'dif') d where d ->> 'itemId' = i.id and d ->> 'class' = 'C') returning i.id)
    insert into public.item_reviews (item_id, status, reason, reviewer) select id, 'under_review', 'Funcionamento diferencial classe C na calibração ' || c.id, u from bad;
    insert into public.norms (calibration_id, mode, age_min, age_max, n, scales)
      select c.id, (x ->> 'mode')::public.session_mode, (x ->> 'ageMin')::int, (x ->> 'ageMax')::int, (x ->> 'n')::int, x -> 'scales' from jsonb_array_elements(c.payload -> 'norms') x where (x ->> 'sufficient')::boolean;
  end if;
  update public.calibrations set status = case when p_approve then 'approved' else 'rejected' end::public.calibration_status, decided_by = u, decided_at = now() where id = p_id;
  insert into public.audit_log (actor, action, detail) values (u, case when p_approve then 'calibration_approve' else 'calibration_reject' end, jsonb_build_object('id', p_id));
end $$;

create function public.admin_set_role(p_email text, p_role public.staff_role) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := internal.require_staff(true); t uuid;
begin
  select id into t from auth.users where email = lower(trim(p_email));
  if t is null then raise exception 'Não há conta com este e-mail.' using errcode = 'P0002'; end if;
  if t = u then raise exception 'Você não pode mudar o próprio papel.' using errcode = 'P0001'; end if;
  if p_role is null then delete from public.staff_roles where user_id = t;
  else insert into public.staff_roles (user_id, role) values (t, p_role) on conflict (user_id) do update set role = excluded.role; end if;
  insert into public.audit_log (actor, action, detail) values (u, 'set_role', jsonb_build_object('user', t, 'role', p_role));
end $$;

-- ============================================================ privilégios: negar tudo, liberar por nome

revoke all on all functions in schema public from public, anon, authenticated, service_role;
revoke all on all functions in schema internal from public, anon, authenticated, service_role;
grant execute on function public.consent_documents_current() to anon, authenticated;
grant execute on function public.my_account(), public.save_consent(public.consent_purpose, boolean), public.save_demographics(text, text, text, text),
  public.add_external_score(text, numeric, integer), public.my_result(uuid), public.export_my_data(),
  public.research_overview(), public.research_export(bigint, integer), public.research_export_external(),
  public.research_set_item_status(text, public.item_status, text), public.research_import_calibration(jsonb), public.research_decide_calibration(uuid, boolean),
  public.admin_set_role(text, public.staff_role) to authenticated;
grant execute on function public.engine_parameters(), public.engine_open_session(uuid), public.engine_seen_items(uuid),
  public.engine_create_session(uuid, public.session_mode, integer, boolean, text, jsonb), public.engine_load_session(uuid, uuid),
  public.engine_save_session(uuid, uuid, integer, jsonb, jsonb, jsonb) to service_role;
