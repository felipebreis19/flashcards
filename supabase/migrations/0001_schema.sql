-- Esquema da nuvem do app de flashcards.
-- Cada tabela espelha um tipo de src/core/model.ts em snake_case (o mapeamento fica em src/data/sync/schema.ts).
-- Colunas comuns: user_id (dono, RLS), updated_at (cursor da sincronização), deleted (exclusão lógica).

create table public.notetypes (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  name text, kind text, field_names jsonb, templates jsonb, css text, extra_field_index double precision,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table public.notes (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  notetype_id text, fields jsonb, tags jsonb, claude_seal boolean, comment text, mtime double precision,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table public.cards (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  note_id text, ord double precision, deck_id text, state text, suspended boolean, buried boolean,
  due_day double precision, due_at double precision, new_position double precision,
  ivl double precision, ease double precision, reps double precision, lapses double precision, step_index double precision,
  flag double precision, mtime double precision, stability double precision, difficulty double precision, last_review double precision,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table public.decks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  name text, config_id text,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

create table public.deck_configs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  learn_steps jsonb, relearn_steps jsonb, new_per_day double precision, reviews_per_day double precision,
  graduating_ivl double precision, easy_ivl double precision, starting_ease double precision, easy_bonus double precision,
  hard_factor double precision, ivl_factor double precision, max_ivl double precision, lapse_mult double precision,
  min_lapse_ivl double precision, leech_threshold double precision, fsrs_params jsonb, desired_retention double precision,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

-- Revisões só crescem: o cliente insere com "on conflict do nothing".
create table public.revlog (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id bigint not null,
  card_id text, ease double precision, ivl double precision, last_ivl double precision, ease_factor double precision,
  time_ms double precision, kind text,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

-- Versões perdedoras de edições concorrentes (nota ou card). data = linha em snake_case.
create table public.note_history (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  kind text, key text, data jsonb, saved_at double precision,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

-- Índice de imagens: o arquivo fica no Storage em media/<uid>/<nome em base64url>.
create table public.media (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  type text, size double precision,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);

-- updated_at muda só quando a linha muda de fato (evita eco inútil).
-- clock_timestamp() dá um valor diferente para cada linha de um lote, o que permite paginar pelo cursor.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new is distinct from old then
    new.updated_at := clock_timestamp();
  end if;
  return new;
end $$;

-- Última edição vence pelo mtime; a versão recusada vai para note_history.
create function public.guard_mtime() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(new.mtime, 0) < coalesce(old.mtime, 0) then
    insert into public.note_history (user_id, id, kind, key, data, saved_at)
    values (old.user_id, gen_random_uuid()::text, tg_argv[0], new.id,
            to_jsonb(new) - 'user_id' - 'updated_at', extract(epoch from now()) * 1000)
    on conflict do nothing;
    return null;
  end if;
  return new;
end $$;

create trigger a_guard before update on public.notes for each row execute function public.guard_mtime('note');
create trigger a_guard before update on public.cards for each row execute function public.guard_mtime('card');

do $$
declare t text;
begin
  foreach t in array array['notetypes','notes','cards','decks','deck_configs','revlog','note_history','media'] loop
    execute format('create trigger b_touch before insert or update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('create index %I on public.%I (user_id, updated_at)', t || '_sync_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "dono lê" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono insere" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono altera" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Storage: bucket privado, cada usuário só mexe na própria pasta <uid>/.
insert into storage.buckets (id, name, public) values ('media', 'media', false) on conflict (id) do nothing;

create policy "media: dono lê" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "media: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "media: dono substitui" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
