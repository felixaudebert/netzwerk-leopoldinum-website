-- Netzwerk Leopoldinum – Befristete Gastzugänge für Interessierte
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und auf "Run" klicken.
-- Voraussetzung: 03 bis 14 wurden ausgeführt. Das Skript kann gefahrlos mehrmals laufen.
--
-- Ein Gast ist ein Konto mit gesetztem "gast_bis". Gäste
--   * legt der Vorstand im Reiter „Gastzugänge“ an (Edge Function "gast-zugang"),
--   * bekommen die normale Einladung mit Passwort-Link (Edge Function "zugang-freischalten"),
--   * sehen bis zum Ablaufdatum alles, was freigeschaltete Mitglieder sehen, und dürfen sich auf der Karte eintragen,
--   * verlieren danach automatisch den Zugriff (das Konto bleibt, bis der Vorstand es löscht; Kartenpunkt: siehe 16_gast_karte.sql),
--   * erscheinen nicht in der Mitgliederliste, bei den Freischaltungen und im CSV-Export.

alter table public.mitglieder add column if not exists gast_bis timestamptz;   -- null = Mitglied, sonst Gast bis zu diesem Zeitpunkt
alter table public.mitglieder add column if not exists gast_notiz text check (char_length(gast_notiz) <= 300);   -- nur für den Vorstand

-- ---------------------------------------------------------------
-- Freigeschaltet = Vorstand ODER (freigeschaltet, Ersteinrichtung fertig, kein abgelaufener Gast)
-- ---------------------------------------------------------------
create or replace function public.ist_freigeschaltet()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.ist_vorstand()
      or exists (
        select 1 from public.mitglieder
        where id = auth.uid()
          and freigeschaltet
          and datenschutz_akzeptiert_am is not null
          and karte_entschieden_am is not null
          and (gast_bis is null or gast_bis > now())
      );
$$;

-- ---------------------------------------------------------------
-- Karte: abgelaufene Gäste nicht mehr zeigen (sonst unverändert wie in 07_karriereschritte.sql)
-- ---------------------------------------------------------------
create or replace function public.mitglieder_karte()
returns table (id uuid, name text, kontakt_art text, kontakt_wert text, taetigkeit text, stadt text,
               lat double precision, lng double precision, aktuell boolean, von date, bis date)
language sql stable security definer set search_path = '' as $$
  select m.id,
         trim(concat_ws(' ', m.vorname, m.nachname)),
         m.kontakt,
         case when m.kontakt = 'telefon' and m.telefon is not null then m.telefon else m.email end,
         m.taetigkeit,
         m.stadt,
         m.lat,
         m.lng,
         true, null::date, null::date
  from public.mitglieder m
  where public.ist_freigeschaltet()
    and m.freigeschaltet
    and (m.gast_bis is null or m.gast_bis > now())
    and m.auf_karte
    and m.lat is not null and m.lng is not null
  union all
  select k.id,
         trim(concat_ws(' ', m.vorname, m.nachname)),
         m.kontakt,
         case when m.kontakt = 'telefon' and m.telefon is not null then m.telefon else m.email end,
         k.taetigkeit,
         k.stadt,
         k.lat,
         k.lng,
         false, k.von, k.bis
  from public.karriereschritte k
  join public.mitglieder m on m.id = k.mitglied_id
  where public.ist_freigeschaltet()
    and m.freigeschaltet
    and (m.gast_bis is null or m.gast_bis > now())
    and m.auf_karte
  union all
  select e.id, e.name, e.kontakt_art, e.kontakt_wert, e.taetigkeit, e.stadt, e.lat, e.lng,
         true, null::date, null::date
  from public.karte_eintraege e
  where public.ist_freigeschaltet();
$$;

revoke execute on function public.mitglieder_karte(), public.ist_freigeschaltet() from public, anon;
grant execute on function public.mitglieder_karte(), public.ist_freigeschaltet() to authenticated;
