// Netzwerk Leopoldinum – „Du bist freigeschaltet“-Mail an Mitglieder, die ihr Passwort schon selbst
// gewählt haben (Online-Antrag). Mitglieder ohne Passwort (Bestand, schriftlicher Antrag) bekommen
// stattdessen die Einladung mit Passwort-Link (Edge Function "zugang-freischalten").
// Wird von "mitglied-freischalten" und "mitglied-bearbeiten" benutzt. Secret: SMTP_PASS

import nodemailer from "npm:nodemailer@6.9.16";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

export const INFO = "info@netzwerk-leopoldinum.de";
const SEITE = "https://netzwerk-leopoldinum.de";

// Ergebnis: "gesendet" | "kein-passwort" (Einladung nötig) | Fehlertext
export async function freischaltMailSenden(admin: SupabaseClient, id: string): Promise<string> {
  const { data: m } = await admin.from("mitglieder").select("email, vorname, zugang_offen").eq("id", id).maybeSingle();
  if (!m || (m.email || "").toLowerCase() === INFO) return "kein-mitglied";
  if (m.zugang_offen) return "kein-passwort";

  const { data: konto } = await admin.auth.admin.getUserById(id);
  const bestaetigt = !!konto?.user?.email_confirmed_at;

  const text = `Hallo ${m.vorname || ""},

willkommen im Netzwerk Leopoldinum! Der Vorstand hat deinen Mitgliedsantrag bestätigt.
Ab sofort steht dir der Mitgliederbereich auf unserer Webseite offen – mit der Mitgliederkarte,
dem Leo-Kalender, dem Fotoarchiv und den Jahresberichten.

Melde dich hier mit deiner E-Mail-Adresse (${m.email}) und dem Passwort an,
das du beim Antrag gewählt hast:
${SEITE}/mitglieder.html
${bestaetigt ? "" : `
Wichtig: Bitte bestätige vorher noch deine E-Mail-Adresse über den Link in der Bestätigungsmail,
die du nach dem Antrag bekommen hast (ggf. im Spam-Ordner nachsehen).
`}
Passwort vergessen? Auf der Anmeldeseite unter „Passwort vergessen?“ kannst du ein neues festlegen.

Beim ersten Anmelden entscheidest du einmal, ob und wie du auf der Mitgliederkarte erscheinen möchtest.

Wenn du Fragen hast, antworte einfach auf diese E-Mail.

Viele Grüße
der Vorstand des Netzwerk Leopoldinum e.V.
`;

  try {
    const transport = nodemailer.createTransport({
      host: "smtp.ionos.de",
      port: 465,
      secure: true,
      auth: { user: INFO, pass: Deno.env.get("SMTP_PASS") },
    });
    await transport.sendMail({
      from: `Netzwerk Leopoldinum <${INFO}>`,
      to: m.email,
      replyTo: INFO,
      subject: "Willkommen im Netzwerk Leopoldinum – dein Zugang ist freigeschaltet",
      text,
    });
    return "gesendet";
  } catch (fehler) {
    console.error(fehler);
    const f = fehler as { code?: string; responseCode?: number; message?: string };
    return [f.code, f.responseCode, (f.message || "").slice(0, 160)].filter(Boolean).join(" · ") || "unbekannter Fehler";
  }
}
