-- Link da questão que originou o card (ex.: questão da Medway errada). Vazio quando não há.
alter table public.notes add column if not exists link text;
