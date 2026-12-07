'use strict';
// 우리동네 디펜스 — all drawing. Town, shops and effects are drawn by code; owners, monsters and skill icons are pictures (see IMG below). Board units: one cell = S px.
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

// Unit and effect pictures: generated with FLUX.2 dev in ComfyUI (see assets/games/town-defense/units/CREDITS.md). Until a picture has loaded,
// or if it fails, the unit is drawn by the code below instead.
const IMG={},UNIT_FILES=['bunsik','hardware','conv','taekwon','laundry','chicken','bag','flyer','scrap','bin','umbrella','tire','wardrobe','fridge','megaphone','hydrant','delivery','fx_fire','fx_spike','fx_ice','fx_whirl','fx_steam','fx_hit','fx_wave','fx_water','fx_poof','fx_party','fx_boost'];
A.ready=new Promise(done=>{let left=UNIT_FILES.length;const one=()=>{if(!--left)done();};if(typeof Image==='undefined'){done();return;}for(const n of UNIT_FILES){const im=new Image();im.onload=()=>{IMG[n]=im;one();};im.onerror=one;im.src=`/assets/games/town-defense/units/${n}.png?v=20261205f`;}});
// size (× body radius), vertical offset (× radius) of each monster picture
const UNIT={bag:[2.7,-.1],flyer:[2.9,-.05],scrap:[2.7,-.1],bin:[2.7,-.12],umbrella:[2.9,-.1],tire:[2.6,-.05],wardrobe:[2.7,-.15],fridge:[2.9,-.2]};
function spriteEnemy(ctx,e,r,t,wob,ph,eyes,feet,bare){
 const im=IMG[e.type],u=UNIT[e.type];if(!im||!u)return false;const z=r*u[0],oy=r*u[1],sq=Math.abs(ph)*.06;
 if(e.type==='fridge'&&!bare)glow(ctx,0,0,r*2.2,.5,true);
 ctx.translate(0,e.type==='bag'||e.type==='flyer'?wob*3:-Math.abs(ph)*r*.16);ctx.rotate(wob*(e.type==='tire'?.14:.06));ctx.scale(1+sq,1-sq);
 ctx.drawImage(im,-z/2,-z/2+oy,z,z);return true;}
// Effect pictures laid over the code-drawn effects (same FLUX.2 set). [scale, alpha] of a burst that starts at k0.
function spr(ctx,n,x,y,z,al,rot){const im=IMG[n];if(!im||al<=0||z<=0)return;ctx.save();ctx.globalAlpha=Math.min(1,al);ctx.translate(x,y);if(rot)ctx.rotate(rot);const h=z*im.height/im.width;ctx.drawImage(im,-z/2,-h/2,z,h);ctx.restore();}
function fxSprite(ctx,f,k){const sp=f.special,w=1-k,b=k0=>{if(k<k0)return null;const p=(k-k0)/(1-k0);return[.45+.55*ease(Math.min(1,p*2.2)),p<.45?1:1-(p-.45)/.55];};let q;
 switch(f.kind){
 case'bunsik':if(q=b(.3))spr(ctx,'fx_fire',f.tx,f.ty,f.r*(sp?3.1:2.5)*q[0],q[1],f.x*.01);break;
 case'hardware':{const dx=f.tx-f.x,dy=f.ty-f.y;if(sp){const qq=Math.min(1,k/.4);spr(ctx,'fx_spike',f.x+dx*qq*.8,f.y+dy*qq*.8,150,w*1.4,Math.atan2(dy,dx));}else if(q=b(.45))spr(ctx,'fx_hit',f.tx,f.ty,44*q[0],q[1],k*2);break;}
 case'conv':if(q=b(.4))spr(ctx,'fx_ice',f.tx,f.ty,(sp?f.r*2.7:66)*q[0],q[1],f.tx*.01);break;
 case'taekwon':if(sp)spr(ctx,'fx_whirl',f.x,f.y,f.r*2.6*(.55+.45*ease(k)),w*1.3,k*9);else spr(ctx,'fx_hit',f.tx,f.ty,52*(.6+.4*ease(k)),w*1.3,k*2);break;
 case'laundry':spr(ctx,'fx_steam',f.tx,f.ty,(sp?f.r*2.4:58)*(.55+.6*ease(k)),w*.85,f.tx*.01+k);break;
 case'poof':spr(ctx,'fx_poof',f.x,f.y,(f.big?170:70)*(.45+.6*ease(k)),w*1.3,f.x*.01);break;
 case'party':spr(ctx,'fx_party',f.x,f.y,210*(.35+.65*ease(k)),w*1.4,0);break;
 case'sk_megaphone':spr(ctx,'fx_wave',f.x,f.y,760*ease(k),w*1.2,k);break;
 case'sk_hydrant':if(q=b(0))spr(ctx,'fx_water',f.x,f.y,f.r*2.7*q[0],q[1],0);break;
 case'sk_delivery':spr(ctx,'fx_boost',f.x,f.y,300*(.5+.5*ease(k)),w*1.2,k*3);break;}}

// Coloured glow (any rgb), cached per colour.
const glowCache={};
function glowC(ctx,x,y,r,alpha,rgb){if(alpha<=0||r<=0)return;const sp=glowCache[rgb]||(glowCache[rgb]=glowSprite(rgb));ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.min(1,alpha);ctx.drawImage(sp,x-r,y-r,r*2,r*2);ctx.restore();}
const ease=k=>1-(1-k)*(1-k);
function flame(ctx,x,y,h,w,c){ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(x,y-h);ctx.quadraticCurveTo(x+w,y-h*.35,x+w*.6,y);ctx.quadraticCurveTo(x,y+w*.5,x-w*.6,y);ctx.quadraticCurveTo(x-w,y-h*.35,x,y-h);ctx.fill();}
function shard(ctx,x,y,a,len,w){ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.beginPath();ctx.moveTo(0,-w);ctx.lineTo(len,0);ctx.lineTo(0,w);ctx.lineTo(-len*.25,0);ctx.closePath();ctx.fill();ctx.restore();}
// Crescent: thick in the middle of the arc, pointed at both ends.
function crescent(ctx,cx,cy,r,a0,a1,th){const m=(a0+a1)/2;ctx.beginPath();ctx.arc(cx,cy,r,a0,a1);ctx.arc(cx-Math.cos(m)*th,cy-Math.sin(m)*th,r,a1,a0,true);ctx.closePath();ctx.fill();}
const TRADE_RGB={bunsik:'255,110,70',hardware:'255,235,170',conv:'150,220,255',taekwon:'255,240,150',laundry:'215,195,255',chicken:'255,200,80'};

// ---------- town background (cached per game) ----------
let bgCache=null,bgKey='',bgLamps=[];
function roadside(g,c,r){for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(g.isRoad(c+dc,r+dr))return true;return false;}
// Each town has its own ground colours and yard props.
const THEME={
 market:{g0:'#2f4a33',g1:'#3a5a3a',blade:['#44704a','#2a4630','#527e4c','#365c3a'],lot:'#66705a',lotDot:['#757f66','#565f4b'],edge:'#e3e6a8',decor:['stall','crates','jars','tree','flowers','stall','bush','tree'],word:'시장 골목'},
 school:{g0:'#2a4d38',g1:'#346140',blade:['#3f7450','#27482f','#4c8556','#2f5c3c'],lot:'#557a55',lotDot:['#638a62','#476948'],edge:'#c6ecb8',decor:['slide','sandbox','tree','flowers','bench','tree','bush','goal'],word:'학교앞 천천히'},
 apart:{g0:'#2b4641',g1:'#34564b',blade:['#3e6a5c','#27443c','#4a7a66','#305448'],lot:'#5c7268',lotDot:['#6b8277','#4d6259'],edge:'#b8e4d8',decor:['car','bikes','tree','bush','bench','car','flowers','tree'],word:'천천히'},
};
function tree(ctx,x,y,k){ctx.fillStyle='#00000038';oval(ctx,x+4,y+13*k,14*k,5.5*k);ctx.fillStyle='#4a321f';ctx.fillRect(x-2.2*k,y,4.4*k,12*k);ctx.fillStyle='#6b4a2e';ctx.fillRect(x-2.2*k,y,1.6*k,12*k);
 ctx.fillStyle='#234f2d';dot(ctx,x+1.5*k,y-3*k,14*k);ctx.fillStyle='#2f6b3c';dot(ctx,x,y-5*k,13*k);ctx.fillStyle='#3f8a4c';dot(ctx,x-4*k,y-9*k,8.5*k);dot(ctx,x+5.5*k,y-3.5*k,6.5*k);ctx.fillStyle='#58a862';dot(ctx,x-6*k,y-11.5*k,4*k);dot(ctx,x+4*k,y-6*k,2.6*k);
 ctx.fillStyle='#8fd08a88';for(let i=0;i<5;i++)dot(ctx,x-9*k+hash(i,x|0)*16*k,y-15*k+hash(y|0,i)*14*k,1.1*k);}
const DECOR={
 tree(ctx,x,y,h){tree(ctx,x+S/2+(h-.5)*22,y+S/2+2,1+h*.45);},
 bush(ctx,x,y,h){ctx.fillStyle='#00000030';oval(ctx,x+42,y+56,22,6);ctx.fillStyle='#285a33';dot(ctx,x+30,y+46,12);dot(ctx,x+50,y+44,14);ctx.fillStyle='#37783f';dot(ctx,x+28,y+42,9);dot(ctx,x+48,y+39,10);dot(ctx,x+40,y+47,9);ctx.fillStyle='#ff6b81';for(let i=0;i<5;i++)dot(ctx,x+24+hash(i,7)*32,y+36+hash(i,h*99|0)*14,1.6);},
 flowers(ctx,x,y,h){ctx.strokeStyle='#4c8556';ctx.lineWidth=1.5;const cols=['#ff8fa8','#ffd86b','#ffffff','#c9a0ff','#ff9a5c'];for(let i=0;i<7;i++){const fx=x+18+hash(i*3+1,h*77|0)*44,fy=y+22+hash(h*55|0,i*5+2)*38;ctx.beginPath();ctx.moveTo(fx,fy+6);ctx.lineTo(fx,fy);ctx.stroke();ctx.fillStyle=cols[i%5];for(let q=0;q<5;q++)dot(ctx,fx+Math.cos(q*1.26)*2.6,fy+Math.sin(q*1.26)*2.6,1.9);ctx.fillStyle='#ffe38a';dot(ctx,fx,fy,1.4);}},
 bench(ctx,x,y){ctx.fillStyle='#00000030';oval(ctx,x+40,y+54,24,5);ctx.fillStyle='#4a321f';ctx.fillRect(x+22,y+42,4,11);ctx.fillRect(x+54,y+42,4,11);ctx.fillStyle='#8a6240';rr(ctx,x+17,y+36,46,7,3);ctx.fill();ctx.fillStyle='#a67a50';rr(ctx,x+17,y+27,46,6,3);ctx.fill();ctx.fillStyle='#ffffff22';ctx.fillRect(x+19,y+28,42,1.5);ctx.fillRect(x+19,y+37,42,1.5);},
 stall(ctx,x,y,h){const c=h<.5?'#d8483a':'#2f8fbf';ctx.fillStyle='#00000035';oval(ctx,x+40,y+62,28,6);ctx.fillStyle='#8a6240';rr(ctx,x+16,y+40,48,18,3);ctx.fill();ctx.fillStyle='#6b4a2e';ctx.fillRect(x+16,y+52,48,6);
  ['#ff6b4a','#ffd24a','#7ee07e','#ff8fa8','#ffa24a'].forEach((cc,i)=>{ctx.fillStyle=cc;for(let q=0;q<3;q++)dot(ctx,x+22+i*9,y+43+q*3.4,2.6);});
  ctx.fillStyle='#5a3d26';ctx.fillRect(x+15,y+18,3,40);ctx.fillRect(x+62,y+18,3,40);for(let i=0;i<6;i++){ctx.fillStyle=i%2?'#fff6ea':c;ctx.beginPath();ctx.moveTo(x+11+i*9.7,y+14);ctx.lineTo(x+20.7+i*9.7,y+14);ctx.lineTo(x+20.7+i*9.7,y+27);ctx.arc(x+15.85+i*9.7,y+27,4.85,0,Math.PI);ctx.closePath();ctx.fill();}ctx.fillStyle='#ffffff30';ctx.fillRect(x+11,y+14,58,3);},
 crates(ctx,x,y,h){ctx.fillStyle='#00000030';oval(ctx,x+40,y+60,26,6);const box=(bx,by,cc)=>{ctx.fillStyle='#8a6240';rr(ctx,bx,by,24,18,2);ctx.fill();ctx.strokeStyle='#5a3d26';ctx.lineWidth=1.2;ctx.stroke();ctx.beginPath();ctx.moveTo(bx,by+6);ctx.lineTo(bx+24,by+6);ctx.moveTo(bx,by+12);ctx.lineTo(bx+24,by+12);ctx.stroke();ctx.fillStyle=cc;for(let i=0;i<4;i++)dot(ctx,bx+4.5+i*5,by-.5,3);};box(x+16,y+40,'#ff6b4a');box(x+41,y+40,'#9ad63a');box(x+28,y+22,'#ffa24a');},
 jars(ctx,x,y){ctx.fillStyle='#00000035';oval(ctx,x+40,y+60,27,6);[[26,44,13],[52,46,11],[39,30,10]].forEach(([jx,jy,jr])=>{const g2=ctx.createLinearGradient(x+jx-jr,0,x+jx+jr,0);g2.addColorStop(0,'#8a5a3a');g2.addColorStop(.4,'#6a4026');g2.addColorStop(1,'#43281a');ctx.fillStyle=g2;oval(ctx,x+jx,y+jy,jr,jr*1.1);ctx.fillStyle='#43281a';oval(ctx,x+jx,y+jy-jr*.95,jr*.72,jr*.3);ctx.fillStyle='#9a6a46';oval(ctx,x+jx,y+jy-jr*1.05,jr*.6,jr*.22);ctx.fillStyle='#ffffff26';oval(ctx,x+jx-jr*.45,y+jy-jr*.2,jr*.16,jr*.5,.2);});},
 slide(ctx,x,y){ctx.fillStyle='#00000030';oval(ctx,x+40,y+62,28,6);ctx.strokeStyle='#c9ced6';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x+22,y+60);ctx.lineTo(x+26,y+22);ctx.moveTo(x+34,y+60);ctx.lineTo(x+32,y+22);ctx.stroke();ctx.lineWidth=2;for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(x+23+i*.8,y+52-i*8);ctx.lineTo(x+33.5-i*.4,y+52-i*8);ctx.stroke();}
  ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.moveTo(x+30,y+20);ctx.lineTo(x+40,y+20);ctx.quadraticCurveTo(x+52,y+44,x+66,y+58);ctx.lineTo(x+56,y+60);ctx.quadraticCurveTo(x+44,y+46,x+30,y+28);ctx.closePath();ctx.fill();ctx.strokeStyle='#e8442c';ctx.lineWidth=2.5;ctx.stroke();ctx.fillStyle='#4fc3f7';rr(ctx,x+22,y+15,20,7,3);ctx.fill();},
 sandbox(ctx,x,y){ctx.fillStyle='#8a6240';rr(ctx,x+12,y+18,56,46,7);ctx.fill();ctx.fillStyle='#e6cf9a';rr(ctx,x+16,y+22,48,38,5);ctx.fill();ctx.fillStyle='#d2b97e';for(let i=0;i<24;i++)ctx.fillRect(x+18+hash(i,31)*43,y+24+hash(i,57)*33,2,1.5);ctx.fillStyle='#f3e2b4';dot(ctx,x+30,y+38,8);dot(ctx,x+34,y+34,5);
  ctx.fillStyle='#e8442c';ctx.beginPath();ctx.moveTo(x+46,y+40);ctx.lineTo(x+58,y+40);ctx.lineTo(x+56,y+52);ctx.lineTo(x+48,y+52);ctx.closePath();ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x+52,y+40,6,Math.PI,0);ctx.stroke();ctx.strokeStyle='#4fc3f7';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x+24,y+52);ctx.lineTo(x+36,y+46);ctx.stroke();},
 goal(ctx,x,y){ctx.fillStyle='#e6cf9a55';rr(ctx,x+10,y+14,60,54,6);ctx.fill();ctx.strokeStyle='#ffffff55';ctx.lineWidth=1;for(let i=0;i<6;i++){ctx.beginPath();ctx.moveTo(x+20+i*8,y+24);ctx.lineTo(x+20+i*8,y+44);ctx.stroke();}for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(x+18,y+28+i*7);ctx.lineTo(x+62,y+28+i*7);ctx.stroke();}ctx.strokeStyle='#f4f7fb';ctx.lineWidth=3.5;ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(x+18,y+46);ctx.lineTo(x+18,y+22);ctx.lineTo(x+62,y+22);ctx.lineTo(x+62,y+46);ctx.stroke();
  ctx.fillStyle='#00000030';oval(ctx,x+42,y+60,7,2.5);ctx.fillStyle='#fff';dot(ctx,x+40,y+56,6);ctx.fillStyle='#2b2f38';dot(ctx,x+40,y+56,2);dot(ctx,x+36,y+53,1.2);dot(ctx,x+44,y+53,1.2);dot(ctx,x+40,y+61,1.2);},
 car(ctx,x,y,h){ctx.fillStyle='#4a5560';rr(ctx,x+8,y+8,64,64,6);ctx.fill();ctx.strokeStyle='#e9ecef99';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+14,y+12);ctx.lineTo(x+14,y+68);ctx.moveTo(x+66,y+12);ctx.lineTo(x+66,y+68);ctx.stroke();
  const col=['#d8483a','#3d7fc4','#f4f7fb','#f0a400','#5a6b7a'][Math.floor(h*97)%5];ctx.fillStyle='#00000045';rr(ctx,x+25,y+17,34,52,9);ctx.fill();ctx.fillStyle=col;rr(ctx,x+23,y+14,34,52,9);ctx.fill();ctx.fillStyle=shade(col,.78);rr(ctx,x+26,y+28,28,24,5);ctx.fill();ctx.fillStyle='#1d2a38';rr(ctx,x+27,y+23,26,9,3);ctx.fill();rr(ctx,x+27,y+49,26,7,3);ctx.fill();ctx.fillStyle='#9fd0ff55';ctx.fillRect(x+29,y+24,8,3);ctx.fillStyle='#fff3c4';rr(ctx,x+26,y+15,7,3,1.5);ctx.fill();rr(ctx,x+47,y+15,7,3,1.5);ctx.fill();ctx.fillStyle='#ff5a5a';rr(ctx,x+26,y+62,7,3,1.5);ctx.fill();rr(ctx,x+47,y+62,7,3,1.5);ctx.fill();ctx.fillStyle='#ffffff30';rr(ctx,x+24,y+16,5,46,2.5);ctx.fill();},
 bikes(ctx,x,y){ctx.fillStyle='#00000030';oval(ctx,x+40,y+60,28,5);ctx.strokeStyle='#9aa3b0';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x+14,y+58);ctx.lineTo(x+14,y+40);ctx.lineTo(x+66,y+40);ctx.lineTo(x+66,y+58);ctx.stroke();
  ['#e8442c','#4fc3f7','#ffd24a'].forEach((c,i)=>{const bx=x+24+i*16;ctx.strokeStyle='#22262e';ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(bx,y+52,7,0,TAU);ctx.stroke();ctx.beginPath();ctx.arc(bx,y+30,7,0,TAU);ctx.stroke();ctx.strokeStyle=c;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(bx,y+52);ctx.lineTo(bx,y+30);ctx.moveTo(bx-5,y+27);ctx.lineTo(bx+5,y+27);ctx.stroke();ctx.fillStyle='#22262e';rr(ctx,bx-3,y+42,6,3,1.5);ctx.fill();});},
};
function drawGround(ctx,g){
 const W=C.COLS*S,H=C.ROWS*S,T=THEME[g.map.id]||THEME.market,road=(c,r)=>r>=0&&r<C.ROWS&&c>=0&&c<C.COLS&&g.road[r][c];
 // grass: gradient, soft blotches, thousands of blades
 const sky=ctx.createLinearGradient(0,0,W,H);sky.addColorStop(0,T.g0);sky.addColorStop(1,T.g1);ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 for(let i=0;i<46;i++){const x=hash(i,201)*W,y=hash(i,203)*H,r=50+hash(i,207)*90,gr=ctx.createRadialGradient(x,y,4,x,y,r);gr.addColorStop(0,i%2?'rgba(255,255,200,.07)':'rgba(0,20,10,.13)');gr.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=gr;ctx.fillRect(x-r,y-r,r*2,r*2);}
 ctx.lineWidth=1.3;ctx.lineCap='round';for(let i=0;i<3400;i++){const x=hash(i,3)*W,y=hash(i,9)*H;ctx.strokeStyle=T.blade[i&3];ctx.globalAlpha=.55+hash(i,5)*.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(hash(i,7)-.5)*4,y-3-hash(i,11)*3);ctx.stroke();}ctx.globalAlpha=1;
 for(let i=0;i<70;i++){ctx.fillStyle=['#ffffff66','#ffe38a77','#ff8fa877'][i%3];dot(ctx,hash(i,301)*W,hash(i,303)*H,1.1);}
 // lots: roadside lots are swept, paved plots with pegs (the useful ones); the rest are yards with props of this town
 for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++){if(g.road[r][c])continue;const x=c*S,y=r*S,h=hash(c,r),near=roadside(g,c,r);
  if(near){ctx.fillStyle='#00000030';rr(ctx,x+6,y+8,S-12,S-12,10);ctx.fill();ctx.fillStyle=T.lot;rr(ctx,x+6,y+6,S-12,S-12,10);ctx.fill();
   ctx.save();rr(ctx,x+6,y+6,S-12,S-12,10);ctx.clip();for(let i=0;i<46;i++){ctx.fillStyle=T.lotDot[i&1];ctx.fillRect(x+6+hash(c*31+i,r*17)*(S-14),y+6+hash(r*29+i,c*13)*(S-14),2.4,1.6);}
   ctx.strokeStyle='#00000018';ctx.lineWidth=1;for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(x+6,y+6+i*17);ctx.lineTo(x+S-6,y+6+i*17);ctx.stroke();for(let q=0;q<4;q++){const bx=x+6+q*17+(i%2)*8.5;ctx.beginPath();ctx.moveTo(bx,y+6+(i-1)*17);ctx.lineTo(bx,y+6+i*17);ctx.stroke();}}
   const lg=ctx.createLinearGradient(x,y,x+S,y+S);lg.addColorStop(0,'#ffffff1c');lg.addColorStop(1,'#00000024');ctx.fillStyle=lg;ctx.fillRect(x,y,S,S);ctx.restore();
   ctx.save();ctx.strokeStyle=T.edge+'77';ctx.lineWidth=2;ctx.setLineDash([7,6]);rr(ctx,x+8,y+8,S-16,S-16,8);ctx.stroke();ctx.restore();
   ctx.fillStyle=T.edge+'33';ctx.fillRect(x+S/2-1.5,y+S/2-9,3,18);ctx.fillRect(x+S/2-9,y+S/2-1.5,18,3);
   ctx.fillStyle='#c9a36a';for(const [px,py] of [[10,10],[S-13,10],[10,S-13],[S-13,S-13]]){ctx.fillRect(x+px,y+py,3,3);}}
  else{ctx.fillStyle='#0000001c';rr(ctx,x+5,y+5,S-10,S-10,12);ctx.fill();if(hash(c+9,r+3)>.2){const list=T.decor;DECOR[list[Math.floor(h*list.length)%list.length]](ctx,x,y,h);}else{ctx.fillStyle='#8a8f86';oval(ctx,x+30+h*20,y+48,7,5);ctx.fillStyle='#a9aea4';oval(ctx,x+29+h*20,y+46.5,5,3);ctx.fillStyle='#6f746c';oval(ctx,x+48,y+34+h*10,4,3);}}}
 // sidewalk: shadow, paving band with brick joints, light kerb
 const cells=[];for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++)if(g.road[r][c])cells.push([c,r]);
 ctx.fillStyle='#00000045';for(const [c,r] of cells){rr(ctx,c*S-11,r*S-9,S+22,S+22,10);ctx.fill();}
 ctx.fillStyle='#8d887e';for(const [c,r] of cells){rr(ctx,c*S-9,r*S-9,S+18,S+18,9);ctx.fill();}
 ctx.strokeStyle='#6f6b62';ctx.lineWidth=1;for(const [c,r] of cells){const x=c*S,y=r*S;
  if(!road(c,r-1))for(let i=0;i<=S;i+=10){ctx.beginPath();ctx.moveTo(x+i,y-9);ctx.lineTo(x+i,y-3);ctx.stroke();}
  if(!road(c,r+1))for(let i=0;i<=S;i+=10){ctx.beginPath();ctx.moveTo(x+i,y+S+3);ctx.lineTo(x+i,y+S+9);ctx.stroke();}
  if(!road(c-1,r))for(let i=0;i<=S;i+=10){ctx.beginPath();ctx.moveTo(x-9,y+i);ctx.lineTo(x-3,y+i);ctx.stroke();}
  if(!road(c+1,r))for(let i=0;i<=S;i+=10){ctx.beginPath();ctx.moveTo(x+S+3,y+i);ctx.lineTo(x+S+9,y+i);ctx.stroke();}}
 ctx.fillStyle='#c4bfb2';for(const [c,r] of cells){rr(ctx,c*S-3,r*S-3,S+6,S+6,5);ctx.fill();}
 // asphalt, clipped to the road so the texture runs across cells without seams
 ctx.save();ctx.beginPath();for(const [c,r] of cells)ctx.rect(c*S,r*S,S,S);ctx.clip();
 const ag=ctx.createLinearGradient(0,0,W,H);ag.addColorStop(0,'#3a3f4c');ag.addColorStop(1,'#30343f');ctx.fillStyle=ag;ctx.fillRect(0,0,W,H);
 for(let i=0;i<5200;i++){ctx.fillStyle=['#474d5b','#2a2e38','#535968','#23262e'][i&3];ctx.globalAlpha=.5+hash(i,41)*.5;ctx.fillRect(hash(i,43)*W,hash(i,47)*H,1+hash(i,53)*2.2,1+hash(i,59)*1.4);}ctx.globalAlpha=1;
 for(const [c,r] of cells){const x=c*S,y=r*S,h=hash(c,r+40),h2=hash(c+17,r+5);
  if(h2<.2){ctx.fillStyle='#2b2f39';rr(ctx,x+12+h*20,y+14+h2*90,34,22,3);ctx.fill();ctx.strokeStyle='#22252d';ctx.lineWidth=1.5;ctx.stroke();}
  if(h2>.55&&h2<.85){ctx.strokeStyle='#1f2229';ctx.lineWidth=1.4;ctx.beginPath();let px=x+hash(c,r+7)*S,py=y+hash(r,c+7)*S;ctx.moveTo(px,py);for(let i=0;i<5;i++){px+=(hash(c*3+i,r)-.5)*30;py+=(hash(r*3+i,c)-.3)*22;ctx.lineTo(px,py);}ctx.stroke();ctx.strokeStyle='#4d5362';ctx.lineWidth=.6;ctx.stroke();}
  if(h<.13){const mx=x+S*.3,my=y+S*.68;ctx.fillStyle='#1c1f26';dot(ctx,mx,my,11);ctx.fillStyle='#3d424e';dot(ctx,mx,my,9);ctx.strokeStyle='#23262e';ctx.lineWidth=1.2;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(mx-7,my+i*3);ctx.lineTo(mx+7,my+i*3);ctx.stroke();}ctx.strokeStyle='#5d6372';ctx.lineWidth=1;ctx.beginPath();ctx.arc(mx,my,9,3.4,5);ctx.stroke();}
  else if(h<.2){ctx.fillStyle='#1c1f26';rr(ctx,x+S-24,y+8,18,11,2);ctx.fill();ctx.fillStyle='#4a505d';for(let i=0;i<4;i++)ctx.fillRect(x+S-22+i*4.2,y+10,2,7);}
  else if(h>.9){const gp=ctx.createRadialGradient(x+44,y+40,2,x+44,y+40,24);gp.addColorStop(0,'#7fa8d066');gp.addColorStop(1,'#7fa8d000');ctx.fillStyle='#22303f99';oval(ctx,x+44,y+42,22,11,.2);ctx.fillStyle=gp;oval(ctx,x+44,y+42,22,11,.2);ctx.strokeStyle='#cfe6ff55';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(x+44,y+42,15,6,.2,3.5,5);ctx.stroke();}}
 ctx.restore();
 // centre line, then the town's word painted on its longest straight stretch
 ctx.save();ctx.strokeStyle='#e6cf7a';ctx.globalAlpha=.7;ctx.lineWidth=3;ctx.setLineDash([14,14]);ctx.lineCap='round';ctx.lineJoin='round';
 for(const rt of g.routes){ctx.beginPath();rt.pts.forEach(([px,py],i)=>{const X=px*S,Y=Math.max(0,py*S);i?ctx.lineTo(X,Y):ctx.moveTo(X,Y);});ctx.stroke();}ctx.restore();
 {const p=g.routes[0].pts;let best=null;for(let i=1;i<p.length;i++){const len=Math.abs(p[i][0]-p[i-1][0]);if(p[i][1]===p[i-1][1]&&(!best||len>best.len))best={len,x:(p[i][0]+p[i-1][0])/2*S,y:p[i][1]*S};}
  if(best){ctx.save();ctx.globalAlpha=.6;ctx.fillStyle='#f1e2a0';ctx.font='900 21px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';const word=window.PartyI18n?window.PartyI18n.t(T.word):T.word;if(word!==T.word){ctx.font='900 17px sans-serif';ctx.fillText(word,best.x,best.y-21);}else{const chars=[...T.word],gap=24,x0=best.x-(chars.length-1)*gap/2;chars.forEach((ch,i)=>ctx.fillText(ch,x0+i*gap,best.y-21));}ctx.restore();
   if(g.map.id==='apart'){ctx.save();ctx.translate(best.x+best.len*S/2-58,best.y-S/2);ctx.beginPath();ctx.rect(0,0,16,S);ctx.clip();for(let i=-1;i<8;i++){ctx.fillStyle=i%2?'#e6c23a':'#23262e';ctx.beginPath();ctx.moveTo(0,i*14);ctx.lineTo(16,i*14-10);ctx.lineTo(16,i*14+4);ctx.lineTo(0,i*14+14);ctx.closePath();ctx.fill();}ctx.restore();}
   if(g.map.id==='school'){ctx.save();ctx.strokeStyle='#e6c23a';ctx.globalAlpha=.6;ctx.lineWidth=2.5;for(const sy of [best.y-S/2+7,best.y+S/2-7]){ctx.beginPath();for(let i=0;i<=16;i++){const zx=best.x-best.len*S/2+20+i*((best.len*S-40)/16);i?ctx.lineTo(zx,sy+(i%2?4:-4)):ctx.moveTo(zx,sy-4);}ctx.stroke();}ctx.restore();}}}
 // crosswalk in front of the hall
 {const rt=g.routes[0],n=rt.cells.length,[pc,pr]=rt.cells[n-2],x=pc*S,y=pr*S,vertical=rt.cells[n-1][0]===pc;for(let i=0;i<5;i++){ctx.fillStyle='#e9ecef';if(vertical)ctx.fillRect(x+8+i*14,y+S-26,8,22);else ctx.fillRect(x+S-26,y+8+i*14,22,8);ctx.fillStyle='#00000022';if(vertical)ctx.fillRect(x+8+i*14,y+S-10,8,3);else ctx.fillRect(x+S-10,y+8+i*14,3,8);}}
 // town gate: posts, tiled lintel, sign and two lanterns
 const [gx]=g.routes[0].pts[0],x0=gx*S;ctx.fillStyle='#00000040';oval(ctx,x0,40,52,6);for(const px of [x0-44,x0+36]){const pg=ctx.createLinearGradient(px,0,px+8,0);pg.addColorStop(0,'#8a6240');pg.addColorStop(1,'#4a321f');ctx.fillStyle=pg;ctx.fillRect(px,0,8,40);ctx.fillStyle='#3a2616';ctx.fillRect(px-2,36,12,5);}
 ctx.fillStyle='#7a2a1c';rr(ctx,x0-54,0,108,9,3);ctx.fill();ctx.fillStyle='#c94b33';rr(ctx,x0-50,5,100,20,6);ctx.fill();ctx.fillStyle='#ffe9b0';rr(ctx,x0-45,8,90,14,4);ctx.fill();ctx.fillStyle='#5a2a1a';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('동네 입구',x0,15.5);
 for(const lx of [x0-40,x0+40]){ctx.strokeStyle='#3a2616';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(lx,25);ctx.lineTo(lx,30);ctx.stroke();ctx.fillStyle='#e8442c';rr(ctx,lx-4.5,30,9,11,4);ctx.fill();ctx.fillStyle='#ffd24a';ctx.fillRect(lx-3,29,6,2);ctx.fillRect(lx-3,40,6,2);}
 drawHall(ctx,g.hall.c*S,g.hall.r*S);
 // night tint, lamp posts and light pools, vignette
 ctx.fillStyle='rgba(14,20,54,.26)';ctx.fillRect(0,0,W,H);
 const lamps=[];for(const rt of g.routes){const p=rt.pts;for(let i=1;i<p.length-1;i++){const a=[Math.sign(p[i][0]-p[i-1][0]),Math.sign(p[i][1]-p[i-1][1])],b=[Math.sign(p[i+1][0]-p[i][0]),Math.sign(p[i+1][1]-p[i][1])];const lx=(p[i][0]+(a[0]-b[0])*.58)*S,ly=(p[i][1]+(a[1]-b[1])*.58)*S;if(ly>20&&!lamps.some(l=>Math.hypot(l[0]-lx,l[1]-ly)<10))lamps.push([lx,ly]);}}
 for(const [lx,ly] of lamps){glow(ctx,lx,ly+4,110,.85);ctx.fillStyle='#00000040';oval(ctx,lx+2,ly+15,6,2.5);ctx.fillStyle='#1d2028';ctx.fillRect(lx-1.6,ly-4,3.2,19);ctx.fillStyle='#2b2f38';rr(ctx,lx-6,ly-8,12,5,2);ctx.fill();ctx.fillStyle='#fff3c4';rr(ctx,lx-4.5,ly-4,9,3,1.5);ctx.fill();glow(ctx,lx,ly-2,16,.9);}
 glow(ctx,(g.hall.c+.5)*S,(g.hall.r+.55)*S,95,.9);glow(ctx,x0-40,36,26,.8);glow(ctx,x0+40,36,26,.8);glow(ctx,x0,14,70,.5);bgLamps=lamps;
 const vg=ctx.createRadialGradient(W/2,H/2,H*.32,W/2,H/2,H*.72);vg.addColorStop(0,'rgba(6,10,26,0)');vg.addColorStop(1,'rgba(6,10,26,.42)');ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
}
function drawHall(ctx,x,y){
 ctx.fillStyle='#00000040';ctx.beginPath();ctx.ellipse(x+S/2,y+S-4,34,7,0,0,TAU);ctx.fill();
 ctx.fillStyle='#efe3c8';rr(ctx,x+7,y+26,S-14,S-30,4);ctx.fill();ctx.fillStyle='#d8c9a8';ctx.fillRect(x+7,y+S-12,S-14,8);
 ctx.fillStyle='#b5442f';ctx.beginPath();ctx.moveTo(x+1,y+30);ctx.lineTo(x+S/2,y+5);ctx.lineTo(x+S-1,y+30);ctx.closePath();ctx.fill();ctx.fillStyle='#8f3323';ctx.fillRect(x+1,y+27,S-2,4);
 ctx.fillStyle='#6b4a2e';rr(ctx,x+S/2-9,y+S-28,18,24,3);ctx.fill();ctx.fillStyle='#ffe08a';ctx.fillRect(x+14,y+40,14,13);ctx.fillRect(x+S-28,y+40,14,13);ctx.strokeStyle='#8a6a3a';ctx.lineWidth=1.5;ctx.strokeRect(x+14,y+40,14,13);ctx.strokeRect(x+S-28,y+40,14,13);
 ctx.fillStyle='#fff8e0';rr(ctx,x+14,y+28,S-28,10,3);ctx.fill();ctx.fillStyle='#5a2a1a';ctx.font='bold 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('마을회관',x+S/2,y+33.5);
 ctx.fillStyle='#bdb5a0';ctx.fillRect(x+S/2-14,y+S-5,28,3);ctx.fillStyle='#a39b86';ctx.fillRect(x+S/2-17,y+S-2,34,2);ctx.fillStyle='#ffd24a';dot(ctx,x+S/2+5,y+S-15,1.4);ctx.fillStyle='#2f6b3c';dot(ctx,x+11,y+S-8,5);dot(ctx,x+S-11,y+S-8,5);ctx.fillStyle='#3f8a4c';dot(ctx,x+10,y+S-10,3);dot(ctx,x+S-12,y+S-10,3);
 ctx.strokeStyle='#8f3323';ctx.lineWidth=.8;for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(x+S/2-i*9.5,y+30-i*6.2+6);ctx.lineTo(x+S/2+i*9.5,y+30-i*6.2+6);ctx.stroke();}
 ctx.fillStyle='#d33';ctx.fillRect(x+S/2-1,y-4,2,12);ctx.beginPath();ctx.moveTo(x+S/2+1,y-4);ctx.lineTo(x+S/2+13,y);ctx.lineTo(x+S/2+1,y+4);ctx.fill();
}
A.background=function(g){const key=g.map.id+g.seed;if(bgCache&&bgKey===key)return bgCache;const cv=document.createElement('canvas');cv.width=C.COLS*S;cv.height=C.ROWS*S;drawGround(cv.getContext('2d'),g);bgCache=cv;bgKey=key;return cv;};

// ---------- shop owners ----------
const SKIN='#f1c79e';
function person(ctx,x,y,o){
 const k=o.scale||1,OUT='#2a1c14';ctx.save();ctx.translate(x,y);ctx.scale(k,k);
 // soft outline: the whole silhouette once in dark, slightly larger
 ctx.fillStyle=OUT;rr(ctx,-12.2,-3.2,24.4,24.4,8);ctx.fill();dot(ctx,0,-11,11.2);rr(ctx,-8.6,15.5,7.6,8.8,2.5);ctx.fill();rr(ctx,1,15.5,7.6,8.8,2.5);ctx.fill();
 if(o.perm)for(let i=-2;i<=2;i++)dot(ctx,i*4.5,-19.5,5);
 // legs and shoes
 ctx.fillStyle='#3a4052';ctx.fillRect(-6.6,15,4.6,5.5);ctx.fillRect(2,15,4.6,5.5);
 ctx.fillStyle='#1d2028';rr(ctx,-7.6,19.2,6.2,4.2,2);ctx.fill();rr(ctx,1.6,19.2,6.2,4.2,2);ctx.fill();ctx.fillStyle='#ffffff30';ctx.fillRect(-6.6,19.8,3,1);ctx.fillRect(2.6,19.8,3,1);
 // arms behind the body
 const dark=shade(o.shirt,.79),light=shade(o.shirt,1.08);
 // each arm swings from the shoulder: armR holds and raises the tool, both go up when cheering
 const arm=(side,ang)=>{ctx.save();ctx.translate(side*10.6,2.5);ctx.rotate(-side*(.18+ang));ctx.fillStyle=OUT;oval(ctx,side*1.2,4.6,3.9,7.2);ctx.fillStyle=dark;oval(ctx,side*1.2,4.2,2.9,6.2);ctx.fillStyle=o.sleeve||dark;oval(ctx,side*1.2,1.6,2.9,3.2);ctx.fillStyle=SKIN;dot(ctx,side*1.2,10.4,2.4);ctx.restore();};arm(-1,o.armL||0);arm(1,o.armR||0);
 // body with a soft vertical gradient, collar
 {const bg=ctx.createLinearGradient(0,-2,0,20);bg.addColorStop(0,light);bg.addColorStop(1,dark);ctx.fillStyle=bg;}rr(ctx,-11,-2,22,22,7);ctx.fill();
 ctx.fillStyle='#ffffff26';rr(ctx,-9,-1,6,9,3);ctx.fill();
 ctx.fillStyle='#ffffffcc';ctx.beginPath();ctx.moveTo(-5,-2);ctx.lineTo(0,3);ctx.lineTo(5,-2);ctx.lineTo(3,-2.6);ctx.lineTo(0,.6);ctx.lineTo(-3,-2.6);ctx.closePath();ctx.fill();
 if(o.apron){ctx.fillStyle=o.apron;rr(ctx,-8,2,16,17,4);ctx.fill();ctx.fillStyle='#00000014';rr(ctx,-8,13,16,6,3);ctx.fill();ctx.strokeStyle='#00000030';ctx.lineWidth=.8;rr(ctx,-4,9,8,6,1.5);ctx.stroke();
  ctx.strokeStyle=o.apron;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(-6,2.5);ctx.lineTo(-4,-2);ctx.moveTo(6,2.5);ctx.lineTo(4,-2);ctx.stroke();}
 if(o.belt){ctx.fillStyle=o.belt;ctx.fillRect(-11,9,22,4);ctx.fillRect(-2.5,8.2,5,5.6);ctx.fillRect(-4.5,12,2.4,6);ctx.fillRect(2.2,12,2.4,5);ctx.fillStyle='#ffffff22';ctx.fillRect(-11,9,22,1);}
 if(o.vest){ctx.fillStyle=o.vest;rr(ctx,-11,-1.5,6.5,21,3);ctx.fill();rr(ctx,4.5,-1.5,6.5,21,3);ctx.fill();ctx.fillStyle='#ffffff55';ctx.fillRect(-10,12,4.5,1.2);ctx.fillRect(5.5,12,4.5,1.2);}
 if(o.toolbelt){ctx.fillStyle='#6b4a2e';ctx.fillRect(-11,10.5,22,3.6);ctx.fillStyle='#8a6240';rr(ctx,-9.5,11,5.5,6.5,1.5);ctx.fill();ctx.fillStyle='#ffd24a';ctx.fillRect(-1.5,10.8,3,3);ctx.fillStyle='#b9c4cf';ctx.fillRect(5,8.5,1.8,7);ctx.fillStyle='#e03a3a';ctx.fillRect(4.2,7,3.4,2.4);}
 if(o.tape){ctx.strokeStyle='#ffd24a';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-5.5,-1.5);ctx.quadraticCurveTo(-7.5,5,-6,11);ctx.moveTo(5.5,-1.5);ctx.quadraticCurveTo(7,4,6,8.5);ctx.stroke();ctx.fillStyle='#3a2a00';for(let i=0;i<3;i++)ctx.fillRect(-7.2,2+i*3,1.6,.7);}
 if(o.tag){ctx.fillStyle='#fff';rr(ctx,3,3,6,4,1);ctx.fill();ctx.fillStyle='#2fa3d8';ctx.fillRect(4,4.2,4,1);}
 if(o.scarf){ctx.fillStyle=o.scarf;ctx.beginPath();ctx.moveTo(-6.5,-2.8);ctx.lineTo(6.5,-2.8);ctx.lineTo(0,5.2);ctx.closePath();ctx.fill();ctx.fillStyle=shade(o.scarf,.78);dot(ctx,0,-1.6,1.9);ctx.fillStyle='#ffffff40';ctx.fillRect(-5,-2.6,10,1);}
 if(o.gold){ctx.fillStyle='#d33';ctx.beginPath();ctx.moveTo(-8,1.5);ctx.lineTo(-4.4,1.5);ctx.lineTo(-6.2,7);ctx.closePath();ctx.fill();ctx.fillStyle='#b8860b';dot(ctx,-6.2,8.6,2.9);ctx.fillStyle='#ffd24a';dot(ctx,-6.2,8.2,2.6);ctx.fillStyle='#fff8c4';dot(ctx,-7,7.4,.9);}
 // head: neck shadow, ears, face
 ctx.fillStyle='#00000022';oval(ctx,0,-2.2,7,2.2);ctx.fillStyle='#e3b088';dot(ctx,-9.6,-10.5,2.3);dot(ctx,9.6,-10.5,2.3);
 {const fg=ctx.createRadialGradient(-3,-14,2,0,-11,11);fg.addColorStop(0,'#ffe0bd');fg.addColorStop(1,SKIN);ctx.fillStyle=fg;}dot(ctx,0,-11,10);
 // hair
 ctx.fillStyle=o.hair;ctx.beginPath();ctx.arc(0,-14,10,Math.PI*1.02,Math.PI*1.98);ctx.fill();
 ctx.beginPath();ctx.moveTo(-9.8,-13.5);ctx.quadraticCurveTo(-9.5,-9,-8.4,-8);ctx.lineTo(-7.6,-13);ctx.closePath();ctx.moveTo(9.8,-13.5);ctx.quadraticCurveTo(9.5,-9,8.4,-8);ctx.lineTo(7.6,-13);ctx.closePath();ctx.fill();
 if(o.perm){for(let i=-2;i<=2;i++)dot(ctx,i*4.5,-19,4);ctx.fillStyle=shade(o.hair,1,50);ctx.globalAlpha=.8;for(let i=-2;i<=2;i++)dot(ctx,i*4.5-1,-20.2,1.4);ctx.globalAlpha=1;ctx.fillStyle='#ff5a8c';dot(ctx,7.5,-16,1.6);}
 else{ctx.fillStyle='#ffffff29';ctx.beginPath();ctx.arc(-1,-15,8,Math.PI*1.15,Math.PI*1.5);ctx.lineTo(-1,-19);ctx.closePath();ctx.fill();}
 if(o.cap&&o.gold){ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.arc(0,-15,11.4,Math.PI,0);ctx.fill();}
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
 if(o.shout){ctx.fillStyle='#5a2418';oval(ctx,0,-6.6,2.8,2.4);ctx.fillStyle='#ff8f7e';oval(ctx,0,-5.6,1.7,1);ctx.fillStyle='#fff';ctx.fillRect(-1.8,-8.6,3.6,1);}
 else{ctx.strokeStyle='#8a4b3a';ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(0,-8.2,3,.25,Math.PI-.25);ctx.stroke();}
 if(o.mustache){ctx.fillStyle='#2a1a10';ctx.beginPath();ctx.moveTo(0,-7.6);ctx.quadraticCurveTo(-3,-8.6,-5,-6.4);ctx.quadraticCurveTo(-2.6,-6,0,-6.8);ctx.quadraticCurveTo(2.6,-6,5,-6.4);ctx.quadraticCurveTo(3,-8.6,0,-7.6);ctx.fill();}
 ctx.lineCap='butt';
 ctx.restore();
}
const LOOK={
 bunsik:{awning:['#ff6b4a','#fff3e6'],wall:'#ffe9d9',roof:'#c8452c',sign:'분식',tags:['범위','감속'],p:{shirt:'#f6a2a2',hair:'#3a2418',perm:true,apron:'#ffffff'}},
 hardware:{awning:['#56708a','#d8e0e8'],wall:'#e3e9ef',roof:'#3c5268',sign:'철물',tags:['원거리','강타'],p:{shirt:'#4a6378',hair:'#555555',cap:'#c94b2f',toolbelt:true}},
 conv:{awning:['#2fa3d8','#e9f7ff'],wall:'#e6f5fd',roof:'#1f7fb0',sign:'24',tags:['감속'],p:{shirt:'#e9f7ff',hair:'#1d1d1d',cap:'#1f7fb0',tag:true,vest:'#2fa3d8',sleeve:'#e9f7ff'}},
 taekwon:{awning:['#3b3b8f','#f0f0ff'],wall:'#eeeefb',roof:'#2a2a70',sign:'태권',tags:['연타','보스'],p:{shirt:'#ffffff',hair:'#1a1a1a',belt:'#111',band:'#d33'}},
 laundry:{awning:['#7d65b8','#f3efff'],wall:'#f0ebfb',roof:'#5d4896',sign:'세탁',tags:['연쇄'],p:{shirt:'#9fb7d6',hair:'#888888',apron:'#e8e8f2',glasses:true,tape:true}},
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
 glow(ctx,x+S/2,y+S*.6,62+s.lv*8,.5+.1*s.lv);if(s.anim>0)glowC(ctx,x+S/2+14,y+S-28,40,clamp(s.anim/.25,0,1)*.9,TRADE_RGB[s.type]);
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
 if(s.lv>=2)glowC(ctx,x+S/2,y+11,30+s.lv*5,(s.lv>=3?.8:.45)*(.8+.2*Math.sin(t*3+s.id)),TRADE_RGB[s.type]);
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
 const up=o.cheer?1.7+Math.sin(t*9+s.id)*.5:0,dress={armR:o.cheer?up:.85+swing*1,armL:up,shout:swing>.35||!!o.cheer,gold:s.lv>=3,scarf:s.lv>=2&&!L.p.belt?L.awning[0]:null};if(L.p.belt)dress.belt=['#ffd24a','#d33','#111'][s.lv-1];
 if(s.lv>=3){ctx.fillStyle='#ffd24a30';oval(ctx,x+S/2+4,y+S-5,17,4.5);}
 const pic=IMG[s.type];
 if(pic){const dir=Math.cos(s.angle||0)>=0?1:-1,z=46+(s.lv-1)*2,k=1+swing*.1,jump=o.cheer?Math.abs(Math.sin(t*9+s.id))*6:0;ctx.save();ctx.translate(x+S/2+5+Math.cos(s.angle||0)*swing*6,y+S-31+Math.sin(t*3+s.id)-jump+Math.sin(s.angle||0)*swing*5);ctx.rotate(swing*.16*dir+(o.cheer?Math.sin(t*9+s.id)*.08:0));ctx.scale(k,k);ctx.shadowColor='#000000aa';ctx.shadowBlur=5;ctx.shadowOffsetY=2;ctx.drawImage(pic,-z/2,-z/2,z,z);ctx.restore();}
 else{person(ctx,x+S/2+4,y+S-27+bob,{...L.p,...dress,scale:.92,blink:((t*.45+s.id*.37)%1)>.95});tool(ctx,s.type,x+S/2+10,y+S-25+bob,s.lv,s.angle,swing);}
 if(s.type==='chicken'&&g.phase==='battle'){const k=(t*.6+s.id*.37)%1;ctx.globalAlpha=1-k;ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.arc(x+S-16,y+30-k*18,5,0,TAU);ctx.fill();ctx.fillStyle='#b8860b';ctx.font='bold 7px sans-serif';ctx.fillText('₩',x+S-16,y+30.5-k*18);ctx.globalAlpha=1;}
 // level stars on a small plate
 ctx.fillStyle='#1b2230cc';rr(ctx,x+6,y+S-17,10+s.lv*11,13,6);ctx.fill();for(let i=0;i<s.lv;i++){ctx.fillStyle='#ffd24a';star(ctx,x+15+i*11,y+S-10.5,5);}
 // special gauge (level 3): fills as the owner attacks, flashes when the next hit is the special
 if(s.lv>=3){const sp=C.SPECIALS[s.type],q=s.type==='chicken'?1-clamp((s.partyT??sp.every)/sp.every,0,1):clamp(s.charge/(sp.every-1),0,1),full=q>=1;ctx.fillStyle='#1b2230cc';rr(ctx,x+50,y+S-15,25,9,4.5);ctx.fill();
  ctx.fillStyle=full?(Math.sin(t*14)>0?'#fff':'#ffd24a'):L.awning[0];if(q>0){rr(ctx,x+51.5,y+S-13.5,Math.max(6,22*q),6,3);ctx.fill();}if(full)glow(ctx,x+62,y+S-10.5,16,.7);}
 ctx.restore();
 if(s.lv>=3&&Math.sin(t*3+s.id*2)>.6){ctx.fillStyle='#fff8c4';star(ctx,x+S-14+Math.sin(s.id)*4,y+12,4);}
 if(o.canUpgrade){const by=y-2+Math.sin(t*5+s.id)*2;ctx.fillStyle='#3fbf5a';ctx.beginPath();ctx.arc(x+S-13,by+10,9,0,TAU);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+S-13,by+14);ctx.lineTo(x+S-13,by+6);ctx.moveTo(x+S-17,by+10);ctx.lineTo(x+S-13,by+6);ctx.lineTo(x+S-9,by+10);ctx.stroke();ctx.lineCap='butt';}
 if(s.frozen>0){ctx.fillStyle='#bfe9ffb0';rr(ctx,x+4,y+4,S-8,S-8,8);ctx.fill();ctx.strokeStyle='#e8f8ff';ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle='#ffffffcc';ctx.lineWidth=2.5;for(let i=0;i<3;i++){const a=i*Math.PI/3;ctx.beginPath();ctx.moveTo(x+S/2-Math.cos(a)*14,y+S/2-Math.sin(a)*14);ctx.lineTo(x+S/2+Math.cos(a)*14,y+S/2+Math.sin(a)*14);ctx.stroke();}}
};
A.portrait=function(ctx,type,lv){const W=ctx.canvas.width,H=ctx.canvas.height;ctx.clearRect(0,0,W,H);const L=LOOK[type],g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,L.awning[1]);g.addColorStop(1,L.wall);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const n=6,w=W/n;for(let i=0;i<n;i++){ctx.fillStyle=L.awning[i%2];ctx.beginPath();ctx.moveTo(i*w,0);ctx.lineTo((i+1)*w,0);ctx.lineTo((i+1)*w,H*.14);ctx.arc((i+.5)*w,H*.14,w/2,0,Math.PI);ctx.closePath();ctx.fill();}
 if(IMG[type]){ctx.save();ctx.shadowColor='#00000066';ctx.shadowBlur=W*.05;ctx.shadowOffsetY=W*.02;ctx.drawImage(IMG[type],W*.09,H*.17,W*.82,H*.82);ctx.restore();return;}
 ctx.save();ctx.scale(W/80,W/80);const lv2=lv||1,dress={armR:.85,gold:lv2>=3,scarf:lv2>=2&&!L.p.belt?L.awning[0]:null};if(L.p.belt)dress.belt=['#ffd24a','#d33','#111'][lv2-1];person(ctx,34,60,{...L.p,...dress,scale:1.55});tool(ctx,type,46,62,lv2,0,0);ctx.restore();};

// ---------- monsters ----------
A.enemy=function(ctx,e,t,opt){
 const d=C.ENEMIES[e.type],x=e.x*S,y=e.y*S,r=d.size*S,stun=e.stunT>0,wob=stun?0:Math.sin(t*6+e.wobble),bare=opt&&opt.bare,ph=stun||(opt&&opt.bare)?0:Math.sin(t*11+e.wobble),grow=bare?1:clamp((e.age??1)/.2,.3,1);
 ctx.save();ctx.translate(x,y);ctx.scale(grow,grow);if(e.type!=='tire'&&!stun&&!bare){const sq=Math.sin(t*11+e.wobble+1)*.04;ctx.scale(1+sq,1-sq);}
 const feet=(fx,fy,fw,fh,col)=>{ctx.fillStyle=col;oval(ctx,-fx,fy-Math.max(0,ph)*fh*1.6,fw,fh);oval(ctx,fx,fy-Math.max(0,-ph)*fh*1.6,fw,fh);};
 ctx.fillStyle='#00000045';ctx.beginPath();ctx.ellipse(0,r*.9,r*.8,r*.24,0,0,TAU);ctx.fill();
 const dir=e.dir||[0,1];
 const eyes=(ex,ey,s,col,angry)=>{if(stun){ctx.strokeStyle='#222';ctx.lineWidth=Math.max(1.6,s*.42);ctx.lineCap='round';for(const sx of [-ex,ex]){ctx.beginPath();ctx.moveTo(sx-s*.8,ey-s*.8);ctx.lineTo(sx+s*.8,ey+s*.8);ctx.moveTo(sx+s*.8,ey-s*.8);ctx.lineTo(sx-s*.8,ey+s*.8);ctx.stroke();}ctx.lineCap='butt';return;}ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-ex,ey,s,0,TAU);ctx.arc(ex,ey,s,0,TAU);ctx.fill();ctx.fillStyle=col||'#222';ctx.beginPath();ctx.arc(-ex+dir[0]*s*.4,ey+dir[1]*s*.4,s*.5,0,TAU);ctx.arc(ex+dir[0]*s*.4,ey+dir[1]*s*.4,s*.5,0,TAU);ctx.fill();
  if(angry){ctx.strokeStyle='#222';ctx.lineWidth=Math.max(1.5,s*.35);ctx.beginPath();ctx.moveTo(-ex-s,ey-s*1.5);ctx.lineTo(-ex+s*.8,ey-s*.8);ctx.moveTo(ex+s,ey-s*1.5);ctx.lineTo(ex-s*.8,ey-s*.8);ctx.stroke();}};
 if(spriteEnemy(ctx,e,r,t,wob,ph,eyes,feet,bare)){}
 else if(e.type==='bag'){ctx.translate(0,wob*3);const gr=ctx.createLinearGradient(0,-r,0,r);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,'#cfdcea');ctx.fillStyle=gr;ctx.globalAlpha=.92;ctx.beginPath();ctx.moveTo(-r*.7,-r*.5);ctx.quadraticCurveTo(0,-r*1.25,r*.7,-r*.5);ctx.lineTo(r*.82,r*.6);for(let i=0;i<4;i++)ctx.lineTo(r*.82-(i+.5)*r*.41,r*(i%2?.6:.92)+wob*1.5*(i%2?1:-1));ctx.lineTo(-r*.82,r*.6);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
  ctx.strokeStyle='#b8c6d6';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(-r*.35,-r*.78,r*.24,Math.PI,0);ctx.stroke();ctx.beginPath();ctx.arc(r*.35,-r*.78,r*.24,Math.PI,0);ctx.stroke();ctx.strokeStyle='#8fa3bb';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-r*.7,-r*.5);ctx.quadraticCurveTo(0,-r*1.25,r*.7,-r*.5);ctx.lineTo(r*.82,r*.6);ctx.moveTo(-r*.7,-r*.5);ctx.lineTo(-r*.82,r*.6);ctx.stroke();
  ctx.fillStyle='#ffffffaa';oval(ctx,-r*.34,-r*.52,r*.16,r*.26,.5);ctx.strokeStyle='#b8c6d688';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(r*.3,-r*.5);ctx.quadraticCurveTo(r*.45,0,r*.36,r*.5);ctx.stroke();
  ctx.fillStyle='#ff9aa855';oval(ctx,-r*.5,r*.12,r*.13,r*.08);oval(ctx,r*.5,r*.12,r*.13,r*.08);
  eyes(r*.28,-r*.08,r*.2);ctx.fillStyle='#333';ctx.beginPath();ctx.ellipse(0,r*.3,r*.13,r*.17,0,0,TAU);ctx.fill();ctx.fillStyle='#ff6b81';dot(ctx,0,r*.36,r*.07);}
 else if(e.type==='flyer'||e.type==='scrap'){if(e.type==='flyer'){ctx.strokeStyle='#333';ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(-r*.32,r*.7);ctx.lineTo(-r*.32,r*1.02-Math.max(0,ph)*4);ctx.moveTo(r*.32,r*.7);ctx.lineTo(r*.32,r*1.02-Math.max(0,-ph)*4);ctx.stroke();feet(r*.36,r*1.04,r*.17,r*.09,'#e02b2b');}ctx.rotate(wob*.15);
  if(e.type==='flyer'){ctx.strokeStyle='#333';ctx.lineWidth=1.6;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-r*.75,r*.05);ctx.lineTo(-r*1.12,r*.3);ctx.moveTo(r*.75,r*.05);ctx.lineTo(r*1.12,-r*.22);ctx.stroke();ctx.lineCap='butt';ctx.fillStyle='#fff6a8';dot(ctx,-r*1.12,r*.3,r*.09);dot(ctx,r*1.12,-r*.22,r*.09);}
 const k=e.type==='flyer'?3:1;for(let i=k-1;i>=0;i--){ctx.save();ctx.rotate((i-1)*.14*(k>1?1:0));ctx.fillStyle=['#fff6a8','#ffd0e0','#c8f1ff'][i];rr(ctx,-r*.8,-r*.85,r*1.6,r*1.7,3);ctx.fill();ctx.strokeStyle='#00000022';ctx.lineWidth=1;ctx.stroke();ctx.restore();}
  ctx.fillStyle='#ffffff66';ctx.beginPath();ctx.moveTo(r*.8,-r*.85);ctx.lineTo(r*.8,-r*.45);ctx.lineTo(r*.4,-r*.85);ctx.closePath();ctx.fill();ctx.fillStyle='#00000018';ctx.beginPath();ctx.moveTo(r*.8,-r*.45);ctx.lineTo(r*.4,-r*.45);ctx.lineTo(r*.4,-r*.85);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#00000030';ctx.lineWidth=1;for(let li=0;li<2;li++){ctx.beginPath();ctx.moveTo(-r*.55,r*(.02+li*.13));ctx.lineTo(r*.55,r*(.02+li*.13));ctx.stroke();}
  ctx.font=`900 ${Math.round(r*.55)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=2.4;ctx.strokeStyle='#fff';ctx.strokeText(e.type==='flyer'?'SALE':'%',0,r*.5);ctx.fillStyle='#e02b2b';ctx.fillText(e.type==='flyer'?'SALE':'%',0,r*.5);eyes(r*.3,-r*.3,r*.18,'#222',e.type==='flyer');}
 else if(e.type==='bin'){feet(r*.42,r*.93,r*.2,r*.11,'#1d4a26');const gr=ctx.createLinearGradient(-r,0,r,0);gr.addColorStop(0,'#4aa558');gr.addColorStop(1,'#2f7a3b');ctx.fillStyle=gr;rr(ctx,-r*.75,-r*.6,r*1.5,r*1.5,6);ctx.fill();ctx.fillStyle='#ffffff25';ctx.fillRect(-r*.55,-r*.4,r*.18,r*1.1);ctx.fillStyle='#256330';rr(ctx,-r*.92,-r*.88+wob*2,r*1.84,r*.36,5);ctx.fill();
  ctx.fillStyle='#c8e66b';ctx.beginPath();ctx.arc(r*.4,-r*.95+wob*2,r*.18,0,TAU);ctx.arc(-r*.2,-r*.98+wob*2,r*.12,0,TAU);ctx.fill();ctx.strokeStyle='#173d1d';ctx.lineWidth=1.8;rr(ctx,-r*.75,-r*.6,r*1.5,r*1.5,6);ctx.stroke();ctx.fillStyle='#ffffff30';rr(ctx,-r*.86,-r*.86+wob*2,r*1.2,r*.1,3);ctx.fill();
  ctx.fillStyle='#9ad63a';ctx.beginPath();ctx.moveTo(r*.2,-r*.56);ctx.quadraticCurveTo(r*.3,-r*.1,r*.38,-r*.56);ctx.fill();dot(ctx,r*.29,-r*.2,r*.07);
  ctx.fillStyle='#fff';rr(ctx,-r*.22,r*.58,r*.44,r*.22,3);ctx.fill();ctx.strokeStyle='#2f7a3b';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(0,r*.69,r*.07,.6,5.6);ctx.stroke();
  eyes(r*.3,-r*.05,r*.2,'#a01',true);ctx.strokeStyle='#173d1d';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-r*.35,r*.45);ctx.quadraticCurveTo(0,r*.3,r*.35,r*.45);ctx.stroke();}
 else if(e.type==='umbrella'){ctx.translate(0,-Math.abs(ph)*3);ctx.rotate(wob*.08);ctx.strokeStyle='#3a2a50';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-r*.2);ctx.lineTo(0,r*.9);ctx.arc(-r*.2,r*.9,r*.2,0,Math.PI);ctx.stroke();
  for(let i=0;i<6;i++){const a0=Math.PI+i*Math.PI/6,a1=a0+Math.PI/6;ctx.fillStyle=i%2?'#7a55a8':'#5d3f88';ctx.beginPath();ctx.moveTo(0,-r*.1);ctx.lineTo(Math.cos(a0)*r,Math.sin(a0)*r*.95-r*.1+(i===1?5:0));ctx.lineTo(Math.cos(a1)*r,Math.sin(a1)*r*.95-r*.1+(i===0?5:0));ctx.closePath();ctx.fill();}
  ctx.strokeStyle='#cfcfd6';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-r*.55,-r*.3);ctx.lineTo(-r*1.05,-r*.75);ctx.stroke();
  ctx.strokeStyle='#2c1c44';ctx.lineWidth=1.2;for(let i=0;i<=6;i++){const a0=Math.PI+i*Math.PI/6;ctx.beginPath();ctx.moveTo(0,-r*.1);ctx.lineTo(Math.cos(a0)*r,Math.sin(a0)*r*.95-r*.1);ctx.stroke();}
  ctx.fillStyle='#ffffff24';ctx.beginPath();ctx.arc(-r*.2,-r*.15,r*.7,Math.PI*1.1,Math.PI*1.45);ctx.lineTo(-r*.2,-r*.15);ctx.closePath();ctx.fill();ctx.fillStyle='#ffd24a';dot(ctx,0,-r*1.05,r*.08);
  ctx.fillStyle='#8fd8ff';dot(ctx,-r*.62,r*.3,r*.07);dot(ctx,r*.56,r*.14,r*.06);dot(ctx,r*.22,r*.56,r*.05);eyes(r*.3,-r*.42,r*.17,'#222',true);}
 else if(e.type==='tire'){ctx.save();ctx.rotate(t*8+e.wobble);ctx.fillStyle='#1c1c20';ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();ctx.strokeStyle='#3a3a42';ctx.lineWidth=3;for(let i=0;i<10;i++){const a=i*Math.PI/5;ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.68,Math.sin(a)*r*.68);ctx.lineTo(Math.cos(a)*r*.97,Math.sin(a)*r*.97);ctx.stroke();}ctx.strokeStyle='#ffffff36';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,r*.84,3.6,4.6);ctx.stroke();ctx.fillStyle='#6a6f7a';ctx.beginPath();ctx.arc(0,0,r*.48,0,TAU);ctx.fill();ctx.fillStyle='#ffffff30';dot(ctx,-r*.16,-r*.18,r*.14);ctx.fillStyle='#2b2f38';for(let i=0;i<5;i++){const a=i*TAU/5;ctx.beginPath();ctx.arc(Math.cos(a)*r*.28,Math.sin(a)*r*.28,r*.07,0,TAU);ctx.fill();}ctx.restore();eyes(r*.25,0,r*.16,'#e33',true);
  ctx.strokeStyle='#ffffff55';ctx.lineWidth=2;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-dir[0]*r*(1.2+i*.3)-dir[1]*(i-1)*8,-dir[1]*r*(1.2+i*.3)-dir[0]*(i-1)*8);ctx.lineTo(-dir[0]*r*(1.6+i*.3)-dir[1]*(i-1)*8,-dir[1]*r*(1.6+i*.3)-dir[0]*(i-1)*8);ctx.stroke();}}
 else if(e.type==='wardrobe'){ctx.fillStyle='#d8c8a8';for(let i=0;i<4;i++){const kk=(t*1.2+i*.25+e.wobble)%1;ctx.globalAlpha=bare?0:.35*(1-kk);dot(ctx,(i%2?1:-1)*r*(.5+kk*.5),r*.95-kk*6,4+kk*7);}ctx.globalAlpha=1;feet(r*.52,r*1.0,r*.15,r*.08,'#3a2212');ctx.translate(0,Math.abs(wob)*-3);ctx.rotate(wob*.04);const gr=ctx.createLinearGradient(-r,0,r,0);gr.addColorStop(0,'#8d5c36');gr.addColorStop(1,'#6a4426');ctx.fillStyle=gr;rr(ctx,-r*.78,-r,r*1.56,r*1.9,6);ctx.fill();ctx.strokeStyle='#4e3019';ctx.lineWidth=3;ctx.stroke();ctx.beginPath();ctx.moveTo(0,-r*.95);ctx.lineTo(0,r*.85);ctx.stroke();
  ctx.strokeStyle='#5a3a20';ctx.lineWidth=2;rr(ctx,-r*.62,-r*.3,r*.5,r*.95,3);ctx.stroke();rr(ctx,r*.12,-r*.3,r*.5,r*.95,3);ctx.stroke();ctx.fillStyle='#e0b56a';ctx.beginPath();ctx.arc(-r*.08,r*.1,r*.06,0,TAU);ctx.arc(r*.08,r*.1,r*.06,0,TAU);ctx.fill();ctx.strokeStyle='#00000022';ctx.lineWidth=1;for(let gi=0;gi<5;gi++){const gx=-r*.68+gi*r*.34;ctx.beginPath();ctx.moveTo(gx,-r*.9);ctx.quadraticCurveTo(gx+r*.06,0,gx-r*.03,r*.8);ctx.stroke();}ctx.fillStyle='#ffffff1c';rr(ctx,-r*.72,-r*.94,r*.3,r*1.7,4);ctx.fill();
  ctx.fillStyle='#3a2212';ctx.beginPath();ctx.moveTo(-r*.3,r*.55);ctx.lineTo(r*.3,r*.55);ctx.lineTo(r*.2,r*.72);ctx.lineTo(-r*.2,r*.72);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';for(let ti=0;ti<4;ti++){ctx.beginPath();ctx.moveTo(-r*.24+ti*r*.14,r*.55);ctx.lineTo(-r*.14+ti*r*.14,r*.55);ctx.lineTo(-r*.19+ti*r*.14,r*.64);ctx.fill();}
  ctx.fillStyle='#ff8fa8';ctx.beginPath();ctx.moveTo(-r*.02,r*.2);ctx.quadraticCurveTo(r*.22,r*.5,r*.08,r*.8);ctx.lineTo(-r*.08,r*.74);ctx.quadraticCurveTo(r*.04,r*.48,-r*.08,r*.24);ctx.closePath();ctx.fill();
  eyes(r*.36,-r*.62,r*.16,'#c00',true);
}
 else if(e.type==='fridge'){glow(ctx,0,0,r*2.2,.5,true);ctx.fillStyle='#dff6ff';for(let i=0;i<6;i++){const kk=(t*.7+i/6+e.wobble)%1,a=i*1.05+e.wobble;ctx.globalAlpha=bare?0:.3*(1-kk);dot(ctx,Math.cos(a)*r*(.8+kk*.6),r*.6+Math.sin(a)*r*.3-kk*r*.8,5+kk*6);}ctx.globalAlpha=1;feet(r*.4,r*1.04,r*.16,r*.08,'#6f8290');ctx.translate(0,Math.abs(wob)*-3);ctx.rotate(wob*.03);const gr=ctx.createLinearGradient(-r,0,r,0);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,'#c9d6df');ctx.fillStyle=gr;rr(ctx,-r*.72,-r,r*1.44,r*2,9);ctx.fill();ctx.strokeStyle='#8fa2b0';ctx.lineWidth=3;ctx.stroke();ctx.beginPath();ctx.moveTo(-r*.72,-r*.22);ctx.lineTo(r*.72,-r*.22);ctx.stroke();ctx.fillStyle='#8fa2b0';rr(ctx,r*.44,-r*.8,r*.1,r*.42,2);ctx.fill();rr(ctx,r*.44,-r*.08,r*.1,r*.52,2);ctx.fill();
  ctx.fillStyle='#ffffffaa';rr(ctx,-r*.62,-r*.9,r*.16,r*.5,3);ctx.fill();rr(ctx,-r*.62,-r*.1,r*.16,r*.7,3);ctx.fill();
  ctx.strokeStyle='#bfe9ff';ctx.lineWidth=1.4;for(let fi=0;fi<3;fi++){const fx2=-r*.1+fi*r*.22,fy2=r*.72;for(let q=0;q<3;q++){const fa=q*Math.PI/3;ctx.beginPath();ctx.moveTo(fx2-Math.cos(fa)*r*.07,fy2-Math.sin(fa)*r*.07);ctx.lineTo(fx2+Math.cos(fa)*r*.07,fy2+Math.sin(fa)*r*.07);ctx.stroke();}}
  eyes(r*.26,-r*.6,r*.15,'#06c',true);ctx.fillStyle='#234';rr(ctx,-r*.3,r*.2,r*.6,r*.3,4);ctx.fill();ctx.fillStyle='#fff';for(let i=0;i<4;i++)ctx.fillRect(-r*.26+i*r*.14,r*.2,r*.09,r*.12);
  ctx.fillStyle='#bfe9ff';for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(-r*.62+i*r*.3,r);ctx.lineTo(-r*.5+i*r*.3,r);ctx.lineTo(-r*.56+i*r*.3,r*1.18);ctx.fill();}
  ctx.fillStyle='#ffd24a';ctx.beginPath();ctx.moveTo(-r*.42,-r);ctx.lineTo(-r*.42,-r*1.32);ctx.lineTo(-r*.2,-r*1.12);ctx.lineTo(0,-r*1.38);ctx.lineTo(r*.2,-r*1.12);ctx.lineTo(r*.42,-r*1.32);ctx.lineTo(r*.42,-r);ctx.closePath();ctx.fill();ctx.fillStyle='#ff5a6e';dot(ctx,-r*.2,-r*1.14,r*.05);dot(ctx,r*.2,-r*1.14,r*.05);ctx.fillStyle='#4fc3f7';dot(ctx,0,-r*1.22,r*.06);}
 if(e.hit>0&&!bare){ctx.globalAlpha=clamp(e.hit/.12,0,1)*.55;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,r*.95,0,TAU);ctx.fill();ctx.globalAlpha=1;}
 ctx.restore();
 if(bare)return;
 if(e.burnT>0){glowC(ctx,x,y-r*.3,r*1.7,.55,'255,140,50');for(let i=0;i<3;i++){const fl=.7+.3*Math.sin(t*18+i*2+e.wobble),fx=x+(i-1)*r*.5;flame(ctx,fx,y-r*.5,(r*.75+(i%2)*5)*fl,r*.24,'#ff7a1a');flame(ctx,fx,y-r*.5,r*.4*fl,r*.13,'#ffe38a');}}
 if(e.stunT>0){ctx.fillStyle='#00000055';for(let i=0;i<3;i++){const a=t*5+i*TAU/3;star(ctx,x+Math.cos(a)*r*.8,y-r*1.12+Math.sin(a)*r*.24+1.5,5);}ctx.fillStyle='#ffe66b';for(let i=0;i<3;i++){const a=t*5+i*TAU/3;star(ctx,x+Math.cos(a)*r*.8,y-r*1.12+Math.sin(a)*r*.24,5);}}
 if(e.slowT>0){ctx.fillStyle='#8fd8ff40';ctx.beginPath();ctx.arc(x,y,r*.95,0,TAU);ctx.fill();ctx.fillStyle='#dff6ff';for(let i=0;i<3;i++){const a=t*2+i*2.1;ctx.fillRect(x+Math.cos(a)*r*.9-1.5,y+Math.sin(a)*r*.6-1.5,3,3);}}
 if(d.armor&&!d.boss){ctx.fillStyle='#cfd8e3';ctx.beginPath();const sx=x+r*.75,sy=y+r*.55;ctx.moveTo(sx-5,sy-6);ctx.lineTo(sx+5,sy-6);ctx.lineTo(sx+5,sy);ctx.lineTo(sx,sy+6);ctx.lineTo(sx-5,sy);ctx.closePath();ctx.fill();}
 if(e.hp<e.maxHp&&!d.boss){const w=Math.max(28,r*1.8),k=clamp(e.hp/e.maxHp,0,1);ctx.fillStyle='#000a';rr(ctx,x-w/2-1,y-r-14,w+2,7,3);ctx.fill();ctx.fillStyle=k>.5?'#7ee07e':k>.25?'#ffd24a':'#ff6b6b';rr(ctx,x-w/2,y-r-13,Math.max(3,w*k),5,2.5);ctx.fill();}
};
A.enemyIcon=function(cv,type){const ctx=cv.getContext('2d'),d=C.ENEMIES[type],f=(cv.width*.36)/(d.size*S);ctx.clearRect(0,0,cv.width,cv.height);ctx.save();ctx.translate(cv.width/2,cv.height*.52);ctx.scale(f,f);ctx.translate(-.5*S,-.5*S);A.enemy(ctx,{type,x:.5,y:.5,dir:[0,1],wobble:1.2,hp:1,maxHp:1,slowT:0},0,{bare:true});ctx.restore();};

// ---------- effects ----------
A.fxLife={bunsik:.65,hardware:.24,conv:.5,taekwon:.3,laundry:.5,coin:.8,poof:.5,frost:.7,leak:1,build:.5,callout:1,party:.8,sk_megaphone:1.1,sk_hydrant:1,sk_delivery:1.1};
const POOF={bag:'#f4f7fb',flyer:'#fff6a8',scrap:'#ffd0e0',bin:'#4aa558',umbrella:'#7a55a8',tire:'#3a3a42',wardrobe:'#8d5c36',fridge:'#e9eef2'};
A.poofColor=t=>POOF[t]||'#fff';
A.effect=function(ctx,f){const k=clamp(f.t/f.life,0,1);ctx.save();
 if(FX[f.kind]){FX[f.kind](ctx,f,k);ctx.restore();fxSprite(ctx,f,k);return;}
 if(f.kind==='frost'){glowC(ctx,f.x,f.y,f.r*k*1.3,(1-k)*.8,'150,220,255');ctx.fillStyle='#f4fcff';for(let i=0;i<12;i++){const a2=i*TAU/12+.26;ctx.globalAlpha=1-k;shard(ctx,f.x+Math.cos(a2)*f.r*k,f.y+Math.sin(a2)*f.r*k,a2,14*(1-k)+4,4);}ctx.globalAlpha=1-k;ctx.strokeStyle='#bfe9ff';ctx.lineWidth=5;ctx.beginPath();ctx.arc(f.x,f.y,f.r*k,0,TAU);ctx.stroke();ctx.fillStyle='#bfe9ff30';ctx.fill();ctx.lineWidth=2;for(let i=0;i<12;i++){const a=i*TAU/12;ctx.beginPath();ctx.moveTo(f.x+Math.cos(a)*f.r*k*.6,f.y+Math.sin(a)*f.r*k*.6);ctx.lineTo(f.x+Math.cos(a)*f.r*k,f.y+Math.sin(a)*f.r*k);ctx.stroke();}}
 else if(f.kind==='leak'){glowC(ctx,f.x,f.y+20,90*(.5+k),(1-k)*.9,'255,70,70');ctx.globalAlpha=1-k;ctx.strokeStyle='#ff5b5b';ctx.lineWidth=6*(1-k);ctx.beginPath();ctx.arc(f.x,f.y+20,20+k*50,0,TAU);ctx.stroke();ctx.font='900 20px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#40000a';ctx.lineWidth=4;ctx.strokeText('−'+f.v+'♥',f.x,f.y-k*34);ctx.fillStyle='#ff8a8a';ctx.fillText('−'+f.v+'♥',f.x,f.y-k*34);}
 else if(f.kind==='build'){glowC(ctx,f.x,f.y,80,(1-k)*.8,'255,225,140');ctx.fillStyle='#e8e0c8';for(let i=0;i<6;i++){ctx.globalAlpha=.4*(1-k);dot(ctx,f.x+(i-2.5)*13,f.y+S/2-6-k*8,6+k*9);}ctx.globalAlpha=1-k;ctx.strokeStyle=f.color||'#ffd36b';ctx.lineWidth=4*(1-k)+1;rr(ctx,f.x-S/2-k*10,f.y-S/2-k*10,S+k*20,S+k*20,12);ctx.stroke();ctx.fillStyle='#fff8c4';for(let i=0;i<6;i++){const a=i*TAU/6+k;star(ctx,f.x+Math.cos(a)*(30+k*26),f.y+Math.sin(a)*(30+k*26),4*(1-k)+1);}}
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
// ---------- skills: icons, callouts, town skill effects ----------
A.skillIcon=function(cv,id){const ctx=cv.getContext('2d'),w=cv.width;ctx.clearRect(0,0,w,w);if(IMG[id]){ctx.drawImage(IMG[id],w*.06,w*.06,w*.88,w*.88);return;}ctx.save();ctx.scale(w/72,w/72);ctx.lineCap='round';ctx.lineJoin='round';
 if(id==='megaphone'){ctx.save();ctx.translate(34,38);ctx.rotate(-.35);ctx.fillStyle='#8a1f1f';rr(ctx,-22,-7,10,14,3);ctx.fill();ctx.fillStyle='#e8442c';ctx.beginPath();ctx.moveTo(-14,-8);ctx.lineTo(12,-19);ctx.lineTo(12,19);ctx.lineTo(-14,8);ctx.closePath();ctx.fill();ctx.fillStyle='#ffffff40';ctx.beginPath();ctx.moveTo(-14,-8);ctx.lineTo(12,-19);ctx.lineTo(12,-10);ctx.lineTo(-14,-3);ctx.closePath();ctx.fill();ctx.fillStyle='#fff3e6';oval(ctx,12,0,5,19);ctx.fillStyle='#5a2a1a';rr(ctx,-10,8,6,13,2);ctx.fill();
  ctx.strokeStyle='#ffe38a';ctx.lineWidth=3.5;for(let i=0;i<3;i++){ctx.globalAlpha=1-i*.25;ctx.beginPath();ctx.arc(14,0,11+i*8,-.75,.75);ctx.stroke();}ctx.restore();}
 else if(id==='hydrant'){ctx.fillStyle='#7ed0ff';for(const [dx,dy,r] of [[14,22,5],[58,24,5],[9,40,3.5],[63,42,3.5],[36,8,4]]){ctx.beginPath();ctx.moveTo(dx,dy-r*1.6);ctx.quadraticCurveTo(dx+r*1.3,dy+r*.3,dx,dy+r);ctx.quadraticCurveTo(dx-r*1.3,dy+r*.3,dx,dy-r*1.6);ctx.fill();}
  ctx.fillStyle='#8a1f1f';rr(ctx,20,58,32,7,3);ctx.fill();const g2=ctx.createLinearGradient(24,0,48,0);g2.addColorStop(0,'#ff6b4a');g2.addColorStop(1,'#c2301c');ctx.fillStyle=g2;rr(ctx,25,28,22,32,5);ctx.fill();ctx.beginPath();ctx.arc(36,29,11,Math.PI,0);ctx.fill();rr(ctx,31,13,10,7,3);ctx.fill();ctx.fillStyle='#c2301c';rr(ctx,16,36,10,10,3);ctx.fill();rr(ctx,46,36,10,10,3);ctx.fill();ctx.fillStyle='#ffd24a';dot(ctx,36,41,5);ctx.fillStyle='#ffffff55';rr(ctx,28,30,4,22,2);ctx.fill();}
 else{ctx.fillStyle='#3a2a1a';dot(ctx,20,56,8);dot(ctx,54,56,8);ctx.fillStyle='#9aa3b0';dot(ctx,20,56,3.5);dot(ctx,54,56,3.5);ctx.fillStyle='#ff8a3c';rr(ctx,14,40,44,12,6);ctx.fill();ctx.strokeStyle='#5a3a20';ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(50,42);ctx.lineTo(56,24);ctx.lineTo(62,24);ctx.stroke();
  ctx.fillStyle='#fff8e8';rr(ctx,12,18,26,22,4);ctx.fill();ctx.fillStyle='#e8442c';rr(ctx,12,18,26,7,4);ctx.fill();ctx.fillStyle='#c9772b';oval(ctx,25,32,7,4.5,.3);ctx.fillStyle='#ffe38a';ctx.beginPath();ctx.moveTo(48,6);ctx.lineTo(40,20);ctx.lineTo(46,20);ctx.lineTo(42,32);ctx.lineTo(54,15);ctx.lineTo(47,15);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#ffffffaa';ctx.lineWidth=2.5;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(2,26+i*9);ctx.lineTo(9-i*2,26+i*9);ctx.stroke();}}
 ctx.restore();};
const FX={
 // Spicy broth: a ladle arc of sauce, then a puddle, ring, droplets and steam. Special: wider, burning.
 bunsik(ctx,f,k){const sp=f.special,q=clamp(k/.3,0,1);
  if(q<1){for(let i=4;i>=0;i--){const qq=clamp(q-i*.06,0,1),x=f.x+(f.tx-f.x)*qq,y=f.y+(f.ty-f.y)*qq-Math.sin(qq*Math.PI)*38;if(!i)glowC(ctx,x,y,28,.85,'255,110,60');ctx.globalAlpha=1-i*.2;ctx.fillStyle=i?'#ff8a5c':(sp?'#ffb02e':'#e8442c');dot(ctx,x,y,(sp?9:7)-i*1.4);if(!i){ctx.fillStyle='#ffffffb0';dot(ctx,x-2,y-2,2);}}return;}
  const p=(k-.3)/.7,r=f.r,g2=ease(Math.min(1,p*3));glowC(ctx,f.tx,f.ty,r*1.7,(1-p)*(sp?1:.8),sp?'255,170,60':'255,100,60');
  ctx.globalAlpha=.34*(1-p);ctx.fillStyle=sp?'#ff7a1a':'#d83a22';for(let i=0;i<7;i++){const a=i*TAU/7+.4;dot(ctx,f.tx+Math.cos(a)*r*.42*g2,f.ty+Math.sin(a)*r*.36*g2,r*(.36+hash(i,3)*.16));}dot(ctx,f.tx,f.ty,r*.55);
  ctx.globalAlpha=1-p;ctx.strokeStyle=sp?'#ffe38a':'#ffb199';ctx.lineWidth=5*(1-p)+1;ctx.beginPath();ctx.arc(f.tx,f.ty,r*(.35+.65*ease(p)),0,TAU);ctx.stroke();
  ctx.fillStyle=sp?'#ffd24a':'#ff6b4a';for(let i=0;i<12;i++){const a=i*TAU/12+hash(i,11),d=r*(.3+ease(p)*(.6+hash(i,5)*.5)),h=Math.sin(p*Math.PI)*(14+hash(i,7)*22);dot(ctx,f.tx+Math.cos(a)*d,f.ty+Math.sin(a)*d*.85-h,(3.6-hash(i,2)*1.5)*(1-p)+.6);}
  if(sp){for(let i=0;i<9;i++){const a=i*TAU/9+1,d=r*(.25+hash(i,13)*.6),fl=.7+.3*Math.sin(p*40+i*2),hh=(22+hash(i,4)*20)*(1-p*.6)*fl,fx=f.tx+Math.cos(a)*d,fy=f.ty+Math.sin(a)*d*.8+6;ctx.globalAlpha=1-p;flame(ctx,fx,fy,hh,9,'#ff7a1a');flame(ctx,fx,fy,hh*.55,5,'#ffe38a');}}
  else{ctx.fillStyle='#fff';for(let i=0;i<4;i++){ctx.globalAlpha=.3*(1-p);dot(ctx,f.tx+(i-1.5)*r*.3+Math.sin(p*5+i)*4,f.ty-10-p*(30+i*6),6+p*10);}}},
 // Nail gun: muzzle flash, tracer, sparks. Special: a golden beam through the whole line.
 hardware(ctx,f,k){const dx=f.tx-f.x,dy=f.ty-f.y,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,ang=Math.atan2(uy,ux);ctx.lineCap='round';
  if(f.special){const w=1-k;glowC(ctx,f.x+dx*.5,f.y+dy*.5,L*.62,.55*w,'255,225,140');ctx.globalAlpha=w;ctx.strokeStyle='#ffd24a';ctx.lineWidth=14*w+2;ctx.beginPath();ctx.moveTo(f.x+ux*20,f.y+uy*20);ctx.lineTo(f.tx,f.ty);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=5*w+1;ctx.stroke();
   const q=clamp(k/.35,0,1);if(q<1){ctx.fillStyle='#fff';shard(ctx,f.x+dx*q,f.y+dy*q,ang,24,7);}
   ctx.strokeStyle='#ffe9a8';ctx.lineWidth=2;for(let i=0;i<14;i++){const d=hash(i,3)*L,side=i%2?1:-1,o=k*(14+hash(i,5)*26),x=f.x+ux*d-uy*side*o,y=f.y+uy*d+ux*side*o;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-uy*side*7+ux*5,y+ux*side*7+uy*5);ctx.stroke();}return;}
  const q=clamp(k/.45,0,1),x=f.x+dx*q,y=f.y+dy*q;
  if(k<.35){const m=1-k/.35;glowC(ctx,f.x+ux*24,f.y+uy*24,24,m,'255,235,170');ctx.fillStyle='#fff3c4';ctx.globalAlpha=m;star(ctx,f.x+ux*24,f.y+uy*24,9*m+3);}
  ctx.globalAlpha=.45*(1-k);ctx.strokeStyle='#dfe6ee';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(f.x+ux*20,f.y+uy*20);ctx.lineTo(x,y);ctx.stroke();ctx.globalAlpha=1;
  if(q<1){glowC(ctx,x,y,14,.8,'255,255,255');ctx.fillStyle='#f4f7fb';shard(ctx,x,y,ang,14,3.5);}
  else{const p=(k-.45)/.55;glowC(ctx,f.tx,f.ty,32,1-p,'255,235,170');ctx.globalAlpha=1-p;ctx.strokeStyle='#ffe9a8';ctx.lineWidth=3;for(let i=0;i<8;i++){const a=i*TAU/8+hash(i,2);ctx.beginPath();ctx.moveTo(f.tx+Math.cos(a)*(5+p*8),f.ty+Math.sin(a)*(5+p*8));ctx.lineTo(f.tx+Math.cos(a)*(11+p*22),f.ty+Math.sin(a)*(11+p*22));ctx.stroke();}ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(f.tx,f.ty,6+p*14,0,TAU);ctx.stroke();}},
 // Ice cup: spinning cup with a frost trail, then shards and a snowflake. Special: a hexagon of ice.
 conv(ctx,f,k){const q=clamp(k/.4,0,1),sp=f.special;
  if(q<1){const pos=qq=>[f.x+(f.tx-f.x)*qq,f.y+(f.ty-f.y)*qq-Math.sin(qq*Math.PI)*20];ctx.fillStyle='#dff6ff';for(let i=1;i<5;i++){const [tx,ty]=pos(Math.max(0,q-i*.07));ctx.globalAlpha=.5-i*.1;ctx.fillRect(tx-3+i*.5,ty-3+i*.5,6-i,6-i);}ctx.globalAlpha=1;const [x,y]=pos(q);glowC(ctx,x,y,22,.75,'150,220,255');ctx.translate(x,y);ctx.rotate(q*7);ctx.fillStyle='#e9f7ff';ctx.beginPath();ctx.moveTo(-6,-7);ctx.lineTo(6,-7);ctx.lineTo(4,7);ctx.lineTo(-4,7);ctx.closePath();ctx.fill();ctx.fillStyle='#7fd3ff';ctx.fillRect(-3,-4,5,5);ctx.fillStyle='#ff5a8c';ctx.fillRect(2,-12,2,6);return;}
  const p=(k-.4)/.6,R=sp?f.r:30;glowC(ctx,f.tx,f.ty,R*1.6,(1-p)*.9,'150,220,255');
  if(sp){const g2=ease(Math.min(1,p*2.5));ctx.globalAlpha=.4*(1-p);ctx.fillStyle='#bfe9ff';ctx.beginPath();for(let i=0;i<6;i++){const a=i*TAU/6+.2;ctx.lineTo(f.tx+Math.cos(a)*R*g2,f.ty+Math.sin(a)*R*g2);}ctx.closePath();ctx.fill();ctx.globalAlpha=1-p;ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();}
  ctx.globalAlpha=1-p;ctx.strokeStyle='#e9f9ff';ctx.lineWidth=3*(1-p)+1;ctx.beginPath();ctx.arc(f.tx,f.ty,R*(.3+.7*ease(p)),0,TAU);ctx.stroke();
  ctx.fillStyle='#f4fcff';const n=sp?12:7;for(let i=0;i<n;i++){const a=i*TAU/n+.3,d=R*(.25+ease(p)*.75);shard(ctx,f.tx+Math.cos(a)*d,f.ty+Math.sin(a)*d,a,(sp?18:10)*(1-p*.5),(sp?5.5:3.5)*(1-p));}
  ctx.strokeStyle='#fff';ctx.lineWidth=2;const sr=(sp?22:11)*(1-p*.3);for(let i=0;i<3;i++){const a=i*Math.PI/3+p;ctx.beginPath();ctx.moveTo(f.tx-Math.cos(a)*sr,f.ty-Math.sin(a)*sr);ctx.lineTo(f.tx+Math.cos(a)*sr,f.ty+Math.sin(a)*sr);ctx.stroke();}},
 // Roundhouse kick: a white crescent and an impact star. Special: three crescents whirl around the dojo.
 taekwon(ctx,f,k){const a0=Math.atan2(f.ty-f.y,f.tx-f.x),w=1-k;
  if(f.special){const R=f.r;glowC(ctx,f.x,f.y,R*1.5,.6*w,'255,240,170');ctx.globalAlpha=.16*w;ctx.fillStyle='#fff';dot(ctx,f.x,f.y,R);
   for(let i=0;i<3;i++){const a=k*9+i*TAU/3;ctx.globalAlpha=w;ctx.fillStyle=i?'#ffffff':'#ffe66b';crescent(ctx,f.x,f.y,R*(.55+.4*ease(k)),a,a+1.5,R*.2*w+3);}
   ctx.strokeStyle='#e8e0c8';ctx.lineWidth=2;for(let i=0;i<10;i++){const a=i*TAU/10+k*5;ctx.globalAlpha=w*.7;ctx.beginPath();ctx.arc(f.x,f.y,R*(.8+k*.35),a,a+.25);ctx.stroke();}return;}
  const R=Math.hypot(f.tx-f.x,f.ty-f.y)*.9;ctx.globalAlpha=w;ctx.fillStyle='#fff';crescent(ctx,f.x,f.y,R,a0-.8+k*.5,a0+.8+k*.5,12*w+3);
  glowC(ctx,f.tx,f.ty,28,w,'255,240,150');ctx.fillStyle='#ffe66b';star(ctx,f.tx,f.ty,7+k*9);ctx.fillStyle='#fff';star(ctx,f.tx,f.ty,3+k*4);
  ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.lineCap='round';for(let i=-1;i<=1;i++){const a=a0+i*.5;ctx.beginPath();ctx.moveTo(f.tx+Math.cos(a)*(14+k*10),f.ty+Math.sin(a)*(14+k*10));ctx.lineTo(f.tx+Math.cos(a)*(22+k*18),f.ty+Math.sin(a)*(22+k*18));ctx.stroke();}
  ctx.font='900 15px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#3a2a00';ctx.lineWidth=3;ctx.strokeText('얍!',f.tx,f.ty-20-k*10);ctx.fillStyle='#fff';ctx.fillText('얍!',f.tx,f.ty-20-k*10);},
 // Steam iron: puffs run from the shop along the chain. Special: bigger violet swirls.
 laundry(ctx,f,k){const pts=[[f.x,f.y],...f.chain],sp=f.special;
  for(let j=1;j<pts.length;j++){const [ax,ay]=pts[j-1],[bx,by]=pts[j],kk=clamp(k*2.2-(j-1)*.22,0,1);if(kk<=0)continue;
   ctx.fillStyle=sp?'#ead9ff':'#fff';for(let i=0;i<5;i++){const u=Math.min(1,kk*1.4)*(i+1)/5;ctx.globalAlpha=.5*(1-kk);dot(ctx,ax+(bx-ax)*u,ay+(by-ay)*u-Math.sin(u*Math.PI)*8,(sp?7:5)+kk*(6+i));}
   glowC(ctx,bx,by,sp?48:34,.7*(1-kk),sp?'225,200,255':'240,235,255');ctx.fillStyle='#fff';for(let i=0;i<5;i++){const a=i*TAU/5+j;ctx.globalAlpha=.75*(1-kk);dot(ctx,bx+Math.cos(a)*kk*(sp?18:12),by+Math.sin(a)*kk*(sp?18:12)-kk*14,(sp?9:7)+kk*9);}
   if(sp){ctx.globalAlpha=1-kk;ctx.strokeStyle='#c9a0ff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(bx,by,10+kk*22,kk*8,kk*8+4.2);ctx.stroke();}}},
 poof(ctx,f,k){const big=f.big,n=big?22:9,spd=big?90:34,w=1-k,e2=ease(k);glowC(ctx,f.x,f.y,(big?130:44)*(.5+k),w*.9,'255,245,220');
  ctx.fillStyle='#fff';for(let i=0;i<(big?8:4);i++){const a=i*TAU/(big?8:4)+.5,d=k*(big?52:20);ctx.globalAlpha=.32*w;dot(ctx,f.x+Math.cos(a)*d,f.y+Math.sin(a)*d-k*10,(big?18:9)*(.6+k));}
  for(let i=0;i<n;i++){const a=i*TAU/n+(i%2)*.4,d=e2*spd*(.6+(i%3)*.25),z=big?8:5.5;ctx.globalAlpha=w;ctx.fillStyle=i%3?f.color:'#fff';ctx.save();ctx.translate(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d+k*k*22-Math.sin(k*Math.PI)*8);ctx.rotate(a+k*6);ctx.fillRect(-z/2,-z/2,z,z*(.6+(i%2)*.4));ctx.restore();}
  ctx.globalAlpha=w;ctx.strokeStyle='#fff';ctx.lineWidth=(big?6:3)*w;ctx.beginPath();ctx.arc(f.x,f.y,e2*(big?95:26),0,TAU);ctx.stroke();
  if(big){ctx.strokeStyle='#ffe38a';ctx.lineWidth=3*w;ctx.beginPath();ctx.arc(f.x,f.y,e2*60,0,TAU);ctx.stroke();ctx.fillStyle='#fff8c4';for(let i=0;i<8;i++){const a=i*TAU/8+k*2;star(ctx,f.x+Math.cos(a)*e2*110,f.y+Math.sin(a)*e2*110,7*w+1);}
   ctx.globalCompositeOperation='lighter';ctx.fillStyle='#fff3c4';for(let i=0;i<10;i++){const a=i*TAU/10+.2;ctx.globalAlpha=.25*w;ctx.beginPath();ctx.moveTo(f.x,f.y);ctx.lineTo(f.x+Math.cos(a-.05)*150*e2,f.y+Math.sin(a-.05)*150*e2);ctx.lineTo(f.x+Math.cos(a+.05)*150*e2,f.y+Math.sin(a+.05)*150*e2);ctx.closePath();ctx.fill();}}},
 coin(ctx,f,k){const pop=k<.15?.6+k/.15*.6:1.2-Math.min(.2,k-.15);ctx.globalAlpha=1-k*k*k;ctx.translate(f.x,f.y-ease(k)*34-4);ctx.scale(pop,pop);glowC(ctx,-14,0,15,.6,'255,215,90');ctx.fillStyle='#b8860b';dot(ctx,-14,1.2,7);ctx.fillStyle='#ffd24a';dot(ctx,-14,0,7);ctx.fillStyle='#fff3a8';dot(ctx,-16.5,-2.5,1.8);
  ctx.fillStyle='#b8860b';ctx.font='bold 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('₩',-14,.5);ctx.font='900 15px sans-serif';ctx.textAlign='left';ctx.strokeStyle='#3a2a00';ctx.lineWidth=3;ctx.strokeText('+'+f.v,-5,1);ctx.fillStyle='#ffe38a';ctx.fillText('+'+f.v,-5,1);},
 callout(ctx,f,k){const pop=k<.15?k/.15*1.25:k<.25?1.25-(k-.15)*2.5:1,y=f.y-k*22;ctx.globalAlpha=k>.7?1-(k-.7)/.3:1;ctx.translate(f.x,y);ctx.scale(pop,pop);ctx.font='900 17px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';const w=ctx.measureText(f.text).width+18;
  ctx.fillStyle='#14181fdd';rr(ctx,-w/2,-13,w,26,13);ctx.fill();ctx.strokeStyle=f.color;ctx.lineWidth=2.5;ctx.stroke();ctx.fillStyle='#fff8dc';ctx.fillText(f.text,0,1);},
 party(ctx,f,k){ctx.globalAlpha=(1-k)*.35;ctx.fillStyle='#ffd24a';rr(ctx,f.x-S*1.5+4,f.y-S*1.5+4,S*3-8,S*3-8,14);ctx.fill();ctx.globalAlpha=1-k;const cols=['#ff5a6e','#ffd24a','#4fc3f7','#7ee07e','#fff'];for(let i=0;i<22;i++){const a=i*TAU/22+hash(i,7),d=k*(50+hash(i,3)*70);ctx.fillStyle=cols[i%5];ctx.save();ctx.translate(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d-Math.sin(k*Math.PI)*26+k*k*30);ctx.rotate(a+k*9);ctx.fillRect(-3,-1.5,6,3);ctx.restore();}},
 sk_megaphone(ctx,f,k){ctx.lineWidth=7;for(let i=0;i<4;i++){const kk=clamp(k*1.5-i*.16,0,1);if(kk<=0||kk>=1)continue;ctx.globalAlpha=(1-kk)*.8;ctx.strokeStyle=i%2?'#fff3c4':'#ffd24a';ctx.beginPath();ctx.arc(f.x,f.y,kk*1150,0,TAU);ctx.stroke();}
  ctx.globalAlpha=1-k;ctx.fillStyle='#fff3c4';ctx.font='900 26px sans-serif';ctx.textAlign='center';for(let i=0;i<9;i++){const a=-Math.PI*(.08+i/8*.84),d=60+k*(220+hash(i,5)*380);ctx.fillText(i%2?'♪':'♬',f.x+Math.cos(a)*d,f.y+Math.sin(a)*d);}},
 sk_hydrant(ctx,f,k){const q=clamp(k/.25,0,1),p=clamp((k-.2)/.8,0,1);glow(ctx,f.x,f.y,f.r*1.5,.9*(1-k),true);ctx.globalAlpha=.42*(1-p);ctx.fillStyle='#6fc8ff';ctx.beginPath();ctx.arc(f.x,f.y,f.r*q,0,TAU);ctx.fill();
  ctx.globalAlpha=1-p;ctx.strokeStyle='#e9f9ff';ctx.lineWidth=6*(1-p)+1;ctx.beginPath();ctx.arc(f.x,f.y,f.r*(.35+.65*q),0,TAU);ctx.stroke();ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(f.x,f.y,f.r*(.15+.6*p),0,TAU);ctx.stroke();
  ctx.fillStyle='#dff6ff';for(let i=0;i<26;i++){const a=i*TAU/26+hash(i,9),d=f.r*(.2+k*(.7+hash(i,2)*.7)),h=Math.sin(k*Math.PI)*(30+hash(i,4)*50);ctx.beginPath();ctx.arc(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d*.8-h,2+hash(i,6)*4*(1-k),0,TAU);ctx.fill();}
  if(k<.5){const jk=1-k/.5;ctx.globalAlpha=jk;const jg=ctx.createLinearGradient(0,f.y-260,0,f.y);jg.addColorStop(0,'#bfe9ff00');jg.addColorStop(1,'#e9f9ff');ctx.fillStyle=jg;ctx.beginPath();ctx.moveTo(f.x-10,f.y-260);ctx.lineTo(f.x+10,f.y-260);ctx.lineTo(f.x+26*jk+6,f.y);ctx.lineTo(f.x-26*jk-6,f.y);ctx.closePath();ctx.fill();}},
 sk_delivery(ctx,f,k){ctx.globalAlpha=(1-k)*.9;ctx.strokeStyle='#ff9c4a';ctx.lineWidth=8*(1-k)+2;ctx.beginPath();ctx.arc(f.x,f.y,k*1100,0,TAU);ctx.stroke();ctx.lineWidth=4;ctx.lineCap='round';ctx.strokeStyle='#ffe0a8';for(let i=0;i<14;i++){const y=hash(i,21)*C.ROWS*S,x=-200+((k*1.6+hash(i,8))%1)*(C.COLS*S+400);ctx.globalAlpha=(1-k)*.7;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+90+hash(i,2)*80,y);ctx.stroke();}},
};
// While the delivery skill runs, every shop gets rising speed chevrons.
A.haste=function(ctx,g,t){ctx.save();ctx.lineCap='round';ctx.lineJoin='round';for(const s of g.shops){if(s.type==='chicken')continue;const x=(s.c+.5)*S,y=s.r*S;glow(ctx,x,y+S*.5,48,.35);for(let i=0;i<2;i++){const k=(t*1.8+i*.5+s.id*.21)%1;ctx.globalAlpha=1-k;ctx.strokeStyle=i?'#ffe0a8':'#ff9c4a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x-9,y+10-k*24);ctx.lineTo(x,y+2-k*24);ctx.lineTo(x+9,y+10-k*24);ctx.stroke();}}ctx.restore();};
window.TownArt=A;
})();
