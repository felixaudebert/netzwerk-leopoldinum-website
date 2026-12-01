# Übergabe – Webseite Netzwerk Leopoldinum e.V.

Alles, was jemand wissen muss, um die Webseite weiterzuführen. Stand: 31.10.2026.

> **Achtung: Dieses Repository ist öffentlich.** Hier stehen **niemals** Passwörter, Schlüssel oder
> Mitgliederdaten – nur, *wie* etwas heißt und *wo* es liegt. Alle Geheimnisse gehören in den
> Passwortmanager des Vereins. Felder mit ☐ bitte ausfüllen bzw. abhaken.

---

## 1. Überblick in einem Satz pro Teil

| Teil | Was | Wo |
|---|---|---|
| Webseite | Statisches HTML/CSS/JavaScript, kein Build-Schritt | dieses Repository |
| Hosting | IONOS Deploy Now (Server in Deutschland) | IONOS-Kundenkonto |
| Veröffentlichen | Jeder Push auf GitHub lädt automatisch zu IONOS hoch | `.github/workflows/` |
| Datenbank, Login, Dateien | Supabase (Server in Irland, EU) | Supabase-Dashboard |
| E-Mail | Postfach info@netzwerk-leopoldinum.de bei IONOS | IONOS-Kundenkonto |
| Antrags-Benachrichtigung | Supabase Edge Function `antrag-mail` → Mail an info@ | `supabase/functions/antrag-mail/` |

Ablauf eines Mitgliedsantrags: Formular auf der Startseite → Supabase legt Konto an (`auth.users`) →
Trigger schreibt `mitglieder` + `mitglieder_privat` → Trigger ruft `antrag-mail` → Mail an info@ →
Vorstand schaltet im Mitgliederbereich frei.

---

## 2. Zugänge und Konten

| Dienst | Wofür | Konto / Besitzer | Eintrag im Passwortmanager |
|---|---|---|---|
| **GitHub** | Code, automatisches Veröffentlichen | Repo `felixaudebert/netzwerk-leopoldinum-website` (privates Konto von Felix Audebert) | ☐ |
| **Supabase** | Datenbank, Login, Dateispeicher | Projekt `tjvjufyftfracjftfkdv` („felixaudebert's Project“) | ☐ |
| **IONOS** | Hosting, Domain, E-Mail | Kundennummer: ☐ | ☐ |
| **info@netzwerk-leopoldinum.de** | Vereinspostfach **und einziger Vorstandszugang** zum Mitgliederbereich | – | ☐ |

☐ **Empfehlung:** GitHub-Repository in eine Vereins-Organisation übertragen oder mindestens ein zweites
Vorstandsmitglied als Admin eintragen (GitHub → Settings → Collaborators). Ebenso im Supabase-Dashboard
(Organization → Team) und bei IONOS eine zweite Person berechtigen. Sonst hängt alles an einer Person.

☐ Zwei-Faktor-Anmeldung: Wiederherstellungscodes aller Konten im Passwortmanager hinterlegt.

---

## 3. Geheimnisse – wo sie liegen und wie man sie ersetzt

Alle Werte **nur im Passwortmanager**, nie im Repository.

| Name | Wofür | Hinterlegt in | Bei Verlust |
|---|---|---|---|
| Supabase **Secret Key** (`sb_secret_…`) | Einladungs-Skript `npm run einladen` | lokale Datei `.env` (`SUPABASE_SECRET_KEY`) | Supabase → Project Settings → API Keys → neuen Secret Key erzeugen |
| Supabase **Datenbank-Passwort** | Direkter Datenbankzugriff (selten nötig) | – | Supabase → Project Settings → Database → Reset |
| **SMTP-Passwort** (= Passwort von info@) | Login-E-Mails und Antrags-Mails | Supabase → Authentication → SMTP **und** Edge Functions → Secrets → `SMTP_PASS` | Bei IONOS ändern, dann an **beiden** Stellen in Supabase eintragen |
| **`antrag_mail_secret`** | Datenbank darf `antrag-mail` aufrufen | Supabase → Integrations → Vault | Neuen Zufallswert setzen – **identisch** auch als `ANTRAG_SECRET` (siehe nächste Zeile) |
| **`ANTRAG_SECRET`** | Gegenstück zum Vault-Secret | Supabase → Edge Functions → Secrets | muss exakt gleich `antrag_mail_secret` sein, sonst kommen keine Antrags-Mails |
| **`IONOS_API_KEY`**, **`IONOS_SSH_KEY`** | Automatischer Upload zu IONOS | GitHub → Settings → Secrets and variables → Actions (Werte dort nicht mehr lesbar) | In IONOS Deploy Now neu erzeugen bzw. Projekt neu mit GitHub verbinden |

Nicht geheim (stehen bewusst im Code): Supabase-Adresse und der öffentliche „publishable“ Schlüssel in
`js/config.js`. Die Datenbank schützt sich über Zugriffsregeln (Row Level Security), nicht über diesen Schlüssel.

---

## 4. Supabase

- **Projekt:** `tjvjufyftfracjftfkdv` – https://tjvjufyftfracjftfkdv.supabase.co – Region West EU (Irland)
- **Tarif:** ☐ (Free/Pro) – im kostenlosen Tarif pausiert Supabase Projekte nach längerer Inaktivität und es gibt keine verlässlichen Backups (siehe Abschnitt 10).
- **Auftragsverarbeitungsvertrag (AVV/DPA):** abgeschlossen am ☐, abgelegt unter ☐

### Tabellen

| Tabelle | Inhalt | Wer darf was |
|---|---|---|
| `mitglieder` | Profil je Konto (Name, Rolle, Jahrgang, Stadt, Koordinaten, Kartenfreigabe, Freischaltung) | Mitglied: eigenes lesen/ändern · Vorstand: alle lesen |
| `mitglieder_privat` | Antragsdaten: Geburtsdatum, Adresse, Beitrag, **IBAN/SEPA-Mandat** (Spalte `foto_einwilligung` wird seit 11/2026 nicht mehr abgefragt) | Mitglied: eigenes lesen · Vorstand: alle lesen |
| `karte_eintraege` | Kartenpunkte, die der Vorstand von Hand einträgt (Personen ohne Konto) | nur Vorstand |
| `veranstaltungen` | „Aktuelles“ und Archiv | alle lesen · Vorstand schreiben |
| `anmeldungen` | **Altlast** aus der ersten Version (vor den Benutzerkonten), wird nicht mehr benutzt | ☐ prüfen, ob leer, dann löschen |

### Funktionen in der Datenbank
- `ist_vorstand()` – Vorstand ist das bestätigte Konto info@netzwerk-leopoldinum.de **und** jedes Mitglied mit `vorstandszugang = true` (setzt der Vorstand in der Mitgliederliste → Bearbeiten → „Vorstandszugang“)
- `ist_freigeschaltet()`, `freischalten(mitglied, wert)`, `mitglieder_karte()`
- Trigger: `neues_konto` (Konto → Mitgliedseintrag), `karte_einwilligung` (Zeitstempel), `antrag_benachrichtigen` (ruft `antrag-mail`)

### Dateispeicher (Storage)
- Bucket `veranstaltungen` – öffentlich lesbar, Hochladen/Löschen nur Vorstand, max. 50 MB, JPG/PNG/WebP/MP4/WebM

### Edge Function `antrag-mail`
- Code: `supabase/functions/antrag-mail/index.ts` (Mailtext) und `pdf.ts` (druckfertiger Antrag als PDF-Anhang mit Feldern für Vorstands-Vermerke; schlägt das PDF fehl, geht die Mail trotzdem raus)
- Secrets: `ANTRAG_SECRET`, `SMTP_PASS` (automatisch vorhanden: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`)
- Versand über `smtp.ionos.de`, Port 465 (SSL), Absender und Empfänger info@
- Bereitgestellt mit der Supabase CLI: `supabase functions deploy antrag-mail` (Projekt ist lokal verknüpft, siehe `supabase/.temp/`)

### Edge Function `foto-mail`
- Code: `supabase/functions/foto-mail/index.ts` – meldet neu hochgeladene Fotos (eine E-Mail pro Upload) an info@
- Wird von der Datenbankfunktion `fotos_einreichen` aufgerufen; nutzt **dieselben** Secrets wie `antrag-mail` (`ANTRAG_SECRET`, `SMTP_PASS`, Vault `antrag_mail_secret`)
- Bereitstellen: `supabase functions deploy foto-mail --no-verify-jwt`

### Edge Functions `zugang-freischalten` und `zugang-aktivieren`
- Bestandsmitglieder werden mit `node --env-file=.env scripts/bestand-importieren.mjs` aus `bestandsmitglieder.csv` still angelegt (Konto ohne Passwort, keine E-Mail). Die CSV-Datei wird nicht hochgeladen.
- `zugang-freischalten` (mit Login-Prüfung, nur Vorstand): schickt einem Mitglied eine Einladung mit persönlichem Link (30 Tage gültig) – Button „Website-Zugang freischalten“ in der Mitgliederliste. Nutzt `SMTP_PASS`.
- `zugang-aktivieren` (`--no-verify-jwt`): löst den Link ein (`mitglieder.html?zugang=…`). Das Mitglied legt in **einem** Formular sein Passwort fest, akzeptiert die Datenschutzerklärung und entscheidet, ob es auf der Mitgliederkarte erscheint (dann mit Stadt, Kontaktart, ggf. Telefon). Die Funktion speichert erst Datenschutz + Karte (Datenbankfunktion `einrichtung_speichern`), dann das Passwort. Gespeichert wird nur ein Hash des Links (Tabelle `zugang_einladungen`).
- **Ersteinrichtung für alle Konten** (`14_ersteinrichtung.sql`): Solange `datenschutz_akzeptiert_am` oder `karte_entschieden_am` leer ist, zeigt `mitglieder.html` nach dem Login nur das Einrichtungsformular, Leo-Kalender und Archiv leiten dorthin um, und `ist_freigeschaltet()` liefert `false` (Karte, Kalender, Fotoarchiv, Jahresberichte gesperrt). Ausgenommen ist nur das Vereinskonto info@. Reihenfolge beim Ausrollen: erst das SQL-Skript, dann `supabase functions deploy zugang-aktivieren --no-verify-jwt`, dann die Webseite.

### Edge Function `mitglied-bearbeiten`
- Code: `supabase/functions/mitglied-bearbeiten/index.ts` – Vorstand bearbeitet Profil, Anschrift, Bankdaten, Freischaltung und Vorstandszugang eines Mitglieds; eine geänderte E-Mail wird auch als Login-Adresse übernommen
- Bereitstellen **mit** Login-Prüfung: `supabase functions deploy mitglied-bearbeiten`
- Mit `{ neu: true }` legt sie ein Mitglied **von Hand** an (schriftlicher Antrag, Knopf „Mitglied von Hand anlegen“ in der Mitgliederliste): Konto ohne Passwort, `zugang_offen = true`; danach schickt die Seite auf Wunsch gleich die Einladung über `zugang-freischalten`. Mit IBAN geht – wie beim Online-Antrag – die Antrags-Mail mit PDF an info@.
- Wird ein Mitglied **mit eigenem Passwort** (Online-Antrag) freigeschaltet, geht eine Willkommens-Mail mit Anmelde-Link raus (`supabase/functions/_shared/freischalt-mail.ts`, nutzt `SMTP_PASS`).

### Edge Function `mitglied-freischalten`
- Code: `supabase/functions/mitglied-freischalten/index.ts` – Knopf „Freischalten“/„Sperren“ im Reiter Freischaltungen (ersetzt den früheren direkten Aufruf von `freischalten()`); verschickt beim Freischalten dieselbe Willkommens-Mail
- Bereitstellen **mit** Login-Prüfung: `supabase functions deploy mitglied-freischalten` (**vor** dem Push der Webseite, sonst funktioniert der Knopf nicht)

### Edge Function `gast-zugang`
- Code: `supabase/functions/gast-zugang/index.ts` – Reiter **Gastzugänge**: legt befristete Gastzugänge für Interessierte an (`aktion: "anlegen"`, Konto ohne Passwort, freigeschaltet, `gast_bis` = Ende des gewählten Tages, höchstens 1 Jahr) und verlängert sie (`aktion: "verlaengern"`). Die Einladung verschickt `zugang-freischalten` (eigener Text für Gäste mit Ablaufdatum, Link gilt höchstens bis Ende des Gastzugangs); Löschen über `mitglied-loeschen`
- Ablauf wird in der Datenbank geprüft (`15_gastzugang.sql`): nach `gast_bis` liefert `ist_freigeschaltet()` false; die Webseite zeigt dann „Dein Gastzugang ist abgelaufen“. Der **Kartenpunkt bleibt** (`16_gast_karte.sql`), bis der Gast ihn auf dieser Seite selbst entfernt, per Mail widerruft oder der Vorstand den Gastzugang löscht. Das Konto bleibt, bis der Vorstand es löscht
- Gäste erscheinen nicht bei Freischaltungen, in der Mitgliederliste und im CSV-Export
- Will ein Gast Mitglied werden: Gastzugang löschen, dann Online-Antrag mit derselben E-Mail (sonst „E-Mail schon vergeben“)
- Bereitstellen **mit** Login-Prüfung: `supabase functions deploy gast-zugang` (dazu `zugang-freischalten` neu bereitstellen)

### Edge Function `mitglied-loeschen`
- Code: `supabase/functions/mitglied-loeschen/index.ts` – löscht ein Mitgliedskonto vollständig (Auth-Konto → per Kaskade Profil, Antragsdaten, Karriereschritte)
- Prüft mit dem Login des Aufrufers, dass es das Vorstandskonto ist; nutzt dann den Service-Role-Schlüssel (nur auf dem Server)
- Keine eigenen Secrets nötig (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY sind automatisch vorhanden)
- Bereitstellen **mit** Login-Prüfung: `supabase functions deploy mitglied-loeschen`

### Edge Function `schulkalender`
- Code: `supabase/functions/schulkalender/index.ts` – liefert Ferien und Feiertage eines **bayerischen Schuljahrs** (1.8.–31.7.); der Leo-Kalender zeigt das laufende und die fünf kommenden
- Ferien: OpenHolidays API (openholidaysapi.org); Bayern legt sie nur einige Jahre im Voraus fest – für spätere Jahre zeigt der Kalender einen Hinweis
- Feiertage: in der Funktion berechnet (feste Daten + Ostern), daher für jedes Jahr vollständig
- Die Funktion fragt die API, damit die Browser der Mitglieder keine Verbindung zu einem fremden Dienst aufbauen
- Keine Secrets nötig, wechselt jedes Jahr am 1. August automatisch ins neue Schuljahr
- Bereitstellen: `supabase functions deploy schulkalender --no-verify-jwt`

### SQL-Skripte (im SQL Editor ausgeführt, in dieser Reihenfolge)

| Skript | Inhalt | Ausgeführt am |
|---|---|---|
| `anmeldungen.sql` | erste Anmelde-Tabelle (Altlast) | ☐ |
| `02_mindestalter.sql` | Mindestalter in `anmeldungen` (Altlast) | ☐ |
| `03_mitgliederbereich.sql` | Konten, Profile, Karte, Freischaltung | ☐ |
| `04_mitgliedsantrag.sql` | vollständiger Antrag inkl. SEPA | ☐ |
| `05_vorstand_und_benachrichtigung.sql` | Vorstand nur info@, Antrags-Mail | ☐ |
| `06_karte_und_veranstaltungen.sql` | Kartenpunkte von Hand, Veranstaltungen, Speicher | ☐ |
| `07_karriereschritte.sql` | Vorherige Karriereschritte im Profil und auf der Karte | ☐ |
| `08_jahresberichte.sql` | Jahresberichte (PDF pro Jahr) im Archiv, Speicher | ☐ |
| `09_fotoarchiv.sql` | Fotoarchiv nach Abiturjahrgängen, Freigabe, E-Mail an info@ | ☐ |
| `10_leo_kalender.sql` | Termine am Leopoldinum für den Leo-Kalender | ☐ |
| `11_leo_kalender_netzwerk.sql` | Leo-Kalender: Netzwerk-Termine kennzeichnen (+ erste Konzerte) | ☐ |
| `12_bestandsmitglieder_zugang.sql` | Bestandsmitglieder ohne Bankdaten, Einladungslinks für den Website-Zugang | ☐ |
| `13_vorstandszugang.sql` | Vorstandszugang für einzelne Mitglieder (zusätzlich zu info@) | ☐ |
| `14_ersteinrichtung.sql` | Ersteinrichtung: Datenschutz bestätigen + Entscheidung zur Mitgliederkarte, vorher kein Zugriff auf Inhalte | ☐ |
| `15_gastzugang.sql` | Befristete Gastzugänge (`gast_bis`), Ablauf sperrt den Zugriff | ☐ |
| `16_gast_karte.sql` | Kartenpunkte von Gästen bleiben nach Ablauf sichtbar | ☐ |

Alle Skripte können gefahrlos erneut ausgeführt werden.

### Einstellungen nur im Dashboard (nicht im Code – bitte festhalten)
- ☐ Authentication → URL Configuration → **Site URL**: `https://netzwerk-leopoldinum.de/` (prüfen)
- ☐ Authentication → URL Configuration → **Redirect URLs**: mindestens `https://netzwerk-leopoldinum.de/mitglieder.html` (+ ggf. `http://127.0.0.1:5500/…` zum Testen)
- ☐ Authentication → **SMTP**: eigener Server `smtp.ionos.de`, Port 465, Benutzer info@…, Absendername: ☐
- ☐ Authentication → **E-Mail-Vorlagen** angepasst? (Bestätigung, Einladung, Passwort) – ja/nein: ☐
- ☐ Authentication → E-Mail-Bestätigung erforderlich: an/aus ☐

---

## 5. Hosting und Veröffentlichen (IONOS Deploy Now)

- **Domain:** netzwerk-leopoldinum.de (bei IONOS) · DNS-Einträge: ☐ (Screenshot aus IONOS ablegen)
- **Deploy-Now-Projekt-ID:** `82a52578-c60a-4082-a8ad-a9515a717d34`
- **Ablauf:** Jeder Push auf GitHub startet „Deploy Now: Orchestration“ → Build → Upload zu IONOS.
  Status: GitHub → Reiter **Actions**.
- **Wichtig:** Der Build kopiert nur eine feste Liste von Dateien
  (`.github/workflows/netzwerk-leopoldinum-website-build.yaml`, Zeile `cp -r …`).
  **Neue HTML-Seiten müssen dort ergänzt werden**, sonst fehlen sie online.
- Beim Build bekommen alle Verweise auf `js/…` und `css/…` in den HTML-Seiten automatisch `?v=<Commit>` angehängt.
  So laden Browser nach jeder Veröffentlichung die neue Fassung (IONOS schickt keine Cache-Angaben mit).
- Die beiden anderen Workflow-Dateien stammen von IONOS und sollen nicht bearbeitet werden.
- **`supabase-wachhalten.yaml`** (eigene Datei): fragt jeden Montag die Tabelle `veranstaltungen` ab,
  damit das kostenlose Supabase-Projekt nicht wegen Inaktivität pausiert. Kommt eine Fehler-Mail von
  GitHub („Supabase wach halten failed“), im Supabase-Dashboard nachsehen und das Projekt ggf. wieder starten.
- AVV mit IONOS: ☐

---

## 6. E-Mail

- Postfach **info@netzwerk-leopoldinum.de** bei IONOS
- Wird benutzt für: Kontakt auf der Webseite, Absender aller Login-E-Mails (über Supabase), Empfang neuer Anträge, **Vorstandslogin**
- Wer hat Zugriff auf das Postfach: ☐

---

## 7. Lokal arbeiten

```bash
npm install          # einmalig
npm run dev          # Vorschau auf http://127.0.0.1:5500
```

- Bearbeiten z. B. in VS Code; Änderungen mit `git commit` und `git push` veröffentlichen (geht automatisch online).
- `.env` (nicht im Repository) nach Vorlage `.env.example` anlegen – nur für das Einladungs-Skript nötig.
- **Bestandsmitglieder einladen:** `mitglieder.csv` nach Vorlage `mitglieder.example.csv` (`E-Mail;Vorname;Nachname`)
  anlegen, dann `npm run einladen`. Jede Person bekommt eine Einladungs-Mail und ist direkt freigeschaltet.
  `mitglieder.csv` wird nicht hochgeladen und sollte danach gelöscht werden.
- Eingebundene Bibliotheken liegen lokal in `assets/vendor/` (Supabase JS v2, Leaflet 1.9.4), Schriften in `assets/fonts/` – bewusst keine externen Server.

---

## 8. Abläufe für den Vorstand

Login unter **mitglieder.html** mit info@netzwerk-leopoldinum.de.

| Aufgabe | Wo |
|---|---|
| Neue Anträge prüfen, freischalten, sperren, Antragsdaten/SEPA ansehen | Reiter **Freischaltungen** |
| Interessierten einen befristeten Gastzugang geben, verlängern, löschen | Reiter **Gastzugänge** (abgelaufene Gäste **ohne** Kartenpunkt spätestens 3 Monate nach Ablauf löschen – so steht es in der Datenschutzerklärung; mit Kartenpunkt erst bei Widerruf) |
| Person ohne Konto auf die Karte setzen (nur mit Einwilligung) | Reiter **Kartenpunkte** |
| Bericht/Ankündigung für „Aktuelles“ anlegen, bearbeiten, löschen | Reiter **Veranstaltungen** |
| Beiträge per SEPA einziehen | außerhalb der Webseite (Bank) – Daten aus „Details“ |
| **Mitglied endgültig löschen** (Austritt) | Reiter **Mitgliederliste** → „Details“ → „Mitglied löschen“ (löscht Konto, Profil, Antragsdaten und Karriereschritte; vorher CSV-Sicherung für die Aufbewahrungspflichten). Notfalls: Supabase → Authentication → Users → Nutzer löschen |

„Aktuelles“ zeigt die drei neuesten Veranstaltungen mit Häkchen „Startseite“; alle bleiben im Archiv
(veranstaltungen.html). Fotos von Veranstaltungen: Hinweis in der Einladung bzw. vor Ort („Es wird fotografiert“); stehen einzelne Personen im Mittelpunkt, diese vorher fragen; Widersprüche umsetzen (siehe Datenschutzerklärung).

---

## 9. Grundsatzentscheidungen (und warum)

- **Vorstandsrechte nur über das gemeinsame Konto info@** – einfach weiterzugeben, kein Rechte-Chaos bei Vorstandswechsel.
- **Jeder Antrag muss vom Vorstand freigeschaltet werden**, bevor die Mitgliederkarte sichtbar ist.
- **Mindestalter 16**; Mindestbeitrag 5 €/Jahr bis 30 Jahre, 25 €/Jahr ab 31 (Stand Mai 2025).
- **Online-SEPA-Mandat** wird in Supabase gespeichert – vom Verein bewusst so entschieden.
- **Mitgliederkarte**: nur Stadt (keine Adresse), nur mit Einwilligung, nur für freigeschaltete Mitglieder.
- **Hosting in Deutschland (IONOS)**, Datenbank in der EU; keine Google Fonts, keine CDNs, kein Tracking.

---

## 10. Datensicherung

☐ Regelmäßig (z. B. monatlich) exportieren: Supabase → Table Editor → Tabelle → Export als CSV –
`mitglieder`, `mitglieder_privat`, `karte_eintraege`, `veranstaltungen`.
Die Exporte enthalten IBANs → **nur verschlüsselt** speichern. Ablageort: ☐

Bilder/Videos der Veranstaltungen liegen im Storage-Bucket `veranstaltungen` (bei Bedarf dort herunterladen).

---

## 11. Vereins- und Datenschutzunterlagen (außerhalb des Codes)

- Netzwerk Leopoldinum e.V., c/o Gymnasium Leopoldinum, Michaeligasse 15, 94032 Passau
- Vereinsregister: Amtsgericht Passau, VR 201203
- Vertreten durch (Impressum): Benedikt Haas · Verantwortlich nach § 18 MStV: Felix Audebert
- Gläubiger-ID (SEPA): DE33ZZZ00002818680
- ☐ AVV Supabase · ☐ AVV IONOS – Ablageort: ☐
- ☐ Papier-Einwilligungen für von Hand eingetragene Kartenpunkte und Fotos – Ablageort: ☐
- Bei Änderungen an Impressum/Datenschutz: `impressum.html`, `datenschutz.html`

---

## 12. Auffindbarkeit in Suchmaschinen

- **Google Search Console:** Domain-Property `netzwerk-leopoldinum.de` (bestätigt per DNS-TXT-Eintrag bei IONOS), Sitemap `https://netzwerk-leopoldinum.de/sitemap.xml` eingereicht. Konto: ☐
- **Bing Webmaster Tools** (gilt auch für DuckDuckGo, Ecosia, Yahoo): ☐ eingerichtet (am einfachsten: „Import from Google Search Console“). Konto: ☐
- **IndexNow:** Schlüsseldatei `<32 Hex-Zeichen>.txt` im Hauptordner (öffentlich, so vorgesehen; wird vom Build mit `*.txt` kopiert). Nach inhaltlichen Änderungen an Startseite oder Archiv: `node scripts/suchmaschinen-melden.mjs`.
- **Im Code:** Titel und Beschreibung mit „e.V.“ und „Passau“, strukturierte Daten (schema.org `WebSite` + `NGO`) im `<head>` von `index.html`, Vorschaubild `assets/vorschau.jpg` (1200×630) für geteilte Links, `canonical`-Links, `sitemap.xml` mit `lastmod` (bei größeren Änderungen das Datum anpassen).
- Neue öffentliche Seite? In `sitemap.xml` eintragen, `canonical` und Vorschau-Tags wie in `veranstaltungen.html` setzen.

---

## 13. Offene Punkte

- ☑ Suchmaschinen-Sperre entfernt: Startseite und Archiv sind freigegeben, Mitgliederbereich, Leo-Kalender, Impressum und Datenschutz bleiben `noindex`.
- ☐ Angebote auf `veranstaltungen.html` prüfen (mit `TODO` markiert).
- ☐ Tabelle `anmeldungen` (Altlast) prüfen und löschen.
- ☐ `assets/qr-mitglied.png` wird seit dem Entfernen von „Mitmachen“ nicht mehr benutzt – löschen oder wieder einbauen.
- ☐ Hinweis „Vorstandswahl 2027“ stand früher unter „Mitmachen“ – ggf. als Veranstaltung/Vorschau eintragen.
- ☐ Repository und Konten auf mehrere Personen bzw. den Verein übertragen (Abschnitt 2).
