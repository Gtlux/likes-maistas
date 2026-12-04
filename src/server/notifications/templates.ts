import type { EmailMessage } from "./email";

/** HTML specialiųjų simbolių pakeitimas, kad vartotojo tekstas nebūtų vykdomas (SR4). */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type Template = Omit<EmailMessage, "to">;

function layout(title: string, paragraphs: string[], action?: { label: string; url: string }): Template {
  const text = [
    ...paragraphs,
    ...(action ? [`${action.label}: ${action.url}`] : []),
    "",
    "Likusio maisto platforma",
  ].join("\n\n");
  const html = `<!doctype html><html lang="lt"><body style="font-family:Arial,sans-serif;color:#222;max-width:560px;margin:auto">
<h2 style="color:#2f8a4c">${escapeHtml(title)}</h2>
${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("\n")}
${action ? `<p><a href="${escapeHtml(action.url)}" style="display:inline-block;background:#2f8a4c;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(action.label)}</a></p><p style="font-size:12px;color:#666">${escapeHtml(action.url)}</p>` : ""}
<p style="font-size:12px;color:#666">Likusio maisto platforma</p></body></html>`;
  return { subject: title, text, html };
}

export function verifyEmailTemplate(name: string, url: string): Template {
  return layout(
    "Patvirtinkite el. pašto adresą",
    [`Sveiki, ${name}!`, "Norėdami užbaigti registraciją, patvirtinkite el. pašto adresą. Nuoroda galioja 24 val."],
    { label: "Patvirtinti el. paštą", url },
  );
}

export function resetPasswordTemplate(name: string, url: string): Template {
  return layout(
    "Slaptažodžio atkūrimas",
    [
      `Sveiki, ${name}!`,
      "Gavome prašymą atkurti slaptažodį. Nuoroda galioja 1 val. ir gali būti panaudota tik vieną kartą.",
      "Jei to neprašėte, šį laišką galite ignoruoti.",
    ],
    { label: "Nustatyti naują slaptažodį", url },
  );
}

/** Bendras pranešimo laiškas (R29). Išsamūs PN6 šablonai – 7 etape. */
export function notificationEmailTemplate(title: string, name: string, text: string, url?: string): Template {
  return layout(title, [`Sveiki, ${name}!`, text], url ? { label: "Atidaryti platformoje", url } : undefined);
}
