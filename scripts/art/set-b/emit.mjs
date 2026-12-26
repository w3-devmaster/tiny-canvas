import {writeFileSync} from 'node:fs';import A from './art.mjs';
for(const [c,N] of [['nature','NATURE'],['space','SPACE']]){
writeFileSync(new URL(`../../../src/content/${c}.ts`,import.meta.url),`import type { ColoringTemplate } from "./types";

/** Original line art. Lines hidden behind other shapes are cut out of the paths, never covered by a fill. */
const outline = (...parts: string[]) =>
  \`<g fill="none" stroke="#2B2B33" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">\${parts.join("")}</g>\`;

export const ${N}: ColoringTemplate[] = [
${A.filter(a=>a.cat===c).map(a=>`  {
    id: "${a.id}",
    category: "${c}",
    name: { th: "${a.th}", en: "${a.en}" },
    svg: outline(
${a.lines.map(l=>`      '${l}',`).join('\n')}
    ),
  },`).join('\n')}
];
`)}
