/**
 * Dūmų (smoke) patikra įdiegtai programai (11 etapas, scenarijai D01–D08 – docs/testavimas/scenarijai.md).
 * Nekeičia duomenų: tik skaito viešus puslapius ir tikrina, kad apsaugoti adresai atmeta užklausas be rakto.
 *
 *   npm run smoke -- https://likes-maistas.onrender.com
 *   CRON_SECRET=... npm run smoke -- https://...   # papildomai patikrina laiko užduotį su raktu
 */
const base = (process.argv[2] ?? process.env.APP_URL ?? "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(base)) {
  console.error("Naudojimas: npm run smoke -- <programos adresas, pvz. https://likes-maistas.onrender.com>");
  process.exit(1);
}

const checks = [];
function check(id, name, fn) {
  checks.push({ id, name, fn });
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// Nemokamas Render serveris gali „miegoti“ – pirmam atsakymui leidžiama iki 2 min.
async function get(path, init = {}) {
  return fetch(`${base}${path}`, { redirect: "manual", signal: AbortSignal.timeout(120_000), ...init });
}

check("D01", "sveikatos patikra: programa ir DB", async () => {
  const res = await get("/api/health");
  assert(res.status === 200, `būsena ${res.status}`);
  assert((await res.json()).status === "ok", "DB nepasiekiama");
});

check("D02", "pradžios puslapis lietuviškai", async () => {
  const res = await get("/");
  assert(res.status === 200, `būsena ${res.status}`);
  const html = await res.text();
  assert(/<html[^>]*lang="lt"/.test(html), 'nėra lang="lt"');
  assert(html.includes("/manifest.webmanifest"), "nėra nuorodos į manifestą");
});

check("D03", "PWA: manifestas, service worker, /offline", async () => {
  const manifest = await get("/manifest.webmanifest");
  assert(manifest.status === 200, `manifestas ${manifest.status}`);
  const m = await manifest.json();
  assert(m.display === "standalone" && m.icons?.length >= 3, "manifestas netinkamas");
  for (const path of ["/sw.js", "/offline", m.icons[0].src]) {
    const res = await get(path);
    assert(res.status === 200, `${path}: ${res.status}`);
  }
});

check("D04", "HTTPS (DG6)", async () => {
  if (base.startsWith("http://localhost") || base.startsWith("http://127.")) return "praleista (vietinis adresas)";
  assert(base.startsWith("https://"), "adresas ne HTTPS");
  const http = await fetch(base.replace("https://", "http://"), { redirect: "manual" }).catch(() => null);
  if (http) assert([301, 302, 307, 308].includes(http.status), `HTTP neperadresuojamas į HTTPS (${http.status})`);
});

check("D05", "asmeniniai puslapiai be prisijungimo nukreipia prisijungti (SR3)", async () => {
  for (const path of ["/rezervacijos", "/restoranas/atsiemimas", "/admin/restoranai"]) {
    const res = await get(path);
    const location = res.headers.get("location") ?? "";
    assert([302, 303, 307, 308].includes(res.status) && location.includes("/prisijungti"), `${path}: ${res.status}`);
  }
});

check("D06", "laiko užduotis be rakto atmetama (R34)", async () => {
  const res = await get("/api/cron/tick", { method: "POST" });
  assert(res.status === 401, `būsena ${res.status}`);
});

check("D07", "Stripe webhook be parašo atmetamas", async () => {
  const res = await get("/api/webhooks/stripe", {
    method: "POST",
    body: "{}",
    headers: { "content-type": "application/json" },
  });
  assert(res.status === 400, `būsena ${res.status}`);
});

check("D08", "laiko užduotis su raktu (jei nurodytas CRON_SECRET)", async () => {
  if (!process.env.CRON_SECRET) return "praleista (CRON_SECRET nenurodytas)";
  const res = await get("/api/cron/tick", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  assert(res.status === 200, `būsena ${res.status}`);
});

let failed = 0;
console.log(`Dūmų patikra: ${base}`);
for (const { id, name, fn } of checks) {
  try {
    const note = await fn();
    console.log(`✓ ${id} ${name}${note ? ` – ${note}` : ""}`);
  } catch (e) {
    failed += 1;
    console.log(`✗ ${id} ${name}: ${e instanceof Error ? e.message : e}`);
  }
}
console.log(failed ? `Nepavyko: ${failed} iš ${checks.length}` : `Visos ${checks.length} patikros praėjo`);
process.exit(failed ? 1 : 0);
