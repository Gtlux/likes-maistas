// PWA ikonų generavimas iš paprasto SVG logotipo (9 etapas): node scripts/generate-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const GREEN = "#2f8a4c";

/** Logotipas: dubenėlis su lapeliu (likęs maistas, kuris neišmetamas). `pad` – saugi zona maskable ikonai. */
function logo({ rounded, pad }) {
  const s = 512;
  const inner = s * (1 - 2 * pad);
  const k = inner / 512;
  const o = s * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${rounded ? 112 : 0}" fill="${GREEN}"/>
  <g transform="translate(${o} ${o}) scale(${k})">
    <path d="M96 268h320c0 92-72 156-160 156S96 360 96 268z" fill="#fff"/>
    <rect x="72" y="244" width="368" height="32" rx="16" fill="#fff"/>
    <path d="M262 226c-6-70 38-124 118-132 6 76-38 126-118 132z" fill="#bfe6c8"/>
    <path d="M262 226c18-44 50-76 92-98" stroke="${GREEN}" stroke-width="10" stroke-linecap="round" fill="none"/>
    <path d="M238 226c4-52-26-92-84-100-6 56 26 94 84 100z" fill="#e8f5eb"/>
  </g>
</svg>`;
}

await mkdir("public/icons", { recursive: true });
const icons = [
  { file: "icon.svg", svg: logo({ rounded: true, pad: 0.06 }) },
  { file: "icon-192.png", svg: logo({ rounded: true, pad: 0.06 }), size: 192 },
  { file: "icon-512.png", svg: logo({ rounded: true, pad: 0.06 }), size: 512 },
  // Maskable: fonas per visą plotą, turinys 80 % saugios zonos viduje
  { file: "maskable-512.png", svg: logo({ rounded: false, pad: 0.16 }), size: 512 },
  { file: "apple-touch-icon.png", svg: logo({ rounded: false, pad: 0.1 }), size: 180 },
];
for (const icon of icons) {
  const path = `public/icons/${icon.file}`;
  if (!icon.size) await writeFile(path, icon.svg);
  else await sharp(Buffer.from(icon.svg)).resize(icon.size, icon.size).png().toFile(path);
  console.log("sukurta", path);
}
