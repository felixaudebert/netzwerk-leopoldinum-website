// Netzwerk Leopoldinum – Befristete Gastzugänge für Interessierte anlegen oder verlängern (nur der Vorstand)
//   { aktion: "anlegen", vorname, nachname, email, bis: "JJJJ-MM-TT", notiz? }
//       → legt ein Konto ohne Passwort an (freigeschaltet, gast_bis = Ende des Tages "bis"), antwortet mit { id }.
//         Die Einladung mit Passwort-Link verschickt danach "zugang-freischalten".
//   { aktion: "verlaengern", id, bis: "JJJJ-MM-TT" } → setzt ein neues Ablaufdatum
// Löschen geht über "mitglied-loeschen". Siehe supabase/15_gastzugang.sql.
//
// Bereitstellen MIT Login-Prüfung: supabase functions deploy gast-zugang
// Automatisch vorhanden: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const MAX_TAGE = 366;   // länger als ein Jahr ist kein Gastzugang mehr

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const antwort = (status: number, daten: Record<string, unknown>) =>
  new Response(JSON.stringify(daten), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

// "JJJJ-MM-TT" → Ende dieses Tages (deutsche Zeit), oder ein Fehlertext
function ablauf(bis: unknown): Date | string {
  const s = String(bis ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "Bitte ein gültiges Datum für „Zugang bis“ angeben.";
  const d = new Date(`${s}T23:59:59+01:00`);
  if (Number.isNaN(d.getTime())) return "Bitte ein gültiges Datum für „Zugang bis“ angeben.";
  if (d <= new Date()) return "„Zugang bis“ muss in der Zukunft liegen.";
  if (d.getTime() - Date.now() > MAX_TAGE * 24 * 60 * 60 * 1000) return "Ein Gastzugang kann höchstens ein Jahr gelten.";
  return d;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return antwort(405, { fehler: "Nur POST erlaubt." });

  const url = Deno.env.get("SUPABASE_URL")!;
  const alsAnfragender = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await alsAnfragender.auth.getUser();
  if (!user) return antwort(401, { fehler: "Nicht angemeldet." });
  const { data: istVorstand } = await alsAnfragender.rpc("ist_vorstand");
  if (istVorstand !== true) return antwort(403, { fehler: "Nur der Vorstand darf Gastzugänge verwalten." });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return antwort(400, { fehler: "Ungültige Anfrage." });
  }
  const bis = ablauf(body.bis);
  if (typeof bis === "string") return antwort(400, { fehler: bis });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // ---------- Verlängern ----------
  if (body.aktion === "verlaengern") {
    const id = String(body.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return antwort(400, { fehler: "Ungültige ID." });
    const { data, error } = await admin.from("mitglieder").update({ gast_bis: bis.toISOString() })
      .eq("id", id).not("gast_bis", "is", null).select("id, gast_bis").maybeSingle();
    if (error) {
      console.error(error);
      return antwort(500, { fehler: "Das Verlängern hat nicht geklappt." });
    }
    if (!data) return antwort(404, { fehler: "Gastzugang nicht gefunden." });
    return antwort(200, { ok: true, gast_bis: data.gast_bis });
  }

  // ---------- Anlegen ----------
  if (body.aktion !== "anlegen") return antwort(400, { fehler: "Unbekannte Aktion." });
  const vorname = text(body.vorname, 100);
  const nachname = text(body.nachname, 100);
  const email = text(body.email, 200).toLowerCase();
  const notiz = text(body.notiz, 300) || null;
  if (!vorname || !nachname) return antwort(400, { fehler: "Bitte Vor- und Nachnamen angeben." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return antwort(400, { fehler: "Bitte eine gültige E-Mail-Adresse angeben." });

  // Konto ohne Passwort (der Trigger neues_konto legt den Eintrag in "mitglieder" an)
  const { data: konto, error: e1 } = await admin.auth.admin.createUser({
    email, email_confirm: true, user_metadata: { vorname, nachname },
  });
  if (e1 || !konto?.user) {
    console.error(e1);
    return antwort(400, {
      fehler: e1?.message?.toLowerCase().includes("already")
        ? "Mit dieser E-Mail-Adresse gibt es schon ein Konto (Mitglied oder Gast)."
        : "Das Konto konnte nicht angelegt werden.",
    });
  }
  const id = konto.user.id;
  const { error: e2 } = await admin.from("mitglieder").update({
    gast_bis: bis.toISOString(),
    gast_notiz: notiz,
    freigeschaltet: true,
    freigeschaltet_am: new Date().toISOString(),
    zugang_offen: true,
  }).eq("id", id);
  if (e2) {
    console.error(e2);
    await admin.auth.admin.deleteUser(id).catch((e) => console.error("Aufräumen:", e));
    return antwort(500, { fehler: "Der Gastzugang konnte nicht angelegt werden." });
  }
  return antwort(200, { ok: true, id });
});
