// Netzwerk Leopoldinum – Mitglied freischalten oder sperren (nur der Vorstand)
// Beim Freischalten bekommt ein Mitglied mit eigenem Passwort (Online-Antrag) eine Willkommens-Mail
// mit Anmelde-Link (siehe ../_shared/freischalt-mail.ts).
//
// Bereitstellen MIT Login-Prüfung: supabase functions deploy mitglied-freischalten
// Secrets: SMTP_PASS; automatisch vorhanden: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { freischaltMailSenden, INFO } from "../_shared/freischalt-mail.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const antwort = (status: number, daten: Record<string, unknown>) =>
  new Response(JSON.stringify(daten), { status, headers: { ...CORS, "Content-Type": "application/json" } });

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
  if (istVorstand !== true) return antwort(403, { fehler: "Nur der Vorstand darf Mitglieder freischalten." });

  let id = "", wert = false;
  try {
    const body = await req.json();
    id = String(body.id ?? "");
    wert = body.wert === true;
  } catch {
    return antwort(400, { fehler: "Ungültige Anfrage." });
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return antwort(400, { fehler: "Ungültige Mitglieds-ID." });
  if (id === user.id) return antwort(400, { fehler: "Du kannst dich nicht selbst freischalten oder sperren." });

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: alt } = await admin.from("mitglieder").select("email, freigeschaltet").eq("id", id).maybeSingle();
  if (!alt) return antwort(404, { fehler: "Mitglied nicht gefunden." });
  if ((alt.email || "").toLowerCase() === INFO) return antwort(400, { fehler: "Das Vereinskonto info@ kann hier nicht geändert werden." });

  const { error } = await admin.from("mitglieder")
    .update({ freigeschaltet: wert, freigeschaltet_am: wert ? new Date().toISOString() : null }).eq("id", id);
  if (error) {
    console.error(error);
    return antwort(500, { fehler: "Das hat nicht geklappt. Bitte versuche es noch einmal." });
  }

  // Mail nur beim Wechsel von „wartet“ zu „freigeschaltet“
  const mail = wert && !alt.freigeschaltet ? await freischaltMailSenden(admin, id) : null;
  return antwort(200, { ok: true, mail });
});
