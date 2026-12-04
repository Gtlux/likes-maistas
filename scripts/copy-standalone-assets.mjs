// Next.js `output: "standalone"` nekopijuoja statinių failų – juos nukopijuojame, kad veiktų `npm start`.
// Be to, pašaliname į standalone nukopijuotus .env failus: paslaptys neturi likti surinktoje programoje,
// o aplinkos kintamieji turi būti imami iš aplinkos (npm start juos įkelia per --env-file-if-exists).
import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";

const dir = ".next/standalone";
if (existsSync(dir)) {
  cpSync(".next/static", `${dir}/.next/static`, { recursive: true });
  cpSync("public", `${dir}/public`, { recursive: true });
  for (const f of readdirSync(dir)) {
    if (f.startsWith(".env")) rmSync(`${dir}/${f}`);
  }
}
