'use strict';
// 학익진 디펜스 — procedural art: top-down sea, islands, allied ships that grow with upgrades, enemy fleets, shots.
// Browser: window.NavyArt. All drawing is original and made in code.
(function(){
const C=window.NavyCore;
const CELL=40,W=C.COLS*CELL,H=C.ROWS*CELL;
function hash(n){n=(n^61)^(n>>>16);n=n+(n<<3);n^=n>>>4;n=Math.imul(n,0x27d4eb2d);n^=n>>>15;return n>>>0;}
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}

// ---------- static sea + islands (cached per game) ----------
let bgCache=null,bgKey='';
function background(game){
 const key=game.seed+':'+game.diffIndex;if(bgCache&&bgKey===key)return bgCache;
 const cv=document.createElement('canvas');cv.width=W*2;cv.height=H*2;const g=cv.getContext('2d');g.scale(2,2);
 // enemy sea: deep, cold; allied formation: warmer teal
 let gr=g.createLinearGradient(0,0,0,C.MID*CELL);gr.addColorStop(0,'#14263f');gr.addColorStop(1,'#1d3d5c');g.fillStyle=gr;g.fillRect(0,0,W,C.MID*CELL);
 gr=g.createLinearGradient(0,C.MID*CELL,0,H);gr.addColorStop(0,'#1d5266');gr.addColorStop(1,'#246a73');g.fillStyle=gr;g.fillRect(0,C.MID*CELL,W,H-C.MID*CELL);
 // subtle sea speckle
 for(let i=0;i<500;i++){const h=hash(i*31+game.seed),x=h%W,y=(h>>>9)%H;g.fillStyle=y<C.MID*CELL?'#ffffff08':'#ffffff0b';g.fillRect(x,y,2+(h>>>20)%5,1);}
 // grid
 g.strokeStyle='#ffffff10';g.lineWidth=1;g.beginPath();for(let c=1;c<C.COLS;c++){g.moveTo(c*CELL+.5,0);g.lineTo(c*CELL+.5,H);}for(let r=1;r<C.ROWS;r++){g.moveTo(0,r*CELL+.5);g.lineTo(W,r*CELL+.5);}g.stroke();
 // islands: shallow ring, sand, grass, rocks and pines
 const isl=(c,r)=>c>=0&&c<C.COLS&&r>=0&&r<C.ROWS&&game.island[r][c];
 for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++)if(isl(c,r)){g.fillStyle='#5fb3b866';g.beginPath();g.arc(c*CELL+20,r*CELL+20,27,0,7);g.fill();}
 for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++)if(isl(c,r)){
  const x=c*CELL,y=r*CELL;g.fillStyle='#d9c48f';
  rr(g,x+3-(isl(c-1,r)?6:0),y+3-(isl(c,r-1)?6:0),34+(isl(c-1,r)?6:0)+(isl(c+1,r)?6:0),34+(isl(c,r-1)?6:0)+(isl(c,r+1)?6:0),12);g.fill();
 }
 for(let r=0;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++)if(isl(c,r)){
  const x=c*CELL,y=r*CELL,h=hash(c*97+r*131+game.seed);g.fillStyle=h%3?'#5c8f45':'#4d7d3c';
  rr(g,x+7-(isl(c-1,r)?8:0),y+7-(isl(c,r-1)?8:0),26+(isl(c-1,r)?8:0)+(isl(c+1,r)?8:0),26+(isl(c,r-1)?8:0)+(isl(c,r+1)?8:0),10);g.fill();
  if(h%4===0){g.fillStyle='#8a8478';g.beginPath();g.ellipse(x+12+(h>>4)%14,y+26,6,4,0,0,7);g.fill();g.fillStyle='#a8a196';g.beginPath();g.ellipse(x+11+(h>>4)%14,y+25,3,2,0,0,7);g.fill();}
  const trees=1+(h>>>8)%3;for(let k=0;k<trees;k++){const tx=x+10+((h>>>(k*5))%20),ty=y+10+((h>>>(k*7+3))%16);g.fillStyle='#2f5a2e';g.beginPath();g.moveTo(tx,ty-8);g.lineTo(tx+6,ty+4);g.lineTo(tx-6,ty+4);g.closePath();g.fill();g.fillStyle='#3d7037';g.beginPath();g.moveTo(tx,ty-11);g.lineTo(tx+4,ty-2);g.lineTo(tx-4,ty-2);g.closePath();g.fill();}
 }
 // center line: rope with floats
 const my=C.MID*CELL;g.strokeStyle='#e7d6a8aa';g.lineWidth=2;g.setLineDash([10,6]);g.beginPath();g.moveTo(0,my);g.lineTo(W,my);g.stroke();g.setLineDash([]);
 for(let x=20;x<W;x+=80){g.fillStyle='#d9503f';g.beginPath();g.arc(x,my,4,0,7);g.fill();g.fillStyle='#fff8';g.beginPath();g.arc(x-1,my-1,1.5,0,7);g.fill();}
 g.font='bold 11px system-ui,sans-serif';g.textAlign='left';g.fillStyle='#ff9d8a99';g.fillText('▲ 적 해역',6,my-6);g.fillStyle='#a6f0e099';g.fillText('▼ 아군 진형',6,my+15);
 // base line at the bottom
 g.fillStyle='#00000030';g.fillRect(0,H-4,W,4);g.fillStyle='#ffd27a55';g.fillRect(0,H-2,W,2);
 bgCache=cv;bgKey=key;return cv;
}

// ---------- ships ----------
// Allied hull, bow up. x,y = top-left in px, size = cells tall.
function allyShip(g,x,y,size,parts,t,opt={}){
 const w=CELL,h=size*CELL,cx=x+w/2,top=y+3,bot=y+h-3,hw=size===1?11:size===2?13:size===3?16:17;
 g.save();
 if(opt.down){g.globalAlpha=.55;}
 // wake
 g.fillStyle='#ffffff18';g.beginPath();g.ellipse(cx,bot,hw+3,6,0,0,7);g.fill();
 // oars (count/length grow with oar level)
 const oars=Math.min(2+parts.oar+size,10),ol=6+parts.oar*1.4;g.strokeStyle='#d8b47c';g.lineWidth=1.6;
 for(let i=0;i<oars;i++){const oy=top+h*.28+(bot-top-h*.38)*(oars===1?.5:i/(oars-1)),sw=Math.sin(t*6+i)*2.5;g.beginPath();g.moveTo(cx-hw+2,oy);g.lineTo(cx-hw-ol,oy+sw);g.moveTo(cx+hw-2,oy);g.lineTo(cx+hw+ol,oy+sw);g.stroke();}
 // hull
 const deckCol=['#9a6a3d','#8d5f36','#7c522f','#6c4a2e','#5d4130','#4f3a2f'][Math.min(5,parts.deck)];
 g.fillStyle='#3b2618';g.beginPath();g.moveTo(cx,top-2);g.bezierCurveTo(cx+hw+2,top+10,cx+hw+1,bot-8,cx+hw-3,bot);g.lineTo(cx-hw+3,bot);g.bezierCurveTo(cx-hw-1,bot-8,cx-hw-2,top+10,cx,top-2);g.fill();
 g.fillStyle=deckCol;g.beginPath();g.moveTo(cx,top+2);g.bezierCurveTo(cx+hw-1,top+11,cx+hw-2,bot-9,cx+hw-5,bot-3);g.lineTo(cx-hw+5,bot-3);g.bezierCurveTo(cx-hw+2,bot-9,cx-hw+1,top+11,cx,top+2);g.fill();
 // deck planks / iron bands from deck level
 g.strokeStyle='#00000030';g.lineWidth=1;for(let yy=top+12;yy<bot-4;yy+=6){g.beginPath();g.moveTo(cx-hw+4,yy);g.lineTo(cx+hw-4,yy);g.stroke();}
 if(parts.deck>=3){g.strokeStyle='#b9c3c9';g.lineWidth=1.5;for(let k=0;k<parts.deck-2;k++){const yy=top+h*(.3+k*.18);g.beginPath();g.moveTo(cx-hw+3,yy);g.lineTo(cx+hw-3,yy);g.stroke();}}
 if(size===4){
  // covered, plated roof with spikes and a dragon head at the bow
  g.fillStyle='#43505a';rr(g,cx-hw+4,top+16,hw*2-8,bot-top-22,8);g.fill();
  g.strokeStyle='#6f808c';g.lineWidth=1;for(let yy=top+22;yy<bot-8;yy+=8)for(let xx=cx-hw+8;xx<cx+hw-6;xx+=8){g.beginPath();g.moveTo(xx,yy);g.lineTo(xx+4,yy-3);g.lineTo(xx+8,yy);g.lineTo(xx+4,yy+3);g.closePath();g.stroke();}
  g.fillStyle='#cfd8dc';for(let yy=top+24;yy<bot-10;yy+=12)for(let xx=cx-hw+10;xx<cx+hw-8;xx+=10){g.beginPath();g.arc(xx,yy,1.2,0,7);g.fill();}
  g.fillStyle='#c0392b';g.beginPath();g.moveTo(cx,top-9);g.quadraticCurveTo(cx+9,top+2,cx+6,top+14);g.lineTo(cx-6,top+14);g.quadraticCurveTo(cx-9,top+2,cx,top-9);g.fill();
  g.fillStyle='#f6d36b';g.beginPath();g.arc(cx-3,top+1,1.8,0,7);g.arc(cx+3,top+1,1.8,0,7);g.fill();
  g.strokeStyle='#f0e0c0';g.lineWidth=1;g.beginPath();g.moveTo(cx-4,top-5);g.lineTo(cx-7,top-11);g.moveTo(cx+4,top-5);g.lineTo(cx+7,top-11);g.stroke();
  // smoke from the dragon mouth when the cannon is strong
  if(parts.cannon>=3){g.fillStyle='#ffffff22';g.beginPath();g.arc(cx+Math.sin(t*2)*3,top-12-((t*12)%8),4,0,7);g.fill();}
 }else if(size===3){
  // two-storey deck house (castle) with railings
  g.fillStyle='#b8834f';rr(g,cx-hw+5,top+18,hw*2-10,bot-top-30,4);g.fill();
  g.fillStyle='#7e1f1f';g.fillRect(cx-hw+5,top+18,hw*2-10,4);
  g.fillStyle='#d9a868';rr(g,cx-hw+9,top+30,hw*2-18,bot-top-58,3);g.fill();
  g.strokeStyle='#5b3a22';g.lineWidth=1;for(let xx=cx-hw+8;xx<cx+hw-6;xx+=4){g.beginPath();g.moveTo(xx,top+18);g.lineTo(xx,top+22);g.stroke();}
  sail(g,cx,top+h*.33,15,t);sail(g,cx,top+h*.7,12,t+1);
 }else if(size===2){
  g.fillStyle='#b8834f';rr(g,cx-hw+5,top+h*.55,hw*2-10,14,3);g.fill();
  sail(g,cx,top+h*.38,13,t);
 }else{
  g.fillStyle='#6b4a2a';g.fillRect(cx-1,top+14,2,10);
 }
 // cannons along the sides
 const guns=Math.min(parts.cannon,size+2);g.fillStyle='#1c1c1f';
 for(let i=0;i<guns;i++){const gy=top+h*.3+(bot-top-h*.4)*(guns===1?.5:i/(guns-1));g.fillRect(cx-hw-1,gy-2,5,4);g.fillRect(cx+hw-4,gy-2,5,4);}
 // archers (little figures with bows) — count with archer level
 const arch=Math.min(parts.archer,size+1);
 for(let i=0;i<arch;i++){const ay=top+12+(bot-top-20)*(arch===1?.5:i/(arch-1)),ax=cx+(i%2?5:-5);
  g.fillStyle='#e8c39e';g.beginPath();g.arc(ax,ay,2.4,0,7);g.fill();g.fillStyle='#1b2a5a';g.beginPath();g.arc(ax,ay-.6,2.4,Math.PI,0);g.fill();
  g.strokeStyle='#e9d9a9';g.lineWidth=1;g.beginPath();g.arc(ax+(i%2?3:-3),ay,3.5,i%2?-1.2:1.9,i%2?1.2:4.4);g.stroke();}
 if(opt.flash>0){g.fillStyle='#ff4b3b55';g.fillRect(x+2,y+2,w-4,h-4);}
 g.restore();
 if(opt.down){g.save();g.strokeStyle='#ffb3a4';g.lineWidth=2;g.beginPath();g.moveTo(cx-8,y+h/2-8);g.lineTo(cx+8,y+h/2+8);g.moveTo(cx+8,y+h/2-8);g.lineTo(cx-8,y+h/2+8);g.stroke();g.restore();}
}
function sail(g,cx,cy,hw,t){
 const bulge=Math.sin(t*1.3)*1.5;
 g.fillStyle='#5b3a22';g.fillRect(cx-hw-1,cy-1.5,hw*2+2,3);
 g.fillStyle='#f1e6c8';g.beginPath();g.moveTo(cx-hw,cy);g.quadraticCurveTo(cx,cy-9-bulge,cx+hw,cy);g.lineTo(cx+hw-2,cy+3);g.quadraticCurveTo(cx,cy-5-bulge,cx-hw+2,cy+3);g.closePath();g.fill();
 g.strokeStyle='#c25b3a';g.lineWidth=1;g.beginPath();g.moveTo(cx-hw+3,cy-1);g.quadraticCurveTo(cx,cy-8-bulge,cx+hw-3,cy-1);g.stroke();
}

// Enemy ships, bow pointing in their direction of travel.
function enemyShip(g,e,t){
 const T=C.ETYPES[e.type],x=e.x*CELL,y=e.y*CELL,s=e.type==='boss'?2.1:e.type==='heavy'?1.5:e.type==='raider'?1.25:1;
 g.save();g.translate(x,y+Math.sin(e.bob*2)*.8);g.rotate(e.dir-Math.PI/2);g.scale(s,s);
 g.fillStyle='#ffffff16';g.beginPath();g.ellipse(0,-12,10,5,0,0,7);g.fill();
 // hull (pointing +y)
 g.fillStyle='#211915';g.beginPath();g.moveTo(0,15);g.quadraticCurveTo(10,8,9,-6);g.lineTo(7,-13);g.lineTo(-7,-13);g.lineTo(-9,-6);g.quadraticCurveTo(-10,8,0,15);g.fill();
 g.fillStyle=e.type==='boss'?'#5a3326':'#4a3428';g.beginPath();g.moveTo(0,12);g.quadraticCurveTo(7,7,6.5,-5);g.lineTo(5,-10);g.lineTo(-5,-10);g.lineTo(-6.5,-5);g.quadraticCurveTo(-7,7,0,12);g.fill();
 if(e.type==='heavy'||e.type==='boss'){g.fillStyle='#6b4a36';g.fillRect(-5,-8,10,9);g.fillStyle='#2a201a';g.fillRect(-5,-8,10,2);g.fillRect(-5,-1,10,1.5);}
 // sail(s): plain square sails with a simple stripe pattern (no real emblems)
 const sails=e.type==='scout'?1:e.type==='raider'?1:2;
 for(let i=0;i<sails;i++){const sy=sails===1?2:(i?-2:6),col=e.type==='boss'?'#e8dcc0':'#d6d0c4';
  g.fillStyle='#3a2a1e';g.fillRect(-9,sy-1,18,2);g.fillStyle=col;g.fillRect(-8,sy-1,16,4);
  g.fillStyle=e.type==='raider'?'#3c3c3c':e.type==='boss'?'#8f1d1d':'#6d6d6d';for(let k=-6;k<=6;k+=6)g.fillRect(k-1,sy-1,2,4);}
 if(e.type==='scout'){g.fillStyle='#bfb8aa';g.beginPath();g.moveTo(0,8);g.lineTo(6,0);g.lineTo(-1,-1);g.closePath();g.fill();}
 if(e.type==='boss'){g.fillStyle='#c9a648';g.beginPath();g.moveTo(0,15);g.lineTo(3,11);g.lineTo(-3,11);g.closePath();g.fill();
  g.strokeStyle='#1b1b1b';g.lineWidth=1;g.beginPath();g.moveTo(0,-12);g.lineTo(0,-20);g.stroke();g.fillStyle='#a32020';g.fillRect(0,-20,7,4+Math.sin(t*5));}
 g.restore();
 // slowed / burning markers
 if(e.slow>0){g.strokeStyle='#7fd8ff';g.lineWidth=1.5;g.beginPath();g.arc(x,y,14*s,0,7);g.stroke();}
 // hp bar
 if(e.hp<e.maxHp){const bw=T.boss?44:22,by=y-14*s-6;g.fillStyle='#000a';g.fillRect(x-bw/2,by,bw,4);g.fillStyle=T.boss?'#ff6b4a':'#ff9a6b';g.fillRect(x-bw/2,by,bw*Math.max(0,e.hp/e.maxHp),4);}
}

// ---------- full board ----------
function draw(g,game,t,view={}){
 g.setTransform(2,0,0,2,0,0);
 g.drawImage(background(game),0,0,W,H);
 // moving wave glints
 g.strokeStyle='#ffffff14';g.lineWidth=1.2;
 for(let i=0;i<26;i++){const h=hash(i*53+7),x=(h%W+t*(8+h%7))%W,y=(h>>>8)%H;if(game.island[Math.floor(y/CELL)]?.[Math.floor(x/CELL)])continue;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+6,y-3,x+12,y);g.stroke();}
 // enemy path preview during build: a faint line from the most likely spawn to the bottom
 if(game.phase==='build'&&view.path)drawPath(g,view.path);
 // placement highlight
 if(view.mode==='build'||view.mode==='move'){
  g.fillStyle='#7cf0b10f';g.fillRect(0,C.MID*CELL,W,H-C.MID*CELL);
  if(view.hover){const {c,r,size,ok}=view.hover;g.fillStyle=ok?'#7cf0b155':'#ff5d5d55';g.strokeStyle=ok?'#7cf0b1':'#ff5d5d';g.lineWidth=2;for(let i=0;i<size;i++){if(r+i<0||r+i>=C.ROWS)continue;g.fillRect(c*CELL+2,(r+i)*CELL+2,CELL-4,CELL-4);}g.strokeRect(c*CELL+1,r*CELL+1,CELL-2,size*CELL-2);}
 }
 // zones
 for(const z of game.zones){if(z.kind==='fire'){const a=.35+.15*Math.sin(t*16);g.fillStyle=`rgba(255,120,30,${a})`;g.beginPath();g.arc(z.x*CELL,z.y*CELL,z.r*CELL,0,7);g.fill();
  for(let k=0;k<6;k++){const ang=k+t*3,rr2=z.r*CELL*.6;g.fillStyle='#ffd34d';g.beginPath();g.arc(z.x*CELL+Math.cos(ang)*rr2,z.y*CELL+Math.sin(ang)*rr2-((t*30+k*7)%10),3,0,7);g.fill();}}}
 // ships
 for(const s of game.ships){
  const sel=view.selected===s.id;
  if(sel||view.showRange===s.id){const st=game.shipStats(s);g.fillStyle='#ffe28a14';g.strokeStyle='#ffe28a88';g.lineWidth=1.5;g.setLineDash([5,4]);g.beginPath();
   const x=(s.c+.5)*CELL,y0=(s.r+.5)*CELL,y1=(s.r+s.size-.5)*CELL,R=st.range*CELL;g.arc(x,y0,R,Math.PI,0);g.lineTo(x+R,y1);g.arc(x,y1,R,0,Math.PI);g.closePath();g.fill();g.stroke();g.setLineDash([]);}
  allyShip(g,s.c*CELL,s.r*CELL,s.size,s.parts,t+s.id,{down:s.down,flash:s.flash});
  if(sel){g.strokeStyle='#ffe28a';g.lineWidth=2;rr(g,s.c*CELL+1,s.r*CELL+1,CELL-2,s.size*CELL-2,6);g.stroke();}
  // hp + general badge
  const st=game.shipStats(s);if(s.hp<st.maxHp&&!s.down){g.fillStyle='#000a';g.fillRect(s.c*CELL+5,s.r*CELL+s.size*CELL-5,CELL-10,3);g.fillStyle='#6cf08f';g.fillRect(s.c*CELL+5,s.r*CELL+s.size*CELL-5,(CELL-10)*s.hp/st.maxHp,3);}
  const gen=game.general(s);if(gen){g.fillStyle=gen.star>=4?'#f7c948':gen.star>=3?'#b98cff':'#8fd3ff';g.beginPath();g.arc(s.c*CELL+CELL-7,s.r*CELL+7,6,0,7);g.fill();g.fillStyle='#1a1205';g.font='bold 8px system-ui';g.textAlign='center';g.fillText(gen.star+'★',s.c*CELL+CELL-7,s.r*CELL+10);}
 }
 // enemies
 for(const e of game.enemies)if(!e.gone)enemyShip(g,e,t);
 // shots
 for(const s of game.shots){const x=s.x*CELL,y=s.y*CELL;
  if(s.kind==='arrow'||s.kind==='earrow'){g.strokeStyle=s.kind==='earrow'?'#ffb08a':s.gold?'#ffe066':'#f4ead0';g.lineWidth=1.4;g.beginPath();g.moveTo(x,y);g.lineTo(x-Math.cos(s.ang||0)*8,y-Math.sin(s.ang||0)*8);g.stroke();}
  else{g.fillStyle='#141414';g.beginPath();g.arc(x,y,s.kind==='eball'?3.4:3,0,7);g.fill();g.fillStyle='#ffffff30';g.beginPath();g.arc(x-1,y-1,1.2,0,7);g.fill();}}
 // effects
 for(const f of game.fx){const p=f.t/f.dur,x=f.x*CELL,y=f.y*CELL;
  if(f.kind==='boom'){g.fillStyle=`rgba(255,${160-p*100|0},60,${.7*(1-p)})`;g.beginPath();g.arc(x,y,(f.r||.5)*CELL*(.4+p*.7),0,7);g.fill();g.strokeStyle=`rgba(255,240,200,${1-p})`;g.lineWidth=2;g.beginPath();g.arc(x,y,(f.r||.5)*CELL*(.5+p*.6),0,7);g.stroke();}
  else if(f.kind==='hit'){g.fillStyle=`rgba(255,230,180,${1-p})`;g.beginPath();g.arc(x,y,3+p*4,0,7);g.fill();}
  else if(f.kind==='sink'){g.globalAlpha=1-p;g.fillStyle='#ffffff55';g.beginPath();g.arc(x,y,8+p*14,0,7);g.fill();g.fillStyle='#3a2a20';g.fillRect(x-6+p*3,y-3,12-p*6,6-p*4);g.globalAlpha=1;}
  else if(f.kind==='gold'){g.globalAlpha=1-p;g.fillStyle='#ffd65c';g.font='bold 11px system-ui';g.textAlign='center';g.fillText('+'+f.n,x,y-6-p*16);g.globalAlpha=1;}
  else if(f.kind==='ring'){g.strokeStyle=f.color;g.globalAlpha=1-p;g.lineWidth=3;g.beginPath();g.arc(x,y,f.r*CELL*(.3+.7*p),0,7);g.stroke();g.globalAlpha=1;}
  else if(f.kind==='heal'){g.globalAlpha=1-p;g.fillStyle='#7dffa1';g.font='bold 12px system-ui';g.textAlign='center';g.fillText('+',x,y-p*14);g.globalAlpha=1;}}
}
function drawPath(g,path){if(path.length<2)return;g.strokeStyle='#ff8a7a55';g.lineWidth=3;g.setLineDash([4,6]);g.beginPath();g.moveTo(path[0][0]*CELL,path[0][1]*CELL);for(const [x,y] of path)g.lineTo(x*CELL,y*CELL);g.stroke();g.setLineDash([]);}

// Little ship portrait for the detail sheet.
function portrait(g,ship,t){const cw=g.canvas.width,ch=g.canvas.height;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cw,ch);
 const sc=Math.min(cw/(CELL*1.6),ch/(ship.size*CELL+12));g.setTransform(sc,0,0,sc,(cw-CELL*sc)/2,(ch-ship.size*CELL*sc)/2);allyShip(g,0,0,ship.size,ship.parts,t,{});}
function icon(g,kind){const s=g.canvas.width;g.clearRect(0,0,s,s);g.save();g.scale(s/40,s/40);
 if(kind==='ship'){g.setTransform(s/40*.5,0,0,s/40*.5,s/40*10,0);allyShip(g,0,0,2,{deck:2,cannon:2,archer:2,oar:2},0,{});}
 else if(kind==='base'){g.fillStyle='#c9a26a';g.fillRect(6,16,28,18);g.fillStyle='#8b6b43';for(let x=6;x<34;x+=7)g.fillRect(x,11,4,6);g.fillStyle='#3b2a1b';g.fillRect(17,24,6,10);}
 else if(kind==='coin'){g.fillStyle='#e0b440';g.beginPath();g.arc(20,20,14,0,7);g.fill();g.fillStyle='#8a6a1c';g.fillRect(16,16,8,8);g.fillStyle='#ffe28a';g.beginPath();g.arc(15,14,3,0,7);g.fill();}
 else if(kind==='wave'){g.fillStyle='#d6d0c4';g.fillRect(10,12,20,8);g.fillStyle='#211915';g.beginPath();g.moveTo(8,22);g.lineTo(32,22);g.lineTo(26,32);g.lineTo(14,32);g.closePath();g.fill();}
 g.restore();}

window.NavyArt={CELL,W,H,draw,portrait,icon,allyShip,enemyShip,background};
})();
