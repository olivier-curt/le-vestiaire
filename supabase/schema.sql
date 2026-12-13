-- Schéma Supabase de Le Vestiaire. Rejouable : ne crée que ce qui manque.
--
--   competitions ─┐
--   equipes ──────┼── matchs ── compos ── joueurs_compo ── joueurs ── carrieres ── equipes
--
-- Un match (finale, demi, match de poule…) a 0, 1 ou 2 compos (une par équipe saisie).

create table if not exists competitions (
  id    bigint generated always as identity primary key,
  code  text not null unique,                       -- 'ldc', 'cdm', 'euro'…
  nom   text not null,
  type  text not null check (type in ('club','selection'))
);

-- Clubs et sélections nationales.
create table if not exists equipes (
  id        bigint generated always as identity primary key,
  nom       text not null unique,
  type      text not null check (type in ('club','selection')),
  pays      text not null,
  couleur1  text check (couleur1 ~ '^#[0-9a-f]{6}$'),
  couleur2  text check (couleur2 ~ '^#[0-9a-f]{6}$'),
  alias     text[] not null default '{}'
);

-- Tous les joueurs : ceux du quiz Carrière et ceux des compos.
-- Nationalité, poste et notoriété peuvent rester vides tant qu'ils ne sont pas vérifiés.
create table if not exists joueurs (
  id           bigint generated always as identity primary key,
  nom          text not null unique,
  nationalite  text,
  notoriete    smallint check (notoriete between 1 and 3),  -- 1 star, 2 connu, 3 peu connu
  poste        text check (poste in ('Gardien','Défenseur','Milieu','Attaquant')),
  alias        text[] not null default '{}'
);

-- Clubs d'un joueur, dans l'ordre (ordre 1 = premier club pro).
-- Le quiz Carrière ne prend que les joueurs qui ont au moins une ligne ici.
create table if not exists carrieres (
  joueur_id  bigint not null references joueurs(id) on delete cascade,
  ordre      smallint not null check (ordre >= 1),
  equipe_id  bigint not null references equipes(id),
  primary key (joueur_id, ordre)
);

create table if not exists matchs (
  id              bigint generated always as identity primary key,
  competition_id  bigint not null references competitions(id),
  annee           smallint not null,
  tour            text not null check (tour in ('finale','petite finale','demi-finale','quart de finale',
                    'huitième de finale','seizième de finale','barrage','poules','tour préliminaire','amical')),
  date            date,
  lieu            text,
  equipe1_id      bigint not null references equipes(id),
  equipe2_id      bigint not null references equipes(id),
  buts1           smallint not null check (buts1 >= 0),  -- score à la fin du jeu (prolongation comprise)
  buts2           smallint not null check (buts2 >= 0),
  prolongation    boolean not null default false,
  tab1            smallint check (tab1 >= 0),            -- tirs au but, si séance
  tab2            smallint check (tab2 >= 0),
  remarque        text,                                  -- ex. 'but en or'
  check (equipe1_id <> equipe2_id),
  check ((tab1 is null) = (tab2 is null)),
  unique (competition_id, annee, tour, equipe1_id, equipe2_id)
);

-- La compo d'une équipe pour un match.
create table if not exists compos (
  id               bigint generated always as identity primary key,
  match_id         bigint not null references matchs(id) on delete cascade,
  equipe_id        bigint not null references equipes(id),
  niveau           smallint not null check (niveau between 1 and 3),
  systeme          text not null,
  maillot_couleur  text not null,
  maillot_texte    text not null,
  unique (match_id, equipe_id)
);

-- Les 11 joueurs d'une compo, de droite à gauche dans l'ordre du système.
create table if not exists joueurs_compo (
  compo_id   bigint not null references compos(id) on delete cascade,
  position   smallint not null check (position between 1 and 11),
  joueur_id  bigint not null references joueurs(id),
  primary key (compo_id, position),
  unique (compo_id, joueur_id)
);

create index if not exists carrieres_equipe_idx     on carrieres(equipe_id);
create index if not exists matchs_equipe1_idx       on matchs(equipe1_id);
create index if not exists matchs_equipe2_idx       on matchs(equipe2_id);
create index if not exists compos_equipe_idx        on compos(equipe_id);
create index if not exists joueurs_compo_joueur_idx on joueurs_compo(joueur_id);

-- Une compo doit être celle d'une des deux équipes du match.
create or replace function compos_equipe_du_match() returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from matchs m where m.id = new.match_id
                 and new.equipe_id in (m.equipe1_id, m.equipe2_id)) then
    raise exception 'compo : l''équipe % ne joue pas le match %', new.equipe_id, new.match_id;
  end if;
  return new;
end $$;

drop trigger if exists compos_equipe_du_match on compos;
create trigger compos_equipe_du_match before insert or update on compos
  for each row execute function compos_equipe_du_match();

-- Lecture publique (clé anon), écriture réservée à la clé service_role.
do $$
declare t text;
begin
  foreach t in array array['competitions','equipes','joueurs','carrieres','matchs','compos','joueurs_compo'] loop
    execute format('alter table %I enable row level security', t);
    if not exists (select 1 from pg_policies where tablename = t and policyname = 'lecture publique') then
      execute format('create policy "lecture publique" on %I for select using (true)', t);
    end if;
  end loop;
end $$;
