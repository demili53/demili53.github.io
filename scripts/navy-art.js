'use strict';
// 학익진 디펜스 — procedural art: top-down sea, islands, allied ships that grow with upgrades, enemy fleets, shots,
// particles and general portraits. Browser: window.NavyArt. All drawing is original and made in code.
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
 const cv=document.createElement('canvas');cv.width=W*2;cv.height=H*2;const g=cv.getContext('2d');g.scale(2,2);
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
 g.strokeStyle='#ffffff66';g.lineWidth=.7;g.beginPath();g.moveTo(cx-hw+2,cy-.6);g.quadraticCurveTo(cx-hw*.4,cy-8.6-bulge,cx,cy-9.6-bulge);g.stroke();
 g.strokeStyle=trim||'#b8432c';g.lineWidth=1.2;g.beginPath();g.moveTo(cx-hw+3,cy-1);g.quadraticCurveTo(cx,cy-9-bulge,cx+hw-3,cy-1);g.stroke();
 g.strokeStyle='#00000022';g.lineWidth=.8;for(let k=-2;k<=2;k++){g.beginPath();g.moveTo(cx+k*hw/3,cy+2);g.lineTo(cx+k*hw/3.4,cy-7-bulge);g.stroke();}
}
function allyShip(g,x,y,size,parts,t,opt={}){
 const w=CELL,h=size*CELL,cx=x+w/2,top=y+3,bot=y+h-3,hw=size===1?11:size===2?13:size===3?16:17;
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
 // volume: lit port side, shaded starboard, cross beams
 {const vg=g.createLinearGradient(cx-hw,0,cx+hw,0);vg.addColorStop(0,'#ffffff24');vg.addColorStop(.5,'#ffffff00');vg.addColorStop(1,'#00000036');g.fillStyle=vg;hull(3);g.fill();}
 g.strokeStyle='#0000001e';g.lineWidth=.9;for(let yy=top+14;yy<bot-6;yy+=9){g.beginPath();g.moveTo(cx-hw+4,yy);g.lineTo(cx+hw-4,yy);g.stroke();}
 // red lacquered gunwale + iron bands from deck level
 g.strokeStyle='#8e2a1f';g.lineWidth=1.4;hull(2);g.stroke();g.strokeStyle='#f1c27a55';g.lineWidth=.6;hull(1.2);g.stroke();
 if(parts.deck>=3){g.strokeStyle='#c6d0d6';g.lineWidth=1.4;for(let k=0;k<parts.deck-2;k++){const yy=top+h*(.3+k*.17);g.beginPath();g.moveTo(cx-hw+3,yy);g.lineTo(cx+hw-3,yy);g.stroke();g.fillStyle='#e9eef1';g.beginPath();g.arc(cx-hw+4,yy,1,0,7);g.arc(cx+hw-4,yy,1,0,7);g.fill();}}
 // rowers along both gunwales (open-deck ships only)
 if(size<4)for(let i=0;i<oars;i++){const oy=top+h*.28+(bot-top-h*.38)*(oars===1?.5:i/(oars-1));for(const sx of [cx-hw+4.2,cx+hw-4.2]){g.fillStyle='#00000040';dot(g,sx+.4,oy+.5,1.5);g.fillStyle='#e8c39e';dot(g,sx,oy,1.3);g.fillStyle='#22201c';g.beginPath();g.arc(sx,oy-.3,1.35,Math.PI,0);g.fill();}}
 // cannons along the sides (count = cannon level), with muzzle flash
 const guns=Math.min(parts.cannon,size+2);
 for(let i=0;i<guns;i++){const gy=top+h*.3+(bot-top-h*.4)*(guns===1?.5:i/(guns-1));g.fillStyle='#16161a';g.fillRect(cx-hw-3,gy-2,6,4);g.fillRect(cx+hw-3,gy-2,6,4);g.fillStyle='#4a4a54';g.fillRect(cx-hw-3,gy-2,6,1.2);g.fillRect(cx+hw-3,gy-2,6,1.2);g.fillStyle='#c9a648';g.fillRect(cx-hw+1.6,gy-2,1.2,4);g.fillRect(cx+hw-2.8,gy-2,1.2,4);
  if(opt.fire>0){const a=opt.fire,r=3+5*a;g.fillStyle=`rgba(255,200,90,${a})`;g.beginPath();g.arc(cx-hw-5,gy,r,0,7);g.arc(cx+hw+5,gy,r,0,7);g.fill();g.fillStyle=`rgba(255,255,220,${a})`;g.beginPath();g.arc(cx-hw-5,gy,r*.45,0,7);g.arc(cx+hw+5,gy,r*.45,0,7);g.fill();}}
 if(size===4){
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
 }else if(size===3){
  // panokseon: two-storey castle deck with red railings, two masts, banners at the corners
  g.fillStyle='#b8834f';rr(g,cx-hw+5,top+16,hw*2-10,bot-top-27,4);g.fill();
  g.fillStyle='#8e2a1f';g.fillRect(cx-hw+5,top+16,hw*2-10,3.5);g.fillRect(cx-hw+5,bot-14,hw*2-10,3);
  g.fillStyle='#d9a868';rr(g,cx-hw+9,top+28,hw*2-18,bot-top-54,3);g.fill();
  g.strokeStyle='#5b3a22';g.lineWidth=1;for(let xx=cx-hw+8;xx<cx+hw-6;xx+=4){g.beginPath();g.moveTo(xx,top+16);g.lineTo(xx,top+20);g.stroke();}
  g.fillStyle='#2c4a8a';g.fillRect(cx-2,top+h*.5-4,4,8);
  sail(g,cx,top+h*.34,15,t);sail(g,cx,top+h*.68,12,t+1);
  mast(g,cx-hw+6,top+17,t,'#2f5fb3');mast(g,cx+hw-6,top+17,t+.5,'#c0392b');mast(g,cx-hw+6,bot-13,t+1,'#e8c547');mast(g,cx+hw-6,bot-13,t+1.5,'#2f8a4a');
 }else if(size===2){
  g.fillStyle='#b8834f';rr(g,cx-hw+5,top+h*.55,hw*2-10,15,3);g.fill();g.fillStyle='#8e2a1f';g.fillRect(cx-hw+5,top+h*.55,hw*2-10,2.5);
  sail(g,cx,top+h*.36,13,t);mast(g,cx,bot-7,t,'#2f5fb3');
 }else{
  g.fillStyle='#6b4a2a';g.fillRect(cx-1,top+12,2,12);pennant(g,cx,top+12,8,'#2f5fb3',t,1);
 }
 // gilded bow ornament from the two-cell ship up, stern lantern, deck sheen
 if(size>=2&&size<4){g.fillStyle='#8a6a1c';g.beginPath();g.moveTo(cx,top-1.4);g.lineTo(cx+3.2,top+6.4);g.lineTo(cx-3.2,top+6.4);g.closePath();g.fill();g.fillStyle='#f0c24a';g.beginPath();g.moveTo(cx,top);g.lineTo(cx+2.2,top+5.6);g.lineTo(cx-2.2,top+5.6);g.closePath();g.fill();g.fillStyle='#fff1b0';dot(g,cx-.5,top+3,.7);}
 {const lg=g.createRadialGradient(cx,bot-4,0,cx,bot-4,7);lg.addColorStop(0,'#ffd98acc');lg.addColorStop(1,'#ffd98a00');g.fillStyle=lg;dot(g,cx,bot-4,7);g.fillStyle='#fff3cf';dot(g,cx,bot-4,1.2);}
 g.fillStyle='#ffffff12';g.beginPath();g.moveTo(cx-2,top+4);g.quadraticCurveTo(cx-hw+3,top+12,cx-hw+4,bot-10);g.lineTo(cx-hw+7,bot-10);g.quadraticCurveTo(cx-hw+7,top+14,cx-2,top+4);g.fill();
 // archers (little figures with bows) — count with archer level; they draw when firing
 const arch=Math.min(parts.archer,size+1);
 for(let i=0;i<arch;i++){const ay=top+12+(bot-top-20)*(arch===1?.5:i/(arch-1)),ax=cx+(i%2?5:-5),drawn=opt.fire>0?1.5:0;
  g.fillStyle='#00000033';g.beginPath();g.arc(ax+1,ay+1.5,2.8,0,7);g.fill();
  g.fillStyle='#e8c39e';g.beginPath();g.arc(ax,ay,2.5,0,7);g.fill();g.fillStyle=parts.archer>=4?'#7a1d1d':'#1b2a5a';g.beginPath();g.arc(ax,ay-.6,2.6,Math.PI,0);g.fill();
  g.strokeStyle='#f0e2b6';g.lineWidth=1.1;g.beginPath();g.arc(ax+(i%2?3:-3),ay-drawn,3.8,i%2?-1.25:1.9,i%2?1.25:4.4);g.stroke();}
 if(opt.flash>0){g.fillStyle='#ff4b3b55';hull(0);g.fill();}
 g.restore();
}

// ---------- enemy ships ----------
function enemyShip(g,e,t,trail,hit){
 const T=C.ETYPES[e.type],x=e.x*CELL,y=e.y*CELL,s=e.type==='boss'?2.1:e.type==='heavy'?1.5:e.type==='raider'?1.25:1;
 // wake trail
 if(trail&&trail.length>1){g.strokeStyle='#ffffff';g.lineCap='round';for(let i=1;i<trail.length;i++){const a=i/trail.length;g.globalAlpha=.18*a;g.lineWidth=(2+5*s*a);g.beginPath();g.moveTo(trail[i-1][0],trail[i-1][1]);g.lineTo(trail[i][0],trail[i][1]);g.stroke();}g.globalAlpha=1;g.lineCap='butt';}
 if(T.boss){const p=.5+.5*Math.sin(t*4);g.strokeStyle=`rgba(255,80,60,${.25+.25*p})`;g.lineWidth=3;g.beginPath();g.arc(x,y,26+p*4,0,7);g.stroke();}
 g.save();g.translate(x,y+Math.sin(e.bob*2)*.8);g.rotate(e.dir-Math.PI/2);g.scale(s,s);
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
 // slowed / damaged markers
 if(e.slow>0){g.strokeStyle='#8fe3ff';g.lineWidth=1.5;g.setLineDash([3,3]);g.beginPath();g.arc(x,y,14*s,t*2,t*2+6);g.stroke();g.setLineDash([]);}
 // hp bar
 if(e.hp<e.maxHp){const bw=T.boss?48:Math.max(20,18*s),by=y-15*s-6,f=Math.max(0,e.hp/e.maxHp);g.fillStyle='#000b';rr(g,x-bw/2-1,by-1,bw+2,6,3);g.fill();g.fillStyle=f>.5?'#ffb36b':f>.25?'#ff8a4a':'#ff4a3a';rr(g,x-bw/2,by,bw*f,4,2);g.fill();}
}

// ---------- particles / visual state ----------
// state = {seen:WeakSet, parts:[], flash:Map(shipId→sec), trails:Map(enemyId→[[x,y]])}
function newState(){return{seen:new WeakSet(),parts:[],flash:new Map(),trails:new Map(),shake:0};}
function spawn(st,p){if(st.parts.length<600)st.parts.push(Object.assign({t:0,vx:0,vy:0,size:3,dur:.6},p));}
function splash(st,x,y,n=6,col='#e8fbff'){for(let i=0;i<n;i++){const a=rnd(0,6.28),v=rnd(10,40);spawn(st,{kind:'drop',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-10,dur:rnd(.3,.6),size:rnd(1,2.2),col});}spawn(st,{kind:'ring',x,y,dur:.6,size:4});}
function update(game,st,dt){
 // new shots → muzzle flash; new fx → particles. Visual only; core state is never written except the trail cache.
 for(const sh of game.shots){if(st.seen.has(sh))continue;st.seen.add(sh);
  if(sh.kind==='ball'||sh.kind==='arrow'){st.flash.set(sh.ship,Math.max(st.flash.get(sh.ship)||0,sh.kind==='ball'?1:.5));if(sh.kind==='ball')for(let i=0;i<3;i++)spawn(st,{kind:'smoke',x:sh.x*CELL+rnd(-8,8),y:sh.y*CELL+rnd(-6,6),vx:rnd(-6,6),vy:rnd(-12,-4),dur:rnd(.6,1),size:rnd(3,5)});}
  if(sh.kind==='eball')spawn(st,{kind:'smoke',x:sh.x*CELL,y:sh.y*CELL,vy:-8,dur:.7,size:4});}
 for(const f of game.fx){if(st.seen.has(f))continue;st.seen.add(f);const x=f.x*CELL,y=f.y*CELL;
  if(f.kind==='boom'){splash(st,x,y,10,'#ffe2a8');for(let i=0;i<6;i++)spawn(st,{kind:'spark',x,y,vx:rnd(-60,60),vy:rnd(-60,60),dur:rnd(.25,.45),size:rnd(1.5,2.5)});for(let i=0;i<4;i++)spawn(st,{kind:'smoke',x:x+rnd(-6,6),y:y+rnd(-6,6),vx:rnd(-8,8),vy:rnd(-14,-4),dur:rnd(.8,1.3),size:rnd(4,7)});}
  else if(f.kind==='hit'){splash(st,x,y,3);for(const e of game.enemies)if(!e.gone&&Math.hypot(e.x-f.x,e.y-f.y)<.45){st.hitE=st.hitE||new Map();st.hitE.set(e.id,.12);break;}}
  else if(f.kind==='sink'){splash(st,x,y,14);for(let i=0;i<7;i++)spawn(st,{kind:'plank',x,y,vx:rnd(-30,30),vy:rnd(-30,30),dur:rnd(1,1.6),size:rnd(3,6),rot:rnd(0,6)});for(let i=0;i<5;i++)spawn(st,{kind:'smoke',x:x+rnd(-8,8),y,vx:rnd(-5,5),vy:rnd(-16,-6),dur:rnd(1,1.6),size:rnd(5,8)});if(f.type==='boss')st.shake=.5;}
  else if(f.kind==='heal')for(let i=0;i<4;i++)spawn(st,{kind:'heal',x:x+rnd(-8,8),y:y+rnd(-10,10),vy:-18,dur:.8,size:3});}
 for(const [k,v] of st.flash){const n=v-dt*5;if(n<=0)st.flash.delete(k);else st.flash.set(k,n);}
 if(st.hitE)for(const [k,v] of st.hitE){const n=v-dt;if(n<=0)st.hitE.delete(k);else st.hitE.set(k,n);}
 const alive=new Set();for(const e of game.enemies){if(e.gone)continue;alive.add(e.id);let tr=st.trails.get(e.id);if(!tr){tr=[];st.trails.set(e.id,tr);}const last=tr[tr.length-1],px=e.x*CELL,py=e.y*CELL;if(!last||Math.hypot(px-last[0],py-last[1])>3){tr.push([px,py]);if(tr.length>10)tr.shift();}
  if(e.hp<e.maxHp*.5&&Math.random()<dt*(e.hp<e.maxHp*.25?14:5))spawn(st,{kind:'smoke',x:px+rnd(-4,4),y:py,vx:rnd(-4,4),vy:-12,dur:1,size:rnd(3,5),dark:true});
  if(e.hp<e.maxHp*.25&&Math.random()<dt*10)spawn(st,{kind:'ember',x:px+rnd(-5,5),y:py+rnd(-5,5),vy:-20,dur:.5,size:2});}
 for(const id of st.trails.keys())if(!alive.has(id))st.trails.delete(id);
 for(const s of game.ships)if(s.down&&Math.random()<dt*6)spawn(st,{kind:'smoke',x:(s.c+.5)*CELL+rnd(-6,6),y:(s.r+s.size/2)*CELL,vx:rnd(-3,3),vy:-14,dur:1.4,size:rnd(4,7),dark:true});
 for(const z of game.zones)if(z.kind==='fire'&&Math.random()<dt*20)spawn(st,{kind:'ember',x:z.x*CELL+rnd(-1,1)*z.r*CELL*.7,y:z.y*CELL+rnd(-1,1)*z.r*CELL*.7,vy:-24,dur:.6,size:2.4});
 for(const p of st.parts){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.96;p.vy*=.96;}
 st.parts=st.parts.filter(p=>p.t<p.dur);if(st.shake>0)st.shake-=dt;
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
  if(p.kind==='drop'){g.fillStyle=p.col;g.globalAlpha=a;g.beginPath();g.arc(p.x,p.y,p.size,0,7);g.fill();}
  else if(p.kind==='ring'){g.strokeStyle='#ffffff';g.globalAlpha=.6*a;g.lineWidth=1.2;g.beginPath();g.ellipse(p.x,p.y,p.size+k*14,(p.size+k*14)*.6,0,0,7);g.stroke();}
  else if(p.kind==='smoke'){g.fillStyle=p.dark?'#3a3634':'#d9d6d0';g.globalAlpha=(p.dark?.45:.35)*a;g.beginPath();g.arc(p.x,p.y,p.size*(1+k*1.4),0,7);g.fill();}
  else if(p.kind==='spark'){g.fillStyle='#ffd36b';g.globalAlpha=a;g.fillRect(p.x-p.size/2,p.y-p.size/2,p.size,p.size);}
  else if(p.kind==='ember'){g.fillStyle=k<.5?'#ffe066':'#ff7a2e';g.globalAlpha=a;g.beginPath();g.arc(p.x,p.y,p.size*(1-k*.5),0,7);g.fill();}
  else if(p.kind==='plank'){g.save();g.translate(p.x,p.y);g.rotate(p.rot+k*3);g.globalAlpha=a;g.fillStyle='#5e4434';g.fillRect(-p.size/2,-1,p.size,2.2);g.restore();}
  else if(p.kind==='heal'){g.fillStyle='#7dffa1';g.globalAlpha=a;g.fillRect(p.x-1,p.y-3,2,6);g.fillRect(p.x-3,p.y-1,6,2);}
 }g.globalAlpha=1;
 for(const p of st.parts)if(p.kind==='label')drawLabel(g,p);
}

// ---------- full board ----------
function draw(g,game,t,view={}){
 const st=view.fx;
 let sx=0,sy=0;if(st&&st.shake>0){sx=(Math.random()-.5)*6*st.shake;sy=(Math.random()-.5)*6*st.shake;}
 g.setTransform(2,0,0,2,sx*2,sy*2);
 g.drawImage(background(game),0,0,W,H);
 // moving light on the water
 g.lineWidth=1.2;
 for(let i=0;i<34;i++){const h=hash(i*53+7),x=(h%W+t*(6+h%7))%W,y=(h>>>8)%H,ci=Math.floor(x/CELL),ri=Math.floor(y/CELL);if(game.island[ri]?.[ci])continue;const a=.06+.06*Math.sin(t*1.5+i);g.strokeStyle=`rgba(255,255,255,${a})`;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+6,y-3,x+12,y);g.stroke();}
 // island foam breathes in and out
 {const bg=background(game),k=Math.sin(t*1.4);g.globalAlpha=.28+.18*k;const s=1+.012*k;g.drawImage(bg.foam,W*(1-s)/2,H*(1-s)/2,W*s,H*s);g.globalAlpha=1;}
 // enemy route preview during build
 if(game.phase==='build'&&view.path)view.path.forEach((p,i)=>drawPath(g,p,t,i===Math.floor(view.path.length/2)));
 // placement highlight + ghost ship
 if(view.mode==='build'||view.mode==='move'){
  for(let r=C.MID;r<C.ROWS;r++)for(let c=0;c<C.COLS;c++){if(game.island[r][c]||game.shipAt(c,r))continue;g.fillStyle='rgba(124,240,177,.08)';rr(g,c*CELL+3,r*CELL+3,CELL-6,CELL-6,6);g.fill();}
  if(view.hover){const {c,r,size,ok}=view.hover;
   if(ok){const gp=view.ghostParts||{deck:1,cannon:1,archer:1,oar:1},R=(2.6+.4*(gp.archer-1)+.3*(size-1))*CELL,x=(c+.5)*CELL;
    g.fillStyle='rgba(124,240,177,.06)';g.strokeStyle='rgba(124,240,177,.45)';g.lineWidth=1.2;g.setLineDash([4,4]);g.beginPath();g.arc(x,(r+size/2)*CELL,R+(size-1)*CELL/2,0,7);g.fill();g.stroke();g.setLineDash([]);
    allyShip(g,c*CELL,r*CELL,size,gp,t,{ghost:true});}
   g.strokeStyle=ok?'#7cf0b1':'#ff5d5d';g.lineWidth=2;g.setLineDash([5,3]);rr(g,c*CELL+1.5,r*CELL+1.5,CELL-3,size*CELL-3,7);g.stroke();g.setLineDash([]);
   if(!ok){g.fillStyle='#ff5d5d33';rr(g,c*CELL+1.5,r*CELL+1.5,CELL-3,size*CELL-3,7);g.fill();}}
 }
 // fire zones
 for(const z of game.zones){if(z.kind!=='fire')continue;const R=z.r*CELL,rg=g.createRadialGradient(z.x*CELL,z.y*CELL,2,z.x*CELL,z.y*CELL,R);rg.addColorStop(0,'rgba(255,220,90,.55)');rg.addColorStop(.6,'rgba(255,110,30,.35)');rg.addColorStop(1,'rgba(255,60,20,0)');g.fillStyle=rg;g.beginPath();g.arc(z.x*CELL,z.y*CELL,R*(1+.05*Math.sin(t*18)),0,7);g.fill();}
 // range of the selected ship
 for(const s of game.ships){if(view.selected!==s.id)continue;const st2=game.shipStats(s);const x=(s.c+.5)*CELL,y0=(s.r+.5)*CELL,y1=(s.r+s.size-.5)*CELL,R=st2.range*CELL;
  g.fillStyle='rgba(255,226,138,.07)';g.strokeStyle='rgba(255,226,138,.7)';g.lineWidth=1.5;g.setLineDash([6,4]);g.lineDashOffset=-t*10;g.beginPath();g.arc(x,y0,R,Math.PI,0);g.lineTo(x+R,y1);g.arc(x,y1,R,0,Math.PI);g.closePath();g.fill();g.stroke();g.setLineDash([]);g.lineDashOffset=0;}
 // ships
 for(const s of game.ships){
  const sel=view.selected===s.id,fire=st?st.flash.get(s.id)||0:0;
  if(sel){g.fillStyle='rgba(255,226,138,.16)';rr(g,s.c*CELL+1,s.r*CELL+1,CELL-2,s.size*CELL-2,8);g.fill();}
  allyShip(g,s.c*CELL,s.r*CELL,s.size,s.parts,t+s.id,{down:s.down,flash:s.flash,fire});
  if(sel){g.strokeStyle='#ffe28a';g.lineWidth=2;rr(g,s.c*CELL+1,s.r*CELL+1,CELL-2,s.size*CELL-2,8);g.stroke();}
  const st2=game.shipStats(s);
  if(s.hp<st2.maxHp&&!s.down){const f=s.hp/st2.maxHp,bx=s.c*CELL+6,by=s.r*CELL+s.size*CELL-6,bw=CELL-12;g.fillStyle='#000b';rr(g,bx-1,by-1,bw+2,5,2.5);g.fill();g.fillStyle=f>.5?'#6cf08f':f>.25?'#ffd166':'#ff6b5b';rr(g,bx,by,bw*f,3,1.5);g.fill();}
  const gen=game.general(s);if(gen)badge(g,s.c*CELL+CELL-8,s.r*CELL+8,gen);
  if(s.down){g.fillStyle='#000a';rr(g,s.c*CELL+5,s.r*CELL+s.size*CELL/2-7,CELL-10,14,7);g.fill();g.fillStyle='#ffb3a4';g.font='bold 9px system-ui';g.textAlign='center';g.fillText('대파',s.c*CELL+CELL/2,s.r*CELL+s.size*CELL/2+3);}
 }
 // enemies
 for(const e of game.enemies)if(!e.gone)enemyShip(g,e,t,st&&st.trails.get(e.id),st&&st.hitE?st.hitE.get(e.id)||0:0);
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
  g.font='bold 9px system-ui,sans-serif';g.textAlign='left';g.fillStyle='#ffd0c8';g.fillText('🚩 대장선',bx,by-3);g.textAlign='right';g.fillText(Math.ceil(f*100)+'%',bx+bw,by-3);
  g.fillStyle='#000a';rr(g,bx,by,bw,6,3);g.fill();const hg=g.createLinearGradient(bx,0,bx+bw,0);hg.addColorStop(0,'#ff4a3a');hg.addColorStop(1,'#ffb36b');g.fillStyle=hg;rr(g,bx,by,Math.max(6,bw*f),6,3);g.fill();}
 // core effects (flash rings, gold, skill rings)
 for(const f of game.fx){const p=f.t/f.dur,x=f.x*CELL,y=f.y*CELL;
  if(f.kind==='boom'){const R=(f.r||.5)*CELL;const rg=g.createRadialGradient(x,y,0,x,y,R*(.5+p*.7));rg.addColorStop(0,`rgba(255,250,210,${.9*(1-p)})`);rg.addColorStop(.5,`rgba(255,160,50,${.7*(1-p)})`);rg.addColorStop(1,'rgba(255,80,20,0)');g.fillStyle=rg;g.beginPath();g.arc(x,y,R*(.5+p*.7),0,7);g.fill();g.strokeStyle=`rgba(255,240,200,${.8*(1-p)})`;g.lineWidth=2;g.beginPath();g.arc(x,y,R*(.6+p*.8),0,7);g.stroke();}
  else if(f.kind==='hit'){g.fillStyle=`rgba(255,230,180,${1-p})`;g.beginPath();g.arc(x,y,2+p*4,0,7);g.fill();}
  else if(f.kind==='sink'){g.globalAlpha=1-p;g.fillStyle='#ffffff40';g.beginPath();g.ellipse(x,y,10+p*18,(10+p*18)*.6,0,0,7);g.fill();g.save();g.translate(x,y);g.rotate(p*1.2);g.fillStyle='#3a2a20';g.fillRect(-7+p*4,-3,14-p*8,6-p*4);g.restore();g.globalAlpha=1;}
  else if(f.kind==='gold'){g.globalAlpha=1-p*p;const yy=y-8-p*18;g.fillStyle='#e0b440';g.beginPath();g.arc(x-9,yy-3,3.5,0,7);g.fill();g.fillStyle='#8a6a1c';g.fillRect(x-10,yy-4,2,2);g.font='bold 11px system-ui';g.textAlign='left';g.lineWidth=3;g.strokeStyle='#2a1a00';g.strokeText('+'+f.n,x-4,yy);g.fillStyle='#ffe28a';g.fillText('+'+f.n,x-4,yy);g.globalAlpha=1;}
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
function portrait(g,ship,t){const cw=g.canvas.width,ch=g.canvas.height;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cw,ch);
 const bg=g.createLinearGradient(0,0,0,ch);bg.addColorStop(0,'#1d5a70');bg.addColorStop(1,'#2a7a7c');g.fillStyle=bg;g.fillRect(0,0,cw,ch);
 const sc=Math.min(cw/(CELL*1.7),ch/(ship.size*CELL+14));g.setTransform(sc,0,0,sc,(cw-CELL*sc)/2,(ch-ship.size*CELL*sc)/2);allyShip(g,0,0,ship.size,ship.parts,t,{still:true});}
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
function general(g,id){const s=g.canvas.width,L=LOOK[id]||LOOK.drummer;g.setTransform(s/64,0,0,s/64,0,0);g.clearRect(0,0,64,64);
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
 if(kind==='ship'){g.setTransform(s/40*.5,0,0,s/40*.5,s/40*10,0);allyShip(g,0,0,2,{deck:2,cannon:2,archer:2,oar:2},0,{});}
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
 for(let i=-4;i<=4;i++){if(!i)continue;const a=i*.32,x=120+Math.sin(a)*58,y=90-Math.cos(a)*30;g.save();g.translate(x,y);g.rotate(-a*.6);g.scale(.22,.22);allyShip(g,-20,-40,2,{deck:2,cannon:2,archer:2,oar:2},i,{still:true});g.restore();}
 g.save();g.translate(120,74);g.scale(.32,.32);allyShip(g,-20,-80,4,{deck:5,cannon:5,archer:5,oar:5},0,{still:true});g.restore();
 g.setTransform(1,0,0,1,0,0);}

window.NavyArt={CELL,W,H,draw,portrait,general,icon,emblem,callout,allyShip,enemyShip,background,newState,update};
})();
