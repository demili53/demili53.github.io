'use strict';
// 우리동네 디펜스 — all drawing (original shapes, no image files). Board units: one cell = S px.
(function(){
const C=window.TownCore;
const A={S:80};
const S=A.S,TAU=Math.PI*2;
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function hash(a,b){let h=(a*374761393+b*668265263)^0x5bd1e995;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
function star(ctx,x,y,r){ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rad=i%2?r*.45:r;ctx.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad);}ctx.closePath();ctx.fill();}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dot=(ctx,x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();};
const oval=(ctx,x,y,rx,ry,rot)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot||0,0,TAU);ctx.fill();};
function shade(hex,k,add){let h=hex.slice(1);if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h.slice(0,6),16);const f=v=>Math.max(0,Math.min(255,Math.round(v*k+(add||0))));return`rgb(${f(n>>16&255)},${f(n>>8&255)},${f(n&255)})`;}

// Soft light sprites, drawn with 'lighter' so shops and lamps glow in the night town.
function glowSprite(rgb){const cv=document.createElement('canvas');cv.width=cv.height=128;const c=cv.getContext('2d'),g=c.createRadialGradient(64,64,2,64,64,64);g.addColorStop(0,`rgba(${rgb},.6)`);g.addColorStop(.45,`rgba(${rgb},.22)`);g.addColorStop(1,`rgba(${rgb},0)`);c.fillStyle=g;c.fillRect(0,0,128,128);return cv;}
let warmGlow=null,coolGlow=null;
function glow(ctx,x,y,r,alpha,cool){warmGlow=warmGlow||glowSprite('255,206,120');coolGlow=coolGlow||glowSprite('150,220,255');ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha;ctx.drawImage(cool?coolGlow:warmGlow,x-r,y-r,r*2,r*2);ctx.restore();}

// ---------- town background (cached per game) ----------
let bgCache=null,bgKey='',bgLamps=[];
function roadside(g,c,r){for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(g.isRoad(c+dc,r+dr))return true;return false;}
function tree(ctx,x,y,k){ctx.fillStyle='#00000030';ctx.beginPath();ctx.ellipse(x+3,y+12*k,12*k,5*k,0,0,TAU);ctx.fill();ctx.fillStyle='#5a3d26';ctx.fillRect(x-2*k,y,4*k,12*k);ctx.fillStyle='#2f6b3c';ctx.beginPath();ctx.arc(x,y-4*k,13*k,0,TAU);ctx.fill();ctx.fillStyle='#3f8a4c';ctx.beginPath();ctx.arc(x-4*k,y-8*k,8*k,0,TAU);ctx.arc(x+5*k,y-2*k,6*k,0,TAU);ctx.fill();}
function drawGround(ctx,g){
 const W=C.COLS*S,H=C.ROWS*S;
 const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#2c4a36');sky.addColorStop(1,'#35553c');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 for(let i=0;i<260;i++){const x=hash(i,3)*W,y=hash(i,9)*H;ctx.fillStyle=hash(i,5)<.5?'#3d6145':'#2a4532';ctx.fillRect(x,y,3,2);}
 // lots: roadside lots are open plots (the useful ones); the rest are yards with trees and flower beds
 for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++){if(g.road[r][c])continue;const x=c*S,y=r*S,h=hash(c,r),near=roadside(g,c,r);
  ctx.fillStyle=near?'#4a6e50':'#3b5c43';rr(ctx,x+5,y+5,S-10,S-10,10);ctx.fill();
  if(near){ctx.save();ctx.strokeStyle='#bfe6b455';ctx.lineWidth=2;ctx.setLineDash([7,6]);rr(ctx,x+7,y+7,S-14,S-14,8);ctx.stroke();ctx.restore();
   ctx.fillStyle='#bfe6b420';ctx.fillRect(x+S/2-1.5,y+S/2-8,3,16);ctx.fillRect(x+S/2-8,y+S/2-1.5,16,3);}
  else if(h<.42)tree(ctx,x+S/2+(h-.2)*30,y+S/2+2,1+h*.5);
  else if(h<.62){for(let i=0;i<5;i++){ctx.fillStyle=['#ff8fa8','#ffd86b','#fff','#c9a0ff','#ff8fa8'][i];ctx.beginPath();ctx.arc(x+22+hash(c*5+i,r)*36,y+24+hash(c,r*5+i)*32,3,0,TAU);ctx.fill();}}
  else if(h<.72){ctx.fillStyle='#7a5a3a';rr(ctx,x+20,y+36,40,8,3);ctx.fill();ctx.fillRect(x+24,y+44,4,8);ctx.fillRect(x+52,y+44,4,8);}}
 // sidewalk under the road, then asphalt
 ctx.fillStyle='#8f8a80';for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++)if(g.road[r][c])rr(ctx,c*S-6,r*S-6,S+12,S+12,8),ctx.fill();
 ctx.fillStyle='#a9a498';for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++)if(g.road[r][c])rr(ctx,c*S-3,r*S-3,S+6,S+6,6),ctx.fill();
 for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++){if(!g.road[r][c])continue;const x=c*S,y=r*S;ctx.fillStyle='#353a46';ctx.fillRect(x,y,S,S);
  for(let i=0;i<7;i++){ctx.fillStyle=hash(c*7+i,r*3)<.5?'#3f4552':'#2d323d';ctx.fillRect(x+hash(c*7+i,r*3)*(S-3),y+hash(r,i+c)*(S-3),3,2);}
  if(hash(c,r+40)<.12){ctx.fillStyle='#262a33';ctx.beginPath();ctx.arc(x+S*.3,y+S*.68,9,0,TAU);ctx.fill();ctx.strokeStyle='#4a5060';ctx.lineWidth=2;ctx.stroke();}}
 ctx.save();ctx.strokeStyle='#e6cf7a';ctx.globalAlpha=.75;ctx.lineWidth=3;ctx.setLineDash([14,14]);ctx.lineCap='round';ctx.lineJoin='round';
 for(const rt of g.routes){ctx.beginPath();rt.pts.forEach(([px,py],i)=>{const X=px*S,Y=Math.max(0,py*S);i?ctx.lineTo(X,Y):ctx.moveTo(X,Y);});ctx.stroke();}ctx.restore();
 // crosswalk in front of the hall
 {const rt=g.routes[0],n=rt.cells.length,[pc,pr]=rt.cells[n-2],x=pc*S,y=pr*S,vertical=rt.cells[n-1][0]===pc;ctx.fillStyle='#e9ecef';for(let i=0;i<5;i++){if(vertical)ctx.fillRect(x+8+i*14,y+S-26,8,22);else ctx.fillRect(x+S-26,y+8+i*14,22,8);}}
 // town gate
 const [gx]=g.routes[0].pts[0],x0=gx*S;ctx.fillStyle='#6b4a2e';ctx.fillRect(x0-40,0,7,34);ctx.fillRect(x0+33,0,7,34);ctx.fillStyle='#c94b33';rr(ctx,x0-46,2,92,20,6);ctx.fill();ctx.fillStyle='#ffe9b0';rr(ctx,x0-42,5,84,14,4);ctx.fill();ctx.fillStyle='#5a2a1a';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('동네 입구',x0,12.5);
 drawHall(ctx,g.hall.c*S,g.hall.r*S);
 // night tint, then lamp light
 ctx.fillStyle='rgba(14,20,54,.27)';ctx.fillRect(0,0,W,H);
 const lamps=[];for(const rt of g.routes){const p=rt.pts;for(let i=1;i<p.length-1;i++){const a=[Math.sign(p[i][0]-p[i-1][0]),Math.sign(p[i][1]-p[i-1][1])],b=[Math.sign(p[i+1][0]-p[i][0]),Math.sign(p[i+1][1]-p[i][1])];const lx=(p[i][0]+(a[0]-b[0])*.58)*S,ly=(p[i][1]+(a[1]-b[1])*.58)*S;if(ly>20&&!lamps.some(l=>Math.hypot(l[0]-lx,l[1]-ly)<10))lamps.push([lx,ly]);}}
 for(const [lx,ly] of lamps){glow(ctx,lx,ly,95,.8);ctx.fillStyle='#2b2f38';ctx.fillRect(lx-2,ly-2,4,16);ctx.fillStyle='#fff3c4';ctx.beginPath();ctx.arc(lx,ly-3,5,0,TAU);ctx.fill();}
 glow(ctx,(g.hall.c+.5)*S,(g.hall.r+.55)*S,90,.9);glow(ctx,x0,10,70,.6);bgLamps=lamps;
}
function drawHall(ctx,x,y){
 ctx.fillStyle='#00000040';ctx.beginPath();ctx.ellipse(x+S/2,y+S-4,34,7,0,0,TAU);ctx.fill();
 ctx.fillStyle='#efe3c8';rr(ctx,x+7,y+26,S-14,S-30,4);ctx.fill();ctx.fillStyle='#d8c9a8';ctx.fillRect(x+7,y+S-12,S-14,8);
 ctx.fillStyle='#b5442f';ctx.beginPath();ctx.moveTo(x+1,y+30);ctx.lineTo(x+S/2,y+5);ctx.lineTo(x+S-1,y+30);ctx.closePath();ctx.fill();ctx.fillStyle='#8f3323';ctx.fillRect(x+1,y+27,S-2,4);
 ctx.fillStyle='#6b4a2e';rr(ctx,x+S/2-9,y+S-28,18,24,3);ctx.fill();ctx.fillStyle='#ffe08a';ctx.fillRect(x+14,y+40,14,13);ctx.fillRect(x+S-28,y+40,14,13);ctx.strokeStyle='#8a6a3a';ctx.lineWidth=1.5;ctx.strokeRect(x+14,y+40,14,13);ctx.strokeRect(x+S-28,y+40,14,13);
 ctx.fillStyle='#fff8e0';rr(ctx,x+14,y+28,S-28,10,3);ctx.fill();ctx.fillStyle='#5a2a1a';ctx.font='bold 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('마을회관',x+S/2,y+33.5);
 ctx.fillStyle='#d33';ctx.fillRect(x+S/2-1,y-4,2,12);ctx.beginPath();ctx.moveTo(x+S/2+1,y-4);ctx.lineTo(x+S/2+13,y);ctx.lineTo(x+S/2+1,y+4);ctx.fill();
}
A.background=function(g){const key=g.map.id+g.seed;if(bgCache&&bgKey===key)return bgCache;const cv=document.createElement('canvas');cv.width=C.COLS*S;cv.height=C.ROWS*S;drawGround(cv.getContext('2d'),g);bgCache=cv;bgKey=key;return cv;};

// ---------- shop owners ----------
const SKIN='#f1c79e';
function person(ctx,x,y,o){
 const k=o.scale||1,OUT='#2a1c14';ctx.save();ctx.translate(x,y);ctx.scale(k,k);
 // soft outline: the whole silhouette once in dark, slightly larger
 ctx.fillStyle=OUT;rr(ctx,-12.2,-3.2,24.4,24.4,8);ctx.fill();dot(ctx,0,-11,11.2);rr(ctx,-8.6,15.5,7.6,8.8,2.5);ctx.fill();rr(ctx,1,15.5,7.6,8.8,2.5);ctx.fill();oval(ctx,-12.5,7,3.9,7.2,.18);oval(ctx,12.5,7,3.9,7.2,-.18);
 if(o.perm)for(let i=-2;i<=2;i++)dot(ctx,i*4.5,-19.5,5);
 // legs and shoes
 ctx.fillStyle='#3a4052';ctx.fillRect(-6.6,15,4.6,5.5);ctx.fillRect(2,15,4.6,5.5);
 ctx.fillStyle='#1d2028';rr(ctx,-7.6,19.2,6.2,4.2,2);ctx.fill();rr(ctx,1.6,19.2,6.2,4.2,2);ctx.fill();ctx.fillStyle='#ffffff30';ctx.fillRect(-6.6,19.8,3,1);ctx.fillRect(2.6,19.8,3,1);
 // arms behind the body
 const dark=shade(o.shirt,.79),light=shade(o.shirt,1.08);
 ctx.fillStyle=dark;oval(ctx,-12.3,6.5,2.9,6.2,.18);oval(ctx,12.3,6.5,2.9,6.2,-.18);ctx.fillStyle=SKIN;dot(ctx,-13.2,12.4,2.3);dot(ctx,13.2,12.4,2.3);
 // body with a soft vertical gradient, collar
 {const bg=ctx.createLinearGradient(0,-2,0,20);bg.addColorStop(0,light);bg.addColorStop(1,dark);ctx.fillStyle=bg;}rr(ctx,-11,-2,22,22,7);ctx.fill();
 ctx.fillStyle='#ffffff26';rr(ctx,-9,-1,6,9,3);ctx.fill();
 ctx.fillStyle='#ffffffcc';ctx.beginPath();ctx.moveTo(-5,-2);ctx.lineTo(0,3);ctx.lineTo(5,-2);ctx.lineTo(3,-2.6);ctx.lineTo(0,.6);ctx.lineTo(-3,-2.6);ctx.closePath();ctx.fill();
 if(o.apron){ctx.fillStyle=o.apron;rr(ctx,-8,2,16,17,4);ctx.fill();ctx.fillStyle='#00000014';rr(ctx,-8,13,16,6,3);ctx.fill();ctx.strokeStyle='#00000030';ctx.lineWidth=.8;rr(ctx,-4,9,8,6,1.5);ctx.stroke();
  ctx.strokeStyle=o.apron;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-6,2.5);ctx.lineTo(-4,-2);ctx.moveTo(6,2.5);ctx.lineTo(4,-2);ctx.stroke();}
 if(o.belt){ctx.fillStyle=o.belt;ctx.fillRect(-11,9,22,4);ctx.fillRect(-2.5,8.2,5,5.6);ctx.fillRect(-4.5,12,2.4,6);ctx.fillRect(2.2,12,2.4,5);ctx.fillStyle='#ffffff22';ctx.fillRect(-11,9,22,1);}
 if(o.tag){ctx.fillStyle='#fff';rr(ctx,3,3,6,4,1);ctx.fill();ctx.fillStyle='#2fa3d8';ctx.fillRect(4,4.2,4,1);}
 // head: neck shadow, ears, face
 ctx.fillStyle='#00000022';oval(ctx,0,-2.2,7,2.2);ctx.fillStyle='#e3b088';dot(ctx,-9.6,-10.5,2.3);dot(ctx,9.6,-10.5,2.3);
 {const fg=ctx.createRadialGradient(-3,-14,2,0,-11,11);fg.addColorStop(0,'#ffe0bd');fg.addColorStop(1,SKIN);ctx.fillStyle=fg;}dot(ctx,0,-11,10);
 // hair
 ctx.fillStyle=o.hair;ctx.beginPath();ctx.arc(0,-14,10,Math.PI*1.02,Math.PI*1.98);ctx.fill();
 ctx.beginPath();ctx.moveTo(-9.8,-13.5);ctx.quadraticCurveTo(-9.5,-9,-8.4,-8);ctx.lineTo(-7.6,-13);ctx.closePath();ctx.moveTo(9.8,-13.5);ctx.quadraticCurveTo(9.5,-9,8.4,-8);ctx.lineTo(7.6,-13);ctx.closePath();ctx.fill();
 if(o.perm){for(let i=-2;i<=2;i++)dot(ctx,i*4.5,-19,4);ctx.fillStyle=shade(o.hair,1,50);ctx.globalAlpha=.8;for(let i=-2;i<=2;i++)dot(ctx,i*4.5-1,-20.2,1.4);ctx.globalAlpha=1;ctx.fillStyle='#ff5a8c';dot(ctx,7.5,-16,1.6);}
 else{ctx.fillStyle='#ffffff29';ctx.beginPath();ctx.arc(-1,-15,8,Math.PI*1.15,Math.PI*1.5);ctx.lineTo(-1,-19);ctx.closePath();ctx.fill();}
 if(o.cap){ctx.fillStyle=o.cap;ctx.beginPath();ctx.arc(0,-15,10.4,Math.PI,0);ctx.fill();ctx.fillStyle=shade(o.cap,.75);rr(ctx,-3,-16.6,16,3.4,1.6);ctx.fill();
  ctx.fillStyle='#ffffff38';ctx.beginPath();ctx.arc(-2,-16,7.5,Math.PI*1.1,Math.PI*1.55);ctx.lineTo(-2,-19);ctx.closePath();ctx.fill();ctx.fillStyle='#ffffffcc';dot(ctx,0,-20.5,1.6);}
 if(o.band){ctx.fillStyle=o.band;ctx.fillRect(-10.2,-18.4,20.4,4);ctx.fillStyle='#ffffff40';ctx.fillRect(-10.2,-18.4,20.4,1);
  ctx.fillStyle=o.band;ctx.beginPath();ctx.moveTo(9.6,-17.5);ctx.lineTo(14.5,-19.5);ctx.lineTo(13.2,-15.8);ctx.closePath();ctx.moveTo(9.6,-16);ctx.lineTo(14,-12.5);ctx.lineTo(11,-13.2);ctx.closePath();ctx.fill();}
 // cheeks, brows, eyes, mouth
 ctx.fillStyle='#ff8f7e66';oval(ctx,-6.2,-7.6,2.6,1.8);oval(ctx,6.2,-7.6,2.6,1.8);
 ctx.strokeStyle='#3a271a';ctx.lineWidth=1.1;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-5.6,-14.2);ctx.quadraticCurveTo(-3.8,-15.2,-1.8,-14.3);ctx.moveTo(1.8,-14.3);ctx.quadraticCurveTo(3.8,-15.2,5.6,-14.2);ctx.stroke();
 if(o.blink){ctx.strokeStyle='#2b1d14';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-5.4,-11);ctx.quadraticCurveTo(-3.6,-10,-1.8,-11);ctx.moveTo(1.8,-11);ctx.quadraticCurveTo(3.6,-10,5.4,-11);ctx.stroke();}
 else{ctx.fillStyle='#fff';oval(ctx,-3.6,-11,2.2,2.5);oval(ctx,3.6,-11,2.2,2.5);ctx.fillStyle='#2b1d14';dot(ctx,-3.3,-10.8,1.6);dot(ctx,3.9,-10.8,1.6);ctx.fillStyle='#fff';dot(ctx,-2.8,-11.5,.65);dot(ctx,4.4,-11.5,.65);}
 if(o.glasses){ctx.strokeStyle='#5a5a66';ctx.lineWidth=.9;ctx.beginPath();ctx.arc(-3.6,-11,3.1,0,TAU);ctx.stroke();ctx.beginPath();ctx.arc(3.6,-11,3.1,0,TAU);ctx.stroke();ctx.beginPath();ctx.moveTo(-.5,-11);ctx.lineTo(.5,-11);ctx.stroke();}
 ctx.strokeStyle='#8a4b3a';ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(0,-8.2,3,.25,Math.PI-.25);ctx.stroke();
 if(o.mustache){ctx.fillStyle='#2a1a10';ctx.beginPath();ctx.moveTo(0,-7.6);ctx.quadraticCurveTo(-3,-8.6,-5,-6.4);ctx.quadraticCurveTo(-2.6,-6,0,-6.8);ctx.quadraticCurveTo(2.6,-6,5,-6.4);ctx.quadraticCurveTo(3,-8.6,0,-7.6);ctx.fill();}
 ctx.lineCap='butt';
 ctx.restore();
}
const LOOK={
 bunsik:{awning:['#ff6b4a','#fff3e6'],wall:'#ffe9d9',roof:'#c8452c',sign:'분식',tags:['범위','감속'],p:{shirt:'#f6a2a2',hair:'#3a2418',perm:true,apron:'#ffffff'}},
 hardware:{awning:['#56708a','#d8e0e8'],wall:'#e3e9ef',roof:'#3c5268',sign:'철물',tags:['원거리','강타'],p:{shirt:'#4a6378',hair:'#555555',cap:'#c94b2f'}},
 conv:{awning:['#2fa3d8','#e9f7ff'],wall:'#e6f5fd',roof:'#1f7fb0',sign:'24',tags:['감속'],p:{shirt:'#2fa3d8',hair:'#1d1d1d',cap:'#1f7fb0',tag:true}},
 taekwon:{awning:['#3b3b8f','#f0f0ff'],wall:'#eeeefb',roof:'#2a2a70',sign:'태권',tags:['연타','보스'],p:{shirt:'#ffffff',hair:'#1a1a1a',belt:'#111',band:'#d33'}},
 laundry:{awning:['#7d65b8','#f3efff'],wall:'#f0ebfb',roof:'#5d4896',sign:'세탁',tags:['연쇄'],p:{shirt:'#9fb7d6',hair:'#888888',apron:'#e8e8f2',glasses:true}},
 chicken:{awning:['#f0a400','#fff6d6'],wall:'#fff3d1',roof:'#c98300',sign:'치킨',tags:['수입','지원'],p:{shirt:'#d9462f',hair:'#2a1a10',cap:'#f0a400',mustache:true}},
};
A.LOOK=LOOK;
function tool(ctx,type,x,y,lv,ang,swing){
 ctx.save();ctx.translate(x,y);
 if(type==='bunsik'){ctx.rotate(-swing*.9);ctx.fillStyle='#8a8f98';ctx.fillRect(-2,-2,16,3);ctx.fillStyle='#d9d9de';ctx.beginPath();ctx.ellipse(16,0,7,4.5,0,0,TAU);ctx.fill();ctx.fillStyle='#d83a22';ctx.beginPath();ctx.ellipse(16,-.5,5,3,0,0,TAU);ctx.fill();}
 else if(type==='hardware'){ctx.rotate(clamp(ang||0,-.6,.6));ctx.translate(-swing*4,0);ctx.fillStyle='#e03a3a';rr(ctx,0,-5,15,10,2);ctx.fill();ctx.fillStyle='#2b2f38';ctx.fillRect(13,-2,9,4);ctx.fillRect(3,4,5,8);}
 else if(type==='conv'){ctx.translate(0,-swing*6);ctx.fillStyle='#e9f7ff';ctx.beginPath();ctx.moveTo(6,-9);ctx.lineTo(16,-9);ctx.lineTo(14,6);ctx.lineTo(8,6);ctx.closePath();ctx.fill();ctx.fillStyle='#7fd3ff';ctx.fillRect(9,-6,4,4);ctx.fillRect(10,0,3,3);ctx.fillStyle='#ff5a8c';ctx.fillRect(12,-15,2,7);}
 else if(type==='taekwon'){ctx.fillStyle=SKIN;ctx.beginPath();ctx.arc(14+swing*8,4-swing*6,4.5,0,TAU);ctx.fill();}
 else if(type==='laundry'){ctx.translate(swing*5,0);ctx.fillStyle='#e6e6ee';ctx.beginPath();ctx.moveTo(4,4);ctx.lineTo(21,4);ctx.lineTo(17,-4);ctx.lineTo(6,-4);ctx.closePath();ctx.fill();ctx.fillStyle='#5d4896';ctx.fillRect(8,-8,8,3);ctx.fillStyle='#ffffffaa';ctx.beginPath();ctx.arc(23,1,2+swing*4,0,TAU);ctx.fill();}
 else if(type==='chicken'){ctx.fillStyle='#fff';rr(ctx,5,-7,16,13,2);ctx.fill();ctx.fillStyle='#d9462f';ctx.fillRect(5,-7,16,4);ctx.fillStyle='#c9772b';ctx.beginPath();ctx.ellipse(13,2,5,3,.3,0,TAU);ctx.fill();}
 ctx.restore();
}
// Rooftop props give each trade its own silhouette.
function roofProp(ctx,s,x,y,t){
 const ty=s.type;
 if(ty==='bunsik'){ctx.fillStyle='#d83a22';rr(ctx,x+S-17,y+1,9,12,4);ctx.fill();ctx.fillStyle='#ffd24a';ctx.fillRect(x+S-15,y,5,2);ctx.fillRect(x+S-14,y+13,3,3);
  for(let i=0;i<3;i++){const k=(t*.5+i/3+s.id*.13)%1;ctx.globalAlpha=.5*(1-k);ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x+12+Math.sin(k*6+i)*3,y+6-k*18,3+k*4,0,TAU);ctx.fill();}ctx.globalAlpha=1;}
 else if(ty==='hardware'){ctx.save();ctx.translate(x+11,y+7);ctx.rotate(t*.8+s.id);ctx.fillStyle='#b9c4cf';for(let i=0;i<6;i++){ctx.rotate(Math.PI/3);ctx.fillRect(-1.5,-7.5,3,4);}ctx.beginPath();ctx.arc(0,0,5,0,TAU);ctx.fill();ctx.fillStyle='#3c5268';ctx.beginPath();ctx.arc(0,0,2,0,TAU);ctx.fill();ctx.restore();
  ctx.strokeStyle='#b9c4cf';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+S-16,y+13);ctx.lineTo(x+S-9,y+3);ctx.stroke();ctx.lineCap='butt';ctx.beginPath();ctx.arc(x+S-8,y+2,3.5,.3,Math.PI*1.4);ctx.stroke();}
 else if(ty==='conv'){const on=.75+.25*Math.sin(t*4+s.id);ctx.globalAlpha=on;ctx.fillStyle='#dff6ff';rr(ctx,x+8,y+20,S-16,4,2);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle='#ff5a8c';ctx.fillRect(x+9,y+5,6,10);ctx.fillStyle='#fff';ctx.fillRect(x+9,y+8,6,2);ctx.fillStyle='#7ee07e';ctx.fillRect(x+S-15,y+5,6,10);ctx.fillStyle='#fff';ctx.fillRect(x+S-15,y+10,6,2);}
 else if(ty==='taekwon'){ctx.fillStyle='#6b6b78';ctx.fillRect(x+S-12,y-6,2,18);const w=Math.sin(t*5+s.id)*2;ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(x+S-10,y-6);ctx.lineTo(x+S+2,y-4+w);ctx.lineTo(x+S-10,y+2);ctx.fill();ctx.fillStyle='#d33';ctx.beginPath();ctx.arc(x+S-6,y-2+w*.4,2,0,TAU);ctx.fill();
  ctx.fillStyle='#111';ctx.fillRect(x+8,y+9,10,3);ctx.fillRect(x+11,y+9,3,6);}
 else if(ty==='laundry'){ctx.strokeStyle='#e8e8f2';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+5,y+2);ctx.quadraticCurveTo(x+S/2,y-3,x+S-5,y+2);ctx.stroke();const cols=['#ff8fa8','#8fd0ff','#fff3a8','#b8f0b0'];
  [8,62].forEach((dx,i)=>{const sw=Math.sin(t*2.5+i+s.id)*1.5;ctx.fillStyle=cols[(i+s.id)%4];ctx.fillRect(x+dx+sw,y+1,9,9);ctx.fillRect(x+dx-2+sw,y+1,13,3);});}
 else if(ty==='chicken'){const b=Math.sin(t*3+s.id)*1.5;ctx.fillStyle='#c9772b';ctx.beginPath();ctx.ellipse(x+S-12,y+4+b,7,5.5,-.5,0,TAU);ctx.fill();ctx.fillStyle='#fff4dc';ctx.fillRect(x+S-9,y+7+b,3,7);ctx.beginPath();ctx.arc(x+S-7.5,y+14+b,2.5,0,TAU);ctx.fill();
  const on=Math.sin(t*6+s.id)>0;ctx.fillStyle=on?'#ffe38a':'#c98300';for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(x+8+i*5,y+7,1.8,0,TAU);ctx.fill();}}
}
// A shop fills one cell: roof + sign, striped awning, lit window, owner out front. Levels add bunting and gold trim.
A.shop=function(ctx,g,s,t,opt){
 const x=s.c*S,y=s.r*S,L=LOOK[s.type],o=opt||{},pop=s.pop>0?1+Math.sin(s.pop*Math.PI/.3)*.12:1;
 glow(ctx,x+S/2,y+S*.6,62+s.lv*8,.5+.1*s.lv);
 ctx.save();if(pop!==1){ctx.translate(x+S/2,y+S);ctx.scale(pop,pop);ctx.translate(-x-S/2,-y-S);}
 ctx.fillStyle='#00000045';ctx.beginPath();ctx.ellipse(x+S/2,y+S-5,34,6,0,0,TAU);ctx.fill();
 // wall
 ctx.fillStyle=L.wall;rr(ctx,x+7,y+20,S-14,S-27,5);ctx.fill();ctx.fillStyle='#00000018';ctx.fillRect(x+7,y+S-14,S-14,7);
 {const wg=ctx.createLinearGradient(x+7,0,x+S-7,0);wg.addColorStop(0,'#ffffff30');wg.addColorStop(.4,'#ffffff00');wg.addColorStop(1,'#0000002a');ctx.fillStyle=wg;rr(ctx,x+7,y+20,S-14,S-27,5);ctx.fill();}
 ctx.strokeStyle='#00000012';ctx.lineWidth=.8;for(let by2=y+40;by2<y+S-15;by2+=7){ctx.beginPath();ctx.moveTo(x+9,by2);ctx.lineTo(x+S-9,by2);ctx.stroke();}
 // door with a warm wall lamp
 ctx.fillStyle=shade(L.roof,.7);rr(ctx,x+S-26,y+43,15,S-50,2.5);ctx.fill();ctx.fillStyle=L.roof;rr(ctx,x+S-24.5,y+44.5,12,S-53,2);ctx.fill();ctx.fillStyle='#ffffff2a';ctx.fillRect(x+S-23,y+46,3.5,9);ctx.fillStyle='#ffd24a';dot(ctx,x+S-15,y+59,1.3);
 glow(ctx,x+S-18.5,y+39.5,9,.55);ctx.fillStyle='#fff3c4';dot(ctx,x+S-18.5,y+39.5,1.6);
 // roof + sign
 ctx.fillStyle=L.roof;ctx.beginPath();ctx.moveTo(x+3,y+24);ctx.lineTo(x+11,y+9);ctx.lineTo(x+S-11,y+9);ctx.lineTo(x+S-3,y+24);ctx.closePath();ctx.fill();
 if(s.lv>=3){ctx.strokeStyle='#ffd24a';ctx.lineWidth=2.5;ctx.stroke();}
 // lit ridge, roof tiles and a shaded eave
 ctx.fillStyle='#ffffff22';ctx.beginPath();ctx.moveTo(x+11,y+9);ctx.lineTo(x+S-11,y+9);ctx.lineTo(x+S-9,y+13);ctx.lineTo(x+9,y+13);ctx.closePath();ctx.fill();
 ctx.strokeStyle='#00000026';ctx.lineWidth=.8;for(let ti=0;ti<3;ti++){const ty2=y+13+ti*3.6,inset=9-(ty2-y-9)*.53;ctx.beginPath();ctx.moveTo(x+inset,ty2);ctx.lineTo(x+S-inset,ty2);ctx.stroke();for(let tx2=x+inset+3+(ti%2)*3;tx2<x+S-inset-2;tx2+=6){ctx.beginPath();ctx.moveTo(tx2,ty2);ctx.lineTo(tx2,ty2+3.6);ctx.stroke();}}
 ctx.fillStyle='#00000030';ctx.fillRect(x+4,y+22.6,S-8,1.6);
 ctx.fillStyle='#fffdf3';rr(ctx,x+19,y+3,S-38,16,4);ctx.fill();ctx.strokeStyle=L.roof;ctx.lineWidth=2;ctx.stroke();ctx.fillStyle=L.roof;ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(L.sign,x+S/2,y+11.5);
 roofProp(ctx,s,x,y,t);
 // awning
 const n=6,w=(S-8)/n;for(let i=0;i<n;i++){ctx.fillStyle=L.awning[i%2];ctx.beginPath();ctx.moveTo(x+4+i*w,y+24);ctx.lineTo(x+4+(i+1)*w,y+24);ctx.lineTo(x+4+(i+1)*w,y+32);ctx.arc(x+4+(i+.5)*w,y+32,w/2,0,Math.PI);ctx.closePath();ctx.fill();}
 ctx.fillStyle='#00000020';ctx.fillRect(x+6,y+32,S-12,2);
 // lit window
 ctx.fillStyle='#ffe08a';rr(ctx,x+12,y+42,18,16,2);ctx.fill();ctx.strokeStyle='#7a6a55';ctx.lineWidth=1.5;ctx.stroke();ctx.beginPath();ctx.moveTo(x+21,y+42);ctx.lineTo(x+21,y+58);ctx.stroke();
 ctx.fillStyle='#ffffff55';ctx.beginPath();ctx.moveTo(x+13,y+43);ctx.lineTo(x+18,y+43);ctx.lineTo(x+13,y+50);ctx.closePath();ctx.fill();ctx.fillStyle='#7a6a55';ctx.fillRect(x+10.5,y+58,21,2.2);
 // flower box, potted plant (lv2+), roof bulbs and finials (lv3)
 ctx.fillStyle='#3f8a4c';rr(ctx,x+11.5,y+55.2,19,3.2,1.5);ctx.fill();['#ff8fa8','#ffd86b','#ffffff','#ff8fa8'].forEach((c,fi)=>{ctx.fillStyle=c;dot(ctx,x+14+fi*4.6,y+55.2,1.5);});
 if(s.lv>=2){ctx.fillStyle='#8a5a36';ctx.beginPath();ctx.moveTo(x+S-9.5,y+S-14);ctx.lineTo(x+S-3.5,y+S-14);ctx.lineTo(x+S-4.5,y+S-8);ctx.lineTo(x+S-8.5,y+S-8);ctx.closePath();ctx.fill();ctx.fillStyle='#2f6b3c';oval(ctx,x+S-6.5,y+S-17,3.6,4.2);ctx.fillStyle='#4fa35c';oval(ctx,x+S-7.6,y+S-18.4,1.8,2.4);}
 if(s.lv>=3){const bc=['#fff3a8','#ff8fa8','#8fd0ff','#b8f0b0'];for(let bi=0;bi<9;bi++){const bx2=x+8+bi*8,by3=y+25.4;glow(ctx,bx2,by3,4.5,.5);ctx.fillStyle=bc[bi%4];dot(ctx,bx2,by3,1.3);}
  ctx.fillStyle='#ffd24a';for(const fx3 of [x+11,x+S-11]){ctx.beginPath();ctx.moveTo(fx3,y+4.5);ctx.lineTo(fx3+2.2,y+9);ctx.lineTo(fx3-2.2,y+9);ctx.closePath();ctx.fill();dot(ctx,fx3,y+4.2,1.4);}}
 // bunting from level 2
 if(s.lv>=2){const cols=['#ff5a6e','#ffd24a','#4fc3f7','#7ee07e','#c9a0ff'];for(let i=0;i<7;i++){ctx.fillStyle=cols[i%5];const bx=x+10+i*10,by=y+38+Math.sin(i/6*Math.PI)*3;ctx.beginPath();ctx.moveTo(bx-3,by);ctx.lineTo(bx+3,by);ctx.lineTo(bx,by+6);ctx.fill();}}
 // owner + tool
 const swing=s.anim>0?Math.sin(clamp(s.anim/.25,0,1)*Math.PI):0,bob=Math.sin(t*3+s.id)*1-swing*2-(o.cheer?Math.abs(Math.sin(t*9+s.id))*6:0);
 person(ctx,x+S/2+4,y+S-27+bob,{...L.p,scale:.92,blink:((t*.45+s.id*.37)%1)>.95});tool(ctx,s.type,x+S/2+10,y+S-25+bob,s.lv,s.angle,swing);
 if(s.type==='chicken'&&g.phase==='battle'){const k=(t*.6+s.id*.37)%1;ctx.globalAlpha=1-k;ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.arc(x+S-16,y+30-k*18,5,0,TAU);ctx.fill();ctx.fillStyle='#b8860b';ctx.font='bold 7px sans-serif';ctx.fillText('₩',x+S-16,y+30.5-k*18);ctx.globalAlpha=1;}
 // level stars on a small plate
 ctx.fillStyle='#1b2230cc';rr(ctx,x+6,y+S-17,10+s.lv*11,13,6);ctx.fill();for(let i=0;i<s.lv;i++){ctx.fillStyle='#ffd24a';star(ctx,x+15+i*11,y+S-10.5,5);}
 ctx.restore();
 if(s.lv>=3&&Math.sin(t*3+s.id*2)>.6){ctx.fillStyle='#fff8c4';star(ctx,x+S-14+Math.sin(s.id)*4,y+12,4);}
 if(o.canUpgrade){const by=y-2+Math.sin(t*5+s.id)*2;ctx.fillStyle='#3fbf5a';ctx.beginPath();ctx.arc(x+S-13,by+10,9,0,TAU);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+S-13,by+14);ctx.lineTo(x+S-13,by+6);ctx.moveTo(x+S-17,by+10);ctx.lineTo(x+S-13,by+6);ctx.lineTo(x+S-9,by+10);ctx.stroke();ctx.lineCap='butt';}
 if(s.frozen>0){ctx.fillStyle='#bfe9ffb0';rr(ctx,x+4,y+4,S-8,S-8,8);ctx.fill();ctx.strokeStyle='#e8f8ff';ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle='#ffffffcc';ctx.lineWidth=2.5;for(let i=0;i<3;i++){const a=i*Math.PI/3;ctx.beginPath();ctx.moveTo(x+S/2-Math.cos(a)*14,y+S/2-Math.sin(a)*14);ctx.lineTo(x+S/2+Math.cos(a)*14,y+S/2+Math.sin(a)*14);ctx.stroke();}}
};
A.portrait=function(ctx,type,lv){const W=ctx.canvas.width,H=ctx.canvas.height;ctx.clearRect(0,0,W,H);const L=LOOK[type],g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,L.awning[1]);g.addColorStop(1,L.wall);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const n=6,w=W/n;for(let i=0;i<n;i++){ctx.fillStyle=L.awning[i%2];ctx.beginPath();ctx.moveTo(i*w,0);ctx.lineTo((i+1)*w,0);ctx.lineTo((i+1)*w,H*.14);ctx.arc((i+.5)*w,H*.14,w/2,0,Math.PI);ctx.closePath();ctx.fill();}
 ctx.save();ctx.scale(W/80,W/80);person(ctx,34,60,{...L.p,scale:1.55});tool(ctx,type,46,62,lv||1,0,0);ctx.restore();};

// ---------- monsters ----------
A.enemy=function(ctx,e,t,opt){
 const d=C.ENEMIES[e.type],x=e.x*S,y=e.y*S,r=d.size*S,wob=Math.sin(t*6+e.wobble),bare=opt&&opt.bare,grow=bare?1:clamp((e.age??1)/.2,.3,1);
 ctx.save();ctx.translate(x,y);ctx.scale(grow,grow);
 ctx.fillStyle='#00000045';ctx.beginPath();ctx.ellipse(0,r*.9,r*.8,r*.24,0,0,TAU);ctx.fill();
 const dir=e.dir||[0,1];
 const eyes=(ex,ey,s,col,angry)=>{ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-ex,ey,s,0,TAU);ctx.arc(ex,ey,s,0,TAU);ctx.fill();ctx.fillStyle=col||'#222';ctx.beginPath();ctx.arc(-ex+dir[0]*s*.4,ey+dir[1]*s*.4,s*.5,0,TAU);ctx.arc(ex+dir[0]*s*.4,ey+dir[1]*s*.4,s*.5,0,TAU);ctx.fill();
  if(angry){ctx.strokeStyle='#222';ctx.lineWidth=Math.max(1.5,s*.35);ctx.beginPath();ctx.moveTo(-ex-s,ey-s*1.5);ctx.lineTo(-ex+s*.8,ey-s*.8);ctx.moveTo(ex+s,ey-s*1.5);ctx.lineTo(ex-s*.8,ey-s*.8);ctx.stroke();}};
 if(e.type==='bag'){ctx.translate(0,wob*3);const gr=ctx.createLinearGradient(0,-r,0,r);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,'#cfdcea');ctx.fillStyle=gr;ctx.globalAlpha=.92;ctx.beginPath();ctx.moveTo(-r*.7,-r*.5);ctx.quadraticCurveTo(0,-r*1.25,r*.7,-r*.5);ctx.lineTo(r*.82,r*.6);for(let i=0;i<4;i++)ctx.lineTo(r*.82-(i+.5)*r*.41,r*(i%2?.6:.92)+wob*1.5*(i%2?1:-1));ctx.lineTo(-r*.82,r*.6);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
  ctx.strokeStyle='#b8c6d6';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(-r*.35,-r*.78,r*.24,Math.PI,0);ctx.stroke();ctx.beginPath();ctx.arc(r*.35,-r*.78,r*.24,Math.PI,0);ctx.stroke();ctx.strokeStyle='#8fa3bb';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-r*.7,-r*.5);ctx.quadraticCurveTo(0,-r*1.25,r*.7,-r*.5);ctx.lineTo(r*.82,r*.6);ctx.moveTo(-r*.7,-r*.5);ctx.lineTo(-r*.82,r*.6);ctx.stroke();
  ctx.fillStyle='#ffffffaa';oval(ctx,-r*.34,-r*.52,r*.16,r*.26,.5);ctx.strokeStyle='#b8c6d688';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(r*.3,-r*.5);ctx.quadraticCurveTo(r*.45,0,r*.36,r*.5);ctx.stroke();
  ctx.fillStyle='#ff9aa855';oval(ctx,-r*.5,r*.12,r*.13,r*.08);oval(ctx,r*.5,r*.12,r*.13,r*.08);
  eyes(r*.28,-r*.08,r*.2);ctx.fillStyle='#333';ctx.beginPath();ctx.ellipse(0,r*.3,r*.13,r*.17,0,0,TAU);ctx.fill();ctx.fillStyle='#ff6b81';dot(ctx,0,r*.36,r*.07);}
 else if(e.type==='flyer'||e.type==='scrap'){ctx.rotate(wob*.15);
  if(e.type==='flyer'){ctx.strokeStyle='#333';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-r*.75,r*.05);ctx.lineTo(-r*1.12,r*.3);ctx.moveTo(r*.75,r*.05);ctx.lineTo(r*1.12,-r*.22);ctx.stroke();ctx.lineCap='butt';ctx.fillStyle='#fff6a8';dot(ctx,-r*1.12,r*.3,r*.09);dot(ctx,r*1.12,-r*.22,r*.09);}
 const k=e.type==='flyer'?3:1;for(let i=k-1;i>=0;i--){ctx.save();ctx.rotate((i-1)*.14*(k>1?1:0));ctx.fillStyle=['#fff6a8','#ffd0e0','#c8f1ff'][i];rr(ctx,-r*.8,-r*.85,r*1.6,r*1.7,3);ctx.fill();ctx.strokeStyle='#00000022';ctx.lineWidth=1;ctx.stroke();ctx.restore();}
  ctx.fillStyle='#ffffff66';ctx.beginPath();ctx.moveTo(r*.8,-r*.85);ctx.lineTo(r*.8,-r*.45);ctx.lineTo(r*.4,-r*.85);ctx.closePath();ctx.fill();ctx.fillStyle='#00000018';ctx.beginPath();ctx.moveTo(r*.8,-r*.45);ctx.lineTo(r*.4,-r*.45);ctx.lineTo(r*.4,-r*.85);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#00000030';ctx.lineWidth=1;for(let li=0;li<2;li++){ctx.beginPath();ctx.moveTo(-r*.55,r*(.02+li*.13));ctx.lineTo(r*.55,r*(.02+li*.13));ctx.stroke();}
  ctx.font=`900 ${Math.round(r*.55)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=2.4;ctx.strokeStyle='#fff';ctx.strokeText(e.type==='flyer'?'SALE':'%',0,r*.5);ctx.fillStyle='#e02b2b';ctx.fillText(e.type==='flyer'?'SALE':'%',0,r*.5);eyes(r*.3,-r*.3,r*.18,'#222',e.type==='flyer');}
 else if(e.type==='bin'){ctx.fillStyle='#1d4a26';rr(ctx,-r*.58,r*.82,r*.34,r*.18,2);ctx.fill();rr(ctx,r*.24,r*.82,r*.34,r*.18,2);ctx.fill();const gr=ctx.createLinearGradient(-r,0,r,0);gr.addColorStop(0,'#4aa558');gr.addColorStop(1,'#2f7a3b');ctx.fillStyle=gr;rr(ctx,-r*.75,-r*.6,r*1.5,r*1.5,6);ctx.fill();ctx.fillStyle='#ffffff25';ctx.fillRect(-r*.55,-r*.4,r*.18,r*1.1);ctx.fillStyle='#256330';rr(ctx,-r*.92,-r*.88+wob*2,r*1.84,r*.36,5);ctx.fill();
  ctx.fillStyle='#c8e66b';ctx.beginPath();ctx.arc(r*.4,-r*.95+wob*2,r*.18,0,TAU);ctx.arc(-r*.2,-r*.98+wob*2,r*.12,0,TAU);ctx.fill();ctx.strokeStyle='#173d1d';ctx.lineWidth=1.8;rr(ctx,-r*.75,-r*.6,r*1.5,r*1.5,6);ctx.stroke();ctx.fillStyle='#ffffff30';rr(ctx,-r*.86,-r*.86+wob*2,r*1.2,r*.1,3);ctx.fill();
  ctx.fillStyle='#9ad63a';ctx.beginPath();ctx.moveTo(r*.2,-r*.56);ctx.quadraticCurveTo(r*.3,-r*.1,r*.38,-r*.56);ctx.fill();dot(ctx,r*.29,-r*.2,r*.07);
  ctx.fillStyle='#fff';rr(ctx,-r*.22,r*.58,r*.44,r*.22,3);ctx.fill();ctx.strokeStyle='#2f7a3b';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(0,r*.69,r*.07,.6,5.6);ctx.stroke();
  eyes(r*.3,-r*.05,r*.2,'#a01',true);ctx.strokeStyle='#173d1d';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-r*.35,r*.45);ctx.quadraticCurveTo(0,r*.3,r*.35,r*.45);ctx.stroke();}
 else if(e.type==='umbrella'){ctx.rotate(wob*.08);ctx.strokeStyle='#3a2a50';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-r*.2);ctx.lineTo(0,r*.9);ctx.arc(-r*.2,r*.9,r*.2,0,Math.PI);ctx.stroke();
  for(let i=0;i<6;i++){const a0=Math.PI+i*Math.PI/6,a1=a0+Math.PI/6;ctx.fillStyle=i%2?'#7a55a8':'#5d3f88';ctx.beginPath();ctx.moveTo(0,-r*.1);ctx.lineTo(Math.cos(a0)*r,Math.sin(a0)*r*.95-r*.1+(i===1?5:0));ctx.lineTo(Math.cos(a1)*r,Math.sin(a1)*r*.95-r*.1+(i===0?5:0));ctx.closePath();ctx.fill();}
  ctx.strokeStyle='#cfcfd6';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-r*.55,-r*.3);ctx.lineTo(-r*1.05,-r*.75);ctx.stroke();
  ctx.strokeStyle='#2c1c44';ctx.lineWidth=1.2;for(let i=0;i<=6;i++){const a0=Math.PI+i*Math.PI/6;ctx.beginPath();ctx.moveTo(0,-r*.1);ctx.lineTo(Math.cos(a0)*r,Math.sin(a0)*r*.95-r*.1);ctx.stroke();}
  ctx.fillStyle='#ffffff24';ctx.beginPath();ctx.arc(-r*.2,-r*.15,r*.7,Math.PI*1.1,Math.PI*1.45);ctx.lineTo(-r*.2,-r*.15);ctx.closePath();ctx.fill();ctx.fillStyle='#ffd24a';dot(ctx,0,-r*1.05,r*.08);
  ctx.fillStyle='#8fd8ff';dot(ctx,-r*.62,r*.3,r*.07);dot(ctx,r*.56,r*.14,r*.06);dot(ctx,r*.22,r*.56,r*.05);eyes(r*.3,-r*.42,r*.17,'#222',true);}
 else if(e.type==='tire'){ctx.save();ctx.rotate(t*8+e.wobble);ctx.fillStyle='#1c1c20';ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();ctx.strokeStyle='#3a3a42';ctx.lineWidth=3;for(let i=0;i<10;i++){const a=i*Math.PI/5;ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.68,Math.sin(a)*r*.68);ctx.lineTo(Math.cos(a)*r*.97,Math.sin(a)*r*.97);ctx.stroke();}ctx.strokeStyle='#ffffff36';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,r*.84,3.6,4.6);ctx.stroke();ctx.fillStyle='#6a6f7a';ctx.beginPath();ctx.arc(0,0,r*.48,0,TAU);ctx.fill();ctx.fillStyle='#ffffff30';dot(ctx,-r*.16,-r*.18,r*.14);ctx.fillStyle='#2b2f38';for(let i=0;i<5;i++){const a=i*TAU/5;ctx.beginPath();ctx.arc(Math.cos(a)*r*.28,Math.sin(a)*r*.28,r*.07,0,TAU);ctx.fill();}ctx.restore();eyes(r*.25,0,r*.16,'#e33',true);
  ctx.strokeStyle='#ffffff55';ctx.lineWidth=2;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-dir[0]*r*(1.2+i*.3)-dir[1]*(i-1)*8,-dir[1]*r*(1.2+i*.3)-dir[0]*(i-1)*8);ctx.lineTo(-dir[0]*r*(1.6+i*.3)-dir[1]*(i-1)*8,-dir[1]*r*(1.6+i*.3)-dir[0]*(i-1)*8);ctx.stroke();}}
 else if(e.type==='wardrobe'){ctx.translate(0,Math.abs(wob)*-3);ctx.rotate(wob*.04);const gr=ctx.createLinearGradient(-r,0,r,0);gr.addColorStop(0,'#8d5c36');gr.addColorStop(1,'#6a4426');ctx.fillStyle=gr;rr(ctx,-r*.78,-r,r*1.56,r*1.9,6);ctx.fill();ctx.strokeStyle='#4e3019';ctx.lineWidth=3;ctx.stroke();ctx.beginPath();ctx.moveTo(0,-r*.95);ctx.lineTo(0,r*.85);ctx.stroke();
  ctx.strokeStyle='#5a3a20';ctx.lineWidth=2;rr(ctx,-r*.62,-r*.3,r*.5,r*.95,3);ctx.stroke();rr(ctx,r*.12,-r*.3,r*.5,r*.95,3);ctx.stroke();ctx.fillStyle='#e0b56a';ctx.beginPath();ctx.arc(-r*.08,r*.1,r*.06,0,TAU);ctx.arc(r*.08,r*.1,r*.06,0,TAU);ctx.fill();ctx.strokeStyle='#00000022';ctx.lineWidth=1;for(let gi=0;gi<5;gi++){const gx=-r*.68+gi*r*.34;ctx.beginPath();ctx.moveTo(gx,-r*.9);ctx.quadraticCurveTo(gx+r*.06,0,gx-r*.03,r*.8);ctx.stroke();}ctx.fillStyle='#ffffff1c';rr(ctx,-r*.72,-r*.94,r*.3,r*1.7,4);ctx.fill();
  ctx.fillStyle='#3a2212';ctx.beginPath();ctx.moveTo(-r*.3,r*.55);ctx.lineTo(r*.3,r*.55);ctx.lineTo(r*.2,r*.72);ctx.lineTo(-r*.2,r*.72);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';for(let ti=0;ti<4;ti++){ctx.beginPath();ctx.moveTo(-r*.24+ti*r*.14,r*.55);ctx.lineTo(-r*.14+ti*r*.14,r*.55);ctx.lineTo(-r*.19+ti*r*.14,r*.64);ctx.fill();}
  ctx.fillStyle='#ff8fa8';ctx.beginPath();ctx.moveTo(-r*.02,r*.2);ctx.quadraticCurveTo(r*.22,r*.5,r*.08,r*.8);ctx.lineTo(-r*.08,r*.74);ctx.quadraticCurveTo(r*.04,r*.48,-r*.08,r*.24);ctx.closePath();ctx.fill();
  eyes(r*.36,-r*.62,r*.16,'#c00',true);
  ctx.fillStyle='#4e3019';ctx.fillRect(-r*.64,r*.9,r*.18,r*.14);ctx.fillRect(r*.46,r*.9,r*.18,r*.14);}
 else if(e.type==='fridge'){ctx.translate(0,Math.abs(wob)*-3);ctx.rotate(wob*.03);glow(ctx,0,0,r*2.2,.5,true);const gr=ctx.createLinearGradient(-r,0,r,0);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,'#c9d6df');ctx.fillStyle=gr;rr(ctx,-r*.72,-r,r*1.44,r*2,9);ctx.fill();ctx.strokeStyle='#8fa2b0';ctx.lineWidth=3;ctx.stroke();ctx.beginPath();ctx.moveTo(-r*.72,-r*.22);ctx.lineTo(r*.72,-r*.22);ctx.stroke();ctx.fillStyle='#8fa2b0';rr(ctx,r*.44,-r*.8,r*.1,r*.42,2);ctx.fill();rr(ctx,r*.44,-r*.08,r*.1,r*.52,2);ctx.fill();
  ctx.fillStyle='#ffffffaa';rr(ctx,-r*.62,-r*.9,r*.16,r*.5,3);ctx.fill();rr(ctx,-r*.62,-r*.1,r*.16,r*.7,3);ctx.fill();
  ctx.strokeStyle='#bfe9ff';ctx.lineWidth=1.4;for(let fi=0;fi<3;fi++){const fx2=-r*.1+fi*r*.22,fy2=r*.72;for(let q=0;q<3;q++){const fa=q*Math.PI/3;ctx.beginPath();ctx.moveTo(fx2-Math.cos(fa)*r*.07,fy2-Math.sin(fa)*r*.07);ctx.lineTo(fx2+Math.cos(fa)*r*.07,fy2+Math.sin(fa)*r*.07);ctx.stroke();}}
  eyes(r*.26,-r*.6,r*.15,'#06c',true);ctx.fillStyle='#234';rr(ctx,-r*.3,r*.2,r*.6,r*.3,4);ctx.fill();ctx.fillStyle='#fff';for(let i=0;i<4;i++)ctx.fillRect(-r*.26+i*r*.14,r*.2,r*.09,r*.12);
  ctx.fillStyle='#bfe9ff';for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(-r*.62+i*r*.3,r);ctx.lineTo(-r*.5+i*r*.3,r);ctx.lineTo(-r*.56+i*r*.3,r*1.18);ctx.fill();}
  ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.moveTo(-r*.42,-r);ctx.lineTo(-r*.42,-r*1.32);ctx.lineTo(-r*.2,-r*1.12);ctx.lineTo(0,-r*1.38);ctx.lineTo(r*.2,-r*1.12);ctx.lineTo(r*.42,-r*1.32);ctx.lineTo(r*.42,-r);ctx.closePath();ctx.fill();ctx.fillStyle='#ff5a6e';dot(ctx,-r*.2,-r*1.14,r*.05);dot(ctx,r*.2,-r*1.14,r*.05);ctx.fillStyle='#4fc3f7';dot(ctx,0,-r*1.22,r*.06);}
 if(e.hit>0&&!bare){ctx.globalAlpha=clamp(e.hit/.12,0,1)*.55;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,r*.95,0,TAU);ctx.fill();ctx.globalAlpha=1;}
 ctx.restore();
 if(bare)return;
 if(e.slowT>0){ctx.fillStyle='#8fd8ff40';ctx.beginPath();ctx.arc(x,y,r*.95,0,TAU);ctx.fill();ctx.fillStyle='#dff6ff';for(let i=0;i<3;i++){const a=t*2+i*2.1;ctx.fillRect(x+Math.cos(a)*r*.9-1.5,y+Math.sin(a)*r*.6-1.5,3,3);}}
 if(d.armor&&!d.boss){ctx.fillStyle='#cfd8e3';ctx.beginPath();const sx=x+r*.75,sy=y+r*.55;ctx.moveTo(sx-5,sy-6);ctx.lineTo(sx+5,sy-6);ctx.lineTo(sx+5,sy);ctx.lineTo(sx,sy+6);ctx.lineTo(sx-5,sy);ctx.closePath();ctx.fill();}
 if(e.hp<e.maxHp&&!d.boss){const w=Math.max(28,r*1.8),k=clamp(e.hp/e.maxHp,0,1);ctx.fillStyle='#000a';rr(ctx,x-w/2-1,y-r-14,w+2,7,3);ctx.fill();ctx.fillStyle=k>.5?'#7ee07e':k>.25?'#ffd24a':'#ff6b6b';rr(ctx,x-w/2,y-r-13,Math.max(3,w*k),5,2.5);ctx.fill();}
};
A.enemyIcon=function(cv,type){const ctx=cv.getContext('2d'),d=C.ENEMIES[type],f=(cv.width*.36)/(d.size*S);ctx.clearRect(0,0,cv.width,cv.height);ctx.save();ctx.translate(cv.width/2,cv.height*.52);ctx.scale(f,f);ctx.translate(-.5*S,-.5*S);A.enemy(ctx,{type,x:.5,y:.5,dir:[0,1],wobble:1.2,hp:1,maxHp:1,slowT:0},0,{bare:true});ctx.restore();};

// ---------- effects ----------
A.fxLife={bunsik:.65,hardware:.24,conv:.5,taekwon:.3,laundry:.5,coin:.8,poof:.5,frost:.7,leak:1,build:.5};
const POOF={bag:'#f4f7fb',flyer:'#fff6a8',scrap:'#ffd0e0',bin:'#4aa558',umbrella:'#7a55a8',tire:'#3a3a42',wardrobe:'#8d5c36',fridge:'#e9eef2'};
A.poofColor=t=>POOF[t]||'#fff';
A.effect=function(ctx,f){const k=clamp(f.t/f.life,0,1);ctx.save();
 if(f.kind==='bunsik'){const q=clamp(k/.35,0,1);if(q<1){for(let i=0;i<3;i++){const qq=clamp(q-i*.08,0,1),x=f.x+(f.tx-f.x)*qq,y=f.y+(f.ty-f.y)*qq-Math.sin(qq*Math.PI)*34;ctx.fillStyle=i?'#ff8a5c':'#e8442c';ctx.globalAlpha=1-i*.3;ctx.beginPath();ctx.arc(x,y,7-i*2,0,TAU);ctx.fill();}}
  else{const p=(k-.35)/.65;ctx.globalAlpha=.2*(1-p);ctx.fillStyle='#e8442c';ctx.beginPath();ctx.arc(f.tx,f.ty,f.r*(.5+.35*p),0,TAU);ctx.fill();ctx.globalAlpha=1-p;ctx.strokeStyle='#ffb199';ctx.lineWidth=3;ctx.beginPath();ctx.arc(f.tx,f.ty,f.r*(.6+.4*p),0,TAU);ctx.stroke();ctx.fillStyle='#ff6b4a';for(let i=0;i<8;i++){const a=i*TAU/8+.3;ctx.beginPath();ctx.arc(f.tx+Math.cos(a)*f.r*(.5+p*.7),f.ty+Math.sin(a)*f.r*(.5+p*.7)-Math.sin(p*Math.PI)*8,3.5*(1-p)+1,0,TAU);ctx.fill();}}}
 else if(f.kind==='hardware'){const q=clamp(k/.45,0,1),dx=f.tx-f.x,dy=f.ty-f.y,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,x=f.x+dx*q,y=f.y+dy*q;
  ctx.globalAlpha=.35*(1-k);ctx.strokeStyle='#dfe6ee';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(f.x,f.y);ctx.lineTo(x,y);ctx.stroke();ctx.globalAlpha=1;
  if(q<1){ctx.strokeStyle='#f4f7fb';ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-ux*16,y-uy*16);ctx.lineTo(x,y);ctx.stroke();}
  else{const p=(k-.45)/.55;ctx.globalAlpha=1-p;ctx.strokeStyle='#ffe9a8';ctx.lineWidth=3;for(let i=0;i<6;i++){const a=i*TAU/6;ctx.beginPath();ctx.moveTo(f.tx+Math.cos(a)*6,f.ty+Math.sin(a)*6);ctx.lineTo(f.tx+Math.cos(a)*(10+p*14),f.ty+Math.sin(a)*(10+p*14));ctx.stroke();}}}
 else if(f.kind==='conv'){const q=clamp(k/.4,0,1);if(q<1){const x=f.x+(f.tx-f.x)*q,y=f.y+(f.ty-f.y)*q-Math.sin(q*Math.PI)*18;ctx.translate(x,y);ctx.rotate(q*6);ctx.fillStyle='#e9f7ff';ctx.beginPath();ctx.moveTo(-6,-7);ctx.lineTo(6,-7);ctx.lineTo(4,7);ctx.lineTo(-4,7);ctx.closePath();ctx.fill();ctx.fillStyle='#7fd3ff';ctx.fillRect(-3,-4,5,5);}
  else{const p=(k-.4)/.6;ctx.globalAlpha=1-p;ctx.strokeStyle='#bfefff';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(f.tx,f.ty,10+p*18,0,TAU);ctx.stroke();ctx.fillStyle='#e9f9ff';for(let i=0;i<7;i++){const a=i*TAU/7,d=8+p*22;ctx.save();ctx.translate(f.tx+Math.cos(a)*d,f.ty+Math.sin(a)*d);ctx.rotate(a+p*3);ctx.fillRect(-3,-3,6,6);ctx.restore();}}}
 else if(f.kind==='taekwon'){const a0=Math.atan2(f.ty-f.y,f.tx-f.x);ctx.globalAlpha=1-k;ctx.strokeStyle='#fff';ctx.lineWidth=6*(1-k)+2;ctx.lineCap='round';ctx.beginPath();ctx.arc(f.x,f.y,Math.hypot(f.tx-f.x,f.ty-f.y)*.85,a0-.7+k*.5,a0+.7-k*.2);ctx.stroke();ctx.fillStyle='#ffe66b';star(ctx,f.tx,f.ty,8+k*8);ctx.fillStyle='#fff';ctx.font='900 15px sans-serif';ctx.textAlign='center';ctx.fillText('얍!',f.tx,f.ty-20-k*10);}
 else if(f.kind==='laundry'){const pts=[[f.x,f.y],...f.chain];ctx.globalAlpha=.5*(1-k);ctx.strokeStyle='#f2eaff';ctx.lineWidth=3;ctx.setLineDash([4,7]);ctx.beginPath();pts.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.stroke();ctx.setLineDash([]);
  f.chain.forEach(([cx,cy],j)=>{const kk=clamp(k*1.6-j*.2,0,1);if(kk<=0)return;ctx.globalAlpha=.75*(1-kk);ctx.fillStyle='#fff';for(let i=0;i<4;i++){const a=i*1.57+j;ctx.beginPath();ctx.arc(cx+Math.cos(a)*kk*10,cy+Math.sin(a)*kk*10-kk*12,7+kk*9,0,TAU);ctx.fill();}});}
 else if(f.kind==='coin'){ctx.globalAlpha=1-k*k;const y=f.y-k*30;ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.arc(f.x-14,y-5,7,0,TAU);ctx.fill();ctx.fillStyle='#b8860b';ctx.font='bold 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('₩',f.x-14,y-4.5);ctx.font='900 15px sans-serif';ctx.textAlign='left';ctx.strokeStyle='#3a2a00';ctx.lineWidth=3;ctx.strokeText('+'+f.v,f.x-5,y-4);ctx.fillStyle='#ffe38a';ctx.fillText('+'+f.v,f.x-5,y-4);}
 else if(f.kind==='poof'){const n=f.big?18:8,sp=f.big?70:30;ctx.globalAlpha=1-k;for(let i=0;i<n;i++){const a=i*TAU/n+(i%2)*.4,d=k*sp*(.6+(i%3)*.25);ctx.fillStyle=i%3?f.color:'#fff';ctx.save();ctx.translate(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d+k*k*18);ctx.rotate(a+k*5);ctx.fillRect(-3,-3,f.big?8:6,f.big?8:6);ctx.restore();}if(f.big){ctx.strokeStyle='#fff';ctx.lineWidth=5*(1-k);ctx.beginPath();ctx.arc(f.x,f.y,k*80,0,TAU);ctx.stroke();}}
 else if(f.kind==='frost'){ctx.globalAlpha=1-k;ctx.strokeStyle='#bfe9ff';ctx.lineWidth=5;ctx.beginPath();ctx.arc(f.x,f.y,f.r*k,0,TAU);ctx.stroke();ctx.fillStyle='#bfe9ff30';ctx.fill();ctx.lineWidth=2;for(let i=0;i<12;i++){const a=i*TAU/12;ctx.beginPath();ctx.moveTo(f.x+Math.cos(a)*f.r*k*.6,f.y+Math.sin(a)*f.r*k*.6);ctx.lineTo(f.x+Math.cos(a)*f.r*k,f.y+Math.sin(a)*f.r*k);ctx.stroke();}}
 else if(f.kind==='leak'){ctx.globalAlpha=1-k;ctx.strokeStyle='#ff5b5b';ctx.lineWidth=6*(1-k);ctx.beginPath();ctx.arc(f.x,f.y+20,20+k*50,0,TAU);ctx.stroke();ctx.font='900 20px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#40000a';ctx.lineWidth=4;ctx.strokeText('−'+f.v+'♥',f.x,f.y-k*34);ctx.fillStyle='#ff8a8a';ctx.fillText('−'+f.v+'♥',f.x,f.y-k*34);}
 else if(f.kind==='build'){ctx.globalAlpha=1-k;ctx.strokeStyle=f.color||'#ffd36b';ctx.lineWidth=4*(1-k)+1;rr(ctx,f.x-S/2-k*10,f.y-S/2-k*10,S+k*20,S+k*20,12);ctx.stroke();ctx.fillStyle='#fff8c4';for(let i=0;i<6;i++){const a=i*TAU/6+k;star(ctx,f.x+Math.cos(a)*(30+k*26),f.y+Math.sin(a)*(30+k*26),4*(1-k)+1);}}
 ctx.restore();};

// Living night town: where monsters will walk, the misty gate, lamp flicker with moths, fireflies, hall alarm.
A.ambient=function(ctx,g,t,o){
 o=o||{};ctx.save();
 if(o.route){ctx.fillStyle='#ffe9a8';for(const rt of g.routes)for(let d=(t*.9)%1.5;d<rt.total-.6;d+=1.5){const p=C.routePos(rt,d);if(p.y<.3)continue;ctx.globalAlpha=.38;ctx.save();ctx.translate(p.x*S,p.y*S);ctx.rotate(Math.atan2(p.dy,p.dx));ctx.beginPath();ctx.moveTo(-8,-10);ctx.lineTo(4,0);ctx.lineTo(-8,10);ctx.lineTo(-3,0);ctx.closePath();ctx.fill();ctx.restore();}ctx.globalAlpha=1;}
 if(o.portal){const x=g.routes[0].pts[0][0]*S,y=34;glow(ctx,x,y,70,.55,true);for(let i=0;i<6;i++){const a=t*1.6+i*TAU/6,r=20+Math.sin(t*2+i)*5;ctx.globalAlpha=.35;ctx.fillStyle=i%2?'#7a5cc0':'#3a2a66';ctx.beginPath();ctx.ellipse(x+Math.cos(a)*r,y+Math.sin(a)*r*.45,13,8,a,0,TAU);ctx.fill();}ctx.globalAlpha=1;}
 bgLamps.forEach(([lx,ly],i)=>{glow(ctx,lx,ly,46,.16+.08*Math.sin(t*3+i*2.1));for(let k=0;k<2;k++){const a=t*(2.2+k*.7)+i*1.9+k*3;ctx.fillStyle='#fff8dcaa';ctx.fillRect(lx+Math.cos(a)*(9+k*4),ly-3+Math.sin(a*1.3)*(6+k*3),2,2);}});
 for(let i=0;i<16;i++){const bx=hash(i,71)*C.COLS*S,by=hash(i,113)*C.ROWS*S,x=bx+Math.sin(t*.5+i)*18,y=by+Math.cos(t*.4+i*2)*12,a=Math.pow(Math.sin(t*1.3+i*1.7),2);glow(ctx,x,y,12,.5*a);ctx.globalAlpha=a;ctx.fillStyle='#eaff9a';ctx.fillRect(x-1,y-1,2.5,2.5);}ctx.globalAlpha=1;
 if(o.alarm){const x=(g.hall.c+.5)*S,y=(g.hall.r+.5)*S,p=.5+.5*Math.sin(t*6);ctx.globalAlpha=.25+.3*p;const gr=ctx.createRadialGradient(x,y,6,x,y,70);gr.addColorStop(0,'#ff3b3b');gr.addColorStop(1,'#ff3b3b00');ctx.fillStyle=gr;ctx.fillRect(x-70,y-70,140,140);ctx.globalAlpha=1;ctx.fillStyle='#ff4d4d';ctx.font='900 16px sans-serif';ctx.textAlign='center';ctx.fillText('!',x+26,y-24-p*3);}
 ctx.restore();};

// ---------- overlays: range ring, cursor, neighbour links ----------
A.range=function(ctx,c,r,range,color){ctx.save();ctx.fillStyle=color+'1f';ctx.strokeStyle=color+'dd';ctx.lineWidth=2.5;ctx.setLineDash([8,6]);ctx.beginPath();ctx.arc((c+.5)*S,(r+.5)*S,range*S,0,TAU);ctx.fill();ctx.stroke();ctx.restore();};
A.cursor=function(ctx,c,r,ok,t){const p=3+Math.sin((t||0)*6)*1.5;ctx.save();ctx.strokeStyle=ok?'#7cf0b1':'#ff6b6b';ctx.lineWidth=4;rr(ctx,c*S+p,r*S+p,S-p*2,S-p*2,10);ctx.stroke();ctx.restore();};
// Lines to the neighbours that give this shop its bonus, and the chicken delivery square.
A.links=function(ctx,g,s,t){ctx.save();
 if(s.type==='chicken'){ctx.strokeStyle='#ffb300cc';ctx.fillStyle='#ffb30018';ctx.lineWidth=2.5;ctx.setLineDash([8,6]);rr(ctx,(s.c-1)*S+4,(s.r-1)*S+4,S*3-8,S*3-8,14);ctx.fill();ctx.stroke();}
 for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){const o=g.shopAt(s.c+dc,s.r+dr);if(!o||o.type===s.type)continue;const x=(s.c+.5+dc*.5)*S,y=(s.r+.5+dr*.5)*S;ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.arc(x,y,11+Math.sin(t*5)*1.5,0,TAU);ctx.fill();ctx.fillStyle='#3a2a00';ctx.font='900 10px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('+6',x,y+.5);}
 ctx.restore();};

// HUD icons
A.icon=function(cv,kind){const ctx=cv.getContext('2d'),w=cv.width;ctx.clearRect(0,0,w,w);ctx.save();ctx.scale(w/40,w/40);
 if(kind==='coin'){ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.arc(20,20,15,0,TAU);ctx.fill();ctx.strokeStyle='#c98f1a';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(20,20,11,0,TAU);ctx.stroke();ctx.fillStyle='#c98f1a';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('₩',20,21);}
 else if(kind==='heart'){ctx.fillStyle='#ff6b81';ctx.beginPath();ctx.moveTo(20,33);ctx.bezierCurveTo(2,20,8,4,20,13);ctx.bezierCurveTo(32,4,38,20,20,33);ctx.fill();ctx.fillStyle='#ffffff66';ctx.beginPath();ctx.arc(14,14,3,0,TAU);ctx.fill();}
 else if(kind==='wave'){ctx.restore();A.enemyIcon(cv,'bag');return;}
 ctx.restore();};
window.TownArt=A;
})();
