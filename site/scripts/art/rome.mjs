// Draws Rome's landmarks from sections: the Colosseum, the Pantheon, St. Peter's Basilica, the colonnade and obelisk in front of it, the Altare della Patria with the museum behind it, the Arch of Constantine and Castel Sant'Angelo.
//   node site/scripts/art/rome.mjs FOLDER
// The large ones become 3D models with stone, brick, lead and tiles, saved in FOLDER as .glb files. The script prints the command that puts each on the map. The others are written as sections.
// rome.json holds their outlines and sections from OpenStreetMap (ODbL), as [latitude, longitude]. Every shape is in meters east and north of its own middle.
import fs from "node:fs";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { applyEdits, flatten } from "../../../packages/opencities/src/engine/data.ts";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { partGeometry } from "../../../packages/opencities/src/engine/parts.ts";
import { glb, shape } from "./tools.mjs";
const folder = process.argv[2]; if (!folder) { console.error("Name a folder for the models"); process.exit(1); }
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../../../places/it/rome/${f}.json`, import.meta.url), "utf8")), { center } = read("place"), { hills } = read("scene");
/** The surface of each color, where it isn't smooth stone. */
const SURFACE = Object.fromEntries(Object.entries({
  brick: "#a08a74 #8d7762 #a5785a #b98a68 #a67e63 #a98367", ashlar: "#6f675c #cdb795 #c3ab88 #d6cbb6 #d9c7a6 #ebe7de #b79c84 #e5e0d5", tile: "#a5664c #a9775a #a5654c", lead: "#93a1a9 #a3a39c #aaa595 #c9c5b8", metal: "#4d5148 #6b6358 #5d5a4c", gold: "#b08d3f #c9a64e #b9a56a",
  paint: "#3b3029 #40372f #2e2824 #2f2b28 #3b332d #4a4238 #6f6557 #6f6350", glass: "#55606b #59636b",
}).flatMap(([k, l]) => l.split(" ").map((c) => [c, k]))), skin = (c) => `${SURFACE[c] ?? "stone"} ${c}`;
const out = new URL("../../../places/it/rome/buildings", import.meta.url).pathname, G = JSON.parse(fs.readFileSync(new URL("rome.json", import.meta.url)));
const K=111320,R=(v,n=2)=>+v.toFixed(n),TAU=Math.PI*2;
class Shape{constructor(la,lo){this.la=la;this.lo=lo;this.kx=K*Math.cos(la*Math.PI/180);this.s=[];this.loose=[];}
 // A flat piece from [east, north, up] corners, turned to face `to`. Only for models.
 flat(c,pts,to){const [a,b,d]=pts,u=b.map((v,i)=>v-a[i]),w=d.map((v,i)=>v-a[i]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];this.loose.push([c,n[0]*to[0]+n[1]*to[1]+n[2]*to[2]<0?[...pts].reverse():pts]);}
 // The curved top of an opening. at(x,d) is a spot x to the side of its middle and d into the wall; r is half its width, and the curve runs from `low` to `high`.
 arch(c,at,r,d0,d1,low,high,n=10,inside=c){const h=(x)=>low+(high-low)*Math.sqrt(Math.max(0,1-(x/r)**2)),p=(x,d,z)=>[...at(x,d),z],f=at(0,d0),b=at(0,d1),out=[f[0]-b[0],f[1]-b[1],0];for(let i=0;i<n;i++){const x=-r*Math.cos(i/n*Math.PI),y=-r*Math.cos((i+1)/n*Math.PI),m=(x+y)/2,q=at(m,d0),o=at(0,d0);for(const [d,s] of[[d0,1],[d1,-1]])this.flat(c,[p(x,d,h(x)),p(y,d,h(y)),p(y,d,high),p(x,d,high)],out.map(v=>v*s));this.flat(inside,[p(x,d0,h(x)),p(y,d0,h(y)),p(y,d1,h(y)),p(x,d1,h(x))],[o[0]-q[0],o[1]-q[1],low-h(m)-0.01]);}}
 // A round panel on a wall, and its rim.
 disc(c,at,r,z,d,rim,n=20){const p=(a,q,e)=>[...at(q*Math.cos(a),e),z+q*Math.sin(a)],f=at(0,d),b=at(0,d+1),out=[f[0]-b[0],f[1]-b[1],0];for(let i=0;i<n;i++){const a=i/n*TAU,e=(i+1)/n*TAU;this.flat(c,[p(a,0,d),p(a,r,d),p(e,r,d)],out);this.flat(rim,[p(a,r,d-0.1),p(a,r*1.14,d-0.1),p(e,r*1.14,d-0.1),p(e,r,d-0.1)],out);this.flat(rim,[p(a,r,d-0.1),p(e,r,d-0.1),p(e,r,d),p(a,r,d)],[...at(0,d).map((v,k)=>v-at(r*Math.cos(a),d)[k]),-Math.sin(a)]);this.flat(rim,[p(a,r*1.14,d-0.1),p(e,r*1.14,d-0.1),p(e,r*1.14,d+0.3),p(a,r*1.14,d+0.3)],[...at(r*Math.cos(a),d).map((v,k)=>v-at(0,d)[k]),Math.sin(a)]);}}
 // An upright pane on a wall, with a round top if `curve` is set.
 pane(c,at,w,z0,z1,d=-0.05,curve=false){const r=w/2,p=[[-r,z0],[r,z0]];if(curve)for(let i=0;i<=8;i++)p.push([r*Math.cos(i/8*Math.PI),z1-r+r*Math.sin(i/8*Math.PI)]);else p.push([r,z1],[-r,z1]);const f=at(0,0),b=at(0,1);this.flat(c,p.map(([x,z])=>[...at(x,d),z]),[f[0]-b[0],f[1]-b[1],0]);}
 // Saves the shape as a 3D model. Its height, sources and notes stay in buildings/, for the panel.
 model(id,name,facts,shapeSources,notes){
  if(facts)fs.writeFileSync(out+"/"+id+".json",JSON.stringify({id,name,by:"armandParser",facts,shapeSources,notes},null,2)+"\n");else fs.rmSync(out+"/"+id+".json",{force:true});
  if(!facts)notes+=" Drawn from "+shapeSources.join(", ")+" by site/scripts/art/rome.mjs.";
  const {parts}=applyEdits({buildings:[],parts:[]},{buildings:{[id]:{id,name,sections:this.s}},businesses:[]},center),[east,north]=flatten(center)([this.la,this.lo]),foot=groundFrom(hills)([east,north]),ground=groundOf(hills),m=shape();let lift=null,top=0;
  parts.forEach((part,k)=>{const {wall,roofColor=wall,roof,top:high}=this.s[k],g=partGeometry([part],()=>0,ground,undefined,parts),{position:p,normal}=g.attributes;let most=-1e9;
   for(let i=0;i<g.index.count;i+=3){const t=[0,1,2].map(j=>g.index.getX(i+j)),q=t.map(v=>[p.getX(v)-east/2,p.getY(v)-foot,p.getZ(v)+north/2]);most=Math.max(most,...q.map(v=>v[1]));m.tri(skin(normal.getY(t[0])>0.05?roofColor:wall),...q);}
   if(lift===null&&!roof)lift=most-high;top=Math.max(top,most);});
  const at=([x,y,z])=>[x,z+lift,-y];for(const [c,pts] of this.loose)for(let i=1;i+1<pts.length;i++)m.tri(skin(c),at(pts[0]),at(pts[i]),at(pts[i+1]));
  const file=name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g,"-")+".glb";fs.writeFileSync(folder+"/"+file,glb(m));let n=0;for(const v of m.sets.values())n+=v.length/9;
  console.log("MODEL "+JSON.stringify({file,id,name,at:this.la+", "+this.lo,notes,triangles:n,top:R(top),lift:R(lift)}));}
 xy(la,lo){return[(lo-this.lo)*this.kx,(la-this.la)*K];}
 add(ring,base,top,o={}){const p=ring.filter((q,i)=>{const z=ring[(i+1)%ring.length];return Math.hypot(q[0]-z[0],q[1]-z[1])>0.015;});if(p.length<3)return;let a=0;p.forEach((q,i)=>{const z=p[(i+1)%p.length];a+=q[0]*z[1]-z[0]*q[1];});if(Math.abs(a)/2<0.1)return;const {wall,win="none",...r}=o;this.s.push({outline:p.map(q=>[R(this.la+q[1]/K,7),R(this.lo+q[0]/this.kx,7)]),...(base>0&&{base:R(base)}),top:R(top),...r,wall,windows:win});}
 box(c,u,w,d,b,t,o){const v=[-u[1],u[0]];this.add([[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[c[0]+u[0]*w/2*i+v[0]*d/2*j,c[1]+u[1]*w/2*i+v[1]*d/2*j]),b,t,o);}
 gon(c,r,n,b,t,o,turn=0){this.add([...Array(n)].map((_,i)=>[c[0]+r*Math.cos(turn+i/n*TAU),c[1]+r*Math.sin(turn+i/n*TAU)]),b,t,o);}
 arc(c,r0,r1,a0,a1,n,b,t,o){const e=(r)=>[...Array(n+1)].map((_,i)=>{const a=a0+(a1-a0)*i/n;return[c[0]+r*Math.cos(a),c[1]+r*Math.sin(a)];});this.add([...e(r1),...e(r0).reverse()],b,t,o);}
 hoop(c,r0,r1,n,b,t,o){this.arc(c,r0,r1,0,Math.PI,n/2,b,t,o);this.arc(c,r0,r1,Math.PI,TAU,n/2,b,t,o);}
 save(id,name,facts,shapeSources,notes){const tri=this.s.reduce((n,s)=>n+s.outline.length*(s.roof==="dome"?16:s.roof==="pointed"?4:3),0);const j={id,name,by:"armandParser",...(facts&&{facts}),shapeSources,notes};const h=JSON.stringify(j,null,2).slice(0,-2);fs.writeFileSync(out+"/"+id+".json",h+',\n  "sections": [\n    '+this.s.map(s=>JSON.stringify(s)).join(",\n    ")+"\n  ]\n}\n");console.log(name,this.s.length,"sections",tri,"triangles, top",Math.max(...this.s.map(s=>s.top)),"notes",notes.length);}}
const bearing=(x,y)=>(Math.round(Math.atan2(x,y)*180/Math.PI)+360)%360;
const DAY="2026-12-25",osm=(id)=>"https://www.openstreetmap.org/"+(id[0]==="r"?"relation/":"way/")+id.slice(1),C=(f)=>"https://commons.wikimedia.org/wiki/File:"+f;
const offset=(ring,d)=>{let a=0;ring.forEach((q,i)=>{const z=ring[(i+1)%ring.length];a+=q[0]*z[1]-z[0]*q[1];});const s=a>0?1:-1;const n=ring.length;return ring.map((q,i)=>{const p=ring[(i+n-1)%n],z=ring[(i+1)%n];const e=[[q[0]-p[0],q[1]-p[1]],[z[0]-q[0],z[1]-q[1]]].map(v=>{const l=Math.hypot(...v)||1;return[v[1]/l*s,-v[0]/l*s];});const m=[e[0][0]+e[1][0],e[0][1]+e[1][1]],k=Math.max(0.6,(m[0]*m[0]+m[1]*m[1])/2);return[q[0]+m[0]*d/k,q[1]+m[1]*d/k];});};
// The sides of a ring. at(x,d) is a spot x meters along from the middle and d meters into the wall.
const sidesOf=(ring)=>{let a=0;ring.forEach((q,i)=>{const z=ring[(i+1)%ring.length];a+=q[0]*z[1]-z[0]*q[1];});const s=a>0?1:-1;return ring.map((p,i)=>{const q=ring[(i+1)%ring.length],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1,u=[(q[0]-p[0])/l,(q[1]-p[1])/l],n=[u[1]*s,-u[0]*s],m=[(p[0]+q[0])/2,(p[1]+q[1])/2];return{l,u,n,m,at:(x,d)=>[m[0]+u[0]*x-n[0]*d,m[1]+u[1]*x-n[1]*d]};});};
const open=(l)=>{const e=l.at(-1);return Math.abs(e[0]-l[0][0])<1e-9&&Math.abs(e[1]-l[0][1])<1e-9?l.slice(0,-1):l;};
/* ---------- Colosseum ---------- */
{const S=new Shape(41.89026025,12.49237365),TR="#cdb795",TR2="#c3ab88",BR="#a5785a",DK="#3b3029",IN="#b39a7a";
 const pts=G.colosseum.outer.flat().map(q=>S.xy(...q)),pol=(p)=>(Math.atan2(p[1],p[0])*180/Math.PI+360)%360;
 const A=pts.filter(p=>{const g=pol(p);return g>=335||g<=148;}),B=pts.filter(p=>{const g=pol(p);return g>=170&&g<=318;});
 const err=(P,[x,y,a,b,t])=>{let s=0;for(const p of P){const X=(p[0]-x)*Math.cos(t)+(p[1]-y)*Math.sin(t),Y=-(p[0]-x)*Math.sin(t)+(p[1]-y)*Math.cos(t),k=Math.hypot(X/a,Y/b);s+=Math.min(4,((k-1)*Math.hypot(X,Y))**2);}return s/P.length;};
 // One ellipse for the outer wall, and the same one moved inward for the inner wall.
 const all=(v)=>err(A,v)+err(B,[v[0],v[1],v[2]-v[5],v[3]-v[5],v[4]]);let v=[0,0,94,78,-0.5,10.5],e=all(v),st=[2,2,2,2,0.1,1];for(let i=0;i<4000;i++){const k=i%6;for(const s of[1,-1]){const w=[...v];w[k]+=s*st[k];const f=all(w);if(f<e){e=f;v=w;}}if(i%60===59)st=st.map(x=>x*0.85);}
 const [cx,cy,a,b,t,dB]=v;console.log("ellipse",v.map(x=>R(x,2)).join(),"rms A",R(Math.sqrt(err(A,v))),"B",R(Math.sqrt(err(B,[cx,cy,a-dB,b-dB,t]))));
 const N=80,M=7200,len=[0];const E=(q)=>[a*Math.cos(q),b*Math.sin(q)];for(let i=1;i<=M;i++){const p=E((i-1)/M*TAU),q=E(i/M*TAU);len.push(len[i-1]+Math.hypot(q[0]-p[0],q[1]-p[1]));}
 const tt=(s)=>{s=((s%N)+N)%N;const L=s/N*len[M];let lo=0,hi=M;while(hi-lo>1){const m=(lo+hi)>>1;len[m]<=L?lo=m:hi=m;}return(lo+(L-len[lo])/(len[hi]-len[lo]))/M*TAU;};
 const P=(s,d)=>{const q=tt(s),n=[Math.cos(q)/a,Math.sin(q)/b],l=Math.hypot(...n),p=E(q),X=p[0]-n[0]/l*d,Y=p[1]-n[1]/l*d;return[cx+X*Math.cos(t)-Y*Math.sin(t),cy+X*Math.sin(t)+Y*Math.cos(t)];};
 const slab=(s0,s1,d0,d1,z0,z1,o,n=Math.max(1,Math.round((s1-s0)*2)))=>{const l=(d)=>[...Array(n+1)].map((_,i)=>P(s0+(s1-s0)*i/n,d));S.add([...l(d0),...l(d1).reverse()],z0,z1,o);};
 const round=(d0,d1,z0,z1,o)=>{slab(0,40,d0,d1,z0,z1,o,40);slab(40,80,d0,d1,z0,z1,o,40);};
 // Which bays still have the outer wall.
 let from=null;for(let i=0;i<N;i++){const g=pol(P(i+0.5,0)),p=pol(P(i-0.5,0));if((g>=331||g<=152)&&!(p>=331||p<=152))from=i;}let n=0;while((()=>{const g=pol(P(from+n+0.5,0));return g>=331||g<=152;})())n++;
 console.log("outer wall from bay",from,"for",n);
 const H=0.31,T=[0,11.5,23,34],arch=(i,d0,d1,z,wall)=>S.arch(wall,(x,d)=>P(i+0.5+x,d),H,d0,d1,z+7.1,z+9.2,10);
 const end=from+n,levels=[3,2,1]; // how many bays each floor goes on past the tall end, as Valadier's buttress steps down
 for(let f=0;f<3;f++){const z=T[f],last=end+levels[f];for(let i=from;i<last;i++)arch(i,0,2.6,z,i>=end-1?"#b98a68":TR);
  slab(from,last,0,2.6,z+9.2,T[f+1]+(f<2?1.1:0),{wall:TR});slab(from-0.1,last+0.1,-0.65,0,T[f+1]-0.8,T[f+1],{wall:"#d8c5a6"});slab(from,last,2.6,dB,T[f+1]-0.6,T[f+1],{wall:IN});}
 for(let i=from;i<=end;i++){slab(i-0.19,i+0.19,0,2.6,0,34,{wall:TR},1);slab(i-0.075,i+0.075,-0.5,0,0,47.6,{wall:"#d3c09f"},1);}
 for(let i=1;i<=3;i++)slab(end+i-0.19,end+i+0.19,-0.3,2.6,0,T[4-i],{wall:"#b98a68"},1);
 slab(end,end+0.9,0,2.6,34,46,{wall:BR,roof:"slope",roofHeight:11.5,slopeToward:(()=>{const p=P(end,0),q=P(end+0.9,0);return bearing(q[0]-p[0],q[1]-p[1]);})()},1);
 slab(from,end,0,2.3,34,48.5,{wall:TR});slab(from,end,-0.7,0,47.6,48.5,{wall:"#d8c5a6"});slab(from,end,-0.3,0,43.2,43.7,{wall:"#d8c5a6"});
 for(let i=from;i<end;i+=2)slab(i+0.38,i+0.62,-0.08,0.2,38.6,40.7,{wall:DK},1);
 // Dark corridors behind the outer arches, so they read as openings.
 for(let f=0;f<3;f++)slab(from+0.3,end+levels[f]-0.3,4.4,4.9,T[f],T[f+1]-0.6,{wall:DK});
 // The brick buttress at the east end.
 slab(from-0.55,from,-0.4,6,0,48.5,{wall:BR},1);slab(from-0.5,from,6,dB,0,30,{wall:BR},1);
 for(let i=0;i<N;i++){const k=((i-from)%N+N)%N,hid=k>0&&k<n+1;for(let f=0;f<2;f++)if(!hid)arch(i,dB,dB+2.6,T[f],TR2);
  slab(i-0.19,i+0.19,dB,dB+2.6,0,23,{wall:TR2},1);if(!hid){slab(i-0.09,i+0.09,dB-0.45,dB,0,28.6,{wall:"#cfbb99"},1);if(i%3)slab(i+0.4,i+0.6,dB-0.08,dB+0.2,31,33.4,{wall:DK},1);}}
 round(dB,dB+2.6,9.2,12.6,{wall:TR2});round(dB,dB+2.6,20.7,29,{wall:TR2});round(dB+0.1,dB+2.2,29,36,{wall:BR});
 const o0=((end+3)%N),o1=o0+(N-n-3)-0.6;slab(o0,o1,dB-0.5,dB,10.8,11.4,{wall:"#d3c09f"});slab(o0,o1,dB-0.5,dB,22.3,22.9,{wall:"#d3c09f"});
 round(dB+3.6,dB+4.2,0,22.8,{wall:DK});
 const far=52.5,d0=dB+4.2,zz=[24,21,18,15.5,13,10.5,8,5];zz.forEach((z,i)=>round(d0+(far-d0)*i/8,d0+(far-d0)*(i+1)/8,0,z,{wall:i%3===2?"#9a7d61":IN,roofColor:i%2?"#a58c6e":"#b59d7e"}));
 S.add([...Array(48)].map((_,i)=>P(i/48*N,far)),0,0.4,{wall:"#7d6650",roofColor:"#7d6650"});
 const u=[Math.cos(t),Math.sin(t)],w=[-u[1],u[0]];for(let j=-6;j<=6;j++){const y=j*3.3,h=(a-far)*Math.sqrt(1-(y/(b-far+0.5))**2)-2;if(h>4)S.box([cx+w[0]*y,cy+w[1]*y],u,h*2,0.9,0,3.2,{wall:"#a98c6d"});}
 S.model("r1834818","Colosseum",{height:{value:48,source:"https://en.wikipedia.org/wiki/Colosseum",checked:DAY}},[osm("r1834818"),C("Colosseo_2020.jpg"),C("Rome_(IT),_Kolosseum_--_2013_--_3400.jpg"),C("Colosseum_exterior,_inner_and_outer_wall_AvL.jpg")],"The two rings follow the map's outline, and the surviving outer wall stands where the map shows it. The heights of the floors, the inner wall (36 m on the map), the seats and the buttresses at both ends, and all colors, are estimated from the photos. Every bay has the same width. The walls under the arena are only suggested.");}
/* ---------- Arch of Constantine ---------- */
{const S=new Shape(41.8897623,12.4906668),W="#d6cbb6",W2="#e2d9c7",Y="#c9a878",a=S.xy(41.8898183,12.4905269),b=S.xy(41.889767,12.4908255),l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],v=[-u[1],u[0]],at=(x,y)=>[u[0]*x+v[0]*y,u[1]*x+v[1]*y],bx=(x,y,w,d,z0,z1,o)=>S.box(at(x,y),u,w,d,z0,z1,o);
 const D=5.6,X=8,bays=[[0,6.5,11.5],[-X,3.4,7.4],[X,3.4,7.4]];
 for(const [x0,x1] of[[-12.6,-X-1.7],[-X+1.7,-3.25],[3.25,X-1.7],[X+1.7,12.6]])bx((x0+x1)/2,0,x1-x0,D,0,12.6,{wall:W});
 for(const [x,w,h] of bays){bx(x,0,w,D,h,12.6,{wall:W});S.arch(W,(e,d)=>at(x+e,d-D/2),w/2,0,D,h-w/2,h,16);for(const s of[-1,1])bx(x,s*(D/2+0.12),w>4?0.9:0.6,0.3,h-0.1,h+(w>4?1:0.7),{wall:W2});}
 bx(0,0,25.4,D+0.5,12.6,14.2,{wall:W2});bx(0,0,24.8,D-0.2,14.2,20.2,{wall:W});bx(0,0,25.4,D+0.6,20.2,21,{wall:W2});
 for(const s of[-1,1]){for(const x of[-11.6,-4.7,4.7,11.6]){bx(x,s*3.35,1.5,1.3,0,3.4,{wall:W2});S.gon(at(x,s*3.4),0.45,10,3.4,11.4,{wall:Y});bx(x,s*3.35,1.2,1.1,11.4,12.6,{wall:W2});bx(x,s*3.3,1.5,1.4,12.6,14.2,{wall:W2});bx(x,s*3.1,1.1,0.8,14.2,17.4,{wall:"#b9a5a0"});}
  bx(0,s*2.72,7.6,0.1,15,19.4,{wall:"#cabda5"});for(const x of[-9.9,-6.3,6.3,9.9]){bx(x,s*2.74,2.6,0.16,14.8,19.4,{wall:"#bfb29b"});}for(const x of[-9.7,-6.4,6.4,9.7])S.disc("#bfb29b",(e,d)=>at(x+e,s*(D/2+0.02-d)),1.05,9.9,0,W2);for(const x of[-X,X])bx(x,s*(D/2+0.03),6.2,0.14,7.75,8.55,{wall:"#bfb29b"});}
 S.model("w23590989","Arch of Constantine",{height:{value:21,source:"https://en.wikipedia.org/wiki/Arch_of_Constantine",checked:DAY}},[osm("w23590989"),"https://en.wikipedia.org/wiki/Arch_of_Constantine",C("Arch_of_Constantine_(Rome)_-_South_side,_from_Via_triumphalis.jpg")],"Wikipedia gives 21 m, the same as the map, and the size of the three openings. Turismo Roma says about 25 m. The columns, statues, panels and colors are estimated from the photo.");}
/* ---------- Bernini's Colonnade ---------- */
for(const [id,part] of[["r12043628",G.colonnade.north],["w149958437",G.colonnade.south]]){const S=new Shape(41.9022,12.4573),W="#d9cfbb",xy=(l)=>l.map(q=>S.xy(...q));
 for(const q of part.columns)S.gon(S.xy(...q),0.6,8,0,15,{wall:W});
 S.add(xy(part.outer),15,17,{wall:"#e0d7c5",roofColor:"#cfc5b2"});
 for(const g of part.gables)S.add(xy(g.ring),17,21,{wall:W,roof:"gable",roofHeight:3.6,roofColor:"#a5654c",...(g.across&&{ridge:"short"})});
 S.save(id,"Bernini's Colonnade",null,[osm(id),"https://en.wikipedia.org/wiki/St._Peter%27s_Square"],"The columns stand where OpenStreetMap has them, and the heights (15 m to the beam, 17 m to its top, 21 m to the ridge) are the map's too. Their thickness, the slope of the roofs and all colors are estimated. The statues along the top are left out.");}
/* ---------- Vatican Obelisk ---------- */
{const S=new Shape(41.90224,12.4572612),ST="#d8cfbe",GR="#b08a78",c=[0,0],u=[1,0];
 S.add(open(G.colonnade.base).map(q=>S.xy(...q)),0,1,{wall:ST});S.box(c,u,6,6,1,2.6,{wall:ST});S.box(c,u,4.4,4.4,2.6,8.4,{wall:ST});S.box(c,u,5,5,8.4,9.2,{wall:ST});S.box(c,u,3.2,3.2,9.2,10,{wall:"#6b5d4a"});
 for(let i=0;i<8;i++){const w=2.8-0.95*i/8;S.box(c,u,w,w,10+2.9*i,12.9+2.9*i,{wall:GR});}
 S.box(c,u,1.85,1.85,33.2,35.5,{wall:GR,roof:"pointed",roofHeight:2.2});S.gon(c,0.7,8,35.2,38.4,{wall:"#6b5d4a",roof:"dome",roofHeight:0.7});S.box(c,u,0.4,0.4,38.4,41,{wall:"#6b5d4a"});S.box(c,u,1.6,0.4,39.7,40.1,{wall:"#6b5d4a"});
 S.save("w23952126","Vatican Obelisk",{height:{value:41,source:"https://en.wikipedia.org/wiki/St._Peter%27s_Square",checked:DAY}},[osm("w23952126"),osm("w799694267"),"https://en.wikipedia.org/wiki/St._Peter%27s_Square"],"41 m is to the top of the cross, and the stone itself is 25.5 m. The steps, the pedestal, how much the stone narrows, the bronze on top and all colors are estimated.");}
/* ---------- Pantheon ---------- */
{const S=new Shape(41.898648,12.476786),BR="#a67e63",ST="#c9bca4",LD="#a3a39c",c=[3.9,-9.7];
 const ring=G.pantheon.parts.find(p=>p.id==="w23840631").outer[0].map(q=>S.xy(...q));const m=[0,1].map(i=>(Math.max(...ring.map(p=>p[i]))+Math.min(...ring.map(p=>p[i])))/2);
 for(const [r,b,t,o] of[[28,0,11.6,{wall:BR}],[27.9,12.2,21.4,{wall:BR}],[27.8,22.2,31.2,{wall:BR}],[28.5,11.6,12.2,{wall:ST}],[28.6,21.4,22.2,{wall:ST}],[28.7,31.2,32.2,{wall:ST,roofColor:"#b0a896"}]])S.gon(c,r,72,b,t,o);
 // Seven steps, then the lead-covered dome up to its opening.
 for(let i=0;i<6;i++)S.gon(c,24.6-i*1.12,72,32.2+(i?i*0.72-0.72:0),32.2+(i+1)*0.72,{wall:ST,roofColor:"#aaa595"});
 const r0=19,z0=36.4,top=43.3,ro=4.46,sag=top-z0,Rr=(r0*r0-ro*ro+0)/(2*sag)-sag/2,zc=z0-Math.sqrt(0+Math.max(0,1));const RS=(()=>{let lo=19.01,hi=200;for(let k=0;k<80;k++){const q=(lo+hi)/2,h=Math.sqrt(q*q-ro*ro)-Math.sqrt(q*q-r0*r0);h>sag?lo=q:hi=q;}return lo;})(),up=(r)=>z0+Math.sqrt(RS*RS-r*r)-Math.sqrt(RS*RS-r0*r0);
 const rr=[19,17,14.8,12.2,9.6,7,ro],SEG=36;for(let k=0;k<rr.length-1;k++)for(let j=0;j<SEG;j++){const a0=j/SEG*TAU,a1=(j+1)/SEG*TAU,mid=(a0+a1)/2;const hi=up(rr[k+1]),lo=up(rr[k]);S.arc(c,rr[k+1],rr[k],a0,a1,1,32,hi,{wall:LD,roofColor:LD,roof:"slope",roofHeight:R(hi-lo),slopeToward:bearing(Math.cos(mid),Math.sin(mid))});}
 S.gon(c,ro,36,32,42.4,{wall:"#2f2b28",roofColor:"#2f2b28"});
 // The porch faces a little east of north.
 const u=[0.998,0.063],v=[-0.063,0.998],o=[0.85,39.2],at=(x,y)=>[o[0]+u[0]*x+v[0]*y,o[1]+u[1]*x+v[1]*y],bx=(x,y,w,d,b,t,q)=>S.box(at(x,y),u,w,d,b,t,q);
 bx(0,-7.6,36.6,16.2,0,0.6,{wall:ST});
 bx(0,-22,36.4,14,0,31.2,{wall:BR});bx(0,-22,37.6,14.8,31.2,32.2,{wall:ST,roofColor:"#a5664c"});bx(0,-22,37.2,14.6,20.6,21.4,{wall:ST});
 bx(0,-15,30,0.7,21.4,28.4,{wall:BR,roof:"gable",roofHeight:6.9,ridge:"short"});
 bx(-14.6,-15.4,6.8,2,0.6,15.4,{wall:ST});bx(14.6,-15.4,6.8,2,0.6,15.4,{wall:ST});bx(0,-14.9,6.6,0.3,0.6,12.6,{wall:"#4a4238"});
 const col=(x,y,g)=>{const p=at(x,y);S.gon(p,1,8,0.6,1.3,{wall:ST});S.gon(p,0.74,12,1.3,13,{wall:g});S.gon(p,0.9,8,13,13.9,{wall:ST});S.gon(p,1.15,8,13.9,14.8,{wall:ST});};
 const X=[...Array(8)].map((_,i)=>-15.9+i*31.8/7);X.forEach((x,i)=>col(x,-1.5,i===0||i===7?"#b59584":"#a9a59d"));for(const i of[0,2,5,7])for(const y of[-6,-10.4])col(X[i],y,"#b59584");
 for(const x of[X[0],X[2],X[5],X[7]])bx(x,-8,1.6,14.4,14.8,16.2,{wall:ST});
 bx(0,-1.5,34,1.7,14.8,17.6,{wall:ST});bx(X[0],-8,1.7,13.6,16.2,17.6,{wall:ST});bx(X[7],-8,1.7,13.6,16.2,17.6,{wall:ST});
 bx(0,-7.6,35.8,15.6,17.6,18.9,{wall:"#d3c7b0",roofColor:"#a5664c"});bx(0,-8,35.4,13.6,18.9,25.4,{wall:ST,roofColor:"#a5664c",roof:"gable",roofHeight:6.4,ridge:"short"});
 // The letters of the inscription, as one dark line.
 bx(0,-0.62,24,0.06,16.1,16.9,{wall:"#6f6557"});
 // Raking cornices of the front gable.
 for(const g of[-1,1])S.add([at(g*18,-1.2),at(g*18,0.1),at(0,0.1),at(0,-1.2)],18.9,26,{wall:"#d3c7b0",roofColor:"#a5664c",roof:"slope",roofHeight:6.6,slopeToward:bearing(u[0]*g,u[1]*g)});
 const back=G.pantheon.parts.find(p=>p.id==="r3374343");S.add(open(back.outer[0].map(q=>S.xy(...q))),0,12.5,{wall:BR,roofColor:"#a5664c"});
 for(const k of[0.35,1.05,2.2,3.6,4.3,5.0]){const p=[c[0]+27.95*Math.cos(k),c[1]+27.95*Math.sin(k)];S.box(p,[-Math.sin(k),Math.cos(k)],1.3,0.3,23.6,26,{wall:"#3b332d"});}
 S.model("r3374342","Pantheon",{height:{value:43.3,source:"https://turismoroma.it/en/places/pantheon",checked:DAY}},[osm("r3374342"),"https://turismoroma.it/en/places/pantheon","https://geoportale.regione.lazio.it/",C("Pantheon_(Rome)_-_Right_side_and_front.jpg"),C("Dehio_1_Pantheon_Floor_plan.jpg")],"Turismo Roma gives the height as just over 43 m, the same as the dome's width, and the opening as 8.92 m wide. The drum (32.2 m) and the porch gutter (18.9 m) come from the region's survey. The steps, the curve of the dome, the columns, the gables and the colors are estimated from the photo and the plan.");}
/* ---------- St. Peter's ---------- */
{const S=new Shape(41.90217,12.45394),TR="#d9c7a6",LT="#e4dac6",PL="#cdb894",DK="#40372f",LEAD="#93a1a9",TILE="#a9775a",BRZ="#5d5a4c";
 const body=open(G.peter.outer[0].map(q=>S.xy(...q))),fy=1.45,F=89.2; // F: the front of the facade
 // Everything behind the facade.
 const rear=body.filter(p=>p[0]<72.2&&!(p[1]<-66&&p[0]>-24&&p[0]<11));S.box([-20.3,-64],[1,0],4.8,9,0,11,{wall:TR});S.box([7,-60],[1,0],4.4,12,0,11.3,{wall:TR});S.add(rear,0,33.5,{wall:TR});S.add(offset(rear,0.8),33.5,35.4,{wall:PL});S.add(rear,35.4,44.8,{wall:LT});S.add(offset(rear,0.6),44.8,45.6,{wall:PL,roofColor:"#b79b80"});
 rear.forEach((p,i)=>{const q=rear[(i+1)%rear.length],dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy);if(l<4||p[0]>60&&q[0]>60)return;const u=[dx/l,dy/l],k=Math.max(1,Math.round(l/8));let ar=0;rear.forEach((g,j)=>{const z=rear[(j+1)%rear.length];ar+=g[0]*z[1]-z[0]*g[1];});const s=ar>0?1:-1,nn=[u[1]*s,-u[0]*s];
  for(let j=0;j<k;j++){const m=(j+0.5)/k,c=[p[0]+dx*m,p[1]+dy*m];S.box([c[0]+nn[0]*0.02,c[1]+nn[1]*0.02],u,2,0.3,37.4,41,{wall:DK});S.box([c[0]+nn[0]*0.02,c[1]+nn[1]*0.02],u,1.9,0.3,15,21,{wall:DK});const e=[p[0]+dx*j/k,p[1]+dy*j/k];S.box([e[0]+nn[0]*0.3,e[1]+nn[1]*0.3],u,1.9,0.9,0,33.5,{wall:LT});}});
 // Roofs of the nave and the crossing arms.
 S.box([19,1.5],[1,0],94,28,45.6,54,{wall:LT,roofColor:TILE,roof:"gable",roofHeight:7});S.box([-94,0.6],[1,0],34,27,45.6,53.5,{wall:LT,roofColor:TILE,roof:"gable",roofHeight:6.5});
 S.box([-46.5,46],[0,1],36,26,45.6,53.5,{wall:LT,roofColor:TILE,roof:"gable",roofHeight:6.5});S.box([-46.5,-47],[0,1],36,26,45.6,53.5,{wall:LT,roofColor:TILE,roof:"gable",roofHeight:6.5});
 // The facade, 116 m wide. Its columns stand where the map has them.
 const at=(y,x=0)=>[F+x,fy+y],V=[0,1],fb=(y,w,x,d,b,t,o)=>S.box(at(y,x),V,w,d,b,t,o);
 const gaps=[[0,5.6,10],[9,3.6,8],[-9,3.6,8],[21.7,5,10.5],[-21.7,5,10.5],[47.3,7,14.5],[-47.3,7,14.5]].sort((p,q)=>p[0]-q[0]);
 let y=-57.8;for(const [g,w,h] of gaps){const a=g-w/2;fb((y+a)/2,a-y,-8.6,16,0,27.6,{wall:TR});fb(g,w,-8.6,16,h,27.6,{wall:TR});fb(g,w,-12,8,0,h,{wall:"#2e2824"});y=g+w/2;}fb((y+57.8)/2,57.8-y,-8.6,16,0,27.6,{wall:TR});
 for(const g of[47.3,-47.3])for(const k of[1,2,3]){const w=[1.9,1.1,0.5][k-1],h=[14.5-2.6,14.5-1.5,14.5-0.7][k-1];for(const sg of[-1,1])fb(g+sg*(3.5-w/2),w,-1.4,1.5,h,14.5,{wall:TR});}
 fb(0,116.4,-8.4,17.6,27.6,33.2,{wall:TR});fb(0,117.6,-8.2,18.8,33.2,34.4,{wall:PL});fb(0,28.6,0.9,1.6,27.6,33.2,{wall:TR});fb(0,30.4,1.1,2.4,33.2,34.4,{wall:PL});
 fb(0,115.4,-8.6,16,34.4,44.2,{wall:LT,roofColor:"#b79b80"});fb(0,116.6,-0.4,1.4,43.5,44.3,{wall:PL});fb(0,116,-0.5,0.5,44.3,45.5,{wall:LT});
 fb(0,30,0.4,2,34.4,41.9,{wall:TR,roof:"gable",roofHeight:7.4,ridge:"short"});fb(0,3.4,1.5,0.3,35.4,39,{wall:LT});
 fb(0,64,1.42+0.32,0.06,30,31.1,{wall:"#6f6350"});
 for(const c of[-27.1,-16.7,-12.3,-5.4,5.4,12.7,17,27.1]){const p=at(c,0.35);S.box(p,V,3.4,3.4,0,1.2,{wall:LT});S.gon(p,1.39,14,1.2,24.6,{wall:LT});S.gon(p,1.6,8,24.6,26,{wall:PL});S.gon(p,1.95,8,26,27.6,{wall:LT});}
 for(const c of[-56,-39.9,39.9,56]){fb(c,3.4,-0.3,1.2,0,25,{wall:LT});fb(c,4,-0.2,1.6,25,27.6,{wall:PL});}for(const c of[-56,-39.9,-27.1,-16.7,-12.3,12.7,17,27.1,39.9,56])fb(c,1.9,-0.45,0.7,34.4,43.5,{wall:"#eee6d5"});
 for(const [c,w] of[[0,3.4],[9,2.4],[-9,2.4],[21.7,3.4],[-21.7,3.4],[33.4,2.6],[-33.4,2.6],[47.3,3.2],[-47.3,3.2]]){fb(c,w+1.5,-0.5,0.5,18.2,26.4,{wall:LT});fb(c,w,-0.3,0.4,19,25.2,{wall:Math.abs(c)===33.4?"#b8a484":"#55606b"});if(w>=3.2){fb(c,w+2.4,0.2,1.4,17.4,18.2,{wall:LT});}}
 for(const c of[33.4,-33.4]){fb(c,4.4,-0.5,0.5,3,14,{wall:LT});fb(c,2.6,-0.3,0.4,4.4,11.8,{wall:"#a8926f"});}for(const c of[21.7,-21.7,9,-9])fb(c,2.6,-0.5,0.4,13.6,15.4,{wall:DK});
 for(const [c,w] of[[9,2.6],[-9,2.6],[21.7,4.2],[-21.7,4.2],[33.4,2.8],[-33.4,2.8]]){fb(c,w+1,-0.5,0.5,36,41.2,{wall:"#eee6d5"});fb(c,w,-0.35,0.4,36.7,40.2,{wall:DK});}for(const c of[47.3,-47.3])fb(c,4.2,-0.5,0.4,35.8,41.6,{wall:DK});
 // Christ, John the Baptist and eleven apostles, then the two clocks.
 const figure=(p,z,h,w=1.5)=>{S.box(p,V,w+0.5,1.6,z-1.2,z,{wall:LT});S.gon(p,w/2,7,z,z+h*0.62,{wall:"#d8d0c0"});S.gon(p,w*0.36,7,z+h*0.62,z+h*0.86,{wall:"#d8d0c0"});S.gon(p,w*0.2,6,z+h*0.86,z+h,{wall:"#d8d0c0"});};
 for(const c of[-39.5,-27.3,-16.7,-12.6,-5.7,5.4,12.2,16.7,27,39.2,-55.4,54.8])figure(at(c,-0.6),45.5,5.65);figure(at(0,-0.6),45.5,6,1.8);
 for(const c of[47.3,-47.3]){fb(c,8.4,-0.8,1.4,45.5,47,{wall:LT});fb(c,6,-0.8,1.3,47,52,{wall:LT});S.box(at(c,-0.1),V,4,0.2,47.6,51.4,{wall:"#6c6a63"});S.box(at(c,0.02),V,3.3,0.1,48,51,{wall:"#e8e2d3"});fb(c,2.6,-0.8,1.2,52,54,{wall:LT,roof:"pointed",roofHeight:1.4});}
 // The great dome.
 const c=[-46.5,-0.9],Z=77,ZT=109.4,r=25.6;S.add([[-31,30.8],[-15,14.2],[-14.7,-16.3],[-31.7,-33.2],[-61.4,-34.3],[-78.5,-17.4],[-78.5,13.9],[-62.1,30.4]],45.6,52,{wall:TR,roofColor:"#b7a88f"});
 S.gon(c,29.4,48,52,55,{wall:LT});S.gon(c,23.2,48,55,72,{wall:TR});S.gon(c,24.6,48,71.2,72.6,{wall:PL});S.gon(c,25,48,72.6,76,{wall:LT});S.gon(c,26.1,48,76,Z,{wall:PL,roofColor:LEAD});
 S.gon(c,r,64,Z,ZT+0.9,{wall:LEAD,roofColor:LEAD,roof:"dome",roofHeight:R(ZT+0.9-Z)});
 for(let i=0;i<16;i++){const a=(i+0.5)/16*TAU,d=[Math.cos(a),Math.sin(a)],p=(q)=>[c[0]+d[0]*q,c[1]+d[1]*q],v=[-d[1],d[0]];
  S.box(p(25.2),d,5.6,3.4,55,70,{wall:TR});S.box(p(26),d,7.2,4.6,70,72.6,{wall:PL});S.box(p(25.4),d,2.6,3.2,72.6,76,{wall:LT});for(const s of[-1,1]){const g=p(28.2);S.gon([g[0]+v[0]*s*1.3,g[1]+v[1]*s*1.3],0.85,8,55,70,{wall:LT});}
  const b=i/16*TAU,e=[Math.cos(b),Math.sin(b)],w=[c[0]+e[0]*23.2,c[1]+e[1]*23.2];S.box(w,[-e[1],e[0]],4.4,0.9,57.5,67.4,{wall:LT});S.box([c[0]+e[0]*23.6,c[1]+e[1]*23.6],[-e[1],e[0]],2.8,0.5,58.6,65.6,{wall:DK});S.box([c[0]+e[0]*23.5,c[1]+e[1]*23.5],[-e[1],e[0]],5,1.4,67.4,69.2,{wall:LT,roof:"gable",roofHeight:1.7,ridge:"short"});
  // Its ribs, in short sloping pieces that follow the curve, and two rows of little windows between them.
  const yy=(q)=>Z+(ZT+0.9-Z)*Math.sin(Math.acos(Math.min(1,q/r))),rs=[25.5,25,24,22.4,20.2,17.4,14,10.4,6.4];for(let k=0;k<rs.length-1;k++){const lo=yy(rs[k])+0.55,hi=yy(rs[k+1])+0.55,m=(rs[k]+rs[k+1])/2,ww=1.7-0.8*k/8;S.box(p(m+0.25),d,rs[k]-rs[k+1]+0.06,ww,Math.max(Z,lo-3),hi,{wall:"#c9c5b8",roofColor:"#c9c5b8",roof:"slope",roofHeight:R(Math.min(hi-lo,hi-Math.max(Z,lo-3))),slopeToward:bearing(...d)});}
  for(const [q,g] of[[23.4,1.9],[17.6,1.5]]){const m=[c[0]+e[0]*q,c[1]+e[1]*q],z=yy(q);S.box(m,[-e[1],e[0]],g,1.6,z-1.2,z+g*0.75,{wall:"#cfcabc",roof:"gable",roofHeight:0.5,ridge:"short"});S.box([m[0]+e[0]*0.75,m[1]+e[1]*0.75],[-e[1],e[0]],g*0.55,0.3,z-0.6,z+g*0.4,{wall:DK});}}
 S.gon(c,6.6,24,107.6,110,{wall:LT});S.gon(c,3,16,110,118.6,{wall:"#6b6358"});for(let i=0;i<16;i++){const a=(i+0.5)/16*TAU;S.box([c[0]+4.3*Math.cos(a),c[1]+4.3*Math.sin(a)],[Math.cos(a),Math.sin(a)],1.5,0.7,110,118.2,{wall:LT});}
 S.gon(c,5.4,24,118.2,119.6,{wall:LT});for(let i=0;i<16;i++){const a=(i+0.5)/16*TAU;S.gon([c[0]+4.7*Math.cos(a),c[1]+4.7*Math.sin(a)],0.35,5,119.6,121.8,{wall:LT,roof:"pointed",roofHeight:1.2});}
 S.gon(c,3.9,20,119.6,121,{wall:LT});S.gon(c,3.5,20,121,128.2,{wall:LEAD,roof:"pointed",roofHeight:7.1});S.gon(c,0.7,8,125.8,127.6,{wall:LT});S.gon(c,1.25,12,128.72,129.97,{wall:"#b08d3f",roof:"dome",roofHeight:1.25});S.gon(c,0.9,12,127.5,128.72,{wall:"#b08d3f"});S.box(c,V,0.34,0.34,129.9,133.3,{wall:"#c9a64e"});S.box(c,V,2.4,0.3,131.6,132,{wall:"#c9a64e"});
 // The smaller domes.
 for(const p of[[-9.7,37.4],[-9.7,-37]]){S.gon(p,9.8,8,45.6,48,{wall:LT},TAU/16);S.gon(p,7,24,48,56.4,{wall:TR});for(let i=0;i<8;i++){const a=(i+0.5)/8*TAU,b=i/8*TAU;S.box([p[0]+7.9*Math.cos(a),p[1]+7.9*Math.sin(a)],[Math.cos(a),Math.sin(a)],2.4,2.4,48,56.4,{wall:LT});S.box([p[0]+6.95*Math.cos(b),p[1]+6.95*Math.sin(b)],[-Math.sin(b),Math.cos(b)],2,0.4,49,54.6,{wall:DK});}S.gon(p,9.2,24,56.4,57.8,{wall:PL});S.gon(p,7.6,24,57.8,59,{wall:LT});S.gon(p,7.3,32,59,66.4,{wall:LEAD,roofColor:LEAD,roof:"dome",roofHeight:7.4});S.gon(p,1.7,8,66,69.6,{wall:LT});S.gon(p,1.9,8,69.6,72.6,{wall:LEAD,roof:"pointed",roofHeight:3});}
 for(const p of[[-83.7,36.6],[-83.8,-38.2]])S.gon(p,8.4,24,45.6,52.4,{wall:LT,roofColor:LEAD,roof:"dome",roofHeight:5});
 for(const p of[[-62.1,-56.5],[-31.9,-56],[-65.6,50.8],[-31.9,50.7]])S.gon(p,4.4,12,45.6,51,{wall:LT,roofColor:LEAD,roof:"dome",roofHeight:3.4});
 S.model("w244159210","St. Peter's Basilica",{height:{value:133.3,source:"https://www.vatican.va/content/vatican/en/ra/cupolone-lanterna.html",checked:DAY}},[osm("w244159210"),"https://www.vatican.va/content/vatican/en/ra/facciata-basilica.html","https://www.vatican.va/content/vatican/en/ra/cupolone-lanterna.html","https://geoportale.regione.lazio.it/",C("Basilica_di_San_Pietro_in_Vaticano_September_2015-1a.jpg"),C("046CupolaSPietro.jpg")],"The Vatican's pages give the height from the street to the top of the cross, the facade (116 by 45.5 m), its columns, pediment and statues, the dome's width, its ball and its cross. The plan is the map's, and the 45.6 m roofline is the region's. The levels of the drum and lantern, the smaller domes, windows, pilasters and colors are estimated from the photos.");}
/* ---------- Parts already on the open map, in their real stone ---------- */
const num=(v,d=0)=>{const n=parseFloat(v);return Number.isFinite(n)?n:d;};
const keyhole=(outer,holes)=>{let r=[...outer];for(const h of holes){let b=[1e9,0,0];r.forEach((p,i)=>h.forEach((q,j)=>{const d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(d<b[0])b=[d,i,j];}));const [,i,j]=b,sg=(z)=>z.reduce((s,q,k)=>{const w=z[(k+1)%z.length];return s+q[0]*w[1]-w[0]*q[1];},0);let hh=[...h.slice(j),...h.slice(0,j)];if(sg(hh)*sg(r)>0)hh=[hh[0],...hh.slice(1).reverse()];const n=[0.02,0.02];r=[...r.slice(0,i+1),...hh,[hh[0][0]+n[0],hh[0][1]+n[1]],[r[i][0]+n[0],r[i][1]+n[1]],...r.slice(i+1)];}return r;};
const fromMap=(S,q,paint)=>{const t=q.t;if(t.height===undefined)return;const base=num(t.min_height),top=num(t.height);if(!(top>base))return;const o={...paint(q,base,top)};if(o.skip)return;const kind={gabled:"gable",hipped:"pointed",pyramidal:"pointed",dome:"dome",skillion:"slope"}[t["roof:shape"]];if(kind&&!o.flat){o.roof=kind;o.roofHeight=R(Math.min(top-base,num(t["roof:height"],Math.min(4,top-base))));if(kind==="gable"&&t["roof:orientation"]==="across")o.ridge="short";if(kind==="slope")o.slopeToward=Math.round(num(t["roof:direction"]));}delete o.flat;const inn=q.inner.map(open);q.outer.map(open).forEach((l,i)=>{const h=i?[]:inn;const ring=keyhole(l,h);if(ring.length<=200)S.add(ring,base,top,o);else console.log("too many corners",q.id,ring.length);});};
/* ---------- Altare della Patria ---------- */
{const S=new Shape(41.894767,12.483050),W="#ebe7de",BZ="#4d5148";const parts=G.altare.parts.map(p=>({...p,outer:p.outer.map(l=>l.map(q=>S.xy(...q))),inner:p.inner.map(l=>l.map(q=>S.xy(...q)))}));
 for(const p of parts)fromMap(S,p,(q,b,t)=>({wall:b===35&&t===45?"#b9a56a":W,roofColor:t>=45?"#dcd6c9":"#e2ddd2"}));
 const ringOf=(id)=>open(parts.find(p=>p.id===id).outer[0]),ST="#e3ded3",GL="#55606b";
 const ledge=(ring,z0,z1,e,c=ST)=>{for(const f of sidesOf(ring))if(f.l>0.6)S.box(f.at(0,-e/2),f.u,f.l+e*1.6,e,z0,z1,{wall:c});};
 // The great base: a foot, pilasters, two rows of windows, a ledge and a balustrade, on the sides and the back.
 {const ring=ringOf("r19432906"),brick=G.museo.volumes.map(q=>open(q.outer).map(z=>S.xy(...z))),near=(p)=>brick.some(r=>sidesOf(r).some(f=>{const x=(p[0]-f.m[0])*f.u[0]+(p[1]-f.m[1])*f.u[1],d=Math.abs((p[0]-f.m[0])*f.n[0]+(p[1]-f.m[1])*f.n[1]);return Math.abs(x)<f.l/2+1&&d<3;}));
  ledge(ring,0,1.6,0.5);ledge(ring,14,14.7,0.35);ledge(ring,23.6,24.3,0.45);ledge(ring,24.3,25,0.9);
  for(const f of sidesOf(ring)){if(f.l>2)S.box(f.at(0,0.45),f.u,f.l,0.3,25,26.1,{wall:ST});if(f.l<6||f.n[1]>0.6&&f.m[1]>-20)continue;const k=Math.max(1,Math.round(f.l/6.5)),w=f.l/k;for(let i=0;i<=k;i++){const x=-f.l/2+i*w,c=f.at(Math.min(f.l/2-0.6,Math.max(-f.l/2+0.6,x)),-0.2);if(!near(c))S.box(c,f.u,1.2,0.4,1.6,23.6,{wall:ST});}
   for(let i=0;i<k;i++){const x=-f.l/2+(i+0.5)*w,at=(e,d)=>f.at(x+e,d);if(near(f.at(x,0)))continue;for(const [z,h,b] of[[4.6,5,2],[17,3.2,1.6]]){S.pane(GL,at,b,z,z+h);S.box(at(0,-0.18),f.u,b+1.3,0.36,z+h+0.2,z+h+0.75,{wall:ST});S.box(at(0,-0.12),f.u,b+0.9,0.24,z-0.4,z,{wall:ST});for(const g of[-1,1])S.box(at(g*(b/2+0.2),-0.08),f.u,0.35,0.16,z,z+h+0.2,{wall:ST});}}}}
 // Above the columns: ledges, then short pilasters with round panels between them.
 for(const id of["r19528319","r19432898","r19432899"]){const ring=ringOf(id),top=id==="r19528319"?60:62;ledge(ring,54.2,55,0.55);ledge(ring,top-1.5,top-0.8,0.4);ledge(ring,top-0.8,top,0.85);for(const f of sidesOf(ring)){if(f.l<3)continue;const k=Math.max(1,Math.round(f.l/3.4)),w=f.l/k;for(let i=0;i<k;i++){const x=-f.l/2+(i+0.5)*w;S.disc(ST,(e,d)=>f.at(x+e,d-0.05),0.85,56.9,0,"#d5cfc2",14);S.box(f.at(x-w/2+0.45,-0.12),f.u,0.8,0.24,55,58.4,{wall:ST});}}}
 for(const id of["r19778789","r19778790"]){const ring=ringOf(id);ledge(ring,33.8,34.4,0.4);ledge(ring,34.4,35,0.7);for(const f of sidesOf(ring)){if(f.l<7)continue;const k=Math.round(f.l/5);for(let i=0;i<k;i++)S.pane(GL,(e,d)=>f.at(-f.l/2+(i+0.5)*f.l/k+e,d),1.3,28.5,31.4);}}
 const u=[0.953,0.303],v=[-0.303,0.953],mid=[7.2,-45.2],to=(o,x,y)=>[o[0]+u[0]*x+v[0]*y,o[1]+u[1]*x+v[1]*y];
 for(const p of[[-36.1,-59.1],[50.5,-31.5]]){S.box(p,u,7.4,6,70,71,{wall:"#d8d2c5"});for(const x of[-2.7,-0.95,0.95,2.7]){S.box(to(p,x,1.2),v,3.2,0.95,73,75,{wall:BZ});S.box(to(p,x,3),v,0.9,0.7,74.4,76.9,{wall:BZ});S.box(to(p,x,2.4),v,0.4,0.7,71,73,{wall:BZ});S.box(to(p,x,0),v,0.4,0.7,71,73,{wall:BZ});}S.box(to(p,0,-1.8),v,2.4,2.6,71,74.4,{wall:BZ});S.gon(to(p,0,-1.8),0.75,8,74.4,79,{wall:BZ});S.gon(to(p,0,-1.8),0.4,8,79,80.2,{wall:BZ});for(const s of[-1,1]){S.box(to(p,s*1.5,-2.3),u,2.2,0.3,76.5,79.6,{wall:BZ});S.box(to(p,s*2.9,-2.4),u,0.9,0.3,78.2,81,{wall:BZ});}}
 const k=to(mid,0,42);S.gon(k,4.6,20,20,27,{wall:W});S.gon(k,3.9,20,27,35.4,{wall:W});S.gon(k,4.4,20,35.4,36.6,{wall:W});S.box(to(k,0,0.2),v,7,2.2,39.8,42.6,{wall:BZ});for(const [x,y] of[[-0.8,-2.8],[0.8,-2.8],[-0.8,2.8],[0.8,2.8]])S.box(to(k,x,y),v,0.7,0.7,36.6,39.9,{wall:BZ});S.box(to(k,0,3.6),v,1.6,1.3,42,45.6,{wall:BZ});S.box(to(k,0,4.6),v,1.8,1,44.4,45.8,{wall:BZ});S.gon(to(k,0,-0.3),1,8,42.6,46.8,{wall:BZ});S.gon(to(k,0,-0.3),0.55,8,46.8,48.6,{wall:BZ});
 S.model("r1849830","Altare della Patria",{height:{value:81,source:"https://turismoroma.it/en/places/monument-vittorio-emanuele-ii-vittoriano",checked:DAY}},[osm("r1849830"),"https://turismoroma.it/en/places/monument-vittorio-emanuele-ii-vittoriano",C("Vittoriano_Altare_della_Patria_2013-09-16.jpg"),C("917RomaVittorianoSMariaAracoeli.JPG"),C("Roma-aracoleli02.jpg"),C("Ala_ovest_-_panoramio.jpg")],"The shape and heights of the terraces, colonnade and side towers are the open map's, in the monument's white marble. Turismo Roma gives 81 m to the top of the bronze chariots. Windows, pilasters, ledges and round panels follow the photos, but their number and spacing are estimated. The chariots and the king's statue are simple blocks.");}
{const S=new Shape(41.893940,12.483654),BR="#a08a74",DS="#6f675c",WH="#cfc8ba",DK="#3b3029",vol=G.museo.volumes.map(q=>({top:q.top,ring:open(q.outer).map(z=>S.xy(...z))}));
 for(const q of vol){S.add(q.ring,0,q.top-0.8,{wall:BR,roofColor:"#a5664c"});S.add(offset(q.ring,0.35),q.top-0.8,q.top,{wall:DS,roofColor:"#b7a88f"});}
 // The front, on Via di San Pietro in Carcere: dark stone buttresses, a low base with pale arches, blind arches with windows, and a row of small round-topped ones.
 const front=vol.reduce((a,q)=>Math.max(...q.ring.map(p=>p[0]))>Math.max(...a.ring.map(p=>p[0]))?q:a),H=front.top,all=sidesOf(front.ring).filter(f=>f.n[0]>0.6&&f.l>4),longest=all.reduce((a,f)=>f.l>a.l?f:a);
 for(const f of all){const k=Math.max(1,Math.round(f.l/7)),w=f.l/k;S.box(f.at(0,-0.35),f.u,f.l,0.7,0,6,{wall:BR});S.box(f.at(0,-0.5),f.u,f.l+0.3,1,6,6.7,{wall:DS});S.box(f.at(0,-0.15),f.u,f.l,0.3,16.6,17.1,{wall:WH});
  for(let i=0;i<=k;i++)if(i===0||i===k||(k>3&&i===k-2))S.box(f.at(Math.min(f.l/2-0.8,Math.max(-f.l/2+0.8,-f.l/2+i*w)),-0.5),f.u,1.6,1,0,H,{wall:DS});
  for(let i=0;i<k;i++){const x=-f.l/2+(i+0.5)*w,at=(e,d)=>f.at(x+e,d),door=f===longest&&i===Math.floor((k-1)/2);
   for(const e of[-1.6,1.6]){S.pane(WH,(a,d)=>at(e+a,d),1.9,17.7,20.6,-0.04,true);S.pane(DK,(a,d)=>at(e+a,d),1.2,17.9,20.1,-0.08,true);}
   if(door){S.pane(WH,at,6.4,0,8.3,-0.76,true);S.pane(DK,at,4.8,0,7.4,-0.82,true);S.box(at(0,-0.1),f.u,5.6,0.2,10.4,15.2,{wall:WH});continue;}
   for(const e of[-1.8,0,1.8])S.pane(WH,(a,d)=>at(e+a,d),1.5,1.4,4.8,-0.76,true);
   S.pane("#8d7762",at,4.6,7.2,15.8,-0.04,true);S.pane(WH,at,2.7,8.6,13,-0.08);S.pane(DK,at,2,8.95,12.65,-0.12);}}
 S.model("r1849831","Museo Centrale del Risorgimento",null,[osm("r1849831"),"https://geoportale.regione.lazio.it/",C("Museo_Centrale_del_Risorgimento_din_Roma.jpg")],"The outline and heights are from the region's survey, 22.3 m in front and up to 37.7 m where it meets the Altare. The map says 45 m. The brick, the buttresses, the door and the windows follow the photo, but their exact places are estimated.");}
/* ---------- Castel Sant'Angelo ---------- */
{const S=new Shape(41.90306,12.46637),BR="#a98367",LW="#b79c84",TL="#a5664c",BZ="#4d5148";const parts=G.castel.parts.map(p=>({...p,t:p.t.height===undefined&&p.t.man_made==="tower"?{...p.t,height:"17.2"}:p.t,outer:p.outer.map(l=>l.map(q=>S.xy(...q))),inner:p.inner.map(l=>l.map(q=>S.xy(...q)))}));
 for(const p of parts)fromMap(S,p,(q,b,t)=>{const xs=q.outer[0].map(z=>z[0]),ys=q.outer[0].map(z=>z[1]),w=Math.max(...xs)-Math.min(...xs),d=Math.max(...ys)-Math.min(...ys);if(w<1.4&&d<1.4)return{wall:LW,flat:true};return{wall:/^tuff|stone/.test(q.t["building:material"]??"")?LW:BR,roofColor:/tiles/.test(q.t["roof:material"]??"")?TL:"#b49c86"};});
 S.gon([-0.4,1.5],1.5,8,41,45,{wall:"#d8d2c5"});S.gon([-0.4,1.5],0.8,8,45,48.4,{wall:BZ});S.gon([-0.4,1.5],0.4,8,48.4,49.4,{wall:BZ});for(const s of[-1,1]){S.box([-0.4+s*1.5,1.8],[1,0],2,0.35,46.8,49.2,{wall:BZ});S.box([-0.4+s*2.8,1.9],[1,0],0.9,0.35,48.2,50,{wall:BZ});}
 S.model("w8035487","Castel Sant'Angelo",null,[osm("w8035487"),"https://geoportale.regione.lazio.it/",C("Castel_Sant%27Angelo_from_Southeast,_Rome,_Italy.jpg")],"The shape and heights are the open map's. The four corner towers have no height there, so they use 17.2 m from the region's survey. The brick and roof colors, and the size of the bronze angel on top, are estimated from the photo.");}
