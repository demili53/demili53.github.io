'use strict';
// 학익진 디펜스 — procedural art: top-down sea, islands, allied ships that grow with upgrades, enemy fleets, shots,
// particles and general portraits. Browser: window.NavyArt. Code drawing is the base; unit pictures and effect sprites
// generated with ComfyUI (FLUX.2 dev, see assets/games/navy-defense/units/CREDITS.md) go on top when they load.
// Visual state only lives here (particles, trails, muzzle flashes); rules stay in navy-core.js.
(function(){
const C=window.NavyCore;
const CELL=40,W=C.COLS*CELL,H=C.ROWS*CELL;
function hash(n){n=(n^61)^(n>>>16);n=n+(n<<3);n^=n>>>4;n=Math.imul(n,0x27d4eb2d);n^=n>>>15;return n>>>0;}
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}
const rnd=(a,b)=>a+Math.random()*(b-a);
const dot=(g,x,y,r)=>{g.beginPath();g.arc(x,y,r,0,7);g.fill();};

// ---------- static sea + islands (cached per game) ----------
let bgCache=null,bgKey='';
function background(game){
 const key=game.seed+':'+game.diffIndex+':'+game.island.map(r=>r.map(Number).join('')).join('');if(bgCache&&bgKey===key)return bgCache;
 const cv=document.createElement('canvas');cv.width=W*2;cv.height=H*2;let g=cv.getContext('2d');g.scale(2,2);
 const my=C.MID*CELL;
 // enemy sea: deep and cold, darker toward the horizon; allied formation: warm shallow teal
 let gr=g.createLinearGradient(0,0,0,my);gr.addColorStop(0,'#0c1a30');gr.addColorStop(.6,'#14304f');gr.addColorStop(1,'#1b4466');g.fillStyle=gr;g.fillRect(0,0,W,my);
 gr=g.createLinearGradient(0,my,0,H);gr.addColorStop(0,'#1c5a70');gr.addColorStop(1,'#2a7a7c');g.fillStyle=gr;g.fillRect(0,my,W,H-my);
 // soft swells
 for(let i=0;i<140;i++){const h=hash(i*977+game.seed),x=h%W,y=(h>>>10)%H,w=20+(h>>>4)%60;g.fillStyle=y<my?'rgba(120,170,230,.035)':'rgba(170,240,230,.045)';g.beginPath();g.ellipse(x,y,w,3+(h>>>20)%4,0,0,7);g.fill();}
 for(let i=0;i<600;i++){const h=hash(i*31+game.seed),x=h%W,y=(h>>>9)%H;g.fillStyle=y<my?'#ffffff07':'#ffffff0a';g.fillRect(x,y,2+(h>>>20)%5,1);}
 // grid: faint at sea, clearer in our formation where ships are placed
 g.lineWidth=1;for(let c=1;c<C.COLS;c++){g.strokeStyle='#ffffff08';g.beginPath();g.moveTo(c*CELL+.5,0);g.lineTo(c*CELL+.5,my);g.stroke();g.strokeStyle='#ffffff12';g.beginPath();g.moveTo(c*CELL+.5,my);g.lineTo(c*CELL+.5,H);g.stroke();}
 for(let r=1;r<C.ROWS;r++){g.strokeStyle=r<=C.MID?'#ffffff08':'#ffffff12';g.beginPath();g.moveTo(0,r*CELL+.5);g.lineTo(W,r*CELL+.5);g.stroke();}
 // everything from here on (islands, rope line, wall) goes on a transparent layer drawn above the moving water texture
 const ic=document.createElement('canvas');ic.width=W*2;ic.height=H*2;g=ic.getContext('2d');g.scale(2,2);cv.top=ic;
 // islands
 const isl=(c,r)=>c>=0&&c<C.COLS&&r>=0&&r<C.ROWS&&game.island[r][c];
 const blob=(c,r,pad,fn)=>{const x=c*CELL,y=r*CELL,L=isl(c-1,r),R=isl(c+1,r),U=isl(c,r-1),D=isl(c,r+1);rr(g,x+pad-(L?pad+2:0),y+pad-(U?pad+2:0),CELL-2*pad+(L?pad+2:0)+(R?pad+2:0),CELL-2*pad+(U?pad+2:0)+(D?pad+2:0),Math.max(4,14-pad*.4));fn();};
 const each=f=>{for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++)if(isl(c,r))f(c,r);};
 // Every layer is drawn as one joined shape (each cell reaches into its island neighbours), so multi-cell islands have no seams.
 const layer=(pad,fill,dx=0,dy=0)=>{g.save();g.translate(dx,dy);g.fillStyle=fill;each((c,r)=>blob(c,r,pad,()=>g.fill()));g.restore();};
 const shallowFill=(a)=>{const lg=g.createLinearGradient(0,0,0,H);lg.addColorStop(0,`rgba(90,190,200,${a})`);lg.addColorStop(1,`rgba(140,235,215,${a})`);return lg;};
 g.save();g.filter='blur(5px)';layer(-9,shallowFill(.32));g.restore();                                                  // shallows
 layer(-4,shallowFill(.3));
 layer(1,'rgba(0,0,0,.28)',2,3);                                                                                         // cast shadow
 layer(2,'#e6d39d');layer(4,'#d8c287',0,1);layer(3.5,'#ecdcaa');                                                       // sand with a wet edge
 layer(6,'#7d6a45',0,2);                                                                                                 // cliff edge
 // reef rocks in the shallows next to the beaches
 each((c,r)=>{const h=hash(c*211+r*97+game.seed*3);for(let k=0;k<2;k++){const hh=hash(h+k*7);if(hh%3)continue;const an=(hh%628)/100,d=24+(hh>>>9)%6,rx=c*CELL+20+Math.cos(an)*d,ry=r*CELL+20+Math.sin(an)*d;if(isl(Math.floor(rx/CELL),Math.floor(ry/CELL)))continue;g.fillStyle='#00000030';g.beginPath();g.ellipse(rx+1,ry+1.5,3.4,2.2,0,0,7);g.fill();g.fillStyle='#6f7a72';g.beginPath();g.ellipse(rx,ry,3,2,0,0,7);g.fill();g.fillStyle='#a3b0a6';g.beginPath();g.ellipse(rx-.8,ry-.6,1.4,.8,0,0,7);g.fill();g.strokeStyle='#ffffff55';g.lineWidth=.6;g.beginPath();g.arc(rx,ry,4.5,3.6,5.6);g.stroke();}});
 {const gg=g.createLinearGradient(0,0,W,H);gg.addColorStop(0,'#7fb55b');gg.addColorStop(1,'#4b7a3a');layer(6,gg);}
 g.save();g.globalAlpha=.25;layer(10,'#a6d77c',-1,-1);g.restore();                                                     // sunlit top
 each((c,r)=>{const x=c*CELL,y=r*CELL,h=hash(c*97+r*131+game.seed);
  // grass tufts and texture
  for(let k=0;k<5;k++){const tx=x+9+((h>>>(k*3))%22),ty=y+9+((h>>>(k*4+2))%22);g.fillStyle=k%2?'#8cc067':'#3f6c31';g.fillRect(tx,ty,2,1.5);}
  if(h%4===0){g.fillStyle='#00000030';g.beginPath();g.ellipse(x+14+(h>>4)%12,y+28,7,3,0,0,7);g.fill();g.fillStyle='#8d8679';g.beginPath();g.ellipse(x+13+(h>>4)%12,y+25,6,4.5,0,0,7);g.fill();g.fillStyle='#b4ada0';g.beginPath();g.ellipse(x+12+(h>>4)%12,y+23.5,3,2,0,0,7);g.fill();}
  if(h%9===1){// a tiny straw-roof hut
   g.fillStyle='#00000035';g.fillRect(x+15,y+19,13,8);g.fillStyle='#d8c08a';g.fillRect(x+13,y+16,12,8);g.fillStyle='#a07838';g.beginPath();g.moveTo(x+11,y+17);g.lineTo(x+19,y+10);g.lineTo(x+27,y+17);g.closePath();g.fill();g.fillStyle='#5a3d1c';g.fillRect(x+18,y+19,3,5);}
  const trees=h%9===1?1:1+(h>>>8)%3;
  for(let k=0;k<trees;k++){const tx=x+10+((h>>>(k*5))%20),ty=y+12+((h>>>(k*7+3))%15);
   g.fillStyle='#00000038';g.beginPath();g.ellipse(tx+3,ty+5,6,2.5,0,0,7);g.fill();
   g.fillStyle='#5b3b20';g.fillRect(tx-.8,ty,1.6,5);
   for(const [dy,w,col] of [[0,7,'#2b5a2c'],[-4,5.5,'#367036'],[-8,3.8,'#46883f']]){g.fillStyle=col;g.beginPath();g.moveTo(tx,ty+dy-7);g.lineTo(tx+w,ty+dy+2);g.lineTo(tx-w,ty+dy+2);g.closePath();g.fill();}
   g.fillStyle='#ffffff22';g.beginPath();g.moveTo(tx,ty-15);g.lineTo(tx-2,ty-10);g.lineTo(tx,ty-10);g.closePath();g.fill();}
 });
 // center line: rope with red and white floats
 g.strokeStyle='#e9d6a3';g.lineWidth=1.6;g.setLineDash([8,5]);g.beginPath();g.moveTo(0,my);g.lineTo(W,my);g.stroke();g.setLineDash([]);
 for(let x=20,i=0;x<W;x+=40,i++){g.fillStyle='#00000040';g.beginPath();g.arc(x+1,my+2,4.6,0,7);g.fill();g.fillStyle=i%2?'#f3efe4':'#d9503f';g.beginPath();g.arc(x,my,4.2,0,7);g.fill();g.fillStyle='#fff9';g.beginPath();g.arc(x-1.4,my-1.4,1.5,0,7);g.fill();}
 const tag=(text,y,col,bg)=>{g.font='bold 10px system-ui,sans-serif';const w=g.measureText(text).width+12;g.fillStyle=bg;rr(g,4,y-9,w,14,7);g.fill();g.fillStyle=col;g.textAlign='left';g.fillText(text,10,y+1.5);};
 tag('▲ 적 해역',my-11,'#ffb4a6','#3a141499');tag('▼ 아군 진형',my+13,'#b9fff0','#0b3a3a99');
 // stone harbor wall at the bottom edge (the base)
 g.fillStyle='#00000045';g.fillRect(0,H-9,W,9);g.fillStyle='#8b8172';g.fillRect(0,H-6,W,6);
 for(let x=0;x<W;x+=12){g.fillStyle=(x/12)%2?'#a39886':'#958a79';g.fillRect(x+1,H-5.5,10,5);}
 g.fillStyle='#ffd27a88';g.fillRect(0,H-7,W,1.2);
 // animated foam ring that hugs each island (outline only)
 const fc=document.createElement('canvas');fc.width=W*2;fc.height=H*2;const f=fc.getContext('2d');f.scale(2,2);
 f.strokeStyle='#ffffff';f.lineWidth=1.6;each((c,r)=>{const x=c*CELL,y=r*CELL,L=isl(c-1,r),R=isl(c+1,r),U=isl(c,r-1),D=isl(c,r+1),p=-2;rr(f,x+p-(L?p+2:0),y+p-(U?p+2:0),CELL-2*p+(L?p+2:0)+(R?p+2:0),CELL-2*p+(U?p+2:0)+(D?p+2:0),15);f.stroke();});
 f.globalCompositeOperation='destination-out';each((c,r)=>{const x=c*CELL,y=r*CELL,L=isl(c-1,r),R=isl(c+1,r),U=isl(c,r-1),D=isl(c,r+1),p=0;rr(f,x+p-(L?p+2:0),y+p-(U?p+2:0),CELL-2*p+(L?p+2:0)+(R?p+2:0),CELL-2*p+(U?p+2:0)+(D?p+2:0),14);f.fill();});
 cv.foam=fc;
 bgCache=cv;bgKey=key;return cv;
}

// ---------- allied ships ----------
// Hull points bow up. x,y = top-left px, size = cells tall. opt: down, flash, fire (muzzle flash 0..1), ghost.
function pennant(g,x,y,len,col,t,dir=1){g.fillStyle=col;g.beginPath();g.moveTo(x,y);for(let i=0;i<=6;i++){const k=i/6;g.lineTo(x+dir*len*k,y+Math.sin(t*6+k*4)*1.6*k-1.5*(1-k));}for(let i=6;i>=0;i--){const k=i/6;g.lineTo(x+dir*len*k,y+3.5*(1-k*.6)+Math.sin(t*6+k*4)*1.6*k);}g.closePath();g.fill();}
function mast(g,x,y,t,col){g.fillStyle='#4a2f1a';g.beginPath();g.arc(x,y,2,0,7);g.fill();pennant(g,x,y-1,9,col,t,1);}
function sail(g,cx,cy,hw,t,trim){
 const bulge=Math.sin(t*1.3)*1.2;
 g.fillStyle='#00000030';g.beginPath();g.ellipse(cx+2,cy+3,hw,3,0,0,7);g.fill();
 g.fillStyle='#4a2f1a';g.fillRect(cx-hw-1,cy-1.5,hw*2+2,3);
 const s=g.createLinearGradient(0,cy-9,0,cy+3);s.addColorStop(0,'#fff8e6');s.addColorStop(1,'#d8c9a2');g.fillStyle=s;
 g.beginPath();g.moveTo(cx-hw,cy);g.quadraticCurveTo(cx,cy-10-bulge,cx+hw,cy);g.lineTo(cx+hw-2,cy+3);g.quadraticCurveTo(cx,cy-6-bulge,cx-hw+2,cy+3);g.closePath();g.fill();
 {const sg=g.createLinearGradient(cx-hw,0,cx+hw,0);sg.addColorStop(0,'#ffffff00');sg.addColorStop(.55,'#00000008');sg.addColorStop(1,'#00000034');g.fillStyle=sg;g.beginPath();g.moveTo(cx-hw,cy);g.quadraticCurveTo(cx,cy-10-bulge,cx+hw,cy);g.lineTo(cx+hw-2,cy+3);g.quadraticCurveTo(cx,cy-6-bulge,cx-hw+2,cy+3);g.closePath();g.fill();}
 g.save();g.beginPath();g.moveTo(cx-hw,cy);g.quadraticCurveTo(cx,cy-10-bulge,cx+hw,cy);g.lineTo(cx+hw-2,cy+3);g.quadraticCurveTo(cx,cy-6-bulge,cx-hw+2,cy+3);g.closePath();g.clip();g.strokeStyle='#8a7a5a22';g.lineWidth=.5;for(let xx=cx-hw;xx<cx+hw;xx+=1.6){g.beginPath();g.moveTo(xx,cy-12);g.lineTo(xx,cy+4);g.stroke();}for(let yy=cy-12;yy<cy+4;yy+=1.6){g.beginPath();g.moveTo(cx-hw,yy);g.lineTo(cx+hw,yy);g.stroke();}g.restore();
 g.strokeStyle='#ffffff66';g.lineWidth=.7;g.beginPath();g.moveTo(cx-hw+2,cy-.6);g.quadraticCurveTo(cx-hw*.4,cy-8.6-bulge,cx,cy-9.6-bulge);g.stroke();
 g.strokeStyle=trim||'#b8432c';g.lineWidth=1.2;g.beginPath();g.moveTo(cx-hw+3,cy-1);g.quadraticCurveTo(cx,cy-9-bulge,cx+hw-3,cy-1);g.stroke();
 g.strokeStyle='#00000022';g.lineWidth=.8;for(let k=-2;k<=2;k++){g.beginPath();g.moveTo(cx+k*hw/3,cy+2);g.lineTo(cx+k*hw/3.4,cy-7-bulge);g.stroke();}
}
// ---------- generated unit pictures (ComfyUI, see assets/games/navy-defense/units/CREDITS.md) ----------
// Each picture loads on first use; until it has loaded (or if it fails) the code drawing is used instead.
const UNIT_DIR='/assets/games/navy-defense/units/',IMG={};
function img(key){let e=IMG[key];if(!e){e=IMG[key]={ok:false,fail:false,el:new Image(),tint:null};e.el.decoding='async';e.el.onload=()=>{e.ok=true;if(key.startsWith('gen_'))chipCache.delete(key.slice(4));clearTimeout(img.t);img.t=setTimeout(()=>window.dispatchEvent(new Event('navy-img')),120);};e.el.onerror=()=>{e.fail=true;};e.el.src=UNIT_DIR+key+'.png';}return e.ok?e:null;}
function tinted(e,col){e.tint=e.tint||{};if(!e.tint[col]){const c=document.createElement('canvas');c.width=e.el.naturalWidth;c.height=e.el.naturalHeight;const g=c.getContext('2d');g.drawImage(e.el,0,0);g.globalCompositeOperation='source-atop';g.fillStyle=col;g.fillRect(0,0,c.width,c.height);e.tint[col]=c;}return e.tint[col];}
function fitRect(e,bw,bh){const r=Math.min(bw/e.el.naturalWidth,bh/e.el.naturalHeight);return[e.el.naturalWidth*r,e.el.naturalHeight*r];}
// damage look: the unit picture multiplied by a generated charred-wood texture (fx_char), clipped to the picture's own shape
function burnt(e){if(e.burnt)return e.burnt;const tex=img('fx_char');if(!tex)return null;const c=document.createElement('canvas'),w=c.width=e.el.naturalWidth,h=c.height=e.el.naturalHeight,g=c.getContext('2d');g.drawImage(e.el,0,0);g.globalCompositeOperation='multiply';g.globalAlpha=.7;const ts=Math.max(w,h);g.drawImage(tex.el,(w-ts)/2,(h-ts)/2,ts,ts);g.globalCompositeOperation='destination-in';g.globalAlpha=1;g.drawImage(e.el,0,0);return e.burnt=c;}
const hurtOf=(hp,max)=>Math.max(0,Math.min(1,(.65-hp/Math.max(1,max))/.5));
// generated effect sprites (FLUX.2). Glowing ones are drawn additively; code particles stay as the backup and the garnish.
const FX_ADD={muzzle:1,boom0:1,boom1:1,boom2:1,fire:1,hakik:1,cheonja:1,bigyeok:1,shield:1,heal:1,stun:1,shock:1};
const FX_KEYS=[...Object.keys(FX_ADD),'boom3','smoke','splash','debris','chain','char'];
const fxi=n=>img('fx_'+n);
function drawFx(g,n,x,y,w,rot,alpha){const e=fxi(n);if(!e||alpha<=0)return false;const h=w*e.el.naturalHeight/e.el.naturalWidth;g.save();g.globalAlpha=Math.min(1,alpha);if(FX_ADD[n])g.globalCompositeOperation='lighter';g.translate(x,y);if(rot)g.rotate(rot);g.drawImage(e.el,-w/2,-h/2,w,h);g.restore();return true;}
const SPR_MAX=64;
function sprite(st,n,x,y,size,o={}){const key=o.seq?o.seq[0]:n;if(!fxi(key)||(st.nSpr||0)>=(st.lite?20:SPR_MAX)||(o.extra&&st.lite))return;st.nSpr=(st.nSpr||0)+1;const delay=o.delay||0,life=o.life||.5;st.parts.push(Object.assign({kind:'spr',n,x,y,size,t:0,vx:0,vy:0,rot:0,vr:0,s0:.8,s1:1.15,alpha:1},o,{delay,life,dur:delay+life}));}
function drawSpr(g,p){if(p.t<p.delay)return;const k=Math.min(1,(p.t-p.delay)/p.life),n=p.seq?p.seq[Math.min(p.seq.length-1,Math.floor(k*p.seq.length))]:p.n;
 const a=p.alpha*(k<.1?k/.1:Math.pow(1-(k-.1)/.9,.8)),sc=p.s0+(p.s1-p.s0)*(1-(1-k)*(1-k));drawFx(g,n,p.x,p.y,p.size*sc,p.rot+p.vr*p.t,a);}
function shipImage(g,x,y,cols,rows,e,t,opt){const bw=cols*CELL,bh=rows*CELL,[w,h]=fitRect(e,bw*1.08,bh-2),cx=x+bw/2,cy=y+bh/2;
 g.save();if(!opt.ghost&&!opt.still)g.translate(0,Math.sin(t*1.7)*.7);if(opt.down){g.translate(cx,cy);g.rotate(.08);g.translate(-cx,-cy);g.globalAlpha=.55;}if(opt.ghost)g.globalAlpha=.55;
 g.fillStyle='#00000038';g.beginPath();g.ellipse(cx+3,cy+4,w*.42,h*.48,0,0,7);g.fill();
 g.fillStyle='#ffffff1c';g.beginPath();g.ellipse(cx,cy+h/2,w*.4+Math.sin(t*2),5,0,0,7);g.fill();
 g.drawImage(e.el,cx-w/2,cy-h/2,w,h);
 {const hb=opt.hurt||0,bt=hb>0&&burnt(e);if(bt){g.globalAlpha=(opt.down?.7:.85)*Math.min(1,hb);g.drawImage(bt,cx-w/2,cy-h/2,w,h);}if(opt.down){g.globalAlpha=bt?.18:.35;g.drawImage(tinted(e,'#20242a'),cx-w/2,cy-h/2,w,h);}}
 if(opt.flash>0){g.globalAlpha=Math.min(1,opt.flash*5)*.55;g.drawImage(tinted(e,'#ff4b3b'),cx-w/2,cy-h/2,w,h);}
 if(opt.fire>0){const a=opt.fire;g.globalAlpha=1;for(const sd of [-1,1])for(let k=0;k<rows+1;k++){const fy=cy-h*.3+k*(h*.6/Math.max(1,rows)),fx=cx+sd*(w*.42);g.fillStyle=`rgba(255,200,90,${a})`;dot(g,fx+sd*3,fy,2+4*a);g.fillStyle=`rgba(255,255,220,${a})`;dot(g,fx+sd*3,fy,1+1.6*a);}}
 g.restore();}
// v2: a ship type picks its hull style and extras; the footprint can be 1 or 2 cells wide.
const STYLE={sahu:[1],hyeop:[2],bangpae:[2,'shield'],somaeng:[2,'gun'],bigeodo:[2,'hook'],chang:[2,'ram'],pojak:[2,'net'],
 daemaeng:[3,'rocket'],nu:[3,'tower'],geom:[2,'blade'],hwagong:[2,'fire'],jungbang:[3,'shield'],byeong:[3,'flag'],
 panok:[3],tongje:[3,'flag'],bigyeok:[3,'tower'],gwiseon:[4],geobuk:[4,'fort'],yunseon:[3,'wheel'],myeongnyang:[3,'chain'],susong:[3,'supply']};
function shipArt(g,x,y,type,parts,t,opt={}){const S=C.SHIPS[type],[cols,rows]=C.SIZE[S.tier],st=STYLE[type]||[2];
 if(!opt.code){const e=img('ship_'+type);if(e){shipImage(g,x,y,cols,rows,e,t,opt);return;}}
 allyShip(g,x,y,rows,parts,t,{...opt,cols,style:st[0],extra:st[1],hasRam:S.ram>0,hasCannon:S.cannon>0,hasArcher:S.archer>0});}
function allyShip(g,x,y,size,parts,t,opt={}){
 const wc=opt.cols||1,style=opt.style||size,w=CELL*wc,h=size*CELL,cx=x+w/2,top=y+3,bot=y+h-3,hw=wc===2?(size>=3?30:27):size===1?11:size===2?13:size===3?16:17;
 parts={deck:1,cannon:1,archer:1,ram:1,oar:1,...parts};
 g.save();
 if(!opt.ghost&&!opt.still)g.translate(0,Math.sin(t*1.7)*.7);   // gentle bob on the swell
 if(opt.down){g.translate(cx,y+h/2);g.rotate(.08);g.translate(-cx,-(y+h/2));g.globalAlpha=.6;}
 if(opt.ghost)g.globalAlpha=.55;
 // shadow + wake foam
 g.fillStyle='#00000038';g.beginPath();g.ellipse(cx+3,y+h/2+4,hw+2,h/2-1,0,0,7);g.fill();
 g.fillStyle='#ffffff1c';g.beginPath();g.ellipse(cx,bot+1,hw+4+Math.sin(t*2)*1,5,0,0,7);g.fill();
 g.strokeStyle='#ffffff26';g.lineWidth=1;g.beginPath();g.moveTo(cx-6,top-2);g.quadraticCurveTo(cx-hw-6,top+6,cx-hw-8,top+14);g.moveTo(cx+6,top-2);g.quadraticCurveTo(cx+hw+6,top+6,cx+hw+8,top+14);g.stroke();
 // oars (count/length grow with oar level, they row in rhythm)
 const oars=Math.min(2+parts.oar+size,11),ol=5+parts.oar*1.6;g.strokeStyle='#e0bd84';g.lineWidth=1.5;g.lineCap='round';
 for(let i=0;i<oars;i++){const oy=top+h*.28+(bot-top-h*.38)*(oars===1?.5:i/(oars-1)),ph=Math.sin(t*(4+parts.oar*.6)+i*.5),sw=ph*3;
  g.beginPath();g.moveTo(cx-hw+2,oy);g.lineTo(cx-hw-ol,oy+sw);g.moveTo(cx+hw-2,oy);g.lineTo(cx+hw+ol,oy+sw);g.stroke();
  if(ph>.85){g.fillStyle='#ffffff40';g.beginPath();g.arc(cx-hw-ol,oy+sw,1.6,0,7);g.arc(cx+hw+ol,oy+sw,1.6,0,7);g.fill();}}
 g.lineCap='butt';
 // hull: dark keel, planked deck that darkens with deck level
 const deckCol=['#a8774a','#9a6a3d','#8b5e37','#7c5332','#6d4a2f','#5f412d'][Math.min(5,parts.deck)];
 const hull=(inset)=>{g.beginPath();g.moveTo(cx,top-2+inset);g.bezierCurveTo(cx+hw+2-inset,top+10,cx+hw+1-inset,bot-8,cx+hw-3-inset,bot-inset*.5);g.lineTo(cx-hw+3+inset,bot-inset*.5);g.bezierCurveTo(cx-hw-1+inset,bot-8,cx-hw-2+inset,top+10,cx,top-2+inset);};
 g.fillStyle='#2f1d12';hull(0);g.fill();
 const dg=g.createLinearGradient(cx-hw,0,cx+hw,0);dg.addColorStop(0,deckCol);dg.addColorStop(.5,'#c89a62');dg.addColorStop(1,deckCol);g.fillStyle=dg;hull(3);g.fill();
 g.strokeStyle='#00000028';g.lineWidth=.8;for(let xx=cx-hw+6;xx<cx+hw-4;xx+=3.5){g.beginPath();g.moveTo(xx,top+8);g.lineTo(xx,bot-4);g.stroke();}
 // wood grain: knots and darker seams along the planks
 {let h=(Math.floor(x)*73+Math.floor(y)*151)>>>0;for(let k=0;k<3+size*2;k++){h=(h*1103515245+12345)>>>0;const kx=cx-hw+6+(h%1000)/1000*(hw*2-12),ky=top+10+((h>>>10)%1000)/1000*(bot-top-16);g.fillStyle='#00000026';g.beginPath();g.ellipse(kx,ky,1.6,.9,0,0,7);g.fill();g.strokeStyle='#0000001a';g.lineWidth=.5;g.beginPath();g.ellipse(kx,ky,3,1.6,0,0,7);g.stroke();}}
 // volume: lit port side, shaded starboard, cross beams
 {const vg=g.createLinearGradient(cx-hw,0,cx+hw,0);vg.addColorStop(0,'#ffffff24');vg.addColorStop(.5,'#ffffff00');vg.addColorStop(1,'#00000036');g.fillStyle=vg;hull(3);g.fill();}
 g.strokeStyle='#0000001e';g.lineWidth=.9;for(let yy=top+14;yy<bot-6;yy+=9){g.beginPath();g.moveTo(cx-hw+4,yy);g.lineTo(cx+hw-4,yy);g.stroke();}
 // red lacquered gunwale + iron bands from deck level
 g.strokeStyle='#8e2a1f';g.lineWidth=1.4;hull(2);g.stroke();g.strokeStyle='#f1c27a55';g.lineWidth=.6;hull(1.2);g.stroke();
 if(parts.deck>=3){g.strokeStyle='#c6d0d6';g.lineWidth=1.4;for(let k=0;k<parts.deck-2;k++){const yy=top+h*(.3+k*.17);g.beginPath();g.moveTo(cx-hw+3,yy);g.lineTo(cx+hw-3,yy);g.stroke();g.fillStyle='#e9eef1';g.beginPath();g.arc(cx-hw+4,yy,1,0,7);g.arc(cx+hw-4,yy,1,0,7);g.fill();}}
 // rowers along both gunwales (open-deck ships only)
 if(style<4)for(let i=0;i<oars;i++){const oy=top+h*.28+(bot-top-h*.38)*(oars===1?.5:i/(oars-1));for(const sx of [cx-hw+4.2,cx+hw-4.2]){g.fillStyle='#00000040';dot(g,sx+.4,oy+.5,1.5);g.fillStyle='#e8c39e';dot(g,sx,oy,1.3);g.fillStyle='#22201c';g.beginPath();g.arc(sx,oy-.3,1.35,Math.PI,0);g.fill();}}
 // cannons along the sides (count = cannon level), with muzzle flash
 const guns=opt.hasCannon===false?0:Math.min(parts.cannon+(wc-1)*2,size+2+wc);
 for(let i=0;i<guns;i++){const gy=top+h*.3+(bot-top-h*.4)*(guns===1?.5:i/(guns-1));g.fillStyle='#16161a';g.fillRect(cx-hw-3,gy-2,6,4);g.fillRect(cx+hw-3,gy-2,6,4);g.fillStyle='#4a4a54';g.fillRect(cx-hw-3,gy-2,6,1.2);g.fillRect(cx+hw-3,gy-2,6,1.2);g.fillStyle='#c9a648';g.fillRect(cx-hw+1.6,gy-2,1.2,4);g.fillRect(cx+hw-2.8,gy-2,1.2,4);
  if(opt.fire>0){const a=opt.fire,r=3+5*a;g.fillStyle=`rgba(255,200,90,${a})`;g.beginPath();g.arc(cx-hw-5,gy,r,0,7);g.arc(cx+hw+5,gy,r,0,7);g.fill();g.fillStyle=`rgba(255,255,220,${a})`;g.beginPath();g.arc(cx-hw-5,gy,r*.45,0,7);g.arc(cx+hw+5,gy,r*.45,0,7);g.fill();}}
 if(style===4){
  // turtle ship: plated roof, spikes, dragon head, stern banner
  const rg=g.createLinearGradient(cx-hw,0,cx+hw,0);rg.addColorStop(0,'#2f3a44');rg.addColorStop(.5,'#5d6e7b');rg.addColorStop(1,'#2f3a44');g.fillStyle=rg;rr(g,cx-hw+4,top+16,hw*2-8,bot-top-22,9);g.fill();g.fillStyle='#ffffff20';rr(g,cx-hw+6.5,top+19,4.5,bot-top-28,2.5);g.fill();g.fillStyle='#00000030';rr(g,cx+hw-10,top+19,4.5,bot-top-28,2.5);g.fill();
  g.strokeStyle='#8597a4';g.lineWidth=.9;for(let yy=top+21,row=0;yy<bot-9;yy+=7,row++)for(let xx=cx-hw+8+(row%2)*3.5;xx<cx+hw-6;xx+=7){g.beginPath();g.moveTo(xx,yy);g.lineTo(xx+3.5,yy-3);g.lineTo(xx+7,yy);g.lineTo(xx+3.5,yy+3);g.closePath();g.stroke();}
  g.fillStyle='#e6ecef';for(let yy=top+24;yy<bot-10;yy+=10)for(let xx=cx-hw+9;xx<cx+hw-7;xx+=7){g.beginPath();g.moveTo(xx,yy-2.2);g.lineTo(xx+1.2,yy+1);g.lineTo(xx-1.2,yy+1);g.closePath();g.fill();}
  g.strokeStyle='#1d252c';g.lineWidth=1.2;g.beginPath();g.moveTo(cx,top+18);g.lineTo(cx,bot-8);g.stroke();
  // dragon head
  g.fillStyle='#7a1a14';g.beginPath();g.moveTo(cx,top-11);g.quadraticCurveTo(cx+10,top+1,cx+7,top+15);g.lineTo(cx-7,top+15);g.quadraticCurveTo(cx-10,top+1,cx,top-11);g.fill();
  g.fillStyle='#c0392b';g.beginPath();g.moveTo(cx,top-9);g.quadraticCurveTo(cx+7,top+1,cx+5,top+13);g.lineTo(cx-5,top+13);g.quadraticCurveTo(cx-7,top+1,cx,top-9);g.fill();
  g.fillStyle='#f6d36b';g.beginPath();g.arc(cx-3.2,top,2,0,7);g.arc(cx+3.2,top,2,0,7);g.fill();g.fillStyle='#1a0d06';g.beginPath();g.arc(cx-3.2,top,.9,0,7);g.arc(cx+3.2,top,.9,0,7);g.fill();
  g.strokeStyle='#f0e0c0';g.lineWidth=1.2;g.beginPath();g.moveTo(cx-4,top-5);g.quadraticCurveTo(cx-8,top-9,cx-6,top-14);g.moveTo(cx+4,top-5);g.quadraticCurveTo(cx+8,top-9,cx+6,top-14);g.stroke();
  if(parts.cannon>=3)for(let k=0;k<3;k++){const p=((t*.9+k/3)%1);g.fillStyle=`rgba(220,220,220,${.35*(1-p)})`;g.beginPath();g.arc(cx+Math.sin(t*2+k)*3,top-12-p*14,3+p*4,0,7);g.fill();}
  pennant(g,cx,bot-5,10,'#c0392b',t,-1);
 }else if(style===3){
  // panokseon: two-storey castle deck with red railings, two masts, banners at the corners
  g.fillStyle='#b8834f';rr(g,cx-hw+5,top+16,hw*2-10,bot-top-27,4);g.fill();
  g.fillStyle='#8e2a1f';g.fillRect(cx-hw+5,top+16,hw*2-10,3.5);g.fillRect(cx-hw+5,bot-14,hw*2-10,3);
  g.fillStyle='#d9a868';rr(g,cx-hw+9,top+28,hw*2-18,bot-top-54,3);g.fill();
  g.strokeStyle='#5b3a22';g.lineWidth=1;for(let xx=cx-hw+8;xx<cx+hw-6;xx+=4){g.beginPath();g.moveTo(xx,top+16);g.lineTo(xx,top+20);g.stroke();}
  g.fillStyle='#2c4a8a';g.fillRect(cx-2,top+h*.5-4,4,8);
  sail(g,cx,top+h*.34,15*(wc===2?1.7:1),t);sail(g,cx,top+h*.68,12*(wc===2?1.7:1),t+1);
  mast(g,cx-hw+6,top+17,t,'#2f5fb3');mast(g,cx+hw-6,top+17,t+.5,'#c0392b');mast(g,cx-hw+6,bot-13,t+1,'#e8c547');mast(g,cx+hw-6,bot-13,t+1.5,'#2f8a4a');
 }else if(style===2){
  g.fillStyle='#b8834f';rr(g,cx-hw+5,top+h*.55,hw*2-10,15,3);g.fill();g.fillStyle='#8e2a1f';g.fillRect(cx-hw+5,top+h*.55,hw*2-10,2.5);
  sail(g,cx,top+h*.36,13,t);mast(g,cx,bot-7,t,'#2f5fb3');
 }else{
  g.fillStyle='#6b4a2a';g.fillRect(cx-1,top+12,2,12);pennant(g,cx,top+12,8,'#2f5fb3',t,1);
 }
 // gilded bow ornament from the two-cell ship up, stern lantern, deck sheen
 if(style>=2&&style<4){g.fillStyle='#8a6a1c';g.beginPath();g.moveTo(cx,top-1.4);g.lineTo(cx+3.2,top+6.4);g.lineTo(cx-3.2,top+6.4);g.closePath();g.fill();g.fillStyle='#f0c24a';g.beginPath();g.moveTo(cx,top);g.lineTo(cx+2.2,top+5.6);g.lineTo(cx-2.2,top+5.6);g.closePath();g.fill();g.fillStyle='#fff1b0';dot(g,cx-.5,top+3,.7);}
 {const lg=g.createRadialGradient(cx,bot-4,0,cx,bot-4,7);lg.addColorStop(0,'#ffd98acc');lg.addColorStop(1,'#ffd98a00');g.fillStyle=lg;dot(g,cx,bot-4,7);g.fillStyle='#fff3cf';dot(g,cx,bot-4,1.2);}
 g.fillStyle='#ffffff12';g.beginPath();g.moveTo(cx-2,top+4);g.quadraticCurveTo(cx-hw+3,top+12,cx-hw+4,bot-10);g.lineTo(cx-hw+7,bot-10);g.quadraticCurveTo(cx-hw+7,top+14,cx-2,top+4);g.fill();
 // archers (little figures with bows) — count with archer level; they draw when firing
 const arch=opt.hasArcher===false?0:Math.min(parts.archer+(wc-1),size+1+wc);
 for(let i=0;i<arch;i++){const ay=top+12+(bot-top-20)*(arch===1?.5:i/(arch-1)),ax=cx+(i%2?5:-5)*wc,drawn=opt.fire>0?1.5:0;
  g.fillStyle='#00000033';g.beginPath();g.arc(ax+1,ay+1.5,2.8,0,7);g.fill();
  g.fillStyle='#e8c39e';g.beginPath();g.arc(ax,ay,2.5,0,7);g.fill();g.fillStyle=parts.archer>=4?'#7a1d1d':'#1b2a5a';g.beginPath();g.arc(ax,ay-.6,2.6,Math.PI,0);g.fill();
  g.strokeStyle='#f0e2b6';g.lineWidth=1.1;g.beginPath();g.arc(ax+(i%2?3:-3),ay-drawn,3.8,i%2?-1.25:1.9,i%2?1.25:4.4);g.stroke();}
 if(opt.hasRam)ramSpike(g,cx,top,parts.ram,wc);
 if(opt.extra)extra(g,opt.extra,cx,top,bot,hw,h,t,parts);
 if(opt.flash>0){g.fillStyle='#ff4b3b55';hull(0);g.fill();}
 g.restore();
}

// bow ram (충차): iron spike that grows with the ram level
function ramSpike(g,cx,top,L,wc){const len=5+L*1.6,bw=3+wc;g.fillStyle='#3a3f45';g.beginPath();g.moveTo(cx,top-len-2);g.lineTo(cx+bw,top+3);g.lineTo(cx-bw,top+3);g.closePath();g.fill();g.fillStyle='#aab4bd';g.beginPath();g.moveTo(cx,top-len-2);g.lineTo(cx+1.2,top);g.lineTo(cx-1.2,top);g.closePath();g.fill();if(L>=3){g.strokeStyle='#c9a648';g.lineWidth=1;g.beginPath();g.moveTo(cx-bw,top+1);g.lineTo(cx+bw,top+1);g.stroke();}}
// role details drawn on top of the hull
function extra(g,kind,cx,top,bot,hw,h,t,parts){
 const mid=(top+bot)/2;
 if(kind==='shield'){for(let yy=top+12;yy<bot-6;yy+=7)for(const sx of [cx-hw-2,cx+hw+2]){g.fillStyle='#5a3a22';rr(g,sx-2.6,yy-3,5.2,6,1.5);g.fill();g.fillStyle='#c0392b';dot(g,sx,yy,1.3);}}
 else if(kind==='tower'){g.fillStyle='#00000040';rr(g,cx-7,mid-9,16,18,3);g.fill();g.fillStyle='#8a5a32';rr(g,cx-8,mid-11,16,18,3);g.fill();g.fillStyle='#b8834f';rr(g,cx-6,mid-9,12,8,2);g.fill();g.fillStyle='#7a1d1d';g.fillRect(cx-8,mid-11,16,2.5);g.strokeStyle='#3a2414';g.lineWidth=.8;for(let k=-5;k<=5;k+=2.5){g.beginPath();g.moveTo(cx+k,mid-1);g.lineTo(cx+k,mid+6);g.stroke();}pennant(g,cx,mid-11,10,'#c0392b',t,1);}
 else if(kind==='wheel'){for(const sx of [cx-hw-3,cx+hw+3]){g.save();g.translate(sx,mid);g.rotate(t*4*(sx<cx?-1:1));g.strokeStyle='#5a3a22';g.lineWidth=1.6;g.beginPath();g.arc(0,0,6,0,7);g.stroke();for(let k=0;k<6;k++){g.rotate(Math.PI/3);g.beginPath();g.moveTo(0,0);g.lineTo(6,0);g.stroke();}g.restore();}
  g.fillStyle=`rgba(255,140,40,${.3+.2*Math.sin(t*9)})`;dot(g,cx,bot+3,4);}
 else if(kind==='chain'){g.strokeStyle='#9aa4ad';g.lineWidth=1.3;for(let k=0;k<6;k++){g.beginPath();g.ellipse(cx-hw-6+k*2.2,bot-4+Math.sin(t*2+k)*1,1.6,1,0,0,7);g.stroke();g.beginPath();g.ellipse(cx+hw+6-k*2.2,bot-4+Math.sin(t*2+k)*1,1.6,1,0,0,7);g.stroke();}}
 else if(kind==='supply'){for(let k=0;k<3;k++){const yy=mid-6+k*7;g.fillStyle='#c9a26a';rr(g,cx+hw*.3,yy,9,5.5,1.2);g.fill();g.strokeStyle='#6b4a2a';g.lineWidth=.7;g.strokeRect(cx+hw*.3,yy,9,5.5);}g.fillStyle='#e7bb48';dot(g,cx-hw*.45,mid,3);g.fillStyle='#8a6a1c';g.fillRect(cx-hw*.45-1,mid-1,2,2);}
 else if(kind==='rocket'){g.fillStyle='#5a3a22';rr(g,cx-7,top+10,14,8,2);g.fill();g.fillStyle='#2a1a10';for(let k=0;k<5;k++)for(let j=0;j<2;j++)dot(g,cx-5+k*2.5,top+12.5+j*3,.9);}
 else if(kind==='fire'){for(let k=0;k<3;k++){const yy=mid-5+k*6;g.fillStyle='#3a2414';rr(g,cx-4,yy,8,5,1.5);g.fill();g.fillStyle='#d9a640';g.fillRect(cx-4,yy+2,8,1);}g.fillStyle=`rgba(255,120,30,${.35+.2*Math.sin(t*10)})`;dot(g,cx,top+6,3);}
 else if(kind==='blade'){g.strokeStyle='#d7dde2';g.lineWidth=1.3;for(let yy=top+10;yy<bot-6;yy+=6){g.beginPath();g.moveTo(cx-hw,yy);g.lineTo(cx-hw-5,yy-2);g.moveTo(cx+hw,yy);g.lineTo(cx+hw+5,yy-2);g.stroke();}}
 else if(kind==='hook'){g.strokeStyle='#9aa4ad';g.lineWidth=1.2;g.beginPath();g.arc(cx+hw+3,top+12,3,-1.5,2);g.stroke();g.fillStyle='#3a2414';dot(g,cx,mid+4,2.4);}
 else if(kind==='net'){g.strokeStyle='#e8dcb0aa';g.lineWidth=.6;for(let k=0;k<4;k++){g.beginPath();g.moveTo(cx-hw*.6,mid-4+k*3);g.lineTo(cx+hw*.6,mid-4+k*3);g.stroke();g.beginPath();g.moveTo(cx-hw*.6+k*hw*.4,mid-4);g.lineTo(cx-hw*.6+k*hw*.4,mid+5);g.stroke();}}
 else if(kind==='gun'){g.fillStyle='#16161a';rr(g,cx-2,top+6,4,9,1.5);g.fill();g.fillStyle='#c9a648';g.fillRect(cx-2,top+12,4,1.2);}
 else if(kind==='flag'){for(const [dx,col] of [[-hw*.55,'#2f5fb3'],[hw*.55,'#e8c547']]){g.fillStyle='#4a2f1a';g.fillRect(cx+dx-.8,top+6,1.6,12);pennant(g,cx+dx,top+6,11,col,t+dx,1);}}
 else if(kind==='fort'){g.strokeStyle='#c9a648';g.lineWidth=1.2;rr(g,cx-hw+3,top+12,hw*2-6,bot-top-16,8);g.stroke();for(let k=0;k<4;k++){const a=k*Math.PI/2+Math.PI/4;g.fillStyle='#16161a';dot(g,cx+Math.cos(a)*(hw-6),mid+Math.sin(a)*(h/2-12),2.4);}}
}
// v2 unit figure: robe colour by grade, tool by line. Used on islands, in the barracks and in the crew list.
const GRADE_COL=['#f1ede2','#4f9a5a','#3d6fb8','#c0392b','#7d4bb3'];
// Tiny sailors on deck are drawn from a cached picture (redrawn once the generated unit pictures arrive).
const crewCache=new Map();
function crewSprite(line,grade){const k=line+grade,hit=crewCache.get(k),ready=!!IMG['unit_'+line+'_'+grade]?.ok;if(hit&&hit.ready===ready)return hit.cv;
 const cv=hit?hit.cv:document.createElement('canvas');cv.width=64;cv.height=72;const g=cv.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,64,72);g.setTransform(4,0,0,4,0,0);unit(g,8,9,5.5,line,grade,0,null,false);crewCache.set(k,{cv,ready});return cv;}
function unit(g,x,y,s,line,grade,t,genId,work){
 if(!genId){const ui=img('unit_'+line+'_'+grade);if(ui){const [w,h]=fitRect(ui,s*2.2,s*2.4),ph=work?Math.sin((t||0)*7+x*.3):0;g.save();g.translate(x,y+Math.sin((t||0)*3+x)*s*.04);g.fillStyle='#00000045';g.beginPath();g.ellipse(s*.06,h*.46,w*.36,s*.16,0,0,7);g.fill();g.rotate(ph*.06);g.drawImage(ui.el,-w/2,-h*.55,w,h);g.restore();return;}}
 if(genId){g.save();g.beginPath();g.arc(x,y,s*1.05,0,7);g.clip();g.drawImage(chip(genId),x-s*1.1,y-s*1.1,s*2.2,s*2.2);g.restore();g.strokeStyle='#ffd34d';g.lineWidth=Math.max(1,s*.12);g.beginPath();g.arc(x,y,s*1.05,0,7);g.stroke();return;}
 t=t||0;const ph=work?Math.sin(t*7+x*.3):0,bob=Math.sin(t*3+x)*s*.04;g.save();g.translate(x,y+bob);
 const robe=GRADE_COL[grade],dark=['#b9b2a2','#2f6a3a','#244a86','#7a1f1a'][grade];
 // shadow
 g.fillStyle='#00000045';g.beginPath();g.ellipse(s*.08,s*.98,s*.6,s*.17,0,0,7);g.fill();
 // legs
 g.fillStyle='#2a2420';g.fillRect(-s*.28,s*.55,s*.2,s*.42);g.fillRect(s*.08,s*.55,s*.2,s*.42);
 // robe with a darker hem and a belt
 const rg=g.createLinearGradient(-s*.5,0,s*.5,0);rg.addColorStop(0,robe);rg.addColorStop(1,dark);g.fillStyle=rg;
 g.beginPath();g.moveTo(-s*.5,s*.75);g.quadraticCurveTo(-s*.48,-s*.02,0,-s*.12);g.quadraticCurveTo(s*.48,-s*.02,s*.5,s*.75);g.closePath();g.fill();
 g.fillStyle=dark;g.fillRect(-s*.5,s*.62,s,s*.13);g.fillStyle=grade>=2?'#c9a648':'#5a3a22';g.fillRect(-s*.46,s*.26,s*.92,s*.09);
 if(grade>=2){g.fillStyle='#ffffff22';for(let k=0;k<3;k++)g.fillRect(-s*.36+k*s*.26,s*.02,s*.12,s*.22);}// armour scales for 청포/홍포
 // arms (the working arm swings)
 g.strokeStyle='#e8c39e';g.lineWidth=s*.14;g.lineCap='round';g.beginPath();g.moveTo(-s*.36,s*.08);g.lineTo(-s*.52,s*.45);g.stroke();
 const ax=s*.5+ph*s*.12,ay=s*.18-ph*s*.25;g.beginPath();g.moveTo(s*.34,s*.06);g.lineTo(ax,ay);g.stroke();
 // head and headwear by grade: headband, small gat, helmet, crested helmet
 g.fillStyle='#f0c79a';g.beginPath();g.arc(0,-s*.35,s*.3,0,7);g.fill();g.fillStyle='#1a1410';g.fillRect(-s*.13,-s*.38,s*.06,s*.06);g.fillRect(s*.07,-s*.38,s*.06,s*.06);
 if(grade===0){g.fillStyle='#c0392b';g.fillRect(-s*.3,-s*.5,s*.6,s*.08);}
 else if(grade===1){g.fillStyle='#14110f';g.beginPath();g.ellipse(0,-s*.55,s*.46,s*.1,0,0,7);g.fill();g.fillRect(-s*.18,-s*.82,s*.36,s*.28);}
 else{g.fillStyle=grade===3?'#5a626b':'#3a3f45';g.beginPath();g.arc(0,-s*.46,s*.32,Math.PI,0);g.fill();g.fillStyle='#c9a648';g.fillRect(-s*.34,-s*.48,s*.68,s*.06);if(grade===3){g.fillStyle='#c0392b';g.beginPath();g.moveTo(0,-s*.78);g.quadraticCurveTo(s*.3,-s*1.05,s*.22,-s*1.2);g.quadraticCurveTo(-s*.05,-s*1,0,-s*.78);g.fill();}}
 // tool in the working hand
 g.lineWidth=s*.09;g.strokeStyle='#6b4a2a';
 if(line==='spear'){const tip=-s*1.05+ph*s*.15;g.beginPath();g.moveTo(ax,ay+s*.5);g.lineTo(ax,tip);g.stroke();g.fillStyle='#d7dde2';g.beginPath();g.moveTo(ax,tip-s*.25);g.lineTo(ax+s*.1,tip+s*.02);g.lineTo(ax-s*.1,tip+s*.02);g.closePath();g.fill();if(grade>=1){g.fillStyle='#c0392b';g.fillRect(ax-s*.06,tip+s*.05,s*.12,s*.12);}}
 else if(line==='archer'){g.beginPath();g.arc(ax-s*.1,ay,s*.5,-1.25,1.25);g.stroke();g.strokeStyle='#eee';g.lineWidth=s*.03;g.beginPath();g.moveTo(ax+s*.08,ay-s*.47);g.lineTo(ax-s*.12-Math.max(0,ph)*s*.15,ay);g.lineTo(ax+s*.08,ay+s*.47);g.stroke();}
 else if(line==='miner'||line==='wood'){g.save();g.translate(ax,ay);g.rotate(-.6+ph*.7);g.beginPath();g.moveTo(0,s*.25);g.lineTo(0,-s*.5);g.stroke();g.fillStyle='#9aa4ad';if(line==='miner'){g.lineWidth=s*.1;g.strokeStyle='#9aa4ad';g.beginPath();g.arc(0,-s*.5,s*.28,Math.PI*.9,Math.PI*2.1);g.stroke();}else{g.beginPath();g.moveTo(0,-s*.55);g.lineTo(s*.3,-s*.4);g.lineTo(0,-s*.22);g.closePath();g.fill();}g.restore();
  if(work&&ph>.85){g.fillStyle=line==='wood'?'#d9a66b':'#c9d3dc';for(let k=0;k<3;k++)dot(g,ax+s*.4+k*s*.1,ay-s*.3-k*s*.12,s*.06);}}
 else{g.fillStyle='#c9a26a';g.beginPath();g.ellipse(ax,ay+s*.15,s*.26,s*.3,0,0,7);g.fill();g.strokeStyle='#8a6a1c';g.lineWidth=s*.05;g.beginPath();g.moveTo(ax-s*.14,ay-s*.05);g.lineTo(ax+s*.14,ay-s*.05);g.stroke();if(work&&ph>.8){g.fillStyle='#e7bb48';dot(g,ax+s*.1,ay-s*.45,s*.11);}}
 g.lineCap='butt';g.restore();
}
// ---------- enemy ships ----------
// 사천 cliff battery: stone platform, palisade, a gun pointing down at our side. Generated picture if there is one.
function fortArt(g,e,t,hit){const x=e.x*CELL,y=e.y*CELL,T=C.ETYPES.fort,fi=img('enemy_fort');
 const p=.5+.5*Math.sin(t*3+e.id);g.strokeStyle=`rgba(255,80,60,${.18+.18*p})`;g.lineWidth=2;g.beginPath();g.arc(x,y,20,0,7);g.stroke();
 if(fi){const [w,h]=fitRect(fi,42,42);g.fillStyle='#00000045';g.beginPath();g.ellipse(x+2,y+5,w*.48,h*.3,0,0,7);g.fill();g.drawImage(fi.el,x-w/2,y-h/2-2,w,h);
  {const hb=hurtOf(e.hp,e.maxHp),bt=hb>0&&burnt(fi);if(bt){g.globalAlpha=hb*.7;g.drawImage(bt,x-w/2,y-h/2-2,w,h);g.globalAlpha=1;}}
  if(hit>0){g.globalAlpha=Math.min(1,hit*7)*.6;g.drawImage(tinted(fi,'#fff6e0'),x-w/2,y-h/2-2,w,h);g.globalAlpha=1;}}
 else{g.save();g.translate(x,y);
  g.fillStyle='#00000045';g.beginPath();g.ellipse(2,6,16,9,0,0,7);g.fill();
  g.fillStyle='#6e6a62';rr(g,-15,-9,30,22,5);g.fill();g.fillStyle='#8d887d';rr(g,-15,-9,30,7,4);g.fill();
  g.strokeStyle='#4d4a44';g.lineWidth=.8;for(const [a,b] of [[-15,-2],[-15,5]]){g.beginPath();g.moveTo(a,b);g.lineTo(15,b);g.stroke();}for(let k=-10;k<=10;k+=10){g.beginPath();g.moveTo(k,-2);g.lineTo(k,5);g.stroke();}
  g.fillStyle='#5a3b22';for(let k=-13;k<=11;k+=4){g.beginPath();g.moveTo(k,-9);g.lineTo(k+1.5,-14);g.lineTo(k+3,-9);g.closePath();g.fill();}
  g.fillStyle='#1d1b19';rr(g,-3,4,6,12,2);g.fill();g.fillStyle='#3a3632';dot(g,0,4,4.5);g.fillStyle='#000';dot(g,0,15.5,1.8);
  g.strokeStyle='#2a1f18';g.lineWidth=1.2;g.beginPath();g.moveTo(10,-9);g.lineTo(10,-24);g.stroke();g.fillStyle='#b8322a';g.beginPath();g.moveTo(10,-24);g.lineTo(19,-22+Math.sin(t*5+e.id)*1.2);g.lineTo(10,-19);g.closePath();g.fill();
  if(hit>0){g.globalAlpha=Math.min(1,hit*7)*.6;g.fillStyle='#fff6e0';rr(g,-15,-9,30,22,5);g.fill();g.globalAlpha=1;}
  g.restore();}
 if(e.stun>0||e.bind>0)statusFx(g,e,t,1.3);
 const bw=30,by=y-27,f=Math.max(0,e.hp/e.maxHp);g.fillStyle='#000b';rr(g,x-bw/2-1,by-1,bw+2,6,3);g.fill();g.fillStyle=f>.5?'#ffb36b':f>.25?'#ff8a4a':'#ff4a3a';rr(g,x-bw/2,by,bw*f,4,2);g.fill();}
function enemyShip(g,e,t,trail,hit){
 const T=C.ETYPES[e.type];if(T.fort){fortArt(g,e,t,hit);return;}
 const x=e.x*CELL,y=e.y*CELL,s=e.type==='boss'?2.1:e.type==='heavy'?1.5:e.type==='raider'?1.25:1;
 // wake trail
 // wake: three strokes (old, middle, newest part of the trail) instead of one per segment
 if(trail&&trail.length>1){g.strokeStyle='#ffffff';g.lineCap='round';g.lineJoin='round';const n=trail.length;for(let k=0;k<3;k++){const i0=Math.max(0,Math.floor(n*k/3)-(k?1:0)),i1=Math.floor(n*(k+1)/3);if(i1-i0<1)continue;const a=(k+1)/3;g.globalAlpha=.18*a;g.lineWidth=2+5*s*a;g.beginPath();g.moveTo(trail[i0][0],trail[i0][1]);for(let i=i0+1;i<=Math.min(i1,n-1);i++)g.lineTo(trail[i][0],trail[i][1]);g.stroke();}g.globalAlpha=1;g.lineCap='butt';g.lineJoin='miter';}
 if(T.boss){const p=.5+.5*Math.sin(t*4);g.strokeStyle=`rgba(255,80,60,${.25+.25*p})`;g.lineWidth=3;g.beginPath();g.arc(x,y,26+p*4,0,7);g.stroke();}
 const ei=img('enemy_'+e.type);
 if(ei){const L={scout:32,raider:40,heavy:54,boss:78}[e.type],[w,h]=fitRect(ei,L*.9,L);g.save();g.translate(x,y+Math.sin(e.bob*2)*.8);g.rotate(e.dir+Math.PI/2);g.fillStyle='#00000040';g.beginPath();g.ellipse(2,2,w*.45,h*.48,0,0,7);g.fill();g.drawImage(ei.el,-w/2,-h/2,w,h);{const hb=hurtOf(e.hp,e.maxHp),bt=hb>0&&burnt(ei);if(bt){g.globalAlpha=hb*.7;g.drawImage(bt,-w/2,-h/2,w,h);g.globalAlpha=1;}}
  g.strokeStyle='rgba(255,90,70,.5)';g.lineWidth=1.2;g.beginPath();g.ellipse(0,0,w*.5,h*.52,0,0,7);g.stroke();
  if(hit>0){g.globalAlpha=Math.min(1,hit*7)*.7;g.drawImage(tinted(ei,'#fff6e0'),-w/2,-h/2,w,h);g.globalAlpha=1;}g.restore();}
 else{g.save();g.translate(x,y+Math.sin(e.bob*2)*.8);g.rotate(e.dir-Math.PI/2);g.scale(s,s);
 g.fillStyle='#00000040';g.beginPath();g.ellipse(2,1,10,15,0,0,7);g.fill();
 g.fillStyle='#ffffff20';g.beginPath();g.ellipse(0,15,6,3,0,0,7);g.fill();
 // faint red rim so enemy hulls read against dark water and islands
 g.strokeStyle='rgba(255,90,70,.55)';g.lineWidth=1.6/s;g.beginPath();g.moveTo(0,17.2);g.quadraticCurveTo(11.5,8,10.5,-6);g.lineTo(7.6,-14.5);g.lineTo(-7.6,-14.5);g.lineTo(-10.5,-6);g.quadraticCurveTo(-11.5,8,0,17.2);g.stroke();
 // hull (pointing +y)
 g.fillStyle='#1a1310';g.beginPath();g.moveTo(0,16);g.quadraticCurveTo(10.5,8,9.5,-6);g.lineTo(7,-13.5);g.lineTo(-7,-13.5);g.lineTo(-9.5,-6);g.quadraticCurveTo(-10.5,8,0,16);g.fill();
 const hg=g.createLinearGradient(-7,0,7,0);hg.addColorStop(0,'#3a2a20');hg.addColorStop(.5,T.boss?'#7a4a32':'#5e4434');hg.addColorStop(1,'#3a2a20');g.fillStyle=hg;
 g.beginPath();g.moveTo(0,12.5);g.quadraticCurveTo(7,7,6.6,-5);g.lineTo(5,-10.5);g.lineTo(-5,-10.5);g.lineTo(-6.6,-5);g.quadraticCurveTo(-7,7,0,12.5);g.fill();
 g.strokeStyle='#00000040';g.lineWidth=.6;for(let k=-4;k<=4;k+=2){g.beginPath();g.moveTo(k,-9);g.lineTo(k*.8,10);g.stroke();}
 {const vg=g.createLinearGradient(-7,0,7,0);vg.addColorStop(0,'#ffffff1c');vg.addColorStop(.5,'#ffffff00');vg.addColorStop(1,'#00000038');g.fillStyle=vg;g.beginPath();g.moveTo(0,12.5);g.quadraticCurveTo(7,7,6.6,-5);g.lineTo(5,-10.5);g.lineTo(-5,-10.5);g.lineTo(-6.6,-5);g.quadraticCurveTo(-7,7,0,12.5);g.fill();}
 // oars for galleys
 if(e.type!=='scout'){g.strokeStyle='#8f7a5c';g.lineWidth=.9;for(let k=-1;k<=1;k++){const sw=Math.sin(t*5+k)*1.5;g.beginPath();g.moveTo(-8,k*4);g.lineTo(-13,k*4+sw);g.moveTo(8,k*4);g.lineTo(13,k*4+sw);g.stroke();}}
 if(e.type==='heavy'||T.boss){g.fillStyle='#6b4a36';g.fillRect(-5.5,-8,11,10);g.fillStyle='#2a201a';g.fillRect(-5.5,-8,11,2);g.fillRect(-5.5,0,11,1.5);g.fillStyle='#ffcf7a';g.fillRect(-4,-5,2,2);g.fillRect(2,-5,2,2);}
 // square sails with plain stripes (no real emblems)
 const sails=e.type==='heavy'||T.boss?2:1;
 for(let i=0;i<sails;i++){const sy=sails===1?2:(i?-2:7),col=T.boss?'#efe4c8':'#d8d2c4';
  g.fillStyle='#00000030';g.fillRect(-8,sy+1,17,4);g.fillStyle='#3a2a1e';g.fillRect(-9,sy-1,18,2);g.fillStyle=col;g.fillRect(-8,sy-1,16,4.5);
  g.fillStyle=e.type==='raider'?'#3c3c3c':T.boss?'#8f1d1d':'#6d6d6d';for(let k=-6;k<=6;k+=6)g.fillRect(k-1,sy-1,2,4.5);g.fillStyle='#0000002a';g.fillRect(1,sy-1,7,4.5);g.fillStyle='#ffffff38';g.fillRect(-8,sy-1,16,.9);}
 // bow wave, shield row on the big hulls, gilded rail on the flagship, crew and a stern lantern
 g.strokeStyle='#ffffff44';g.lineWidth=.9;g.beginPath();g.moveTo(-2,17.5);g.quadraticCurveTo(-8,16,-11,11);g.moveTo(2,17.5);g.quadraticCurveTo(8,16,11,11);g.stroke();
 if(e.type==='heavy'||T.boss)for(let k=0;k<4;k++){const yy=-7+k*4.6;for(const sx of [-8.6,8.6]){g.fillStyle='#1a1310';dot(g,sx,yy,1.7);g.fillStyle=k%2===0?(T.boss?'#a32020':'#6d6d6d'):'#c9b48a';dot(g,sx,yy,1.2);}}
 if(T.boss){g.strokeStyle='#e0c060';g.lineWidth=.7;g.beginPath();g.moveTo(0,14.6);g.quadraticCurveTo(9,7.6,8.2,-6);g.lineTo(6.2,-12.4);g.moveTo(0,14.6);g.quadraticCurveTo(-9,7.6,-8.2,-6);g.lineTo(-6.2,-12.4);g.stroke();}
 {const crew=e.type==='scout'?2:e.type==='raider'?3:4;for(let i=0;i<crew;i++){const cy2=-8+i*(16/crew),cx2=i%2===0?-3.2:3.2;g.fillStyle='#00000050';dot(g,cx2+.4,cy2+.6,1.5);g.fillStyle=T.boss?'#c0392b':'#3b3b46';dot(g,cx2,cy2,1.4);g.fillStyle='#e8c39e';dot(g,cx2,cy2-.2,.75);}
  const lg=g.createRadialGradient(0,-11.5,0,0,-11.5,5);lg.addColorStop(0,'#ffcf7acc');lg.addColorStop(1,'#ffcf7a00');g.fillStyle=lg;dot(g,0,-11.5,5);g.fillStyle='#fff1c4';dot(g,0,-11.5,1.1);
  g.strokeStyle=T.boss?'#e0c060':'#8a7a66';g.lineWidth=.8;g.beginPath();g.moveTo(-5.5,9.5);g.quadraticCurveTo(0,14.5,5.5,9.5);g.stroke();}
 if(e.type==='scout'){g.fillStyle='#c9c2b2';g.beginPath();g.moveTo(0,9);g.lineTo(6.5,0);g.lineTo(-1,-1);g.closePath();g.fill();}
 if(T.boss){g.fillStyle='#c9a648';g.beginPath();g.moveTo(0,16);g.lineTo(3.5,11);g.lineTo(-3.5,11);g.closePath();g.fill();
  g.strokeStyle='#1b1b1b';g.lineWidth=1;g.beginPath();g.moveTo(0,-12);g.lineTo(0,-21);g.stroke();g.fillStyle='#a32020';g.beginPath();g.moveTo(0,-21);g.lineTo(8,-19.5+Math.sin(t*6));g.lineTo(0,-17);g.closePath();g.fill();
  g.strokeStyle='#e0c060';g.lineWidth=.8;g.beginPath();g.moveTo(-7,-13);g.lineTo(7,-13);g.stroke();}
 if(hit>0){g.globalAlpha=Math.min(1,hit*7)*.75;g.fillStyle='#fff6e0';g.beginPath();g.moveTo(0,16);g.quadraticCurveTo(10.5,8,9.5,-6);g.lineTo(7,-13.5);g.lineTo(-7,-13.5);g.lineTo(-9.5,-6);g.quadraticCurveTo(-10.5,8,0,16);g.fill();g.globalAlpha=1;}
 g.restore();
 }
 // slowed / damaged markers
 if(e.slow>0){g.strokeStyle='#8fe3ff';g.lineWidth=1.5;g.setLineDash([3,3]);g.beginPath();g.arc(x,y,14*s,t*2,t*2+6);g.stroke();g.setLineDash([]);}
 // hp bar
 if(e.hp<e.maxHp){const bw=T.boss?48:Math.max(20,18*s),by=y-15*s-6,f=Math.max(0,e.hp/e.maxHp);g.fillStyle='#000b';rr(g,x-bw/2-1,by-1,bw+2,6,3);g.fill();g.fillStyle=f>.5?'#ffb36b':f>.25?'#ff8a4a':'#ff4a3a';rr(g,x-bw/2,by,bw*f,4,2);g.fill();}
}

// ---------- particles / visual state ----------
// state = {seen:WeakSet, parts:[], flash:Map(shipId→sec), trails:Map(enemyId→[[x,y]])}
function newState(){return{seen:new WeakSet(),parts:[],flash:new Map(),trails:new Map(),shake:0};}
function spawn(st,p){if(st.parts.length<(st.lite?200:420))st.parts.push(Object.assign({t:0,vx:0,vy:0,size:3,dur:.6},p));}
function splash(st,x,y,n=6,col='#e8fbff'){for(let i=0;i<n;i++){const a=rnd(0,6.28),v=rnd(10,40);spawn(st,{kind:'drop',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-10,dur:rnd(.3,.6),size:rnd(1,2.2),col});}spawn(st,{kind:'ring',x,y,dur:.6,size:4});}
function update(game,st,dt){
 // new shots → muzzle flash; new fx → particles. Visual only; core state is never written except the trail cache.
 const S=!!fxi('boom1');st.dtAvg=(st.dtAvg||1/60)*.95+Math.min(dt,.1)*.05;st.lite=st.dtAvg>1/50;// slow device: fewer, only the key sprites
 for(const sh of game.shots){if(st.seen.has(sh))continue;st.seen.add(sh);
  if(sh.kind==='ball'||sh.kind==='eball'){let tx=null,ty=null;if(sh.kind==='ball'){const e=game.enemies.find(q=>q.id===sh.target);if(e){tx=e.x;ty=e.y;}}else if(game.shipCenter){const s2=game.ships.find(q=>q.id===sh.target);if(s2)[tx,ty]=game.shipCenter(s2);}
   if(tx!==null){const an=Math.atan2(ty-sh.y,tx-sh.x);sprite(st,'muzzle',sh.x*CELL+Math.cos(an)*7,sh.y*CELL+Math.sin(an)*7,sh.kind==='eball'?20:22,{rot:an+Math.PI/2,life:.13,s0:.6,s1:1.1});}}
  if(sh.kind==='ball'||sh.kind==='arrow'){st.flash.set(sh.ship,Math.max(st.flash.get(sh.ship)||0,sh.kind==='ball'?1:.5));if(sh.kind==='ball')for(let i=0;i<3;i++)spawn(st,{kind:'smoke',x:sh.x*CELL+rnd(-8,8),y:sh.y*CELL+rnd(-6,6),vx:rnd(-6,6),vy:rnd(-12,-4),dur:rnd(.6,1),size:rnd(3,5)});}
  if(sh.kind==='eball')spawn(st,{kind:'smoke',x:sh.x*CELL,y:sh.y*CELL,vy:-8,dur:.7,size:4});}
 for(const f of game.fx){if(st.seen.has(f))continue;st.seen.add(f);const x=f.x*CELL,y=f.y*CELL;
  if(f.kind==='boom'){const R=(f.r||.5)*CELL;sprite(st,null,x,y,R*2.6,{seq:['boom0','boom1','boom2'],life:.42,rot:rnd(0,6.28),s0:.55,s1:1.1});sprite(st,'boom3',x,y,R*2.4,{extra:1,delay:.2,life:.8,alpha:.75,rot:rnd(0,6.28),s0:.8,s1:1.3});sprite(st,'splash',x,y,R*2,{extra:1,life:.45,alpha:.6,rot:rnd(0,6.28)});
   splash(st,x,y,S?5:10,'#ffe2a8');for(let i=0;i<(S?3:6);i++)spawn(st,{kind:'spark',x,y,vx:rnd(-60,60),vy:rnd(-60,60),dur:rnd(.25,.45),size:rnd(1.5,2.5)});for(let i=0;i<(S?1:4);i++)spawn(st,{kind:'smoke',x:x+rnd(-6,6),y:y+rnd(-6,6),vx:rnd(-8,8),vy:rnd(-14,-4),dur:rnd(.8,1.3),size:rnd(4,7)});}
  else if(f.kind==='hit'){sprite(st,'boom0',x,y,14,{extra:1,life:.14,alpha:.9,rot:rnd(0,6.28)});splash(st,x,y,3);for(const e of game.enemies)if(!e.gone&&Math.hypot(e.x-f.x,e.y-f.y)<.45){st.hitE=st.hitE||new Map();st.hitE.set(e.id,.12);break;}}
  else if(f.kind==='sink'){const B=f.type==='boss'?2:f.type==='heavy'?1.4:1;sprite(st,'boom1',x,y,48*B,{life:.5,rot:rnd(0,6.28),s0:.5});sprite(st,'debris',x,y,54*B,{life:1.6,vr:rnd(-.8,.8),rot:rnd(0,6.28),s0:.5,s1:1.25});sprite(st,'splash',x,y,60*B,{life:.7,alpha:.7});sprite(st,'boom3',x,y,62*B,{delay:.25,life:1.1,alpha:.7,s0:.7,s1:1.4});
   splash(st,x,y,S?8:14);for(let i=0;i<(S?3:7);i++)spawn(st,{kind:'plank',x,y,vx:rnd(-30,30),vy:rnd(-30,30),dur:rnd(1,1.6),size:rnd(3,6),rot:rnd(0,6)});for(let i=0;i<5;i++)spawn(st,{kind:'smoke',x:x+rnd(-8,8),y,vx:rnd(-5,5),vy:rnd(-16,-6),dur:rnd(1,1.6),size:rnd(5,8)});if(f.type==='boss')st.shake=.5;}
  else if(f.kind==='cast'){const col=SK_COL[f.sk]||'#ffe08a',R=Math.max(f.w,f.h)*CELL*.75,k2=f.sk;
   if(k2==='crane'){sprite(st,'hakik',x,y-10,440,{life:1.7,alpha:.85,s0:.35,s1:1.05});sprite(st,'shock',x,y,320,{extra:1,life:.8,s0:.2,s1:1.2});}
   else if(k2==='shield')sprite(st,'shield',x,y,R*2.8,{life:1.1,s0:.5,s1:1.05});
   else if(/^heal/.test(k2))sprite(st,'heal',x,y,k2==='healAll'?260:R*3.2,{life:1.2,s0:.4,s1:1.1});
   else if(k2==='nova'||k2==='knock')sprite(st,'shock',x,y,((f.r||2)+Math.max(f.w,f.h)/2)*CELL*2.1,{life:.6,s0:.2,s1:1});
   else if(k2==='charge')for(let i=0;i<4;i++)sprite(st,'fire',x+rnd(-6,6),y-(i+.5)*CELL,30,{delay:i*.07,life:.55,s0:.6,s1:1.2});
   else sprite(st,'shock',x,y,R*2.4,{life:.5,alpha:.7,s0:.4,s1:1.1});
for(let i=0;i<14;i++){const an=i/14*6.28;spawn(st,{kind:'spark',x,y,vx:Math.cos(an)*rnd(40,90),vy:Math.sin(an)*rnd(40,90),dur:rnd(.3,.6),size:rnd(1.5,3),col});}
   if(f.sk==='crane')for(let i=0;i<24;i++)spawn(st,{kind:'feather',x:x+rnd(-60,60),y:y+rnd(-30,10),vx:rnd(-20,20),vy:rnd(-30,-10),dur:rnd(1,1.6),size:rnd(3,5),rot:rnd(0,6)});
   if(f.sk==='healAll'||f.sk==='healNear'||f.sk==='healLow')for(let i=0;i<10;i++)spawn(st,{kind:'heal',x:x+rnd(-14,14),y:y+rnd(-14,14),vy:-22,dur:.9,size:3});}
  else if(f.kind==='mark'){const R=f.r*CELL;if(f.stun)sprite(st,'bigyeok',x,y,R*2.7,{delay:.42,life:.6,rot:rnd(0,6.28),s0:.4,s1:1.1});else if(f.fire){sprite(st,'boom1',x,y,R*2.2,{delay:.42,life:.45,s0:.4});for(let i=0;i<5;i++){const an=i/5*6.28;sprite(st,'fire',x+Math.cos(an)*R*.45,y+Math.sin(an)*R*.35,26,{delay:.5+i*.05,life:.8,s0:.5});}}else sprite(st,'cheonja',x,y,R*2.5,{delay:.42,life:.55,rot:rnd(0,6.28),s0:.4,s1:1.1});
   sprite(st,'boom3',x,y,R*2.4,{extra:1,delay:.65,life:1,alpha:.7,s0:.8,s1:1.3});
   for(let i=0;i<10;i++){const an=rnd(0,6.28),rr2=rnd(0,f.r*CELL);spawn(st,{kind:f.fire?'ember':'spark',x:x+Math.cos(an)*rr2,y:y+Math.sin(an)*rr2,vy:-30,dur:rnd(.4,.8),size:2.2,col:'#ffd36b'});}}
  else if(f.kind==='chain')sprite(st,'chain',x,y,f.r*CELL*1.8,{life:Math.min(6,f.dur||4),s0:1.4,s1:1,vr:.25,alpha:.55});
  else if(f.kind==='ram')sprite(st,'shock',x,y-10,40,{life:.3,s0:.3,s1:1});
  else if(f.kind==='heal')for(let i=0;i<4;i++)spawn(st,{kind:'heal',x:x+rnd(-8,8),y:y+rnd(-10,10),vy:-18,dur:.8,size:3});}
 for(const [k,v] of st.flash){const n=v-dt*5;if(n<=0)st.flash.delete(k);else st.flash.set(k,n);}
 if(st.hitE)for(const [k,v] of st.hitE){const n=v-dt;if(n<=0)st.hitE.delete(k);else st.hitE.set(k,n);}
 const alive=new Set();for(const e of game.enemies){if(e.gone)continue;alive.add(e.id);let tr=st.trails.get(e.id);if(!tr){tr=[];st.trails.set(e.id,tr);}const last=tr[tr.length-1],px=e.x*CELL,py=e.y*CELL;if(!last||Math.hypot(px-last[0],py-last[1])>3){tr.push([px,py]);if(tr.length>10)tr.shift();}
  if(e.hp<e.maxHp*.5&&Math.random()<dt*(e.hp<e.maxHp*.25?14:5))spawn(st,{kind:'smoke',x:px+rnd(-4,4),y:py,vx:rnd(-4,4),vy:-12,dur:1,size:rnd(3,5),dark:true});
  if(e.hp<e.maxHp*.25&&Math.random()<dt*10)spawn(st,{kind:'ember',x:px+rnd(-5,5),y:py+rnd(-5,5),vy:-20,dur:.5,size:2});}
 for(const id of st.trails.keys())if(!alive.has(id))st.trails.delete(id);
 for(const s of game.ships)if(s.down&&Math.random()<dt*6){const [cx0,cy0]=game.shipCenter?game.shipCenter(s):[s.c+.5,s.r+1];spawn(st,{kind:'smoke',x:cx0*CELL+rnd(-6,6),y:cy0*CELL,vx:rnd(-3,3),vy:-14,dur:1.4,size:rnd(4,7),dark:true});}
 for(const z of game.zones)if(z.kind==='fire'&&Math.random()<dt*20)spawn(st,{kind:'ember',x:z.x*CELL+rnd(-1,1)*z.r*CELL*.7,y:z.y*CELL+rnd(-1,1)*z.r*CELL*.7,vy:-24,dur:.6,size:2.4});
 for(const p of st.parts){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.96;p.vy*=.96;}
 st.parts=st.parts.filter(p=>p.t<p.dur);st.nSpr=0;for(const p of st.parts)if(p.kind==='spr')st.nSpr++;if(st.shake>0)st.shake-=dt;
}
// Floating label over a ship (skill names, upgrades). Optional general portrait chip.
const chipCache=new Map();
function chip(id){if(!chipCache.has(id)){const cv=document.createElement('canvas');cv.width=cv.height=48;general(cv.getContext('2d'),id);chipCache.set(id,cv);}return chipCache.get(id);}
function callout(st,x,y,text,col,genId){for(const p of st.parts)if(p.kind==='label'&&Math.abs(p.x-x)<4&&p.t<.4)p.y-=14;st.parts.push({kind:'label',x,y:y-6,vx:0,vy:-16,t:0,dur:1.5,text,col:col||'#ffd27a',gen:genId||null});
 for(let i=0;i<8;i++){const a=i/8*6.28;st.parts.push({kind:'spark',x,y:y+10,vx:Math.cos(a)*40,vy:Math.sin(a)*40,t:0,dur:.35,size:2});}}
function drawLabel(g,p){const k=p.t/p.dur,a=k<.1?k/.1:k>.75?(1-k)/.25:1,sc=k<.1?.7+3*k:1;
 g.save();g.globalAlpha=a;g.translate(p.x,p.y);g.scale(sc,sc);g.font='bold 11px system-ui,sans-serif';const w=g.measureText(p.text).width,pad=p.gen?20:8,bw=w+pad+8;
 g.fillStyle='#0b1626e6';rr(g,-bw/2,-10,bw,20,10);g.fill();g.strokeStyle=p.col;g.lineWidth=1.4;rr(g,-bw/2,-10,bw,20,10);g.stroke();
 if(p.gen)g.drawImage(chip(p.gen),-bw/2+2,-8,16,16);
 g.fillStyle=p.col;g.textAlign='left';g.fillText(p.text,-bw/2+pad,4);g.restore();}
function drawParts(g,st){
 for(const p of st.parts){const k=p.t/p.dur,a=1-k;
  if(p.kind==='spr'){drawSpr(g,p);continue;}
  if(p.kind==='drop'){g.fillStyle=p.col;g.globalAlpha=a;g.beginPath();g.arc(p.x,p.y,p.size,0,7);g.fill();}
  else if(p.kind==='ring'){g.strokeStyle='#ffffff';g.globalAlpha=.6*a;g.lineWidth=1.2;g.beginPath();g.ellipse(p.x,p.y,p.size+k*14,(p.size+k*14)*.6,0,0,7);g.stroke();}
  else if(p.kind==='smoke'){g.fillStyle=p.dark?'#3a3634':'#d9d6d0';g.globalAlpha=(p.dark?.45:.35)*a;g.beginPath();g.arc(p.x,p.y,p.size*(1+k*1.4),0,7);g.fill();}
  else if(p.kind==='feather'){g.save();g.translate(p.x,p.y);g.rotate(p.rot+k*4);g.globalAlpha=a;g.fillStyle='#fff8e6';g.beginPath();g.ellipse(0,0,p.size,p.size*.32,0,0,7);g.fill();g.strokeStyle='#c9a648';g.lineWidth=.5;g.beginPath();g.moveTo(-p.size,0);g.lineTo(p.size,0);g.stroke();g.restore();}
  else if(p.kind==='spark'){g.fillStyle=p.col||'#ffd36b';g.globalAlpha=a;g.fillRect(p.x-p.size/2,p.y-p.size/2,p.size,p.size);}
  else if(p.kind==='ember'){g.fillStyle=k<.5?'#ffe066':'#ff7a2e';g.globalAlpha=a;g.beginPath();g.arc(p.x,p.y,p.size*(1-k*.5),0,7);g.fill();}
  else if(p.kind==='plank'){g.save();g.translate(p.x,p.y);g.rotate(p.rot+k*3);g.globalAlpha=a;g.fillStyle='#5e4434';g.fillRect(-p.size/2,-1,p.size,2.2);g.restore();}
  else if(p.kind==='heal'){g.fillStyle='#7dffa1';g.globalAlpha=a;g.fillRect(p.x-1,p.y-3,2,6);g.fillRect(p.x-3,p.y-1,6,2);}
 }g.globalAlpha=1;
 for(const p of st.parts)if(p.kind==='label')drawLabel(g,p);
}

function rangeShape(g,c,r,w,h,R){const x0=c*CELL,y0=r*CELL,x1=(c+w)*CELL,y1=(r+h)*CELL;g.beginPath();g.moveTo(x0,y0-R);g.lineTo(x1,y0-R);g.arc(x1,y0,R,-Math.PI/2,0);g.lineTo(x1+R,y1);g.arc(x1,y1,R,0,Math.PI/2);g.lineTo(x0,y1+R);g.arc(x0,y1,R,Math.PI/2,Math.PI);g.lineTo(x0-R,y0);g.arc(x0,y0,R,Math.PI,Math.PI*1.5);g.closePath();}
const RES_COL={wood:'#d9a66b',iron:'#c9d3dc',coin:'#ffe28a'};
function resIcon(g,x,y,k,s){if(k==='wood'){g.fillStyle='#8a5a32';rr(g,x-s,y-s*.55,s*2,s*1.1,s*.5);g.fill();g.fillStyle='#d9a66b';dot(g,x+s*.8,y,s*.45);}else if(k==='iron'){g.fillStyle='#7d8690';g.beginPath();g.moveTo(x-s,y+s*.5);g.lineTo(x-s*.6,y-s*.5);g.lineTo(x+s*.6,y-s*.5);g.lineTo(x+s,y+s*.5);g.closePath();g.fill();g.fillStyle='#c9d3dc';g.fillRect(x-s*.5,y-s*.4,s,s*.25);}else{g.fillStyle='#a77d22';dot(g,x,y+s*.1,s);g.fillStyle='#e7bb48';dot(g,x,y,s);g.fillStyle='#7a5a14';g.fillRect(x-s*.3,y-s*.3,s*.6,s*.6);}}
// ---------- skill effects (one look per skill kind) ----------
const SK_COL={crane:'#ffd66b',focus:'#ff8a5c',blast:'#ffb347',nova:'#ff9d3a',barrage:'#ffcf6b',charge:'#ff6a3a',knock:'#7fd8ff',bind:'#c9d3dc',zone:'#ff7a2e',shield:'#9fe8ff',haste:'#ffe08a',healAll:'#7dffa1',healNear:'#7dffa1',healLow:'#7dffa1'};
function skillFx(g,f,p,t){const x=f.x*CELL,y=f.y*CELL,a=1-p,col=SK_COL[f.sk]||'#ffe08a';g.save();
 if(f.kind==='beam'){const tx=f.tx*CELL,ty=f.ty*CELL;g.globalAlpha=a;g.strokeStyle='#ffe2b0';g.lineWidth=3*a+1;g.beginPath();g.moveTo(x,y);g.lineTo(tx,ty);g.stroke();g.strokeStyle='#ff6a3a';g.lineWidth=1;g.stroke();
  g.strokeStyle='#ffcf6b';g.lineWidth=1.5;const R=10+6*p;g.beginPath();g.arc(tx,ty,R,0,7);g.moveTo(tx-R-4,ty);g.lineTo(tx-R+4,ty);g.moveTo(tx+R-4,ty);g.lineTo(tx+R+4,ty);g.moveTo(tx,ty-R-4);g.lineTo(tx,ty-R+4);g.moveTo(tx,ty+R-4);g.lineTo(tx,ty+R+4);g.stroke();g.restore();return;}
 if(f.kind==='mark'){// telegraph: a reticle shrinks onto the target, then the hit
  const R=f.r*CELL;g.globalAlpha=Math.min(1,a*1.6);g.strokeStyle=f.fire?'#ff7a2e':'#ffcf6b';g.lineWidth=2;g.setLineDash([6,5]);g.lineDashOffset=-t*30;g.beginPath();g.arc(x,y,R*(1.4-.4*p),0,7);g.stroke();g.setLineDash([]);
  g.fillStyle=f.fire?'rgba(255,110,30,.18)':'rgba(255,207,107,.16)';g.beginPath();g.arc(x,y,R,0,7);g.fill();
  if(f.sx!==undefined&&p<.5){const sx=f.sx*CELL,sy=f.sy*CELL,k=p/.5,mx=(sx+x)/2,my=Math.min(sy,y)-60;const bx=(1-k)*(1-k)*sx+2*(1-k)*k*mx+k*k*x,by=(1-k)*(1-k)*sy+2*(1-k)*k*my+k*k*y;g.fillStyle='#141414';dot(g,bx,by,5);g.fillStyle='#ffcf6b88';dot(g,bx,by,9);}
  g.restore();return;}
 // cast: the casting ship flashes a coloured sigil, then each kind adds its own shape
 const R=Math.max(f.w,f.h)*CELL*.75;g.globalAlpha=a;
 g.strokeStyle=col;g.lineWidth=2.5;g.beginPath();g.arc(x,y,R+p*18,0,7);g.stroke();
 g.lineWidth=1;for(let i=0;i<8;i++){const an=i/8*6.28+t*2;g.beginPath();g.moveTo(x+Math.cos(an)*(R+4),y+Math.sin(an)*(R+4));g.lineTo(x+Math.cos(an)*(R+12+p*14),y+Math.sin(an)*(R+12+p*14));g.stroke();}
 if(f.sk==='crane'){// two golden crane wings sweep out from the flagship across the fleet
  for(const sd of [-1,1]){for(let k=0;k<6;k++){const len=(120-k*12)*(.3+.7*Math.min(1,p*2.2)),an=-.25-k*.17;g.save();g.translate(x,y);g.scale(sd,1);g.rotate(an);const fg=g.createLinearGradient(0,0,len,0);fg.addColorStop(0,'rgba(255,248,230,.9)');fg.addColorStop(1,'rgba(255,214,107,0)');g.fillStyle=fg;g.beginPath();g.moveTo(0,-3);g.quadraticCurveTo(len*.6,-12,len,-2);g.quadraticCurveTo(len*.6,5,0,4);g.fill();g.restore();}}}
 else if(f.sk==='nova'||f.sk==='knock'){const RR=(f.r||2)*CELL*(.2+.9*p);g.strokeStyle=f.sk==='knock'?'#bff2ff':'#ffd36b';g.lineWidth=6*a;g.beginPath();g.arc(x,y,RR,0,7);g.stroke();
  if(f.sk==='knock'){g.strokeStyle='#ffffff';g.lineWidth=1.5;for(let i=0;i<12;i++){const an=i/12*6.28;g.beginPath();g.arc(x+Math.cos(an)*RR,y+Math.sin(an)*RR,4,an-1,an+1);g.stroke();}}}
 else if(f.sk==='charge'){g.fillStyle='rgba(255,120,50,.35)';rr(g,x-16,y-CELL*4*Math.min(1,p*2),32,CELL*4*Math.min(1,p*2),14);g.fill();for(let i=0;i<6;i++){g.strokeStyle='#ffd36b';g.lineWidth=1;g.beginPath();const lx=x-12+i*5;g.moveTo(lx,y-10);g.lineTo(lx,y-10-60*a);g.stroke();}}
 else if(f.sk==='shield'){g.strokeStyle='#bff2ff';g.lineWidth=1.4;const RR=R+10;for(let i=0;i<6;i++){const a1=i/6*6.28,a2=(i+1)/6*6.28;g.beginPath();g.moveTo(x+Math.cos(a1)*RR,y+Math.sin(a1)*RR);g.lineTo(x+Math.cos(a2)*RR,y+Math.sin(a2)*RR);g.lineTo(x,y);g.closePath();g.stroke();}g.fillStyle='rgba(159,232,255,.15)';g.beginPath();g.arc(x,y,RR,0,7);g.fill();}
 else if(f.sk==='haste'){g.strokeStyle='#ffe08a';g.lineWidth=2;for(let i=0;i<10;i++){const an=i/10*6.28;g.beginPath();g.moveTo(x+Math.cos(an)*R*.5,y+Math.sin(an)*R*.5);g.lineTo(x+Math.cos(an)*(R+40*p),y+Math.sin(an)*(R+40*p));g.stroke();}}
 else if(f.sk==='bind'){g.strokeStyle='#c9d3dc';g.lineWidth=2;g.setLineDash([4,3]);g.beginPath();g.arc(x,y,R+6,0,7);g.stroke();g.setLineDash([]);}
 else if(/^heal/.test(f.sk)){g.fillStyle='rgba(125,255,161,.18)';g.beginPath();g.arc(x,y,R+20*p,0,7);g.fill();g.fillStyle='#7dffa1';g.fillRect(x-2.5,y-R-14-10*p,5,14);g.fillRect(x-7,y-R-9.5-10*p,14,5);}
 else if(f.sk==='barrage'||f.sk==='blast'||f.sk==='focus'||f.sk==='zone'){g.fillStyle=`rgba(255,200,90,${.5*a})`;for(let i=0;i<5;i++){const an=-Math.PI/2+(i-2)*.35;dot(g,x+Math.cos(an)*(R+8),y+Math.sin(an)*(R+8),4+3*a);}}
 g.restore();}
// a buffed ship: shield dome, haste streaks, crane formation aura
function buffFx(g,game,s,px,py,pw,ph,t){
 if(s.shieldT>0&&drawFx(g,'shield',px+pw/2,py+ph/2,Math.max(pw,ph)*1.45,t*.4,Math.min(1,s.shieldT)*(.55+.1*Math.sin(t*6))));else if(s.shieldT>0){g.save();g.globalAlpha=Math.min(1,s.shieldT)*.9;const cx=px+pw/2,cy=py+ph/2,R=Math.max(pw,ph)*.62;g.strokeStyle='#bff2ff';g.lineWidth=1;for(let i=0;i<6;i++){const a1=i/6*6.28+t*.6,a2=(i+1)/6*6.28+t*.6;g.beginPath();g.moveTo(cx+Math.cos(a1)*R,cy+Math.sin(a1)*R);g.lineTo(cx+Math.cos(a2)*R,cy+Math.sin(a2)*R);g.stroke();}g.fillStyle=`rgba(159,232,255,${.1+.06*Math.sin(t*6)})`;g.beginPath();g.arc(cx,cy,R,0,7);g.fill();g.restore();}
 if(s.hasteT>0){g.save();g.strokeStyle='rgba(255,224,138,.6)';g.lineWidth=1.2;for(let i=0;i<4;i++){const yy=py+ph*(.2+i*.2),off=((t*90+i*17)%30);g.beginPath();g.moveTo(px-4-off,yy);g.lineTo(px-14-off,yy);g.moveTo(px+pw+4+off,yy);g.lineTo(px+pw+14+off,yy);g.stroke();}g.restore();}
 if(game.buffs&&game.buffs.crane>0){g.save();g.globalAlpha=Math.min(1,game.buffs.crane)*.7;const gg=g.createRadialGradient(px+pw/2,py+ph/2,4,px+pw/2,py+ph/2,Math.max(pw,ph));gg.addColorStop(0,'rgba(255,214,107,.35)');gg.addColorStop(1,'rgba(255,214,107,0)');g.fillStyle=gg;g.beginPath();g.arc(px+pw/2,py+ph/2,Math.max(pw,ph),0,7);g.fill();g.restore();}
}
// stunned / bound enemies get a readable marker
function statusFx(g,e,t,s){const x=e.x*CELL,y=e.y*CELL-16*s;
 if(e.stun>0&&drawFx(g,'stun',x,y,22*s,t*3,.95));else if(e.stun>0){for(let i=0;i<3;i++){const an=t*6+i*2.09;g.fillStyle='#ffe066';const sx2=x+Math.cos(an)*9,sy2=y+Math.sin(an)*3;g.beginPath();for(let k=0;k<5;k++){const a2=k/5*6.28-Math.PI/2;g.lineTo(sx2+Math.cos(a2)*2.6,sy2+Math.sin(a2)*2.6);const a3=a2+Math.PI/5;g.lineTo(sx2+Math.cos(a3)*1.1,sy2+Math.sin(a3)*1.1);}g.closePath();g.fill();}}
 if(e.bind>0&&drawFx(g,'chain',x,e.y*CELL,24*s,t*.6,.85));else if(e.bind>0){g.strokeStyle='#c9d3dc';g.lineWidth=1.5;for(let k=0;k<4;k++){g.beginPath();g.ellipse(x-6+k*4,e.y*CELL+10*s,2.2,1.4,0,0,7);g.stroke();}}}
// ---------- water texture: two tiled wavelet layers drifting in different directions + caustic glints ----------
let waveTile=null;
function makeWaveTile(){const c=document.createElement('canvas');c.width=c.height=160;const g=c.getContext('2d');let h=12345;const r=()=>{h=(h*1103515245+12345)>>>0;return h/4294967296;};
 g.lineCap='round';for(let i=0;i<70;i++){const x=r()*160,y=r()*160,w=6+r()*16,a=.05+r()*.09;g.strokeStyle=`rgba(255,255,255,${a})`;g.lineWidth=.8+r()*1.1;for(const [dx,dy] of [[0,0],[160,0],[-160,0],[0,160],[0,-160]]){g.beginPath();g.moveTo(x+dx-w/2,y+dy);g.quadraticCurveTo(x+dx,y+dy-2.5-r()*2,x+dx+w/2,y+dy);g.stroke();}}
 for(let i=0;i<40;i++){const x=r()*160,y=r()*160;g.fillStyle=`rgba(0,10,30,${.04+r()*.05})`;g.beginPath();g.ellipse(x,y,8+r()*14,2+r()*2,0,0,7);g.fill();}
 return c;}
function waterTexture(g,t,game){if(!waveTile)waveTile=makeWaveTile();const pat=g.createPattern(waveTile,'repeat');
 g.save();g.globalAlpha=.9;g.fillStyle=pat;g.translate((t*7)%160,(t*3)%160);g.fillRect(-160,-160,W+320,H+320);g.restore();
 g.save();g.globalAlpha=.55;g.fillStyle=pat;g.translate(-(t*4)%160,(t*6)%160);g.scale(1.6,1.6);g.fillRect(-160,-160,W,H);g.restore();
 // caustic shimmer in our shallow half
 // (one path, one stroke: the separate strokes were the biggest cost of a frame)
 g.save();g.globalAlpha=.08+.03*Math.sin(t*1.3);g.strokeStyle='#d8fff6';g.lineWidth=1;const y0=C.MID*CELL;g.beginPath();for(let i=0;i<9;i++){const yy=y0+20+i*34+Math.sin(t*.8+i)*6;g.moveTo(0,yy+Math.sin(t*1.4+i)*5);for(let x=20;x<=W;x+=20)g.lineTo(x,yy+Math.sin(x*.04+t*1.4+i)*5);}g.stroke();g.restore();
 // depth haze on the enemy horizon
 const hz=g.createLinearGradient(0,0,0,90);hz.addColorStop(0,'rgba(6,12,24,.55)');hz.addColorStop(1,'rgba(6,12,24,0)');g.fillStyle=hz;g.fillRect(0,0,W,90);}
// ---------- full board ----------
function draw(g,game,t,view={}){
 const st=view.fx;
 let sx=0,sy=0;if(st&&st.shake>0){sx=(Math.random()-.5)*6*st.shake;sy=(Math.random()-.5)*6*st.shake;}
 g.setTransform(2,0,0,2,sx*2,sy*2);
 {const bg=background(game);g.drawImage(bg,0,0,W,H);waterTexture(g,t,game);g.drawImage(bg.top,0,0,W,H);}
 // moving light on the water
 g.lineWidth=1.2;
 // glints grouped into three brightness steps so they cost three strokes instead of 34
 for(let b=0;b<3;b++){g.strokeStyle=`rgba(255,255,255,${.04+.04*b+.02*Math.sin(t*1.5+b*2)})`;g.beginPath();for(let i=b;i<34;i+=3){const h=hash(i*53+7),x=(h%W+t*(6+h%7))%W,y=(h>>>8)%H,ci=Math.floor(x/CELL),ri=Math.floor(y/CELL);if(game.island[ri]?.[ci])continue;g.moveTo(x,y);g.quadraticCurveTo(x+6,y-3,x+12,y);}g.stroke();}
 // island foam breathes in and out
 {const bg=background(game),k=Math.sin(t*1.4);g.globalAlpha=.28+.18*k;const s=1+.012*k;g.drawImage(bg.foam,W*(1-s)/2,H*(1-s)/2,W*s,H*s);g.globalAlpha=1;}
 // 합포 tides: chevrons drift down the enemy sea at flood (enemies faster), up at ebb (slower)
 if(game.tide){const hi=game.tide.high,dir=hi?1:-1,sp=hi?26:12;g.strokeStyle=hi?'rgba(160,220,255,.22)':'rgba(160,220,255,.12)';g.lineWidth=1.6;
  for(let i=0;i<14;i++){const x=(i+.5)*CELL,y0=((hash(i*17)%(C.MID*CELL))+dir*t*sp)%(C.MID*CELL),y=y0<0?y0+C.MID*CELL:y0;if(game.island[Math.floor(y/CELL)]?.[i])continue;g.beginPath();g.moveTo(x-5,y-dir*4);g.lineTo(x,y+dir*1);g.lineTo(x+5,y-dir*4);g.stroke();}
  const label=(hi?'🌊 밀물 · 적 빠름':'🌊 썰물 · 적 느림')+(game.phase==='battle'?` ${Math.ceil(game.tide.t)}초`:'');g.font='bold 9px system-ui';const tw=g.measureText(label).width+12,lx=W-tw-6,ly=C.MID*CELL-26;
  g.fillStyle=hi?'#123a5ae6':'#1b2c3ee6';rr(g,lx,ly,tw,15,7);g.fill();g.strokeStyle=hi?'#7fd0ff88':'#7fd0ff44';g.lineWidth=1;rr(g,lx,ly,tw,15,7);g.stroke();g.fillStyle=hi?'#d8f1ff':'#a9c4dc';g.textAlign='left';g.fillText(label,lx+6,ly+11);}
 // enemy route preview during build
 if(game.phase==='build'&&view.path)view.path.forEach((p,i)=>drawPath(g,p,t,i===Math.floor(view.path.length/2)));
 // placement highlight + ghost ship (build: new 사후선, move: the selected ship's footprint)
 if(view.mode==='build'||view.mode==='move'||view.drag){
  for(let r=C.MID;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++){if(game.island[r][c]||game.shipAt(c,r))continue;g.fillStyle='rgba(124,240,177,.08)';rr(g,c*CELL+3,r*CELL+3,CELL-6,CELL-6,6);g.fill();}
  if(view.hover){const {c,r,type,ok}=view.hover,[cw,ch]=C.SIZE[C.SHIPS[type].tier];
   if(ok){const R=C.SHIPS[type].range*.65*CELL;g.fillStyle='rgba(124,240,177,.06)';g.strokeStyle='rgba(124,240,177,.45)';g.lineWidth=1.2;g.setLineDash([4,4]);rangeShape(g,c,r,cw,ch,R);g.fill();g.stroke();g.setLineDash([]);
    shipArt(g,c*CELL,r*CELL,type,view.ghostParts||{},t,{ghost:true});}
   g.strokeStyle=ok?'#7cf0b1':'#ff5d5d';g.lineWidth=2;g.setLineDash([5,3]);rr(g,c*CELL+1.5,r*CELL+1.5,cw*CELL-3,ch*CELL-3,7);g.stroke();g.setLineDash([]);
   if(!ok){g.fillStyle='#ff5d5d33';rr(g,c*CELL+1.5,r*CELL+1.5,cw*CELL-3,ch*CELL-3,7);g.fill();}}
 }
 // island garrison: workers and defenders standing on island cells
 for(const u of game.units){if(!u.isl)continue;const [c,r]=u.isl;unit(g,(c+.5)*CELL,(r+.42)*CELL,12,u.line,u.grade,t,null,game.phase==='battle');
  if(view.selectedUnit===u.uid){g.strokeStyle='#ffe28a';g.lineWidth=1.5;g.beginPath();g.arc((c+.5)*CELL,(r+.5)*CELL,15,0,7);g.stroke();}}
 if(view.mode==='island'){for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++){if(!game.island[r][c]||game.unitOnIsland(c,r))continue;const k=.5+.5*Math.sin(t*5);g.strokeStyle=`rgba(255,226,138,${.5+.4*k})`;g.lineWidth=2;g.setLineDash([4,3]);rr(g,c*CELL+4,r*CELL+4,CELL-8,CELL-8,8);g.stroke();g.setLineDash([]);}}
 // fire zones and chains
 for(const z of game.zones){if(z.kind!=='fire')continue;const R=z.r*CELL,rg=g.createRadialGradient(z.x*CELL,z.y*CELL,2,z.x*CELL,z.y*CELL,R);rg.addColorStop(0,'rgba(255,220,90,.55)');rg.addColorStop(.6,'rgba(255,110,30,.35)');rg.addColorStop(1,'rgba(255,60,20,0)');g.fillStyle=rg;g.beginPath();g.arc(z.x*CELL,z.y*CELL,R*(1+.05*Math.sin(t*18)),0,7);g.fill();
  const zx=z.x*CELL,zy=z.y*CELL,n=Math.min(9,4+Math.round(z.r*4));if(fxi('fire')){for(let i=0;i<Math.min(6,n);i++){const an=i/6*6.28+i,d=R*.55*((i*37%10)/10);drawFx(g,'fire',zx+Math.cos(an)*d,zy+Math.sin(an)*d*.7-6,16+4*Math.sin(t*9+i*1.7),Math.sin(t*3+i)*.08,.9*Math.min(1,z.t));}continue;}
  for(let i=0;i<n;i++){const an=i/n*6.28+i,d=R*.55*((i*37%10)/10),fx=zx+Math.cos(an)*d,fy=zy+Math.sin(an)*d*.7,h=8+6*Math.sin(t*9+i*1.7);g.fillStyle='rgba(255,120,30,.75)';g.beginPath();g.moveTo(fx-4,fy+3);g.quadraticCurveTo(fx-3,fy-h*.5,fx,fy-h);g.quadraticCurveTo(fx+3,fy-h*.5,fx+4,fy+3);g.closePath();g.fill();g.fillStyle='rgba(255,230,120,.85)';g.beginPath();g.moveTo(fx-2,fy+2);g.quadraticCurveTo(fx-1,fy-h*.3,fx,fy-h*.6);g.quadraticCurveTo(fx+1,fy-h*.3,fx+2,fy+2);g.closePath();g.fill();}}
 // range of the selected ship
 for(const s of game.ships){if(view.selected!==s.id)continue;const st2=game.shipStats(s),p=game.shipPos(s);
  g.fillStyle='rgba(255,226,138,.07)';g.strokeStyle='rgba(255,226,138,.7)';g.lineWidth=1.5;g.setLineDash([6,4]);g.lineDashOffset=-t*10;rangeShape(g,p.x,p.y,p.w,p.h,st2.range*CELL);g.fill();g.stroke();g.setLineDash([]);g.lineDashOffset=0;}
 // skill area preview for the selected ship (dashed, in the skill's colour)
 for(const s of game.ships){if(view.selected!==s.id||!game.skillsOf)continue;const st2=game.shipStats(s),[cx,cy]=game.shipCenter(s);for(const sk of game.skillsOf(s)){const col=SK_COL[sk.kind]||'#ffe08a';let R=(st2.range+.5)*CELL;if(sk.kind==='nova')R=(sk.r+Math.max(st2.w,st2.h)/2)*CELL;else if(sk.r&&sk.kind!=='blast'&&sk.kind!=='bind')R=sk.r*CELL;if(sk.kind==='crane')continue;g.strokeStyle=col;g.globalAlpha=.55;g.lineWidth=1.2;g.setLineDash([2,6]);g.lineDashOffset=t*12;g.beginPath();g.arc(cx*CELL,cy*CELL,R,0,7);g.stroke();g.setLineDash([]);g.lineDashOffset=0;g.globalAlpha=1;g.fillStyle=col;g.font='bold 9px system-ui';g.textAlign='center';g.fillText(sk.name,cx*CELL,cy*CELL-R-4);}}
 // ships
 for(const s of game.ships){
  const sel=view.selected===s.id,fire=st?st.flash.get(s.id)||0:0,p=game.shipPos(s),px=p.x*CELL,py=p.y*CELL,pw=p.w*CELL,ph=p.h*CELL;
  if(s.sail){g.strokeStyle='rgba(255,255,255,.35)';g.setLineDash([3,4]);g.lineWidth=1.2;rr(g,s.c*CELL+2,s.r*CELL+2,pw-4,ph-4,8);g.stroke();g.setLineDash([]);}
  if(sel){g.fillStyle='rgba(255,226,138,.16)';rr(g,px+1,py+1,pw-2,ph-2,8);g.fill();}
  if(view.dragId===s.id)g.globalAlpha=.45;else if(s.npc&&s.npc.ttl)g.globalAlpha=Math.min(1,s.npc.ttl/2);
  shipArt(g,px,py,s.type,s.parts,t+s.id,{down:s.down,flash:s.flash,fire,hurt:s.down?1:hurtOf(s.hp,game.shipStats(s).maxHp)});g.globalAlpha=1;
  buffFx(g,game,s,px,py,pw,ph,t);
  {const cr=game.crewOf(s);cr.forEach((u,i)=>{if(u.gen)return;const n=cr.length,fx2=px+pw/2+(n>1?(i%2?1:-1)*Math.min(pw*.22,9):0),fy2=py+ph*(.28+.5*(n>1?Math.floor(i/2)/Math.max(1,Math.ceil(n/2)-1||1):.5)),cs=crewSprite(u.line,u.grade),bob=game.phase==='battle'&&!s.down?Math.sin(t*7+i+s.id)*.5:0;g.drawImage(cs,fx2-8,fy2-9+bob,16,18);});}
  if(sel){g.strokeStyle='#ffe28a';g.lineWidth=2;rr(g,px+1,py+1,pw-2,ph-2,8);g.stroke();}
  const st2=game.shipStats(s);
  if(s.hp<st2.maxHp&&!s.down){const f=s.hp/st2.maxHp,bx=px+6,by=py+ph-6,bw=pw-12;g.fillStyle='#000b';rr(g,bx-1,by-1,bw+2,5,2.5);g.fill();g.fillStyle=f>.5?'#6cf08f':f>.25?'#ffd166':'#ff6b5b';rr(g,bx,by,bw*f,3,1.5);g.fill();}
  // crew pips (filled = boarded) and the general's star badge
  if(s.npc){g.strokeStyle='rgba(127,208,255,.75)';g.lineWidth=1.5;g.setLineDash([4,3]);rr(g,px+1,py+1,pw-2,ph-2,8);g.stroke();g.setLineDash([]);
   const tx=s.npc.short||'NPC';g.font='bold 8px system-ui';const tw=g.measureText(tx).width+8;g.fillStyle='#0b2a44e6';rr(g,px+pw/2-tw/2,py-5,tw,11,5);g.fill();g.fillStyle='#bfe6ff';g.textAlign='center';g.fillText(tx,px+pw/2,py+3);
   if(s.down){g.fillStyle='#000a';rr(g,px+pw/2-16,py+ph/2-7,32,14,7);g.fill();g.fillStyle='#ffb3a4';g.font='bold 9px system-ui';g.textAlign='center';g.fillText('대파',px+pw/2,py+ph/2+3);}continue;}
  if(view.ready&&view.ready.has(s.id)&&game.phase==='build'){const bx=px+pw/2,by=py+5,k=.5+.5*Math.sin(t*4);g.fillStyle='#000b';dot(g,bx,by,6.5);g.fillStyle=`rgba(124,240,177,${.75+.25*k})`;dot(g,bx,by,5.2);g.fillStyle='#0c2a1c';g.beginPath();g.moveTo(bx,by-3.4);g.lineTo(bx+3,by+.4);g.lineTo(bx+1.1,by+.4);g.lineTo(bx+1.1,by+3);g.lineTo(bx-1.1,by+3);g.lineTo(bx-1.1,by+.4);g.lineTo(bx-3,by+.4);g.closePath();g.fill();}
  const crew=game.crewOf(s),cap=game.crewCap(s);for(let i=0;i<cap;i++){const cx2=px+pw/2+(i-(cap-1)/2)*6,cy2=py+ph-1;g.fillStyle='#000b';dot(g,cx2,cy2,2.6);const u=crew[i];g.fillStyle=u?(u.gen?'#ffd34d':GRADE_COL[u.grade]):'#33455c';dot(g,cx2,cy2,1.8);}
  const gu=crew.find(u=>u.gen);if(gu)badge(g,px+pw-8,py+8,C.GENERALS[gu.gen]);
  if(game.skillsOf){const sks=game.skillsOf(s);if(sks.length&&!s.down){const max=s.cdMax||sks[0].cd,f=game.phase==='battle'?Math.max(0,Math.min(1,1-s.cd.s/max)):1,cx3=px+9,cy3=py+ph-12,ready=f>=.98;
   g.fillStyle='#000b';dot(g,cx3,cy3,7);g.strokeStyle=ready?`rgba(255,226,138,${.7+.3*Math.sin(t*8)})`:'#9fb4cc';g.lineWidth=2.4;g.beginPath();g.arc(cx3,cy3,5.4,-Math.PI/2,-Math.PI/2+f*6.283);g.stroke();g.fillStyle=ready?'#ffe28a':'#c3d0de';g.font='bold 7px system-ui';g.textAlign='center';g.fillText('★',cx3,cy3+2.5);
   if(ready&&game.phase==='battle'){g.strokeStyle=`rgba(255,226,138,${.25+.2*Math.sin(t*6)})`;g.lineWidth=2;rr(g,px-1,py-1,pw+2,ph+2,9);g.stroke();}}}
  g.fillStyle='#0b1626cc';g.font='bold 7px system-ui';g.textAlign='left';const tier='Ⅰ Ⅱ Ⅲ Ⅳ Ⅴ'.split(' ')[st2.tier-1];g.fillText(tier,px+3,py+9);
  if(s.down){g.fillStyle='#000a';rr(g,px+pw/2-16,py+ph/2-7,32,14,7);g.fill();g.fillStyle='#ffb3a4';g.font='bold 9px system-ui';g.textAlign='center';g.fillText('대파',px+pw/2,py+ph/2+3);}
 }
 // the ship being dragged follows the pointer
 if(view.drag&&view.dragId){const s=game.ships.find(x=>x.id===view.dragId);if(s){const [cw,ch]=C.SIZE[C.SHIPS[s.type].tier];shipArt(g,view.drag.x*CELL-cw*CELL/2,view.drag.y*CELL-ch*CELL/2,s.type,s.parts,t,{ghost:true});}}
 // enemies
 for(const e of game.enemies)if(!e.gone){enemyShip(g,e,t,st&&st.trails.get(e.id),st&&st.hitE?st.hitE.get(e.id)||0:0);if((e.stun>0||e.bind>0)&&e.type!=='fort')statusFx(g,e,t,e.type==='boss'?2.1:e.type==='heavy'?1.5:1);}
 // shots
 for(const s of game.shots){const x=s.x*CELL,y=s.y*CELL,a=s.ang||0;
  if(s.kind==='arrow'||s.kind==='earrow'){const col=s.kind==='earrow'?'#ffb08a':s.gold?'#ffe066':'#f4ead0';
   g.strokeStyle='#00000040';g.lineWidth=1.2;g.beginPath();g.moveTo(x+1.5,y+2.5);g.lineTo(x+1.5-Math.cos(a)*9,y+2.5-Math.sin(a)*9);g.stroke();
   g.strokeStyle=col;g.lineWidth=1.4;g.beginPath();g.moveTo(x,y);g.lineTo(x-Math.cos(a)*10,y-Math.sin(a)*10);g.stroke();
   const bx=x-Math.cos(a)*9,by=y-Math.sin(a)*9;g.strokeStyle=s.kind==='earrow'?'#ff6b4a':'#d9503f';g.lineWidth=1;g.beginPath();g.moveTo(bx,by);g.lineTo(bx-Math.cos(a-.6)*3,by-Math.sin(a-.6)*3);g.moveTo(bx,by);g.lineTo(bx-Math.cos(a+.6)*3,by-Math.sin(a+.6)*3);g.stroke();
   if(s.gold){g.fillStyle='#ffe06655';g.beginPath();g.arc(x,y,3,0,7);g.fill();}}
  else{s._tr=s._tr||[];s._tr.push([x,y]);if(s._tr.length>7)s._tr.shift();
   for(let i=0;i<s._tr.length-1;i++){const p=s._tr[i];g.fillStyle=`rgba(210,210,210,${.08+i*.04})`;g.beginPath();g.arc(p[0],p[1],1.5+i*.35,0,7);g.fill();}
   const big=s.kind==='eball';g.fillStyle='#00000045';g.beginPath();g.arc(x+2,y+3,big?3.4:3,0,7);g.fill();g.fillStyle='#141414';g.beginPath();g.arc(x,y,big?3.6:3.2,0,7);g.fill();g.fillStyle='#ffffff40';g.beginPath();g.arc(x-1,y-1,1.2,0,7);g.fill();}}
 if(st)drawParts(g,st);
 // boss health bar across the top while a flagship is on the board
 const boss=game.enemies.find(e=>!e.gone&&C.ETYPES[e.type].boss);
 if(boss){const f=Math.max(0,boss.hp/boss.maxHp),bw=W*.56,bx=(W-bw)/2,by=view.bossY||74;g.fillStyle='#0b1626e0';rr(g,bx-6,by-13,bw+12,25,8);g.fill();g.strokeStyle='#ff6b5b88';g.lineWidth=1;rr(g,bx-6,by-13,bw+12,25,8);g.stroke();
  g.font='bold 9px system-ui,sans-serif';g.textAlign='left';g.fillStyle='#ffd0c8';g.fillText('🚩 '+C.ETYPES.boss.name,bx,by-3);g.textAlign='right';g.fillText(Math.ceil(f*100)+'%',bx+bw,by-3);
  g.fillStyle='#000a';rr(g,bx,by,bw,6,3);g.fill();const hg=g.createLinearGradient(bx,0,bx+bw,0);hg.addColorStop(0,'#ff4a3a');hg.addColorStop(1,'#ffb36b');g.fillStyle=hg;rr(g,bx,by,Math.max(6,bw*f),6,3);g.fill();}
 // core effects (flash rings, gold, skill rings)
 for(const f of game.fx){const p=f.t/f.dur,x=f.x*CELL,y=f.y*CELL;
  if(f.kind==='boom'){const R=(f.r||.5)*CELL;const rg=g.createRadialGradient(x,y,0,x,y,R*(.5+p*.7));rg.addColorStop(0,`rgba(255,250,210,${.9*(1-p)})`);rg.addColorStop(.5,`rgba(255,160,50,${.7*(1-p)})`);rg.addColorStop(1,'rgba(255,80,20,0)');g.fillStyle=rg;g.beginPath();g.arc(x,y,R*(.5+p*.7),0,7);g.fill();g.strokeStyle=`rgba(255,240,200,${.8*(1-p)})`;g.lineWidth=2;g.beginPath();g.arc(x,y,R*(.6+p*.8),0,7);g.stroke();}
  else if(f.kind==='hit'){g.fillStyle=`rgba(255,230,180,${1-p})`;g.beginPath();g.arc(x,y,2+p*4,0,7);g.fill();}
  else if(f.kind==='sink'){g.globalAlpha=1-p;g.fillStyle='#ffffff40';g.beginPath();g.ellipse(x,y,10+p*18,(10+p*18)*.6,0,0,7);g.fill();g.save();g.translate(x,y);g.rotate(p*1.2);g.fillStyle='#3a2a20';g.fillRect(-7+p*4,-3,14-p*8,6-p*4);g.restore();g.globalAlpha=1;}
  else if(f.kind==='res'){g.globalAlpha=1-p*p;const yy=y-8-p*18;resIcon(g,x-9,yy-3,f.res,3.6);g.font='bold 11px system-ui';g.textAlign='left';g.lineWidth=3;g.strokeStyle='#1a1205';g.strokeText('+'+f.n,x-4,yy);g.fillStyle=RES_COL[f.res];g.fillText('+'+f.n,x-4,yy);g.globalAlpha=1;}
  else if(f.kind==='ram'){g.strokeStyle=`rgba(255,240,200,${1-p})`;g.lineWidth=2;for(let k=0;k<5;k++){const a=-Math.PI/2+(k-2)*.4;g.beginPath();g.moveTo(x+Math.cos(a)*10,y-12+Math.sin(a)*10);g.lineTo(x+Math.cos(a)*(16+p*10),y-12+Math.sin(a)*(16+p*10));g.stroke();}}
  else if(f.kind==='charge'){g.fillStyle=`rgba(255,150,60,${.45*(1-p)})`;rr(g,x-14,y-f.len*CELL*(.4+.6*p),28,f.len*CELL*(.4+.6*p),12);g.fill();}
  else if(f.kind==='chain'){g.strokeStyle=`rgba(190,200,210,${p<.85?.9:(1-p)*6})`;g.lineWidth=1.6;g.setLineDash([3,2]);g.beginPath();g.arc(x,y,f.r*CELL,0,7);g.stroke();g.setLineDash([]);for(let k=0;k<6;k++){const a=k/6*6.28+t;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*f.r*CELL,y+Math.sin(a)*f.r*CELL);g.stroke();}}
  else if(f.kind==='cast'||f.kind==='beam'||f.kind==='mark')skillFx(g,f,p,t);
  else if(f.kind==='gold'){g.globalAlpha=1-p*p;const yy=y-8-p*18;g.fillStyle='#e0b440';g.beginPath();g.arc(x-9,yy-3,3.5,0,7);g.fill();g.fillStyle='#8a6a1c';g.fillRect(x-10,yy-4,2,2);g.font='bold 11px system-ui';g.textAlign='left';g.lineWidth=3;g.strokeStyle='#2a1a00';g.strokeText('+'+f.n,x-4,yy);g.fillStyle='#ffe28a';g.fillText('+'+f.n,x-4,yy);g.globalAlpha=1;}
  else if(f.kind==='crit'){g.globalAlpha=1-p*p;g.font='bold 10px system-ui';g.textAlign='center';g.lineWidth=3;g.strokeStyle='#2a0a00';const yy=y-p*16;g.strokeText('치명!',x,yy);g.fillStyle='#ffdf5a';g.fillText('치명!',x,yy);g.globalAlpha=1;}
  else if(f.kind==='ring'){g.strokeStyle=f.color;g.globalAlpha=1-p;g.lineWidth=3;g.beginPath();g.arc(x,y,f.r*CELL*(.3+.7*p),0,7);g.stroke();g.lineWidth=1;g.beginPath();g.arc(x,y,f.r*CELL*(.2+.6*p),0,7);g.stroke();g.globalAlpha=1;}}
 g.setTransform(2,0,0,2,0,0);
}
function badge(g,x,y,gen){const col=gen.star>=5?'#ffd34d':gen.star>=4?'#f7a948':gen.star>=3?'#b98cff':gen.star>=2?'#7fd0ff':'#cfd8e3';
 g.fillStyle='#000a';g.beginPath();g.arc(x,y,7.5,0,7);g.fill();g.fillStyle=col;g.beginPath();g.arc(x,y,6.3,0,7);g.fill();
 g.fillStyle='#1a1205';g.font='bold 8px system-ui';g.textAlign='center';g.fillText(gen.star+'★',x,y+3);}
// Enemy route preview: a soft red lane with chevrons marching along it, plus a spawn marker at the top.
function drawPath(g,path,t,main){if(path.length<2)return;
 g.lineCap='round';g.lineJoin='round';g.strokeStyle=main?'rgba(255,90,70,.16)':'rgba(255,90,70,.07)';g.lineWidth=11;g.beginPath();g.moveTo(path[0][0]*CELL,path[0][1]*CELL);for(const [x,y] of path)g.lineTo(x*CELL,y*CELL);g.stroke();g.lineCap='butt';g.lineJoin='miter';
 g.lineCap='butt';g.lineJoin='miter';if(!main)return;
 // chevrons every ~22px, moving downstream
 let segs=[],total=0;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])*CELL;segs.push([a,b,l]);total+=l;}
 const gap=22;for(let d=(t*18)%gap;d<total;d+=gap){let rest=d;for(const [a,b,l] of segs){if(rest>l){rest-=l;continue;}const k=rest/l,x=(a[0]+(b[0]-a[0])*k)*CELL,y=(a[1]+(b[1]-a[1])*k)*CELL,ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
   g.save();g.translate(x,y);g.rotate(ang);g.strokeStyle='rgba(255,140,120,.75)';g.lineWidth=2;g.beginPath();g.moveTo(-3,-4);g.lineTo(2,0);g.lineTo(-3,4);g.stroke();g.restore();break;}}
 const s=path[0];g.fillStyle='rgba(255,80,60,.85)';g.beginPath();g.moveTo(s[0]*CELL-6,2);g.lineTo(s[0]*CELL+6,2);g.lineTo(s[0]*CELL,9);g.closePath();g.fill();}

// ---------- portraits ----------
function portrait(g,ship,t,type){const cw=g.canvas.width,ch=g.canvas.height;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cw,ch);
 const bg=g.createLinearGradient(0,0,0,ch);bg.addColorStop(0,'#1d5a70');bg.addColorStop(1,'#2a7a7c');g.fillStyle=bg;g.fillRect(0,0,cw,ch);
 const ty=type||ship.type,[w,h]=C.SIZE[C.SHIPS[ty].tier];const sc=Math.min(cw/(w*CELL+22),ch/(h*CELL+18));g.setTransform(sc,0,0,sc,(cw-w*CELL*sc)/2,(ch-h*CELL*sc)/2+4*sc);shipArt(g,0,0,ty,ship?ship.parts:{},t,{still:true});g.setTransform(1,0,0,1,0,0);}
// Generals: original code-drawn bust portraits. Historic names only; looks are invented.
const LOOK={
 yisunsin:{hat:'helmet',plume:'#c0392b',armor:'#7a1d1d',beard:'long',bg:['#ffdf7a','#b8791d']},
 yieokgi:{hat:'helmet',plume:'#2f5fb3',armor:'#2c3e6b',beard:'short',bg:['#ffc36b','#a85d1a']},
 jeongun:{hat:'helmet',plume:'#e8c547',armor:'#5a2a2a',beard:'goatee',bg:['#ffc36b','#a85d1a']},
 eoyeongdam:{hat:'gat',armor:'#2e5a5a',beard:'long',bg:['#cfa8ff','#5b3a9a']},
 nadaeyong:{hat:'band',armor:'#6b4a2a',beard:'short',bg:['#cfa8ff','#5b3a9a'],tool:true},
 gwonjun:{hat:'gat',armor:'#7a3a1a',beard:'goatee',bg:['#cfa8ff','#5b3a9a']},
 songhuirip:{hat:'helmet',plume:'#7a7a7a',armor:'#3a4a3a',beard:'none',bg:['#9fdcff','#2a6a9a']},
 archerCap:{hat:'gat',armor:'#1b2a5a',beard:'none',bg:['#9fdcff','#2a6a9a'],bow:true},
 drummer:{hat:'band',armor:'#5a5a5a',beard:'none',bg:['#e3e9f0','#6a7a8a'],drum:true},
 quarter:{hat:'gat',armor:'#4a5a3a',beard:'short',bg:['#e3e9f0','#6a7a8a']}
};
function lookOf(id){if(LOOK[id])return LOOK[id];const G=C.GENERALS&&C.GENERALS[id];if(!G)return LOOK.drummer;let h=0;for(const ch of id)h=(h*31+ch.charCodeAt(0))>>>0;
 const BG={전설:['#ffdf7a','#b8791d'],영웅:['#ffc36b','#a85d1a'],희귀:['#cfa8ff','#5b3a9a'],일반:['#9fdcff','#2a6a9a']};
 return{hat:['helmet','gat','helmet','band'][h%4],plume:['#c0392b','#2f5fb3','#e8c547','#2f8a4a'][(h>>3)%4],armor:['#5a2a2a','#2c3e6b','#3a4a3a','#6b4a2a','#2e5a5a'][(h>>5)%5],beard:['long','short','goatee','none'][(h>>7)%4],bg:BG[G.grade]||BG.일반};}
function general(g,id){const gi=img('gen_'+id);if(gi){const s=g.canvas.width;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,s,s);g.save();g.beginPath();g.arc(s/2,s/2,s/2-1,0,7);g.clip();g.drawImage(gi.el,0,0,s,s);g.restore();g.strokeStyle='#00000066';g.lineWidth=Math.max(1,s/32);g.beginPath();g.arc(s/2,s/2,s/2-1,0,7);g.stroke();return;}
 const s=g.canvas.width,L=lookOf(id);g.setTransform(s/64,0,0,s/64,0,0);g.clearRect(0,0,64,64);
 const bg=g.createRadialGradient(24,18,4,32,32,40);bg.addColorStop(0,L.bg[0]);bg.addColorStop(1,L.bg[1]);g.fillStyle=bg;g.beginPath();g.arc(32,32,32,0,7);g.fill();
 g.save();g.beginPath();g.arc(32,32,31,0,7);g.clip();
 g.globalAlpha=.18;g.fillStyle='#fff';for(let k=0;k<8;k++){const a=k*Math.PI/4+.2;g.beginPath();g.moveTo(32,30);g.lineTo(32+Math.cos(a-.12)*50,30+Math.sin(a-.12)*50);g.lineTo(32+Math.cos(a+.12)*50,30+Math.sin(a+.12)*50);g.closePath();g.fill();}g.globalAlpha=1;
 // body / armor
 g.fillStyle=L.armor;g.beginPath();g.moveTo(8,64);g.quadraticCurveTo(10,44,32,42);g.quadraticCurveTo(54,44,56,64);g.closePath();g.fill();
 if(L.hat==='helmet'){// lamellar armor scales + shoulder guards with gold studs
  g.strokeStyle='#00000038';g.lineWidth=.8;for(let row=0;row<5;row++)for(let col=0;col<9;col++){g.beginPath();g.arc(12+col*5+(row%2)*2.5,47+row*4,2.6,0,Math.PI);g.stroke();}
  g.fillStyle='#ffffff18';for(let row=0;row<5;row++)for(let col=0;col<9;col++)g.fillRect(12+col*5+(row%2)*2.5-1.4,47+row*4,1.2,1);
  g.fillStyle='#2a2f36';g.beginPath();g.ellipse(12,50,8,5.5,-.4,0,7);g.fill();g.beginPath();g.ellipse(52,50,8,5.5,.4,0,7);g.fill();g.fillStyle='#c9a648';for(const sx of [9,13,51,55])dot(g,sx,49.5,1.1);}
 else{// robe folds and a sash
  g.strokeStyle='#00000030';g.lineWidth=1;g.beginPath();g.moveTo(20,46);g.quadraticCurveTo(24,56,22,64);g.moveTo(44,46);g.quadraticCurveTo(40,56,42,64);g.stroke();
  g.fillStyle='#ffffff16';g.beginPath();g.moveTo(10,64);g.quadraticCurveTo(12,48,24,44);g.lineTo(20,64);g.closePath();g.fill();g.fillStyle='#b8432c';g.fillRect(14,57,36,3);g.fillStyle='#ffffff30';g.fillRect(14,57,36,1);}
 g.strokeStyle='#c9a648';g.lineWidth=1.2;g.beginPath();g.moveTo(25,42);g.lineTo(32,53);g.lineTo(39,42);g.stroke();
 g.fillStyle='#e8d6a8';g.beginPath();g.moveTo(26,42);g.lineTo(32,52);g.lineTo(38,42);g.closePath();g.fill();
 if(L.drum){g.fillStyle='#a03a2a';g.beginPath();g.ellipse(50,56,9,6,0,0,7);g.fill();g.fillStyle='#f0e0c0';g.beginPath();g.ellipse(50,53,9,3.5,0,0,7);g.fill();}
 if(L.bow){g.strokeStyle='#6b4a2a';g.lineWidth=2;g.beginPath();g.arc(54,46,14,2.2,4.1);g.stroke();g.strokeStyle='#eee';g.lineWidth=.6;g.beginPath();g.moveTo(46,35);g.lineTo(46,58);g.stroke();}
 if(L.tool){g.fillStyle='#9a9a9a';g.fillRect(48,44,10,4);g.fillStyle='#6b4a2a';g.fillRect(51,47,3,12);}
 // neck + face
 g.fillStyle='#d9a477';g.fillRect(28,36,8,8);
 {const fg=g.createRadialGradient(28,24,2,32,29,14);fg.addColorStop(0,'#ffdcb6');fg.addColorStop(1,'#e9b98a');g.fillStyle=fg;g.beginPath();g.ellipse(32,29,11,13,0,0,7);g.fill();}
 g.fillStyle='#00000014';g.beginPath();g.ellipse(32,29,11,13,0,-.3,Math.PI*.55);g.lineTo(34,30);g.closePath();g.fill();
 g.fillStyle='#e8907a33';g.beginPath();g.ellipse(25,33,2.6,1.6,0,0,7);g.fill();g.beginPath();g.ellipse(39,33,2.6,1.6,0,0,7);g.fill();
 g.fillStyle='#e0b080';g.beginPath();g.ellipse(21.5,30,2.2,3.5,0,0,7);g.ellipse(42.5,30,2.2,3.5,0,0,7);g.fill();
 // eyes + brows
 g.fillStyle='#fff';g.beginPath();g.ellipse(27.5,29,2.2,1.5,0,0,7);g.fill();g.beginPath();g.ellipse(36.5,29,2.2,1.5,0,0,7);g.fill();
 g.fillStyle='#1a1410';dot(g,27.7,29,1.25);dot(g,36.7,29,1.25);g.fillStyle='#fff';dot(g,28.2,28.5,.45);dot(g,37.2,28.5,.45);
 g.strokeStyle='#1a1410';g.lineWidth=.7;g.beginPath();g.moveTo(25.2,28.4);g.quadraticCurveTo(27.5,27,29.9,28.4);g.moveTo(34.2,28.4);g.quadraticCurveTo(36.5,27,38.9,28.4);g.stroke();
 g.strokeStyle='#1a1410';g.lineWidth=1.6;g.beginPath();g.moveTo(24.5,25.5);g.lineTo(30,26.5);g.moveTo(39.5,25.5);g.lineTo(34,26.5);g.stroke();
 g.strokeStyle='#b07a56';g.lineWidth=1;g.beginPath();g.moveTo(32,30);g.lineTo(31,34);g.lineTo(33,34);g.stroke();
 // beard / moustache
 g.fillStyle='#1d1814';
 if(L.beard!=='none'){g.beginPath();g.moveTo(26,36);g.quadraticCurveTo(32,33.5,38,36);g.quadraticCurveTo(32,35.5,26,36);g.fill();}
 if(L.beard==='long'){g.beginPath();g.moveTo(27,38);g.quadraticCurveTo(32,52,37,38);g.quadraticCurveTo(32,41,27,38);g.fill();}
 else if(L.beard==='goatee'){g.beginPath();g.moveTo(30,39);g.quadraticCurveTo(32,46,34,39);g.closePath();g.fill();}
 else if(L.beard==='short'){g.beginPath();g.moveTo(25,35);g.quadraticCurveTo(32,44,39,35);g.quadraticCurveTo(32,40,25,35);g.fill();}
 else{g.strokeStyle='#8a5a3a';g.lineWidth=1;g.beginPath();g.moveTo(29,37);g.quadraticCurveTo(32,38.5,35,37);g.stroke();}
 // headwear
 if(L.hat==='helmet'){{const hg=g.createLinearGradient(19,0,45,0);hg.addColorStop(0,'#2c3036');hg.addColorStop(.45,'#5a626b');hg.addColorStop(1,'#2c3036');g.fillStyle=hg;}g.beginPath();g.moveTo(19,25);g.quadraticCurveTo(32,6,45,25);g.closePath();g.fill();
  g.strokeStyle='#00000040';g.lineWidth=.7;g.beginPath();g.moveTo(32,9);g.lineTo(32,23);g.moveTo(26,12.5);g.lineTo(24,23);g.moveTo(38,12.5);g.lineTo(40,23);g.stroke();
  g.fillStyle='#7d8690';g.fillRect(18,23,28,3.5);g.fillStyle='#ffffff40';g.fillRect(18,23,28,1);g.fillStyle='#c9a648';for(const rx of [20.5,26,38,43.5])dot(g,rx,24.8,.9);
  g.fillStyle='#c9a648';dot(g,32,17,2.8);g.fillStyle='#fff1b0';dot(g,31.2,16.2,1);g.fillStyle='#c9a648';g.beginPath();g.moveTo(32,20.5);g.lineTo(29,24);g.lineTo(35,24);g.closePath();g.fill();
  g.fillStyle='#3a3f45';g.beginPath();g.moveTo(19,25);g.lineTo(17,36);g.lineTo(21,34);g.closePath();g.moveTo(45,25);g.lineTo(47,36);g.lineTo(43,34);g.closePath();g.fill();
  g.strokeStyle='#5a5f66';g.lineWidth=1.4;g.beginPath();g.moveTo(32,13);g.lineTo(32,7);g.stroke();g.fillStyle=L.plume;g.beginPath();g.moveTo(32,8);g.quadraticCurveTo(40,2,38,-2);g.quadraticCurveTo(30,2,32,8);g.fill();}
 else if(L.hat==='gat'){g.fillStyle='#14110f';g.beginPath();g.ellipse(32,19,19,4,0,0,7);g.fill();g.fillStyle='#14110f';rr(g,24.5,6,15,14,5);g.fill();g.fillStyle='#ffffff22';g.fillRect(26,8,3,10);
  g.fillStyle='#ffffff14';g.beginPath();g.ellipse(32,18.2,17,2.2,0,0,7);g.fill();g.strokeStyle='#ffffff1c';g.lineWidth=.5;for(let k=0;k<6;k++){g.beginPath();g.moveTo(15+k*6.8,19);g.lineTo(17+k*6.2,21.5);g.stroke();}
  g.fillStyle='#b8432c';g.fillRect(24.5,17,15,1.6);g.fillStyle='#7fd0ff';dot(g,26,43,1.2);dot(g,38,43,1.2);g.strokeStyle='#14110f';g.lineWidth=.8;g.beginPath();g.moveTo(22,20);g.quadraticCurveTo(22,36,26,42);g.moveTo(42,20);g.quadraticCurveTo(42,36,38,42);g.stroke();}
 else{g.fillStyle='#1d1814';g.beginPath();g.ellipse(32,19,11,6,0,Math.PI,0);g.fill();g.fillStyle='#b8432c';g.fillRect(20,19,24,3.5);g.fillStyle='#1d1814';g.beginPath();g.arc(32,12,3.5,0,7);g.fill();}
 g.restore();
 g.strokeStyle='#00000055';g.lineWidth=2;g.beginPath();g.arc(32,32,31,0,7);g.stroke();
 g.setTransform(1,0,0,1,0,0);}
function icon(g,kind){const s=g.canvas.width;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,s,s);g.save();g.scale(s/40,s/40);
 if(kind==='ship'){g.setTransform(s/40*.5,0,0,s/40*.5,s/40*10,0);shipArt(g,0,0,'hyeop',{deck:2,cannon:2,archer:2},0,{still:true});}
 else if(kind==='people'){g.fillStyle='#f1ede2';dot(g,14,14,5);dot(g,26,14,5);g.beginPath();g.moveTo(6,34);g.quadraticCurveTo(14,18,22,34);g.fill();g.beginPath();g.moveTo(18,34);g.quadraticCurveTo(26,18,34,34);g.fill();g.fillStyle='#3a2a1e';g.fillRect(8,9,12,2);g.fillRect(20,9,12,2);}
 else if(kind==='wood'||kind==='iron'||kind==='coin'){resIcon(g,20,20,kind,13);}
 else if(kind==='base'){g.fillStyle='#a39886';g.fillRect(5,17,30,17);g.fillStyle='#8b8172';for(let x=5;x<35;x+=7.5)g.fillRect(x,11,4.5,7);g.fillStyle='#3b2a1b';rr(g,16,24,8,10,4);g.fill();g.fillStyle='#c0392b';g.fillRect(19,2,1.6,10);g.fillRect(20.6,2,7,4);}
 else if(kind==='coin'){g.fillStyle='#a77d22';g.beginPath();g.arc(20,21,14,0,7);g.fill();g.fillStyle='#e7bb48';g.beginPath();g.arc(20,19,14,0,7);g.fill();g.fillStyle='#7a5a14';g.fillRect(16,15,8,8);g.fillStyle='#fff1b0';g.beginPath();g.arc(14,12,3,0,7);g.fill();}
 else if(kind==='wave'){g.fillStyle='#d6d0c4';g.fillRect(10,9,20,9);g.fillStyle='#8f1d1d';g.fillRect(14,9,3,9);g.fillRect(23,9,3,9);g.fillStyle='#211915';g.beginPath();g.moveTo(7,20);g.lineTo(33,20);g.lineTo(26,33);g.lineTo(14,33);g.closePath();g.fill();g.strokeStyle='#7fd0ff';g.lineWidth=2;g.beginPath();g.moveTo(4,36);g.quadraticCurveTo(12,32,20,36);g.quadraticCurveTo(28,40,36,36);g.stroke();}
 g.restore();}

// Title emblem: the crane-wing formation — a crescent of ships around a flagship, framed by two stylised wings.
function emblem(g){const cw=g.canvas.width,ch=g.canvas.height;g.setTransform(cw/240,0,0,ch/110,0,0);g.clearRect(0,0,240,110);
 const sun=g.createRadialGradient(120,58,6,120,58,52);sun.addColorStop(0,'#ffe9a8');sun.addColorStop(.55,'#f2a93b');sun.addColorStop(1,'#c2571d00');g.fillStyle=sun;g.beginPath();g.arc(120,58,52,0,7);g.fill();
 g.strokeStyle='#ffffff66';g.lineWidth=1.5;for(let i=0;i<3;i++){g.beginPath();g.moveTo(40,86+i*7);for(let x=40;x<=200;x+=10)g.quadraticCurveTo(x+5,82+i*7,x+10,86+i*7);g.stroke();}
 // wings: layered feathers fanning out to both sides
 for(const side of [-1,1]){for(let k=0;k<7;k++){const a=(-.35-k*.16),len=72-k*6;g.save();g.translate(120+side*18,56);g.scale(side,1);g.rotate(a);
   const fg=g.createLinearGradient(0,0,len,0);fg.addColorStop(0,'#f7f3e8');fg.addColorStop(1,k<2?'#1b1b22':'#dcd6c6');g.fillStyle=fg;g.beginPath();g.moveTo(0,-3);g.quadraticCurveTo(len*.6,-9,len,-1);g.quadraticCurveTo(len*.6,4,0,4);g.closePath();g.fill();g.strokeStyle='#00000030';g.lineWidth=.6;g.stroke();g.restore();}}
 // crane head
 g.fillStyle='#f7f3e8';g.beginPath();g.ellipse(120,40,7,10,0,0,7);g.fill();g.fillStyle='#c0392b';g.beginPath();g.arc(120,32,3.2,0,7);g.fill();g.fillStyle='#1b1b22';g.beginPath();g.moveTo(118,40);g.lineTo(122,40);g.lineTo(120,52);g.closePath();g.fill();
 // crescent of small ships + flagship
 for(let i=-4;i<=4;i++){if(!i)continue;const a=i*.32,x=120+Math.sin(a)*58,y=90-Math.cos(a)*30;g.save();g.translate(x,y);g.rotate(-a*.6);g.scale(.22,.22);shipArt(g,-20,-40,'hyeop',{deck:2,cannon:2,archer:2},i,{still:true});g.restore();}
 g.save();g.translate(120,74);g.scale(.32,.32);shipArt(g,-40,-120,'gwiseon',{deck:5,cannon:5,archer:5,ram:5},0,{still:true});g.restore();
 g.setTransform(1,0,0,1,0,0);}

window.NavyArt={img,IMG,FX_KEYS,CELL,W,H,draw,portrait,general,icon,emblem,callout,allyShip,shipArt,unit,resIcon,RES_COL,GRADE_COL,enemyShip,background,newState,update};
})();
