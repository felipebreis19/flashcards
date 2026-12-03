-- Baralhos filtrados: uma busca salva (mesma sintaxe da tela Procurar) com limite e ordem.
-- Os cards não saem do baralho de origem; o estudo só os reúne.
create table public.filtered_decks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  name text, query text, card_limit double precision, sort_by text, mtime double precision,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (user_id, id)
);
create trigger b_touch before insert or update on public.filtered_decks for each row execute function public.touch_updated_at();
create index filtered_decks_sync_idx on public.filtered_decks (user_id, updated_at);
alter table public.filtered_decks enable row level security;
create policy "dono lê" on public.filtered_decks for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono insere" on public.filtered_decks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dono altera" on public.filtered_decks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
