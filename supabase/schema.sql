-- Schéma Supabase de Le Vestiaire.
-- Rejouable : ne crée que ce qui manque.

create table if not exists clubs (
  id        bigint generated always as identity primary key,
  nom       text not null unique,
  pays      text not null,
  couleur1  text check (couleur1 ~ '^#[0-9a-f]{6}$'),
  couleur2  text check (couleur2 ~ '^#[0-9a-f]{6}$'),
  alias     text[] not null default '{}'
);

create table if not exists joueurs (
  id           bigint generated always as identity primary key,
  nom          text not null unique,
  nationalite  text not null,
  notoriete    smallint not null check (notoriete between 1 and 3), -- 1 star, 2 connu, 3 peu connu
  poste        text not null check (poste in ('Gardien','Défenseur','Milieu','Attaquant')),
  alias        text[] not null default '{}'
);

-- Carrière d'un joueur : ses clubs dans l'ordre (ordre 1 = premier club pro).
create table if not exists carrieres (
  joueur_id  bigint not null references joueurs(id) on delete cascade,
  ordre      smallint not null check (ordre >= 1),
  club_id    bigint not null references clubs(id),
  primary key (joueur_id, ordre)
);

create table if not exists compos (
  id               bigint generated always as identity primary key,
  equipe           text not null,
  competition      text not null check (competition in ('ldc','cdm','euro')),
  annee            smallint not null,
  adversaire       text not null,
  score            text not null,
  lieu             text not null,
  niveau           smallint not null check (niveau between 1 and 3),
  systeme          text not null,
  maillot_couleur  text not null,
  maillot_texte    text not null,
  unique (equipe, competition, annee)
);

-- Les 11 titulaires d'une compo, de droite à gauche dans l'ordre du système.
create table if not exists titulaires (
  compo_id  bigint not null references compos(id) on delete cascade,
  position  smallint not null check (position between 1 and 11),
  nom       text not null,
  alias     text[] not null default '{}',
  primary key (compo_id, position)
);

create index if not exists carrieres_club_idx on carrieres(club_id);

-- Lecture publique (clé anon), écriture réservée à la clé service_role.
alter table clubs      enable row level security;
alter table joueurs    enable row level security;
alter table carrieres  enable row level security;
alter table compos     enable row level security;
alter table titulaires enable row level security;

do $$
declare t text;
begin
  foreach t in array array['clubs','joueurs','carrieres','compos','titulaires'] loop
    if not exists (select 1 from pg_policies where tablename = t and policyname = 'lecture publique') then
      execute format('create policy "lecture publique" on %I for select using (true)', t);
    end if;
  end loop;
end $$;
