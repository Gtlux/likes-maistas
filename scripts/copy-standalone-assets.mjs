// Next.js `output: "standalone"` nekopijuoja statinių failų – juos nukopijuojame, kad veiktų `npm start`.
import { cpSync, existsSync } from "node:fs";

if (existsSync(".next/standalone")) {
  cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
  cpSync("public", ".next/standalone/public", { recursive: true });
}
