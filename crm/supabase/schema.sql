-- =====================================================================
-- CRM Alpes Désembouage — schéma de base de données Supabase
-- À coller une seule fois dans Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------------------------------------------------------------- profils (utilisateurs)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'technicien' check (role in ('admin', 'technicien')),
  phone text default '',
  color text default '#1c74c4',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Chaque nouvel utilisateur reçoit un profil. Le tout premier compte créé devient administrateur.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    case when exists (select 1 from public.profiles) then 'technicien' else 'admin' end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- clients / prospects
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) default auth.uid(),
  type text not null default 'particulier',
  name text not null,
  company text default '',
  phone text default '',
  email text default '',
  address text default '',
  postal_code text default '',
  city text default '',
  country text not null default 'FR',
  source text default '',
  status text not null default 'nouveau' check (status in ('nouveau', 'contacte', 'devis', 'client', 'perdu', 'indesirable')),
  assigned_to uuid references public.profiles (id) on delete set null,
  heating_type text default '',
  boiler_brand text default '',
  emitter_type text default '',
  radiators_count integer,
  last_service_date date,
  service_interval_months integer default 36,
  notes text default ''
);

-- ---------------------------------------------------------------- rendez-vous
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id uuid not null references public.clients (id) on delete cascade,
  technician_id uuid references public.profiles (id) on delete set null,
  type text not null default 'visite',
  start_at timestamptz not null,
  duration_min integer not null default 60,
  status text not null default 'planifie' check (status in ('planifie', 'confirme', 'en_route', 'en_cours', 'termine', 'annule')),
  notes text default '',
  report text default '',
  amount_due numeric(10, 2)
);

-- ---------------------------------------------------------------- devis (suivi, les devis restent faits dans Tolteck)
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id uuid not null references public.clients (id) on delete cascade,
  reference text default '',
  amount numeric(10, 2),
  sent_date date,
  status text not null default 'envoye' check (status in ('envoye', 'accepte', 'refuse')),
  notes text default ''
);

-- ---------------------------------------------------------------- historique (appels, SMS, notes…)
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id uuid not null references public.clients (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null default auth.uid(),
  type text not null default 'note',
  content text not null default ''
);

-- ---------------------------------------------------------------- réglages (modèles de SMS…)
create table public.settings (
  key text primary key,
  value jsonb
);

create index on public.appointments (start_at);
create index on public.appointments (technician_id);
create index on public.activities (client_id);
create index on public.quotes (client_id);

-- =====================================================================
-- Règles d'accès (Row Level Security)
--   • admin      : voit et modifie tout
--   • technicien : voit uniquement ses rendez-vous et les clients concernés,
--                  ne voit jamais les devis ni les montants
-- =====================================================================
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active);
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

create or replace function public.can_see_client(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_active_user() and exists (
    select 1 from public.clients c
    where c.id = cid and (
      c.assigned_to = auth.uid() or c.created_by = auth.uid()
      or exists (select 1 from public.appointments a where a.client_id = c.id and a.technician_id = auth.uid())
    )
  ));
$$;

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.appointments enable row level security;
alter table public.quotes enable row level security;
alter table public.activities enable row level security;
alter table public.settings enable row level security;

-- profils
create policy "profils lisibles par l'équipe" on public.profiles for select using (public.is_active_user());
create policy "profils modifiables par l'admin" on public.profiles for update using (public.is_admin());

-- clients
create policy "clients lecture" on public.clients for select using (public.can_see_client(id));
create policy "clients création" on public.clients for insert with check (public.is_active_user() and created_by = auth.uid());
create policy "clients modification" on public.clients for update using (public.can_see_client(id));
create policy "clients suppression" on public.clients for delete using (public.is_admin());

-- rendez-vous
create policy "rdv lecture" on public.appointments for select using (public.is_admin() or technician_id = auth.uid());
create policy "rdv création" on public.appointments for insert with check (public.is_admin());
create policy "rdv modification" on public.appointments for update using (public.is_admin() or technician_id = auth.uid());
create policy "rdv suppression" on public.appointments for delete using (public.is_admin());

-- devis : admin uniquement
create policy "devis admin" on public.quotes for all using (public.is_admin()) with check (public.is_admin());

-- historique
create policy "historique lecture" on public.activities for select using (public.can_see_client(client_id));
create policy "historique création" on public.activities for insert with check (public.can_see_client(client_id) and user_id = auth.uid());
create policy "historique suppression" on public.activities for delete using (public.is_admin() or user_id = auth.uid());

-- réglages
create policy "réglages lecture" on public.settings for select using (public.is_active_user());
create policy "réglages écriture" on public.settings for all using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- Paiements (carte via Stripe, virement, chèque, espèces)
-- =====================================================================
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete set null,
  amount numeric(10, 2) not null check (amount > 0),
  description text not null default '',
  reference text default '',
  method text not null default 'carte' check (method in ('carte', 'virement', 'cheque', 'especes')),
  status text not null default 'en_attente' check (status in ('en_attente', 'paye', 'annule')),
  paid_at timestamptz,
  checkout_url text,
  stripe_session_id text
);
create index on public.payments (client_id);

alter table public.payments enable row level security;

-- Le gérant voit tout ; un technicien voit les encaissements qu'il a créés ou liés à ses rendez-vous.
create policy "paiements lecture" on public.payments for select using (
  public.is_admin() or (public.is_active_user() and (
    created_by = auth.uid()
    or exists (select 1 from public.appointments a where a.id = appointment_id and a.technician_id = auth.uid())
  ))
);
create policy "paiements création" on public.payments for insert with check (
  public.can_see_client(client_id) and created_by = auth.uid() and status = 'en_attente'
);
-- Seul le gérant change un statut à la main (chèque / virement reçu). Les paiements par carte
-- sont validés automatiquement par la fonction « stripe-webhook » (clé serveur, hors de ces règles).
create policy "paiements modification" on public.payments for update using (public.is_admin());
create policy "paiements suppression" on public.payments for delete using (public.is_admin());


-- Formulaire de contact du site → nouveau prospect dans le CRM
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- =====================================================================
-- Les visiteurs du site n'ont AUCUN accès aux tables : ils peuvent seulement appeler
-- cette fonction, qui vérifie les données puis crée la fiche.

create or replace function public.submit_lead(
  p_name text,
  p_email text,
  p_phone text,
  p_city text default '',
  p_message text default '',
  p_honeypot text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_name, '')), 120);
  v_email text := left(lower(trim(coalesce(p_email, ''))), 160);
  v_phone text := left(trim(coalesce(p_phone, '')), 40);
  v_city text := left(trim(coalesce(p_city, '')), 120);
  v_message text := left(trim(coalesce(p_message, '')), 3000);
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_postal text;
  v_client_id uuid;
begin
  -- Robot détecté (champ invisible rempli) : on ne fait rien, sans le signaler.
  if coalesce(p_honeypot, '') <> '' then return; end if;

  if length(v_name) < 2 or length(v_digits) < 9 then
    raise exception 'Nom et téléphone obligatoires';
  end if;

  -- Anti-inondation : pas plus de 30 demandes par heure au total.
  if (select count(*) from public.clients where source = 'Site internet' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Trop de demandes, réessayez plus tard';
  end if;

  -- Code postal saisi dans le champ ville (ex. « 74000 Annecy »).
  v_postal := substring(v_city from '\m(\d{4,5})\M');
  if v_postal is not null then
    v_city := trim(regexp_replace(v_city, '\m' || v_postal || '\M', ''));
  end if;

  -- Déjà connu (même téléphone ou même e-mail) : on ajoute la demande à sa fiche au lieu d'en créer une nouvelle.
  select id into v_client_id from public.clients
  where (length(v_digits) >= 9 and right(regexp_replace(phone, '\D', '', 'g'), 9) = right(v_digits, 9))
     or (v_email <> '' and lower(email) = v_email)
  order by created_at desc
  limit 1;

  if v_client_id is null then
    insert into public.clients (name, email, phone, city, postal_code, country, source, status, notes, created_by)
    values (v_name, v_email, v_phone, v_city, coalesce(v_postal, ''),
            case when v_postal ~ '^\d{4}$' then 'CH' else 'FR' end,
            'Site internet', 'nouveau', v_message, null)
    returning id into v_client_id;
  else
    -- Un ancien prospect perdu qui revient redevient un nouveau prospect.
    update public.clients set status = 'nouveau' where id = v_client_id and status = 'perdu';
  end if;

  insert into public.activities (client_id, user_id, type, content)
  values (v_client_id, null, 'email',
          'Demande via le formulaire du site' || case when v_message <> '' then E' :\n' || v_message else '' end);
end $$;

revoke all on function public.submit_lead(text, text, text, text, text, text) from public;
grant execute on function public.submit_lead(text, text, text, text, text, text) to anon, authenticated;


-- Signature électronique des devis
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- =====================================================================
-- Principe : le gérant dépose le PDF du devis (fait dans Tolteck) et envoie un lien secret au client.
-- Le client n'a accès qu'à CE devis, via le lien, tant qu'il est en signature. Il ne voit rien d'autre.

-- ---------------------------------------------------------------- colonnes des devis
alter table public.quotes
  add column if not exists pdf_path text,
  add column if not exists doc_hash text,
  add column if not exists sign_token uuid unique,
  add column if not exists sign_status text not null default 'aucune',
  add column if not exists sign_sent_at timestamptz,
  add column if not exists sign_expires_at timestamptz,
  add column if not exists signed_at timestamptz,
  add column if not exists signer_name text,
  add column if not exists signature_image text,
  add column if not exists signer_ip text,
  add column if not exists signer_user_agent text;

alter table public.quotes drop constraint if exists quotes_sign_status_check;
alter table public.quotes add constraint quotes_sign_status_check check (sign_status in ('aucune', 'envoye', 'signe'));

-- ---------------------------------------------------------------- stockage des PDF (privé)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('devis', 'devis', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

-- Un fichier est lisible par lien uniquement s'il appartient à un devis envoyé en signature (ou signé).
create or replace function public.quote_file_shared(object_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.quotes q
    where q.pdf_path = object_name and q.sign_status in ('envoye', 'signe')
  );
$$;

drop policy if exists "devis gérant" on storage.objects;
create policy "devis gérant" on storage.objects for all to authenticated
  using (bucket_id = 'devis' and public.is_admin())
  with check (bucket_id = 'devis' and public.is_admin());

drop policy if exists "devis lecture par lien de signature" on storage.objects;
create policy "devis lecture par lien de signature" on storage.objects for select to anon, authenticated
  using (bucket_id = 'devis' and public.quote_file_shared(name));

-- ---------------------------------------------------------------- page de signature : lecture
create or replace function public.get_signing_info(p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'reference', q.reference,
    'amount', q.amount,
    'pdf_path', q.pdf_path,
    'doc_hash', q.doc_hash,
    'status', q.sign_status,
    'expired', coalesce(q.sign_expires_at < now(), false),
    'client_name', c.name,
    'company', (select value from public.settings where key = 'company'),
    'signed_at', q.signed_at,
    'signer_name', q.signer_name,
    'signer_ip', q.signer_ip,
    'signer_user_agent', q.signer_user_agent,
    'signature_image', case when q.sign_status = 'signe' then q.signature_image end
  )
  from public.quotes q
  join public.clients c on c.id = q.client_id
  where q.sign_token = p_token and q.sign_status in ('envoye', 'signe');
$$;

-- ---------------------------------------------------------------- page de signature : signer
create or replace function public.sign_quote(
  p_token uuid,
  p_name text,
  p_signature text,
  p_doc_hash text,
  p_consent boolean
)
returns json language plpgsql security definer set search_path = public as $$
declare
  q public.quotes%rowtype;
  h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  v_name text := left(trim(coalesce(p_name, '')), 120);
  v_ip text := left(trim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), 64);
begin
  select * into q from public.quotes where sign_token = p_token for update;
  if not found or q.sign_status <> 'envoye' then raise exception 'Lien de signature invalide ou devis déjà signé'; end if;
  if q.sign_expires_at < now() then raise exception 'Ce lien de signature a expiré'; end if;
  if not coalesce(p_consent, false) then raise exception 'Veuillez cocher « Bon pour accord »'; end if;
  if length(v_name) < 2 then raise exception 'Veuillez indiquer votre nom'; end if;
  if coalesce(p_signature, '') !~ '^data:image/png;base64,' or length(p_signature) > 400000 then raise exception 'Signature invalide'; end if;
  if p_doc_hash is distinct from q.doc_hash then raise exception 'Le devis a été modifié entre-temps : rechargez la page'; end if;

  update public.quotes set
    sign_status = 'signe', signed_at = now(), signer_name = v_name, signature_image = p_signature,
    signer_ip = v_ip, signer_user_agent = left(coalesce(h ->> 'user-agent', ''), 300), status = 'accepte'
  where id = q.id;

  update public.clients set status = 'client' where id = q.client_id and status <> 'client';

  insert into public.activities (client_id, user_id, type, content)
  values (q.client_id, null, 'statut',
          'Devis ' || coalesce(nullif(q.reference, ''), '') || ' signé électroniquement par ' || v_name || ' — statut : Client');

  return json_build_object('signed_at', now(), 'signer_ip', v_ip);
end $$;

revoke all on function public.get_signing_info(uuid) from public;
revoke all on function public.sign_quote(uuid, text, text, text, boolean) from public;
grant execute on function public.get_signing_info(uuid) to anon, authenticated;
grant execute on function public.sign_quote(uuid, text, text, text, boolean) to anon, authenticated;


-- Mise à jour : rappels, motif de perte, alerte nouveau prospect, CGV à la signature
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------------------------------------------------------------- rappels et motif de perte
alter table public.clients
  add column if not exists next_action_at date,
  add column if not exists next_action_note text default '',
  add column if not exists lost_reason text default '';

-- ---------------------------------------------------------------- CGV signées avec le devis
alter table public.quotes add column if not exists with_cgv boolean not null default false;

-- Les conditions générales de vente (dossier « cgv/ ») sont lisibles par lien : ce sont des documents publics.
drop policy if exists "cgv lecture publique" on storage.objects;
create policy "cgv lecture publique" on storage.objects for select to anon, authenticated
  using (bucket_id = 'devis' and name like 'cgv/%');

create or replace function public.get_signing_info(p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'reference', q.reference,
    'amount', q.amount,
    'pdf_path', q.pdf_path,
    'doc_hash', q.doc_hash,
    'with_cgv', q.with_cgv,
    'status', q.sign_status,
    'expired', coalesce(q.sign_expires_at < now(), false),
    'client_name', c.name,
    'company', (select value from public.settings where key = 'company'),
    'signed_at', q.signed_at,
    'signer_name', q.signer_name,
    'signer_ip', q.signer_ip,
    'signer_user_agent', q.signer_user_agent,
    'signature_image', case when q.sign_status = 'signe' then q.signature_image end
  )
  from public.quotes q
  join public.clients c on c.id = q.client_id
  where q.sign_token = p_token and q.sign_status in ('envoye', 'signe');
$$;

-- ---------------------------------------------------------------- alerte « nouveau prospect » (notification ntfy)
create extension if not exists pg_net with schema extensions;

create or replace function public.submit_lead(
  p_name text,
  p_email text,
  p_phone text,
  p_city text default '',
  p_message text default '',
  p_honeypot text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_name, '')), 120);
  v_email text := left(lower(trim(coalesce(p_email, ''))), 160);
  v_phone text := left(trim(coalesce(p_phone, '')), 40);
  v_city text := left(trim(coalesce(p_city, '')), 120);
  v_message text := left(trim(coalesce(p_message, '')), 3000);
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_postal text;
  v_client_id uuid;
  v_topic text;
begin
  -- Robot détecté (champ invisible rempli) : on ne fait rien, sans le signaler.
  if coalesce(p_honeypot, '') <> '' then return; end if;

  if length(v_name) < 2 or length(v_digits) < 9 then
    raise exception 'Nom et téléphone obligatoires';
  end if;

  -- Anti-inondation : pas plus de 30 demandes par heure au total.
  if (select count(*) from public.clients where source = 'Site internet' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Trop de demandes, réessayez plus tard';
  end if;

  -- Code postal saisi dans le champ ville (ex. « 74000 Annecy »).
  v_postal := substring(v_city from '\m(\d{4,5})\M');
  if v_postal is not null then
    v_city := trim(regexp_replace(v_city, '\m' || v_postal || '\M', ''));
  end if;

  -- Déjà connu (même téléphone ou même e-mail) : on ajoute la demande à sa fiche au lieu d'en créer une nouvelle.
  select id into v_client_id from public.clients
  where (length(v_digits) >= 9 and right(regexp_replace(phone, '\D', '', 'g'), 9) = right(v_digits, 9))
     or (v_email <> '' and lower(email) = v_email)
  order by created_at desc
  limit 1;

  if v_client_id is null then
    insert into public.clients (name, email, phone, city, postal_code, country, source, status, notes, created_by)
    values (v_name, v_email, v_phone, v_city, coalesce(v_postal, ''),
            case when v_postal ~ '^\d{4}$' then 'CH' else 'FR' end,
            'Site internet', 'nouveau', v_message, null)
    returning id into v_client_id;
  else
    -- Un ancien prospect perdu qui revient redevient un nouveau prospect.
    update public.clients set status = 'nouveau' where id = v_client_id and status = 'perdu';
  end if;

  insert into public.activities (client_id, user_id, type, content)
  values (v_client_id, null, 'demande',
          'Demande via le formulaire du site' || case when v_message <> '' then E' :\n' || v_message else '' end);

  -- Notification sur le téléphone du gérant (application ntfy), si un « sujet » est réglé dans le CRM.
  -- Volontairement sans nom ni téléphone : seule la ville transite par le service de notification.
  select value ->> 'ntfy_topic' into v_topic from public.settings where key = 'notify';
  if coalesce(v_topic, '') <> '' then
    begin
      perform net.http_post(
        url := 'https://ntfy.sh',
        body := jsonb_build_object(
          'topic', v_topic,
          'title', 'Nouveau prospect via le site',
          'message', 'Demande de contact' || case when v_city <> '' then ' — ' || v_city else '' end || '. Rappelez vite !',
          'tags', jsonb_build_array('bell'),
          'priority', 4,
          'click', 'https://www.alpes-desembouage.fr/crm/#/clients/' || v_client_id
        )
      );
    exception when others then null; -- une panne de notification ne doit jamais bloquer la demande
    end;
  end if;
end $$;

-- Les demandes déjà reçues du site ne comptent pas comme un contact de votre part.
update public.activities set type = 'demande' where type = 'email' and content like 'Demande via le formulaire du site%';

revoke all on function public.submit_lead(text, text, text, text, text, text) from public;
grant execute on function public.submit_lead(text, text, text, text, text, text) to anon, authenticated;


-- Création des devis dans le CRM (lignes, totaux, brouillons, numérotation automatique)
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- Conseil : fermez le CRM (ordinateur et téléphone) pendant l'exécution.
-- =====================================================================

alter table public.quotes
  add column if not exists title text default '',
  add column if not exists lines jsonb,
  add column if not exists project_address text default '',
  add column if not exists issue_date date,
  add column if not exists valid_until date,
  add column if not exists total_ht numeric(10, 2),
  add column if not exists total_tva numeric(10, 2);

alter table public.quotes drop constraint if exists quotes_status_check;
alter table public.quotes add constraint quotes_status_check check (status in ('brouillon', 'envoye', 'accepte', 'refuse'));

-- ---------------------------------------------------------------- numérotation : DEV-AAAA/MM-0241, 0242…
create table if not exists public.counters (
  key text primary key,
  value integer not null
);
alter table public.counters enable row level security; -- aucun accès direct : uniquement via les fonctions ci-dessous

-- Dernier numéro utilisé dans Tolteck : DEV-2026/10-0240 → le CRM continue à 0241.
insert into public.counters (key, value) values ('devis', 240) on conflict (key) do nothing;

create or replace function public.next_quote_reference()
returns text language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Réservé au gérant'; end if;
  update public.counters set value = value + 1 where key = 'devis' returning value into n;
  return 'DEV-' || to_char(now() at time zone 'Europe/Paris', 'YYYY/MM') || '-' || lpad(n::text, 4, '0');
end $$;

-- Lire / corriger le compteur depuis les Réglages du CRM (gérant uniquement).
create or replace function public.get_quote_counter()
returns integer language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then (select value from public.counters where key = 'devis') end;
$$;

create or replace function public.set_quote_counter(p_value integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé au gérant'; end if;
  if p_value < 0 then raise exception 'Numéro invalide'; end if;
  update public.counters set value = p_value where key = 'devis';
end $$;

revoke all on function public.next_quote_reference() from public;
revoke all on function public.get_quote_counter() from public;
revoke all on function public.set_quote_counter(integer) from public;
grant execute on function public.next_quote_reference() to authenticated;
grant execute on function public.get_quote_counter() to authenticated;
grant execute on function public.set_quote_counter(integer) to authenticated;


-- Droit de rétractation : demande d'intervention anticipée enregistrée à la signature
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- Conseil : fermez le CRM (ordinateur et téléphone) pendant l'exécution.
-- =====================================================================

alter table public.quotes add column if not exists early_start boolean not null default false;

create or replace function public.get_signing_info(p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'reference', q.reference,
    'amount', q.amount,
    'pdf_path', q.pdf_path,
    'doc_hash', q.doc_hash,
    'with_cgv', q.with_cgv,
    'early_start', q.early_start,
    'status', q.sign_status,
    'expired', coalesce(q.sign_expires_at < now(), false),
    'client_name', c.name,
    'company', (select value from public.settings where key = 'company'),
    'signed_at', q.signed_at,
    'signer_name', q.signer_name,
    'signer_ip', q.signer_ip,
    'signer_user_agent', q.signer_user_agent,
    'signature_image', case when q.sign_status = 'signe' then q.signature_image end
  )
  from public.quotes q
  join public.clients c on c.id = q.client_id
  where q.sign_token = p_token and q.sign_status in ('envoye', 'signe');
$$;

-- Nouvelle version de la signature (un paramètre de plus) : on remplace l'ancienne.
drop function if exists public.sign_quote(uuid, text, text, text, boolean);

create or replace function public.sign_quote(
  p_token uuid,
  p_name text,
  p_signature text,
  p_doc_hash text,
  p_consent boolean,
  p_early_start boolean default false
)
returns json language plpgsql security definer set search_path = public as $$
declare
  q public.quotes%rowtype;
  h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  v_name text := left(trim(coalesce(p_name, '')), 120);
  v_ip text := left(trim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), 64);
begin
  select * into q from public.quotes where sign_token = p_token for update;
  if not found or q.sign_status <> 'envoye' then raise exception 'Lien de signature invalide ou devis déjà signé'; end if;
  if q.sign_expires_at < now() then raise exception 'Ce lien de signature a expiré'; end if;
  if not coalesce(p_consent, false) then raise exception 'Veuillez cocher « Bon pour accord »'; end if;
  if length(v_name) < 2 then raise exception 'Veuillez indiquer votre nom'; end if;
  if coalesce(p_signature, '') !~ '^data:image/png;base64,' or length(p_signature) > 400000 then raise exception 'Signature invalide'; end if;
  if p_doc_hash is distinct from q.doc_hash then raise exception 'Le devis a été modifié entre-temps : rechargez la page'; end if;

  update public.quotes set
    sign_status = 'signe', signed_at = now(), signer_name = v_name, signature_image = p_signature,
    signer_ip = v_ip, signer_user_agent = left(coalesce(h ->> 'user-agent', ''), 300), status = 'accepte',
    early_start = coalesce(p_early_start, false)
  where id = q.id;

  update public.clients set status = 'client' where id = q.client_id and status <> 'client';

  insert into public.activities (client_id, user_id, type, content)
  values (q.client_id, null, 'statut',
          'Devis ' || coalesce(nullif(q.reference, ''), '') || ' signé électroniquement par ' || v_name || ' — statut : Client' ||
          case when coalesce(p_early_start, false) then ' — intervention avant la fin du délai de rétractation demandée'
               else ' — délai de rétractation : 14 jours' end);

  return json_build_object('signed_at', now(), 'signer_ip', v_ip);
end $$;

revoke all on function public.sign_quote(uuid, text, text, text, boolean, boolean) from public;
grant execute on function public.sign_quote(uuid, text, text, text, boolean, boolean) to anon, authenticated;


-- (mise à jour : statut RDV confirmé + notifications de devis signé)
-- Mise à jour : délai de rétractation, statut « RDV confirmé », notifications de devis signé
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- Conseil : fermez le CRM (ordinateur et téléphone) pendant l'exécution.
-- =====================================================================

-- ---------------------------------------------------------------- statut « RDV confirmé »
alter table public.clients drop constraint if exists clients_status_check;
alter table public.clients add constraint clients_status_check
  check (status in ('nouveau', 'contacte', 'devis', 'rdv', 'client', 'perdu', 'indesirable'));

-- ---------------------------------------------------------------- demande d'intervention anticipée
alter table public.quotes add column if not exists early_start boolean not null default false;

create or replace function public.get_signing_info(p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'reference', q.reference,
    'amount', q.amount,
    'pdf_path', q.pdf_path,
    'doc_hash', q.doc_hash,
    'with_cgv', q.with_cgv,
    'early_start', q.early_start,
    'status', q.sign_status,
    'expired', coalesce(q.sign_expires_at < now(), false),
    'client_name', c.name,
    'company', (select value from public.settings where key = 'company'),
    'signed_at', q.signed_at,
    'signer_name', q.signer_name,
    'signer_ip', q.signer_ip,
    'signer_user_agent', q.signer_user_agent,
    'signature_image', case when q.sign_status = 'signe' then q.signature_image end
  )
  from public.quotes q
  join public.clients c on c.id = q.client_id
  where q.sign_token = p_token and q.sign_status in ('envoye', 'signe');
$$;

-- ---------------------------------------------------------------- signature (+ notifications au gérant)
drop function if exists public.sign_quote(uuid, text, text, text, boolean);

create extension if not exists pg_net with schema extensions;

create or replace function public.sign_quote(
  p_token uuid,
  p_name text,
  p_signature text,
  p_doc_hash text,
  p_consent boolean,
  p_early_start boolean default false
)
returns json language plpgsql security definer set search_path = public as $$
declare
  q public.quotes%rowtype;
  h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  v_name text := left(trim(coalesce(p_name, '')), 120);
  v_ip text := left(trim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), 64);
  v_client text;
  v_amount text;
  v_topic text;
  v_mail jsonb;
  v_owner text;
  v_deadline text;
begin
  select * into q from public.quotes where sign_token = p_token for update;
  if not found or q.sign_status <> 'envoye' then raise exception 'Lien de signature invalide ou devis déjà signé'; end if;
  if q.sign_expires_at < now() then raise exception 'Ce lien de signature a expiré'; end if;
  if not coalesce(p_consent, false) then raise exception 'Veuillez cocher « Bon pour accord »'; end if;
  if length(v_name) < 2 then raise exception 'Veuillez indiquer votre nom'; end if;
  if coalesce(p_signature, '') !~ '^data:image/png;base64,' or length(p_signature) > 400000 then raise exception 'Signature invalide'; end if;
  if p_doc_hash is distinct from q.doc_hash then raise exception 'Le devis a été modifié entre-temps : rechargez la page'; end if;

  update public.quotes set
    sign_status = 'signe', signed_at = now(), signer_name = v_name, signature_image = p_signature,
    signer_ip = v_ip, signer_user_agent = left(coalesce(h ->> 'user-agent', ''), 300), status = 'accepte',
    early_start = coalesce(p_early_start, false)
  where id = q.id;

  update public.clients set status = 'client' where id = q.client_id and status <> 'client';

  insert into public.activities (client_id, user_id, type, content)
  values (q.client_id, null, 'statut',
          'Devis ' || coalesce(nullif(q.reference, ''), '') || ' signé électroniquement par ' || v_name || ' — statut : Client' ||
          case when coalesce(p_early_start, false) then ' — intervention avant la fin du délai de rétractation demandée'
               else ' — délai de rétractation : 14 jours' end);

  -- Notifications au gérant (une panne d'envoi ne doit jamais bloquer la signature)
  select name into v_client from public.clients where id = q.client_id;
  v_amount := coalesce(replace(to_char(q.amount, 'FM999999990.00'), '.', ',') || ' €', '');
  v_deadline := to_char((now() at time zone 'Europe/Paris') + interval '14 days', 'DD/MM/YYYY');

  -- 1) Notification téléphone (ntfy) : sans le nom du client, par discrétion
  select value ->> 'ntfy_topic' into v_topic from public.settings where key = 'notify';
  if coalesce(v_topic, '') <> '' then
    begin
      perform net.http_post(
        url := 'https://ntfy.sh',
        body := jsonb_build_object(
          'topic', v_topic,
          'title', 'Devis signé',
          'message', 'Le devis ' || coalesce(q.reference, '') || ' (' || v_amount || ') vient d''être signé.',
          'tags', jsonb_build_array('white_check_mark'),
          'priority', 4,
          'click', 'https://www.alpes-desembouage.fr/crm/#/clients/' || q.client_id
        )
      );
    exception when others then null;
    end;
  end if;

  -- 2) E-mail au gérant, envoyé par son propre script Google (Réglages → Envoi des e-mails)
  select value into v_mail from public.settings where key = 'email';
  select coalesce(nullif(value ->> 'email', ''), 'alpesdesembouage@gmail.com') into v_owner from public.settings where key = 'company';
  v_owner := coalesce(v_owner, 'alpesdesembouage@gmail.com');
  if coalesce(v_mail ->> 'script_url', '') <> '' and coalesce(v_mail ->> 'secret', '') <> '' then
    begin
      perform net.http_post(
        url := v_mail ->> 'script_url',
        body := jsonb_build_object(
          'secret', v_mail ->> 'secret',
          'to', v_owner,
          'fromName', 'CRM Alpes Désembouage',
          'subject', 'Devis ' || coalesce(q.reference, '') || ' signé par ' || coalesce(v_client, v_name),
          'text', 'Bonne nouvelle : le devis ' || coalesce(q.reference, '') || ' vient d''être signé électroniquement.' || E'\n\n' ||
                  'Client : ' || coalesce(v_client, '') || E'\n' ||
                  'Signataire : ' || v_name || E'\n' ||
                  'Montant : ' || v_amount || ' TTC' || E'\n' ||
                  'Signé le : ' || to_char(now() at time zone 'Europe/Paris', 'DD/MM/YYYY à HH24:MI') || E'\n' ||
                  case when coalesce(p_early_start, false)
                       then 'Intervention anticipée : demandée par le client (vous pouvez intervenir avant le ' || v_deadline || ').'
                       else 'Délai de rétractation : jusqu''au ' || v_deadline || ' — planifiez l''intervention après cette date.' end || E'\n\n' ||
                  'Ouvrir la fiche dans le CRM : https://www.alpes-desembouage.fr/crm/#/clients/' || q.client_id
        )
      );
    exception when others then null;
    end;
  end if;

  return json_build_object('signed_at', now(), 'signer_ip', v_ip);
end $$;

revoke all on function public.sign_quote(uuid, text, text, text, boolean, boolean) from public;
grant execute on function public.sign_quote(uuid, text, text, text, boolean, boolean) to anon, authenticated;


-- Synchronisation des rendez-vous avec le calendrier Google / iPhone
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- Conseil : fermez le CRM (ordinateur et téléphone) pendant l'exécution.
-- =====================================================================
alter table public.appointments
  add column if not exists gcal_event_id text,
  add column if not exists gcal_synced_at timestamptz;


-- Factures et avoirs
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- Conseil : fermez le CRM (ordinateur et téléphone) pendant l'exécution.
-- =====================================================================
-- Règles appliquées par la base elle-même :
--   • numérotation continue et chronologique, attribuée à l'émission (FAC-2026-0001, AV-2026-0001) ;
--   • une facture émise ne peut plus être modifiée ni supprimée (on corrige par un avoir) ;
--   • les coordonnées du client sont figées dans la facture (elle reste valable même si la fiche change).

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  client_id uuid references public.clients (id) on delete set null,
  quote_id uuid references public.quotes (id) on delete set null,
  kind text not null default 'facture' check (kind in ('facture', 'avoir')),
  ref_invoice_id uuid references public.invoices (id) on delete set null,
  number text unique,
  status text not null default 'brouillon' check (status in ('brouillon', 'emise', 'payee', 'annulee')),
  title text default '',
  lines jsonb,
  project_address text default '',
  client_snapshot jsonb,
  issue_date date,
  service_date date,
  due_date date,
  total_ht numeric(10, 2),
  total_tva numeric(10, 2),
  total_ttc numeric(10, 2),
  notes text default '',
  pdf_path text,
  paid_at date,
  payment_method text,
  sent_at timestamptz
);
create index if not exists invoices_client_idx on public.invoices (client_id);

alter table public.invoices enable row level security;
drop policy if exists "factures gérant" on public.invoices;
create policy "factures gérant" on public.invoices for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- verrouillage après émission
create or replace function public.invoices_lock()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'brouillon' then raise exception 'Une facture émise ne peut pas être supprimée : faites un avoir.'; end if;
    return old;
  end if;
  if old.status <> 'brouillon' and (
       new.number is distinct from old.number or new.kind is distinct from old.kind or new.lines is distinct from old.lines
    or new.total_ht is distinct from old.total_ht or new.total_tva is distinct from old.total_tva or new.total_ttc is distinct from old.total_ttc
    or new.issue_date is distinct from old.issue_date or new.service_date is distinct from old.service_date
    or new.client_snapshot is distinct from old.client_snapshot or new.title is distinct from old.title
    or new.ref_invoice_id is distinct from old.ref_invoice_id or new.status = 'brouillon'
    or (old.pdf_path is not null and new.pdf_path is distinct from old.pdf_path)
  ) then
    raise exception 'Une facture émise ne peut plus être modifiée : faites un avoir.';
  end if;
  return new;
end $$;

drop trigger if exists invoices_lock_upd on public.invoices;
drop trigger if exists invoices_lock_del on public.invoices;
create trigger invoices_lock_upd before update on public.invoices for each row execute function public.invoices_lock();
create trigger invoices_lock_del before delete on public.invoices for each row execute function public.invoices_lock();

-- ---------------------------------------------------------------- numérotation
insert into public.counters (key, value) values ('facture', 0), ('avoir', 0) on conflict (key) do nothing;

-- Émet une facture ou un avoir : attribue le numéro suivant et fige le document.
create or replace function public.issue_invoice(p_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  inv public.invoices%rowtype;
  n integer;
  v_number text;
  v_date date := (now() at time zone 'Europe/Paris')::date;
begin
  if not public.is_admin() then raise exception 'Réservé au gérant'; end if;
  select * into inv from public.invoices where id = p_id for update;
  if not found then raise exception 'Facture introuvable'; end if;
  if inv.status <> 'brouillon' then raise exception 'Cette facture est déjà émise'; end if;
  if inv.lines is null or jsonb_array_length(inv.lines) = 0 then raise exception 'La facture ne contient aucune ligne'; end if;

  update public.counters set value = value + 1 where key = inv.kind returning value into n;
  v_number := case when inv.kind = 'avoir' then 'AV-' else 'FAC-' end || to_char(v_date, 'YYYY') || '-' || lpad(n::text, 4, '0');

  update public.invoices set
    number = v_number,
    status = case when inv.kind = 'facture' and inv.paid_at is not null then 'payee' else 'emise' end,
    issue_date = v_date,
    due_date = coalesce(inv.due_date, v_date)
  where id = p_id;

  -- Avoir total : la facture d'origine passe en « annulée »
  if inv.kind = 'avoir' and inv.ref_invoice_id is not null then
    update public.invoices f set status = 'annulee'
    where f.id = inv.ref_invoice_id and f.status in ('emise', 'payee') and abs(f.total_ttc + inv.total_ttc) < 0.01;
  end if;

  return json_build_object('number', v_number, 'issue_date', v_date);
end $$;

create or replace function public.get_counter(p_key text)
returns integer language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then (select value from public.counters where key = p_key) end;
$$;

create or replace function public.set_counter(p_key text, p_value integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé au gérant'; end if;
  if p_value < 0 or p_key not in ('devis', 'facture', 'avoir') then raise exception 'Valeur invalide'; end if;
  update public.counters set value = p_value where key = p_key;
end $$;

revoke all on function public.issue_invoice(uuid) from public;
revoke all on function public.get_counter(text) from public;
revoke all on function public.set_counter(text, integer) from public;
grant execute on function public.issue_invoice(uuid) to authenticated;
grant execute on function public.get_counter(text) to authenticated;
grant execute on function public.set_counter(text, integer) to authenticated;


-- (prospects Facebook / Instagram)
-- Prospects des publicités Facebook / Instagram (via Make.com) : même fonction que le formulaire
-- du site, avec en plus la « source » du prospect.
-- =====================================================================
drop function if exists public.submit_lead(text, text, text, text, text, text);

create or replace function public.submit_lead(
  p_name text,
  p_email text,
  p_phone text,
  p_city text default '',
  p_message text default '',
  p_honeypot text default '',
  p_source text default 'Site internet'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_name, '')), 120);
  v_email text := left(lower(trim(coalesce(p_email, ''))), 160);
  v_phone text := left(trim(coalesce(p_phone, '')), 40);
  v_city text := left(trim(coalesce(p_city, '')), 120);
  v_message text := left(trim(coalesce(p_message, '')), 3000);
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_source text := case when p_source in ('Site internet', 'Facebook / Instagram (publicité)') then p_source else 'Site internet' end;
  v_postal text;
  v_client_id uuid;
  v_topic text;
begin
  -- Robot détecté (champ invisible rempli) : on ne fait rien, sans le signaler.
  if coalesce(p_honeypot, '') <> '' then return; end if;

  if length(v_name) < 2 or (length(v_digits) < 9 and v_email = '') then
    raise exception 'Nom et téléphone (ou e-mail) obligatoires';
  end if;

  -- Anti-inondation : pas plus de 60 demandes par heure et par source.
  if (select count(*) from public.clients where source = v_source and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Trop de demandes, réessayez plus tard';
  end if;

  -- Code postal saisi dans le champ ville (ex. « 74000 Annecy »).
  v_postal := substring(v_city from '\m(\d{4,5})\M');
  if v_postal is not null then
    v_city := trim(regexp_replace(v_city, '\m' || v_postal || '\M', ''));
  end if;

  -- Déjà connu (même téléphone ou même e-mail) : on ajoute la demande à sa fiche au lieu d'en créer une nouvelle.
  select id into v_client_id from public.clients
  where (length(v_digits) >= 9 and right(regexp_replace(phone, '\D', '', 'g'), 9) = right(v_digits, 9))
     or (v_email <> '' and lower(email) = v_email)
  order by created_at desc
  limit 1;

  if v_client_id is null then
    insert into public.clients (name, email, phone, city, postal_code, country, source, status, notes, created_by)
    values (v_name, v_email, v_phone, v_city, coalesce(v_postal, ''),
            case when v_postal ~ '^\d{4}$' then 'CH' else 'FR' end,
            v_source, 'nouveau', v_message, null)
    returning id into v_client_id;
  else
    update public.clients set status = 'nouveau' where id = v_client_id and status = 'perdu';
  end if;

  insert into public.activities (client_id, user_id, type, content)
  values (v_client_id, null, 'demande',
          'Demande via ' || case when v_source = 'Site internet' then 'le formulaire du site' else 'une publicité Facebook / Instagram' end ||
          case when v_message <> '' then E' :\n' || v_message else '' end);

  -- Notification sur le téléphone du gérant (ntfy) : seule la ville et la source transitent.
  select value ->> 'ntfy_topic' into v_topic from public.settings where key = 'notify';
  if coalesce(v_topic, '') <> '' then
    begin
      perform net.http_post(
        url := 'https://ntfy.sh',
        body := jsonb_build_object(
          'topic', v_topic,
          'title', case when v_source = 'Site internet' then 'Nouveau prospect via le site' else 'Nouveau prospect Facebook / Instagram' end,
          'message', 'Demande de contact' || case when v_city <> '' then ' — ' || v_city else '' end || '. Rappelez vite !',
          'tags', jsonb_build_array('bell'),
          'priority', 4,
          'click', 'https://www.alpes-desembouage.fr/crm/#/clients/' || v_client_id
        )
      );
    exception when others then null;
    end;
  end if;
end $$;

revoke all on function public.submit_lead(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_lead(text, text, text, text, text, text, text) to anon, authenticated;


-- Publicité : dépenses Google Ads (script automatique) / Facebook, et origine des prospects
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- Conseil : fermez le CRM (ordinateur et téléphone) pendant l'exécution.
-- =====================================================================

-- ---------------------------------------------------------------- statistiques publicitaires par jour
create table if not exists public.ad_stats (
  day date not null,
  platform text not null check (platform in ('google', 'facebook')),
  campaign text not null default '',
  clicks integer not null default 0,
  impressions integer not null default 0,
  cost numeric(10, 2) not null default 0,
  conversions numeric(10, 2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (day, platform, campaign)
);
alter table public.ad_stats enable row level security;
drop policy if exists "pub gérant" on public.ad_stats;
create policy "pub gérant" on public.ad_stats for all using (public.is_admin()) with check (public.is_admin());

-- Réception des chiffres envoyés chaque nuit par le script Google Ads (protégé par une clé secrète,
-- générée dans le CRM : Réglages → Publicité).
create or replace function public.ads_upsert(p_secret text, p_platform text, p_rows jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_secret text;
  r jsonb;
  n integer := 0;
begin
  select value ->> 'secret' into v_secret from public.settings where key = 'ads';
  if coalesce(v_secret, '') = '' or p_secret is distinct from v_secret then raise exception 'Clé incorrecte'; end if;
  if p_platform not in ('google', 'facebook') then raise exception 'Plateforme inconnue'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Données invalides'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into public.ad_stats (day, platform, campaign, clicks, impressions, cost, conversions, updated_at)
    values ((r ->> 'day')::date, p_platform, left(coalesce(r ->> 'campaign', ''), 200),
            coalesce((r ->> 'clicks')::integer, 0), coalesce((r ->> 'impressions')::integer, 0),
            coalesce((r ->> 'cost')::numeric, 0), coalesce((r ->> 'conversions')::numeric, 0), now())
    on conflict (day, platform, campaign) do update set
      clicks = excluded.clicks, impressions = excluded.impressions, cost = excluded.cost,
      conversions = excluded.conversions, updated_at = now();
    n := n + 1;
  end loop;
  return json_build_object('ok', true, 'rows', n);
end $$;

revoke all on function public.ads_upsert(text, text, jsonb) from public;
grant execute on function public.ads_upsert(text, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------- origine des prospects
-- « google-ads », « google » (recherche gratuite), « facebook », « direct »… (déterminée par le site)
alter table public.clients add column if not exists acquisition text default '';

drop function if exists public.submit_lead(text, text, text, text, text, text, text);

create or replace function public.submit_lead(
  p_name text,
  p_email text,
  p_phone text,
  p_city text default '',
  p_message text default '',
  p_honeypot text default '',
  p_source text default 'Site internet',
  p_channel text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_name, '')), 120);
  v_email text := left(lower(trim(coalesce(p_email, ''))), 160);
  v_phone text := left(trim(coalesce(p_phone, '')), 40);
  v_city text := left(trim(coalesce(p_city, '')), 120);
  v_message text := left(trim(coalesce(p_message, '')), 3000);
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_source text := case when p_source in ('Site internet', 'Facebook / Instagram (publicité)') then p_source else 'Site internet' end;
  v_channel text := left(regexp_replace(lower(coalesce(p_channel, '')), '[^a-z0-9.-]', '', 'g'), 40);
  v_postal text;
  v_client_id uuid;
  v_topic text;
begin
  if coalesce(p_honeypot, '') <> '' then return; end if;

  if length(v_name) < 2 or (length(v_digits) < 9 and v_email = '') then
    raise exception 'Nom et téléphone (ou e-mail) obligatoires';
  end if;

  if (select count(*) from public.clients where source = v_source and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Trop de demandes, réessayez plus tard';
  end if;

  if v_source <> 'Site internet' and v_channel = '' then v_channel := 'facebook-ads'; end if;

  v_postal := substring(v_city from '\m(\d{4,5})\M');
  if v_postal is not null then
    v_city := trim(regexp_replace(v_city, '\m' || v_postal || '\M', ''));
  end if;

  select id into v_client_id from public.clients
  where (length(v_digits) >= 9 and right(regexp_replace(phone, '\D', '', 'g'), 9) = right(v_digits, 9))
     or (v_email <> '' and lower(email) = v_email)
  order by created_at desc
  limit 1;

  if v_client_id is null then
    insert into public.clients (name, email, phone, city, postal_code, country, source, acquisition, status, notes, created_by)
    values (v_name, v_email, v_phone, v_city, coalesce(v_postal, ''),
            case when v_postal ~ '^\d{4}$' then 'CH' else 'FR' end,
            v_source, v_channel, 'nouveau', v_message, null)
    returning id into v_client_id;
  else
    update public.clients set status = 'nouveau' where id = v_client_id and status = 'perdu';
    update public.clients set acquisition = v_channel where id = v_client_id and coalesce(acquisition, '') = '' and v_channel <> '';
  end if;

  insert into public.activities (client_id, user_id, type, content)
  values (v_client_id, null, 'demande',
          'Demande via ' || case when v_source = 'Site internet' then 'le formulaire du site' else 'une publicité Facebook / Instagram' end ||
          case when v_channel = 'google-ads' then ' (venu d''une publicité Google Ads)' else '' end ||
          case when v_message <> '' then E' :\n' || v_message else '' end);

  select value ->> 'ntfy_topic' into v_topic from public.settings where key = 'notify';
  if coalesce(v_topic, '') <> '' then
    begin
      perform net.http_post(
        url := 'https://ntfy.sh',
        body := jsonb_build_object(
          'topic', v_topic,
          'title', case when v_source <> 'Site internet' then 'Nouveau prospect Facebook / Instagram'
                        when v_channel = 'google-ads' then 'Nouveau prospect Google Ads'
                        else 'Nouveau prospect via le site' end,
          'message', 'Demande de contact' || case when v_city <> '' then ' — ' || v_city else '' end || '. Rappelez vite !',
          'tags', jsonb_build_array('bell'),
          'priority', 4,
          'click', 'https://www.alpes-desembouage.fr/crm/#/clients/' || v_client_id
        )
      );
    exception when others then null;
    end;
  end if;
end $$;

revoke all on function public.submit_lead(text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_lead(text, text, text, text, text, text, text, text) to anon, authenticated;


-- Sauvegarde hebdomadaire du CRM (copie complète vers le Google Drive du gérant)
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- =====================================================================

-- Coffre privé : aucune règle d'accès, donc lisible uniquement par les fonctions ci-dessous.
create table if not exists public.private_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table public.private_settings enable row level security;

-- Le gérant enregistre la clé de sauvegarde (générée dans le CRM, recopiée dans le script Google).
create or replace function public.set_backup_secret(p_secret text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Réservé au gérant'; end if;
  if length(coalesce(p_secret, '')) < 32 then raise exception 'Clé trop courte'; end if;
  insert into public.private_settings (key, value, updated_at) values ('backup_secret', p_secret, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

-- Date de la dernière sauvegarde (affichée dans le CRM)
create or replace function public.backup_status()
returns json language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then json_build_object(
    'has_secret', exists (select 1 from public.private_settings where key = 'backup_secret'),
    'last_backup', (select value from public.private_settings where key = 'last_backup')
  ) end;
$$;

-- Export complet, appelé chaque semaine par le script Google (protégé par la clé)
create or replace function public.backup_export(p_secret text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_secret text;
  v_out json;
begin
  select value into v_secret from public.private_settings where key = 'backup_secret';
  if coalesce(v_secret, '') = '' or p_secret is distinct from v_secret then raise exception 'Clé incorrecte'; end if;

  select json_build_object(
    'exported_at', now(),
    'version', 1,
    'profiles', (select coalesce(json_agg(t), '[]') from public.profiles t),
    'clients', (select coalesce(json_agg(t), '[]') from public.clients t),
    'activities', (select coalesce(json_agg(t), '[]') from public.activities t),
    'quotes', (select coalesce(json_agg(t), '[]') from public.quotes t),
    'appointments', (select coalesce(json_agg(t), '[]') from public.appointments t),
    'payments', (select coalesce(json_agg(t), '[]') from public.payments t),
    'invoices', (select coalesce(json_agg(t), '[]') from public.invoices t),
    'ad_stats', (select coalesce(json_agg(t), '[]') from public.ad_stats t),
    'settings', (select coalesce(json_agg(t), '[]') from public.settings t),
    'counters', (select coalesce(json_agg(t), '[]') from public.counters t)
  ) into v_out;

  insert into public.private_settings (key, value, updated_at) values ('last_backup', now()::text, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return v_out;
end $$;

revoke all on function public.set_backup_secret(text) from public;
revoke all on function public.backup_status() from public;
revoke all on function public.backup_export(text) from public;
grant execute on function public.set_backup_secret(text) to authenticated;
grant execute on function public.backup_status() to authenticated;
grant execute on function public.backup_export(text) to anon, authenticated;

-- =====================================================================
-- Nombre de boucles de plancher chauffant sur la fiche client
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- Conseil : fermez le CRM (ordinateur et téléphone) pendant l'exécution.
-- =====================================================================
alter table public.clients add column if not exists loops_count integer;

-- =====================================================================
-- Nouveau statut « Client terminé » (facture payée)
-- À coller une fois dans Supabase > SQL Editor > New query > Run
-- Conseil : fermez le CRM (ordinateur et téléphone) pendant l'exécution.
-- =====================================================================
alter table public.clients drop constraint if exists clients_status_check;
alter table public.clients add constraint clients_status_check
  check (status in ('nouveau', 'contacte', 'devis', 'rdv', 'client', 'termine', 'perdu', 'indesirable'));

-- Clients déjà payés : passent directement en « Client terminé »
update public.clients c set status = 'termine'
  where c.status = 'client' and exists (select 1 from public.invoices i where i.client_id = c.id and i.status = 'payee');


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
