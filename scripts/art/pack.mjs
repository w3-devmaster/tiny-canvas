// node scripts/art/pack.mjs check <category> <outDir> [idFilter]   coloured previews, sheet.png and a region report
// node scripts/art/pack.mjs emit [category...]                     writes src/content/pack/<category>.ts
import fs from 'node:fs';import path from 'node:path';import sharp from 'sharp';import {render} from './set-a/lib.mjs';
const [cmd,...args]=process.argv.slice(2),here=new URL('./pack/',import.meta.url);
const load=async c=>Object.entries((await import(new URL(`${c}.mjs`,here))).default).map(([id,[th,en,layers]])=>({id,th,en,svg:render(layers)}));
const W=1600,H=1200;
const tint=i=>{const h=(i*137.5)%360,f=n=>{const k=(n+h/30)%12;return Math.round(255*(.8-.18*Math.max(-1,Math.min(k-3,9-k,1))))};return[f(0),f(8),f(4)]};
if(cmd==='emit'){
 for(const c of args.length?args:fs.readdirSync(here).map(f=>path.basename(f,'.mjs'))){const items=await load(c);
  fs.writeFileSync(new URL(`../../src/content/pack/${c}.ts`,import.meta.url),`import type { ColoringTemplate } from "../types";\n\n/** Generated from scripts/art/pack/${c}.mjs by \`pnpm art\`. */\nexport const PACK: readonly ColoringTemplate[] = [\n${items.map(a=>`  {\n    id: "${a.id}",\n    category: "${c}",\n    name: { th: "${a.th}", en: "${a.en}" },\n    svg: '${a.svg}',\n  },\n`).join('')}];\n`);console.log(c,items.length)}
}else if(cmd==='check'){
 const [c,out,only]=args;fs.mkdirSync(out,{recursive:true});const items=(await load(c)).filter(a=>!only||only.split(',').some(o=>a.id.includes(o)));const tiles=[];
 for(const [k,a] of items.entries()){
  const px=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" width="1600" height="1200">${a.svg}</svg>`)).ensureAlpha().raw().toBuffer();
  const lab=new Int32Array(W*H),st=new Int32Array(W*H),R=[];let x0=W,x1=0,y0=H,y1=0;
  for(let i=0;i<W*H;i++){if(px[i*4+3]>=100){const x=i%W,y=i/W|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);continue}if(lab[i])continue;
   const id=R.length+1;let sp=0,n=0,sx=0,sy=0;st[sp++]=i;lab[i]=id;while(sp){const p=st[--sp],x=p%W,y=p/W|0;n++;sx+=x;sy+=y;const go=q=>{if(!lab[q]&&px[q*4+3]<100){lab[q]=id;st[sp++]=q}};if(x)go(p-1);if(x<W-1)go(p+1);if(y)go(p-W);if(y<H-1)go(p+W)}R.push([n,sx/n|0,sy/n|0])}
  const o=Buffer.alloc(W*H*3);for(let i=0;i<W*H;i++){const al=px[i*4+3]/255,t=lab[i]>1?tint(lab[i]):[255,255,255];for(let j=0;j<3;j++)o[i*3+j]=t[j]*(1-al)+43*al}
  const file=path.join(out,a.id+'.png');await sharp(o,{raw:{width:W,height:H,channels:3}}).resize(1000).png().toFile(file);
  tiles.push({input:await sharp(file).resize(490).toBuffer(),left:(k%3)*500+5,top:(k/3|0)*375+4});
  const r=R.slice(1),m=Math.min(x0,y0,W-1-x1,H-1-y1);
  console.log(a.id,'| regions',r.filter(q=>q[0]>=1500).length,'| margin',m,m<50?'TOO CLOSE TO EDGE':'','| small',r.filter(q=>q[0]>=150&&q[0]<2600).map(q=>`${q[0]}@${q[1]},${q[2]}`).join(' ')||'none','| bytes',a.svg.length)}
 await sharp({create:{width:1500,height:Math.ceil(items.length/3)*375+4,channels:3,background:'#888'}}).composite(tiles).png().toFile(path.join(out,'sheet.png'));
}
