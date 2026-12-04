import { getTranslations } from "next-intl/server";

export async function LegalPage({ kind }: { kind: "terms" | "privacy" }) {
  const t = await getTranslations("legal");
  const paragraphs = t.raw(kind) as string[];
  return (
    <article className="mx-auto grid max-w-3xl gap-4">
      <h1 className="text-2xl font-bold">{t(`${kind}Title`)}</h1>
      {paragraphs.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </article>
  );
}
