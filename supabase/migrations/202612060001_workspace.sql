begin;

create table public.settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  revision bigint not null default 0 check (revision >= 0),
  profile jsonb not null default '{"name":"Fijas","email":"","currency":"INR","theme":"light"}',
  check (jsonb_typeof(profile) = 'object')
);

-- Keep the stable IDs from browser backups. The same ID under a different
-- account is a different record. Position preserves order across devices.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['clients','tasks','recurring_tasks',
    'content_calendar','campaigns','payments','expenses','notes','notifications']
  loop
    execute format('create table public.%I (
      user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
      record_id text not null check (length(record_id) between 1 and 512),
      position integer not null check (position >= 0),
      data jsonb not null check (jsonb_typeof(data) = ''object''),
      primary key (user_id, record_id)
    )', table_name);
  end loop;
end $$;

create table public.subtasks (
  user_id uuid not null default auth.uid(),
  task_id text not null,
  kind text not null check (kind in ('subtasks','checklist')),
  record_id text not null check (length(record_id) between 1 and 512),
  position integer not null check (position >= 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  primary key (user_id,task_id,kind,record_id),
  foreign key (user_id,task_id) references public.tasks(user_id,record_id) on delete cascade
);
alter table public.recurring_tasks add constraint recurring_tasks_task_fk foreign key (user_id, record_id) references public.tasks(user_id, record_id) on delete cascade;
alter table public.notifications add constraint notifications_task_fk foreign key (user_id, record_id) references public.tasks(user_id, record_id) on delete cascade;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['settings','clients','tasks','subtasks','recurring_tasks',
    'content_calendar','campaigns','payments','expenses','notes','notifications']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
    execute format('create policy own_workspace_rows on public.%I to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', table_name);
  end loop;
end $$;

-- The app reads records and the revision from one statement snapshot.
create function public.fijas_load_workspace(expected_owner uuid)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  result jsonb;
begin
  if owner_id is null or owner_id is distinct from expected_owner then
    raise exception 'Workspace session changed' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'revision', coalesce(s.revision, 0),
    'workspace', jsonb_build_object(
      'version', 1, 'sample', false, 'sampleRecords', '[]'::jsonb,
      'profile', coalesce(s.profile,'{"name":"Fijas","email":"","currency":"INR","theme":"light"}'::jsonb),
      'clients', coalesce((select jsonb_agg(c.data order by c.position) from public.clients c where c.user_id=owner_id),'[]'::jsonb),
      'tasks', coalesce((
        select jsonb_agg(t.data || coalesce((
          select jsonb_object_agg(groups.kind,groups.items)
          from (
            select st.kind,jsonb_agg(st.data order by st.position) items
            from public.subtasks st where st.user_id=t.user_id and st.task_id=t.record_id
            group by st.kind
          ) groups
        ),'{}'::jsonb)
          || coalesce(r.data,'{}'::jsonb) || coalesce(n.data,'{}'::jsonb) order by t.position)
        from public.tasks t
        left join public.recurring_tasks r using (user_id, record_id)
        left join public.notifications n using (user_id, record_id)
        where t.user_id=owner_id
      ),'[]'::jsonb),
      'content', coalesce((select jsonb_agg(c.data order by c.position) from public.content_calendar c where c.user_id=owner_id),'[]'::jsonb),
      'campaigns', coalesce((select jsonb_agg(c.data order by c.position) from public.campaigns c where c.user_id=owner_id),'[]'::jsonb),
      'payments', coalesce((
        select jsonb_agg(items.data order by items.position)
        from (select p.data,p.position from public.payments p where p.user_id=owner_id
              union all select e.data,e.position from public.expenses e where e.user_id=owner_id) items
      ),'[]'::jsonb),
      'notes', coalesce((select jsonb_agg(n.data order by n.position) from public.notes n where n.user_id=owner_id),'[]'::jsonb)
    )
  ) into result
  from (select 1) one
  left join public.settings s on s.user_id=owner_id;

  return result;
end;
$$;

-- One transaction covers linked records, recurrence, imports and deletions.
-- A stale client cannot replace a newer workspace revision.
create function public.fijas_save_workspace(expected_owner uuid, expected_revision bigint, document jsonb)
returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  next_revision bigint;
  collection text;
  source_collection text;
  records jsonb;
begin
  if owner_id is null or owner_id is distinct from expected_owner then
    raise exception 'Workspace session changed' using errcode = '42501';
  end if;
  if expected_revision is null or document->>'version' is distinct from '1'
    or document->>'sample' is distinct from 'false'
    or jsonb_typeof(document->'profile') is distinct from 'object' then
    raise exception 'Invalid workspace document' using errcode = '22023';
  end if;
  foreach collection in array array['clients','tasks','content','campaigns','payments','notes']
  loop
    if jsonb_typeof(document->collection) is distinct from 'array' then
      raise exception 'Missing workspace collection' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_array_elements(document->collection) item
      group by item->>'id' having count(*)>1 or item->>'id' is null
    ) then
      raise exception 'Missing or duplicate record ID' using errcode = '22023';
    end if;
  end loop;
  if exists (
    select 1 from jsonb_array_elements(document->'payments') item
    where coalesce(item->>'type','') not in ('Income','Expense')
  ) then
    raise exception 'Invalid transaction type' using errcode = '22023';
  end if;

  insert into public.settings(user_id) values (owner_id) on conflict do nothing;
  update public.settings s set revision=s.revision+1, profile=document->'profile'
    where s.user_id=owner_id and s.revision=expected_revision returning revision into next_revision;
  if next_revision is null then
    raise exception 'Workspace changed on another device' using errcode = '40001';
  end if;

  foreach collection in array array['clients','tasks','recurring_tasks','content_calendar',
    'campaigns','payments','expenses','notes','notifications']
  loop
    source_collection := case
      when collection in ('recurring_tasks','notifications') then 'tasks'
      when collection='expenses' then 'payments'
      when collection='content_calendar' then 'content'
      else collection end;
    select coalesce(jsonb_agg(jsonb_build_object('id', item->>'id','position', pos-1,'data',
      case collection
        when 'tasks' then
          (item - array['subtasks','checklist','repeat','repeatDay','nextOccurrenceId','reminder','reminderDismissed'])
          || case when item ? 'subtasks' then '{"subtasks":[]}'::jsonb else '{}'::jsonb end
          || case when item ? 'checklist' then '{"checklist":[]}'::jsonb else '{}'::jsonb end
        when 'recurring_tasks' then (select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) from jsonb_each(item) where key in ('repeat','repeatDay','nextOccurrenceId'))
        when 'notifications' then (select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) from jsonb_each(item) where key in ('reminder','reminderDismissed'))
        else item end)), '[]'::jsonb)
    into records from jsonb_array_elements(document->source_collection) with ordinality as rows(item,pos)
    where case collection
      when 'payments' then item->>'type'='Income'
      when 'expenses' then item->>'type'='Expense'
      when 'recurring_tasks' then item ?| array['repeat','repeatDay','nextOccurrenceId']
      when 'notifications' then item ?| array['reminder','reminderDismissed']
      else true end;

    execute format('delete from public.%I t where t.user_id=$1
      and not exists (select 1 from jsonb_array_elements($2) r where r->>''id''=t.record_id)',collection)
      using owner_id,records;

    execute format('insert into public.%I as t (user_id,record_id,position,data)
      select $1,r->>''id'',(r->>''position'')::integer,r->''data'' from jsonb_array_elements($2) r
      on conflict (user_id,record_id) do update set position=excluded.position,data=excluded.data
      where (t.position,t.data) is distinct from (excluded.position,excluded.data)',collection)
      using owner_id,records;
  end loop;

  with desired as (
    select task->>'id' task_id, kind, step->>'id' record_id, (pos-1)::integer position, step
    from jsonb_array_elements(document->'tasks') tasks(task)
    cross join (values ('subtasks'),('checklist')) kinds(kind)
    cross join lateral jsonb_array_elements(coalesce(task->kind,'[]'::jsonb)) with ordinality steps(step,pos)
  ), removed as (
    delete from public.subtasks s where s.user_id=owner_id and not exists (
      select 1 from desired d where (d.task_id,d.kind,d.record_id)=(s.task_id,s.kind,s.record_id)
    )
  )
  insert into public.subtasks as s (user_id,task_id,kind,record_id,position,data)
  select owner_id,d.task_id,d.kind,d.record_id,d.position,d.step from desired d
  on conflict (user_id,task_id,kind,record_id) do update set position=excluded.position,data=excluded.data
  where (s.position,s.data) is distinct from (excluded.position,excluded.data);
  return next_revision;
end;
$$;

revoke all on function public.fijas_load_workspace(uuid) from public, anon;
revoke all on function public.fijas_save_workspace(uuid,bigint,jsonb) from public, anon;
grant execute on function public.fijas_load_workspace(uuid) to authenticated;
grant execute on function public.fijas_save_workspace(uuid,bigint,jsonb) to authenticated;

commit;
