-- Netzwerk Leopoldinum – Kartenpunkte von Gästen bleiben nach Ablauf des Gastzugangs sichtbar
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und auf "Run" klicken.
-- Voraussetzung: 15_gastzugang.sql wurde ausgeführt. Das Skript kann gefahrlos mehrmals laufen.
--
-- Nach Ablauf verliert ein Gast nur den Zugriff auf den Mitgliederbereich (ist_freigeschaltet() bleibt wie in 15).
-- Sein Kartenpunkt bleibt, bis er ihn selbst entfernt (Seite „Gastzugang abgelaufen“ → „Meinen Kartenpunkt entfernen“),
-- seine Einwilligung widerruft oder der Vorstand den Gastzugang löscht.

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
    and m.auf_karte
  union all
  select e.id, e.name, e.kontakt_art, e.kontakt_wert, e.taetigkeit, e.stadt, e.lat, e.lng,
         true, null::date, null::date
  from public.karte_eintraege e
  where public.ist_freigeschaltet();
$$;

revoke execute on function public.mitglieder_karte() from public, anon;
grant execute on function public.mitglieder_karte() to authenticated;
