import fs from 'node:fs';import {A} from './art.mjs';import {render} from './lib.mjs';
const o=Object.fromEntries(Object.entries(A).map(([id,[th,en,layers]])=>[id,{th,en,svg:render(layers)}]));
for(const [c,K] of [['animals','ANIMALS'],['dinosaurs','DINOSAURS'],['vehicles','VEHICLES']]){
 let s=`import type { ColoringTemplate } from "./types";\n\n/**\n * Original line art authored for TinyCanvas. Overlapped lines are cut away rather than\n * covered, so everything except the ink is transparent and every region is closed.\n */\nexport const ${K}: ColoringTemplate[] = [\n`;
 for(const [id,v] of Object.entries(o))if(id.startsWith(c+'-'))s+=`  {\n    id: "${id}",\n    category: "${c}",\n    name: { th: "${v.th}", en: "${v.en}" },\n    svg: '${v.svg}',\n  },\n`;
 fs.writeFileSync(new URL(`../../../src/content/${c}.ts`,import.meta.url),s+'];\n')}
