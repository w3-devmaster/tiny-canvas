// Reusable parts for the colouring packs. Everything returns layers or shapes from set-a/lib.mjs.
import {curve,ell,blob,poly,flipX,L} from './set-a/lib.mjs';
export * from './set-a/lib.mjs';
export const mir=(s,cx)=>[s,flipX(s,cx)];
/** w-shaped animal mouth hanging from a nose at x,y */
export const mouthW=(x,y,w=48,h=34)=>[L(curve([x,y-30],[x,y])),L(curve([x-w*1.5,y-4],[x-w*.8,y+h],[x,y])),L(curve([x,y],[x+w*.8,y+h],[x+w*1.5,y-4]))];
export const smile=(x,y,w=60,h=36)=>L(curve([x-w,y],[x,y+h],[x+w,y]));
export const leg=(x,top,w,bot)=>{const h=bot-top;return blob([x,top],[x+w*.52,top+h*.35],[x+w*.47,bot-h*.28],[x+w*.54,bot-32],[x+w*.4,bot],[x-w*.4,bot],[x-w*.54,bot-32],[x-w*.47,bot-h*.28],[x-w*.52,top+h*.35])};
export const toes=(x,w,bot)=>[-.17,.17].map(k=>L(curve([x+w*k,bot-4],[x+w*k*1.12,bot-26],[x+w*k*.9,bot-48])));
export const cloud=(x,y,s=1)=>L([ell(x,y,90*s,62*s),ell(x-95*s,y+22*s,70*s,45*s),ell(x+95*s,y+20*s,75*s,48*s)]);
export const star=(x,y,R,rot=0,k=.52)=>poly(R*.12,...Array.from({length:10},(_,i)=>{const a=(rot-90+i*36)*Math.PI/180,q=i%2?R*k:R;return[x+q*Math.cos(a),y+q*Math.sin(a)]}));
export const heart=(x,y,R)=>blob([x,y-R*.45,'c'],[x+R*.55,y-R*.85],[x+R,y-R*.25],[x+R*.6,y+R*.4],[x,y+R*.95,'c'],[x-R*.6,y+R*.4],[x-R,y-R*.25],[x-R*.55,y-R*.85]);
/** sun disc with short rays */
export const sun=(x,y,R)=>[L(ell(x,y,R)),...Array.from({length:10},(_,i)=>{const a=i*Math.PI/5,c=Math.cos(a),s=Math.sin(a);return L(curve([x+c*R*1.3,y+s*R*1.3],[x+c*R*1.6,y+s*R*1.6]))})];
