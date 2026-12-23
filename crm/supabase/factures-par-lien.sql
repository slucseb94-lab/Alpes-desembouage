-- =====================================================================
-- Factures par lien (SMS) + sécurité des liens de devis
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- =====================================================================

-- 1. SÉCURITÉ : un PDF ne peut plus qu'être ouvert avec son lien exact.
--    Avant, il était possible de LISTER les dossiers des devis envoyés sans être connecté.
--    L'adresse demandée doit contenir le nom exact du fichier : une demande de liste n'en donne aucun.
--    (« storage.operation » ne convient pas : testé le 23/12/2026, il bloquait aussi l'ouverture normale.)
drop policy if exists "devis lecture par lien de signature" on storage.objects;
create policy "devis lecture par lien de signature" on storage.objects for select to anon, authenticated
  using (bucket_id = 'devis' and public.quote_file_shared(name)
    and position(name in coalesce(current_setting('request.path', true), '')) > 0);

drop policy if exists "cgv lecture publique" on storage.objects;
create policy "cgv lecture publique" on storage.objects for select to anon, authenticated
  using (bucket_id = 'devis' and name like 'cgv/%'
    and position(name in coalesce(current_setting('request.path', true), '')) > 0);

-- 2. Factures partagées : une copie du PDF, accessible uniquement avec son jeton secret (jamais listable).
create table if not exists public.shared_docs (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  invoice_id uuid not null unique references public.invoices (id) on delete cascade,
  file_name text not null,
  data text not null,                -- PDF encodé en base64
  opened_at timestamptz              -- première ouverture par le client
);
alter table public.shared_docs enable row level security;
drop policy if exists "partages gérant" on public.shared_docs;
create policy "partages gérant" on public.shared_docs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.open_shared_doc(p_token uuid, p_mark boolean default true)
returns json language plpgsql security definer set search_path = public as $$
declare v json;
begin
  update public.shared_docs set opened_at = now() where token = p_token and p_mark and opened_at is null; -- p_mark = false : aperçu par le gérant
  select json_build_object('file_name', d.file_name, 'data', d.data, 'kind', i.kind, 'number', i.number, 'amount', i.total_ttc,
      'chf', coalesce(i.lines @> '[{"cur":"CHF"}]'::jsonb, false), 'status', i.status, 'paid_at', i.paid_at,
      'client_name', coalesce(i.client_snapshot ->> 'name', ''), 'company', (select value from public.settings where key = 'company'))
    into v
  from public.shared_docs d join public.invoices i on i.id = d.invoice_id where d.token = p_token;
  return v;
end $$;
revoke all on function public.open_shared_doc(uuid, boolean) from public;
grant execute on function public.open_shared_doc(uuid, boolean) to anon, authenticated;
