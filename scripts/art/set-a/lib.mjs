// Painter's-order line art with real hidden-line removal: only visible sub-curves are emitted.
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const pt=(c,t)=>{const u=1-t;return [0,1].map(k=>u*u*u*c[0][k]+3*u*u*t*c[1][k]+3*u*t*t*c[2][k]+t*t*t*c[3][k])};
const split=(c,t)=>{const a=lerp(c[0],c[1],t),b=lerp(c[1],c[2],t),d=lerp(c[2],c[3],t),e=lerp(a,b,t),f=lerp(b,d,t),g=lerp(e,f,t);return[[c[0],a,e,g],[g,f,d,c[3]]]};
const sub=(c,a,b)=>{let r=c;if(b<1)r=split(r,b)[0];if(a>0)r=split(r,a/b)[1];return r};
const line=(a,b)=>[a,lerp(a,b,1/3),lerp(a,b,2/3),b];
const mk=(segs,closed)=>{const poly=[];for(const s of segs)for(let i=0;i<14;i++)poly.push(pt(s,i/14));
 if(!closed)poly.push(segs.at(-1)[3]);const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);
 return{segs,closed,poly,bb:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]}};
function smooth(P,closed,k=.36){const n=P.length;const T=P.map((p,i)=>{if(p[2]==='c')return[0,0];let a=P[i-1],b=P[i+1];if(closed){a=P[(i-1+n)%n];b=P[(i+1)%n]}a??=p;b??=p;const d=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(...d)||1;return[d[0]/l,d[1]/l]});
 const S=[];for(let i=0;i<(closed?n:n-1);i++){const j=(i+1)%n,a=P[i],b=P[j],l=Math.hypot(b[0]-a[0],b[1]-a[1])*k;S.push([[a[0],a[1]],[a[0]+T[i][0]*l,a[1]+T[i][1]*l],[b[0]-T[j][0]*l,b[1]-T[j][1]*l],[b[0],b[1]]])}return S}
/** closed smooth shape; a point [x,y,'c'] is a corner */
export const blob=(...P)=>mk(smooth(P,true),true);
export const curve=(...P)=>mk(smooth(P,false),false);
export const ell=(x,y,rx,ry=rx,rot=0)=>{const k=.5523,r=rot*Math.PI/180,c=Math.cos(r),s=Math.sin(r),m=(a,b)=>[x+a*rx*c-b*ry*s,y+a*rx*s+b*ry*c];
 return mk([[m(1,0),m(1,k),m(k,1),m(0,1)],[m(0,1),m(-k,1),m(-1,k),m(-1,0)],[m(-1,0),m(-1,-k),m(-k,-1),m(0,-1)],[m(0,-1),m(k,-1),m(1,-k),m(1,0)]],true)};
/** polygon with rounded corners; point may be [x,y,r] */
export const poly=(r,...P)=>{const n=P.length,S=[];let prev,first;P.forEach((p,i)=>{const a=P[(i-1+n)%n],b=P[(i+1)%n],q=[p[0],p[1]],R=p[2]??r,la=Math.hypot(a[0]-p[0],a[1]-p[1]),lb=Math.hypot(b[0]-p[0],b[1]-p[1]);
 const s=lerp(q,a,Math.min(.49,R/la)),e=lerp(q,b,Math.min(.49,R/lb));if(prev)S.push(line(prev,s));else first=s;S.push([s,lerp(s,q,.58),lerp(e,q,.58),e]);prev=e});S.push(line(prev,first));return mk(S,true)};
export const rr=(x,y,w,h,r)=>poly(r,[x,y],[x+w,y],[x+w,y+h],[x,y+h]);
/** tapered tube along a smooth centreline; pts [x,y,radius] */
export const tube=(...P)=>{const S=smooth(P.map(p=>[p[0],p[1]]),false),R=smooth(P.map((p,i)=>[i*1000,p[2]]),false),L=[],Q=[];const N=4;
 S.forEach((s,i)=>{for(let j=0;j<=(i===S.length-1?N:N-1);j++){const t=j/N,p=pt(s,t),q=pt(s,Math.min(1,t+.02)),o=pt(s,Math.max(0,t-.02)),l=Math.hypot(q[0]-o[0],q[1]-o[1]),nx=-(q[1]-o[1])/l,ny=(q[0]-o[0])/l,w=pt(R[i],t)[1];L.push([p[0]+nx*w,p[1]+ny*w]);Q.push([p[0]-nx*w,p[1]-ny*w])}});
 const cap=(a,b,r)=>{const c=lerp(a,b,.5),h=[a[0]-c[0],a[1]-c[1]],n=[h[1]*r,-h[0]*r],k=.5523,A=(u,v)=>[c[0]+h[0]*u+n[0]*v,c[1]+h[1]*u+n[1]*v];return[[a,A(1,k),A(k,1),A(0,1)],[A(0,1),A(-k,1),A(-1,k),b]]};
 return mk([...smooth(L,false,.34),...cap(L.at(-1),Q.at(-1),1),...smooth(Q.slice().reverse(),false,.34),...cap(Q[0],L[0],1)],true)};
export const flipX=(s,cx)=>mk(s.segs.map(c=>c.map(p=>[2*cx-p[0],p[1]])),s.closed);
export const spin=(s,deg,cx,cy)=>{const r=deg*Math.PI/180,c=Math.cos(r),n=Math.sin(r);return mk(s.segs.map(g=>g.map(p=>[cx+(p[0]-cx)*c-(p[1]-cy)*n,cy+(p[0]-cx)*n+(p[1]-cy)*c])),s.closed)};
const has=(s,p)=>{if(!s.closed||p[0]<s.bb[0]||p[0]>s.bb[2]||p[1]<s.bb[1]||p[1]>s.bb[3])return false;let r=false;const q=s.poly;for(let i=0,j=q.length-1;i<q.length;j=i++){if((q[i][1]>p[1])!==(q[j][1]>p[1])&&p[0]<(q[j][0]-q[i][0])*(p[1]-q[i][1])/(q[j][1]-q[i][1])+q[i][0])r=!r}return r};
/** layer: one or more shapes merged into a single outline. opts.in = clip shapes */
export const L=(shapes,o={})=>({shapes:[shapes].flat(),clip:o.in?[o.in].flat():null,ghost:o.ghost});
export const dot=(x,y,rx,ry=rx)=>({raw:`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#2B2B33" stroke="none"/>`});
/** solid pupil with a see-through sparkle */
export const eye=(x,y,rx=36,ry=44)=>{const e=(a,b,c,d,s)=>`M${a-c} ${b}a${c} ${d} 0 1 ${s} ${2*c} 0a${c} ${d} 0 1 ${s} ${-2*c} 0Z`;const h=Math.round(rx*.36);
 return{raw:`<path d="${e(x,y,rx,ry,1)}${e(x+Math.round(rx*.3),y-Math.round(ry*.38),h,h,0)}" fill="#2B2B33" stroke="none" fill-rule="evenodd"/>`}};
const f=n=>String(Math.round(n*10)/10);
export function render(layers){let d='',raw='';
 const inL=(l,p)=>l.shapes.some(s=>has(s,p))&&(!l.clip||l.clip.some(s=>has(s,p)));
 layers.flat().forEach((l,i,all)=>{if(l.raw){raw+=l.raw;return}
  const later=all.slice(i+1).filter(m=>!m.raw&&!m.ghost);
  for(const s of l.shapes){const above=later.filter(m=>!m.clip?.includes(s));const vis=p=>!l.shapes.some(o=>o!==s&&has(o,p))&&(!l.clip||l.clip.some(c=>has(c,p)))&&!above.some(m=>inL(m,p));
   const runs=[];for(const g of s.segs){const N=60;let v=vis(pt(g,1e-4)),st=v?0:null;const cut=(a,b,va)=>{for(let k=0;k<18;k++){const m=(a+b)/2;if(vis(pt(g,m))===va)a=m;else b=m}return(a+b)/2};
     const add=(a,b)=>{if(b-a<1e-4)return;const c=sub(g,a,b),r=runs.at(-1);if(r&&a===0&&Math.hypot(r.at(-1)[3][0]-c[0][0],r.at(-1)[3][1]-c[0][1])<.01)r.push(c);else runs.push([c])};
     for(let k=1;k<=N;k++){const t=k===N?1-1e-4:k/N,w=vis(pt(g,t));if(w!==v){const x=cut((k-1)/N,t,v);if(v)add(st,x);else st=x;v=w}}if(v)add(st,1)}
   const same=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.01;
   if(s.closed&&runs.length>1&&same(runs.at(-1).at(-1)[3],runs[0][0][0]))runs[0]=[...runs.pop(),...runs[0]];
   for(const r of runs){d+=`M${f(r[0][0][0])} ${f(r[0][0][1])}`;for(const c of r){const [a,b,e,z]=c,l=Math.hypot(z[0]-a[0],z[1]-a[1])||1,off=p=>Math.abs((p[0]-a[0])*(z[1]-a[1])-(p[1]-a[1])*(z[0]-a[0]))/l;
     d+=off(b)<.05&&off(e)<.05?`L${f(z[0])} ${f(z[1])}`:`C${[b,e,z].map(p=>f(p[0])+' '+f(p[1])).join(' ')}`}if(s.closed&&same(r[0][0],r.at(-1)[3]))d+='Z'}}});
 return `<g fill="none" stroke="#2B2B33" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${raw}</g>`}
