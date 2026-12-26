// Layered line-art compiler: hidden-line removal on exact cubic segments.
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function parse(d){ // -> [{closed, segs:[[p0,p1,p2,p3,isLine]]}]
  const tk=d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g); let i=0,cmd,cur=[0,0],st=[0,0],subs=[],s,pc=null;
  const n=()=>+tk[i++]; const line=p=>{ if(Math.hypot(p[0]-cur[0],p[1]-cur[1])>0.01) s.segs.push([cur,lerp(cur,p,1/3),lerp(cur,p,2/3),p,true]); cur=p;};
  while(i<tk.length){ if(/[a-zA-Z]/.test(tk[i]))cmd=tk[i++]; const R=cmd===cmd.toLowerCase(),C=cmd.toUpperCase(),o=R?cur:[0,0]; const P=()=>{const x=n(),y=n();return[x+o[0],y+o[1]]};
    if(C==='M'){cur=st=P();s={closed:false,segs:[]};subs.push(s);cmd=R?'l':'L';pc=null}
    else if(C==='L'){line(P());pc=null} else if(C==='H'){line([n()+o[0],cur[1]])} else if(C==='V'){line([cur[0],n()+o[1]])}
    else if(C==='C'){const a=P(),b=P(),e=P();s.segs.push([cur,a,b,e]);cur=e;pc=b}
    else if(C==='S'){const a=pc?[2*cur[0]-pc[0],2*cur[1]-pc[1]]:cur,b=P(),e=P();s.segs.push([cur,a,b,e]);cur=e;pc=b}
    else if(C==='Q'){const q=P(),e=P();s.segs.push([cur,lerp(cur,q,2/3),lerp(e,q,2/3),e]);cur=e;pc=null}
    else if(C==='A'){let rx=n(),ry=n(),ph=n()*Math.PI/180,la=n(),sw=n(),e=P();arc(s,cur,e,rx,ry,ph,la,sw);cur=e;pc=null}
    else if(C==='Z'){line(st);s.closed=true;pc=null} else throw Error(cmd)
  } return subs}
function arc(s,p,e,rx,ry,ph,la,sw){const c=Math.cos(ph),S=Math.sin(ph),dx=(p[0]-e[0])/2,dy=(p[1]-e[1])/2,x=c*dx+S*dy,y=-S*dx+c*dy;const L=x*x/rx/rx+y*y/ry/ry;if(L>1){rx*=Math.sqrt(L);ry*=Math.sqrt(L)}
  const k=(la!==sw?1:-1)*Math.sqrt(Math.max(0,(rx*rx*ry*ry-rx*rx*y*y-ry*ry*x*x)/(rx*rx*y*y+ry*ry*x*x))),cx=k*rx*y/ry,cy=-k*ry*x/rx,X=c*cx-S*cy+(p[0]+e[0])/2,Y=S*cx+c*cy+(p[1]+e[1])/2;
  const t0=Math.atan2((y-cy)/ry,(x-cx)/rx);let dt=Math.atan2((-y-cy)/ry,(-x-cx)/rx)-t0;if(sw&&dt<0)dt+=2*Math.PI;if(!sw&&dt>0)dt-=2*Math.PI;
  const m=Math.ceil(Math.abs(dt)/(Math.PI/2)-1e-6),h=dt/m,a=4/3*Math.tan(h/4),pt=(u,v)=>[X+c*rx*u-S*ry*v,Y+S*rx*u+c*ry*v];let cur=p;
  for(let j=0;j<m;j++){const A=t0+j*h,B=A+h,q=j===m-1?e:pt(Math.cos(B),Math.sin(B));s.segs.push([cur,pt(Math.cos(A)-a*Math.sin(A),Math.sin(A)+a*Math.cos(A)),pt(Math.cos(B)+a*Math.sin(B),Math.sin(B)-a*Math.cos(B)),q]);cur=q}}
const at=(g,t)=>{const u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;return[0,1].map(k=>a*g[0][k]+b*g[1][k]+c*g[2][k]+d*g[3][k])};
const poly=subs=>subs.map(s=>s.segs.flatMap(g=>{const m=g[4]?1:24;return Array.from({length:m},(_,i)=>at(g,i/m))}));
const inP=(pl,p)=>{let r=false;for(const q of pl)for(let i=0,j=q.length-1;i<q.length;j=i++){const a=q[i],b=q[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])r=!r}return r};
function sub(g,a,b){const sp=(g,t)=>{const q=lerp(g[0],g[1],t),r=lerp(g[1],g[2],t),s=lerp(g[2],g[3],t),u=lerp(q,r,t),v=lerp(r,s,t),w=lerp(u,v,t);return[[g[0],q,u,w],[w,v,s,g[3]]]};let h=a>0?sp(g,a)[1]:g;if(b<1)h=sp(h,(b-a)/(1-a))[0];return[h[0],h[1],h[2],h[3],g[4]]}
const f=x=>String(+x.toFixed(1)),F=p=>f(p[0])+' '+f(p[1]);
export const S=()=>{const it=[];const o={
  fill(d,w){it.push({d,occ:true,w});return o}, line(d,opt={}){it.push({d,...opt});return o}, mask(d){it.push({d,occ:true,hide:true});return o}, raw(m){it.push({raw:m});return o},
  dot(x,y,r=17,ry=r*1.25){return o.raw(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${r}" ry="${f(ry)}" fill="#2B2B33" stroke="none"/>`)},
  out(){const S=it.map(x=>x.raw?x:{...x,subs:parse(x.d)});S.forEach(x=>{if(x.occ)x.pl=poly(x.subs);if(x.inside)x.ip=poly(parse(x.inside));if(x.outside)x.op=poly(parse(x.outside))});const L=[];
    S.forEach((x,i)=>{if(x.raw)return L.push(x.raw);if(x.hide)return;const ov=S.slice(i+1).filter(y=>y.occ);const vis=p=>(!x.ip||inP(x.ip,p))&&(!x.op||!inP(x.op,p))&&!ov.some(y=>inP(y.pl,p));
      let D='';for(const s of x.subs){const runs=[];let cur=null;let whole=true;for(const g of s.segs){const N=64;let pv=vis(at(g,1e-4)),t0=0;const cuts=[];for(let k=1;k<=N;k++){const t=k===N?1-1e-4:k/N,v=vis(at(g,t));if(v!==pv){let a=k===1?1e-4:(k-1)/N,b=t;for(let z=0;z<20;z++){const m=(a+b)/2;vis(at(g,m))===pv?a=m:b=m}cuts.push([t0,b,pv]);t0=b;pv=v}}cuts.push([t0,1,pv]);
          for(const[a,b,v]of cuts){if(!v){whole=false;cur=null;continue}const h=sub(g,a,b);if(!cur){cur=[];runs.push(cur)}cur.push(h);if(b<1)cur=null}}
        if(s.closed&&!whole&&runs.length>1){const a=runs[0],z=runs.at(-1);if(Math.hypot(a[0][0][0]-z.at(-1)[3][0],a[0][0][1]-z.at(-1)[3][1])<.05){runs[0]=[...z,...a];runs.pop()}}
        for(const r of runs){const len=r.reduce((q,g)=>q+Math.hypot(g[3][0]-g[0][0],g[3][1]-g[0][1]),0);if(len<3)continue;D+='M'+F(r[0][0]);for(const g of r)D+=g[4]?'L'+F(g[3]):'C'+F(g[1])+' '+F(g[2])+' '+F(g[3]);if(s.closed&&whole)D+='Z'}}
      if(D)L.push(`<path d="${D}"${x.w?` stroke-width="${x.w}"`:''}/>`)});return L}};return o};
// shape helpers
export const el=(x,y,rx,ry=rx,r=0)=>{const a=r*Math.PI/180,c=Math.cos(a)*rx,s=Math.sin(a)*rx;return`M${x-c} ${y-s}A${rx} ${ry} ${r} 1 1 ${x+c} ${y+s}A${rx} ${ry} ${r} 1 1 ${x-c} ${y-s}Z`};
export const rp=(P,r=20)=>{let d='';P.forEach((p,i)=>{const a=P[(i-1+P.length)%P.length],b=P[(i+1)%P.length],q=p[2]??r,A=Math.hypot(a[0]-p[0],a[1]-p[1]),B=Math.hypot(b[0]-p[0],b[1]-p[1]),k=Math.min(q,A/2,B/2);const u=lerp(p,a,k/A),v=lerp(p,b,k/B);d+=(i?'L':'M')+u.slice(0,2).join(' ')+'Q'+p[0]+' '+p[1]+' '+v.slice(0,2).join(' ')});return d+'Z'};
export const rect=(x,y,w,h,r=20)=>rp([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],r);
export const star=(x,y,R,rot=0,k=.52,r=R*.22)=>rp(Array.from({length:10},(_,i)=>{const a=(rot-90+i*36)*Math.PI/180,q=i%2?R*k:R;return[x+q*Math.cos(a),y+q*Math.sin(a),i%2?r*.5:r]}));
export const scal=(P,b=.58)=>{let d=`M${P[0].slice(0,2).join(' ')}`;P.forEach((p,i)=>{const q=P[(i+1)%P.length],D=Math.hypot(q[0]-p[0],q[1]-p[1]);const flat=p[2];d+=flat?`L${q[0]} ${q[1]}`:`A${D*b} ${D*b} 0 ${b<.5?1:(p[3]??0)} 1 ${q[0]} ${q[1]}`});return d+'Z'};
export const spl=(P,closed=true,t=1)=>{const n=P.length,g=i=>closed?P[(i+n)%n]:P[Math.max(0,Math.min(n-1,i))];let d='M'+P[0].join(' ');for(let i=0;i<(closed?n:n-1);i++){const a=g(i-1),b=g(i),c=g(i+1),e=g(i+2);d+=`C${b[0]+(c[0]-a[0])/6*t} ${b[1]+(c[1]-a[1])/6*t} ${c[0]-(e[0]-b[0])/6*t} ${c[1]-(e[1]-b[1])/6*t} ${c[0]} ${c[1]}`}return d+(closed?'Z':'')};
export const tube=(d,w0,w1=w0)=>{const g=parse(d).flatMap(s=>s.segs),L=[],R=[];const T=[];g.forEach((s,i)=>{for(let k=i?1:0;k<=4;k++)T.push([s,k/4,(i+k/4)/g.length])});for(const[s,t,q]of T){const a=at(s,Math.max(0,t-.01)),b=at(s,Math.min(1,t+.01)),p=at(s,t),h=Math.hypot(b[0]-a[0],b[1]-a[1]),w=(w0+(w1-w0)*q)/2,nx=-(b[1]-a[1])/h*w,ny=(b[0]-a[0])/h*w;L.push([p[0]+nx,p[1]+ny]);R.push([p[0]-nx,p[1]-ny])}
  const A=spl(L,false),B=spl(R.reverse(),false);return A+B.replace('M','L')+'Z'};
export const tf=(d,fn)=>parse(d).map(s=>'M'+fn(s.segs[0][0]).join(' ')+s.segs.map(g=>g[4]?'L'+fn(g[3]).join(' '):'C'+[1,2,3].map(i=>fn(g[i]).join(' ')).join(' ')).join('')+(s.closed?'Z':'')).join('');
export const mir=(d,cx=800)=>tf(d,([x,y])=>[2*cx-x,y]);
export const rot=(x,y,a,k=1)=>{const c=Math.cos(a*Math.PI/180)*k,s=Math.sin(a*Math.PI/180)*k;return([u,v])=>[x+u*c-v*s,y+u*s+v*c]};
