import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { render } from "@react-email/render";

import type { EmailMessage } from "./email";

/** HTML specialiųjų simbolių pakeitimas (SR4). React el. laiškų šablonuose tekstą pakeičia pats. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type Template = Omit<EmailMessage, "to">;
type Action = { label: string; url: string };

const APP_NAME = "Likusio maisto platforma";
const GREEN = "#2f8a4c";

/** Bendras laiško išdėstymas (react-email, PN6): tema, tekstas, mygtukas su nuoroda. */
function Layout({ title, paragraphs, action }: { title: string; paragraphs: string[]; action?: Action }) {
  return (
    <Html lang="lt">
      <Head />
      <Preview>{paragraphs[1] ?? title}</Preview>
      <Body style={{ backgroundColor: "#f6f7f6", fontFamily: "Arial, Helvetica, sans-serif", color: "#222" }}>
        <Container
          style={{ maxWidth: 560, margin: "24px auto", backgroundColor: "#fff", padding: 24, borderRadius: 8 }}
        >
          <Text style={{ fontSize: 14, fontWeight: 700, color: GREEN, margin: 0 }}>{APP_NAME}</Text>
          <Heading as="h1" style={{ fontSize: 22, margin: "12px 0" }}>
            {title}
          </Heading>
          {paragraphs.map((p, i) => (
            <Text key={i} style={{ fontSize: 15, lineHeight: "22px" }}>
              {p}
            </Text>
          ))}
          {action && (
            <Section style={{ margin: "20px 0" }}>
              <Button
                href={action.url}
                style={{ backgroundColor: GREEN, color: "#fff", padding: "10px 16px", borderRadius: 6 }}
              >
                {action.label}
              </Button>
              <Text style={{ fontSize: 12, color: "#666" }}>
                <Link href={action.url} style={{ color: "#666" }}>
                  {action.url}
                </Link>
              </Text>
            </Section>
          )}
          <Hr />
          <Text style={{ fontSize: 12, color: "#666" }}>{APP_NAME}</Text>
        </Container>
      </Body>
    </Html>
  );
}

async function layout(title: string, paragraphs: string[], action?: Action): Promise<Template> {
  const text = [...paragraphs, ...(action ? [`${action.label}: ${action.url}`] : []), "", APP_NAME].join("\n\n");
  const html = await render(<Layout title={title} paragraphs={paragraphs} action={action} />);
  return { subject: title, text, html };
}

export function verifyEmailTemplate(name: string, url: string): Promise<Template> {
  return layout(
    "Patvirtinkite el. pašto adresą",
    [`Sveiki, ${name}!`, "Norėdami užbaigti registraciją, patvirtinkite el. pašto adresą. Nuoroda galioja 24 val."],
    { label: "Patvirtinti el. paštą", url },
  );
}

export function resetPasswordTemplate(name: string, url: string): Promise<Template> {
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

/**
 * Pranešimo laiškas (R29, PN6): tema – pranešimo tipas; tekste – restoranas, adresas, laikas ir kodas
 * (jie įrašomi į pranešimo tekstą jį kuriant); mygtukas veda į platformą.
 */
export function notificationEmailTemplate(title: string, name: string, text: string, url?: string): Promise<Template> {
  return layout(title, [`Sveiki, ${name}!`, text], url ? { label: "Atidaryti platformoje", url } : undefined);
}
