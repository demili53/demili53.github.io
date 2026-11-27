'use strict';
// 학익진 디펜스 — loop, input, HUD, ship detail sheet, overlays, sound. Rules: navy-core.js, drawing: navy-art.js.
(function(){
const C=window.NavyCore,A=window.NavyArt,$=id=>document.getElementById(id);
const sea=$('seaCanvas'),ctx=sea.getContext('2d'),pctx=$('portrait').getContext('2d'),gpctx=$('genPortrait').getContext('2d');
const store={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:v;}catch{return d;}},set(k,v){try{localStorage.setItem(k,v);}catch{}}};
const ui={game:null,running:false,paused:false,diff:Number(store.get('navyDefenseDiff',1))||0,t:0,mode:'none',hover:null,selected:null,speed:1,paths:[],fx:A.newState()};
window.navyUI=ui;
const REASON={gold:'냥이 모자랍니다.',max:'더 이상 늘릴 수 없습니다.',area:'가운데 선 아래 아군 진형에만 세울 수 있습니다.',island:'섬에는 배를 세울 수 없습니다.',ship:'이미 배가 있는 칸입니다.',enemy:'적선이 있는 칸입니다.',block:'물길을 완전히 막을 수는 없습니다.',phase:'정비 시간에만 할 수 있습니다.',space:'배가 커질 자리가 없습니다. 앞뒤 칸을 비워 주세요.',none:'배를 찾을 수 없습니다.'};
const DIFF_NOTE=['섬은 적 해역에만 있고 적이 약합니다.','아군 진형에도 섬 3칸. 기본 난이도입니다.','아군 진형에 섬 5칸, 적이 단단하고 냥이 적습니다.'];
const stars=n=>'★'.repeat(n)+'☆'.repeat(5-n);
const STAR_COL=['','#cfd8e3','#7fd0ff','#b98cff','#f7a948','#ffd34d'];

// ---------- sound (off by default) ----------
let actx=null,sound=store.get('navyDefenseSound','0')==='1',lastBeep=0;
function beep(f,d=.08,type='square',v=.05){if(!sound)return;const now=performance.now();if(now-lastBeep<25)return;lastBeep=now;try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();const o=actx.createOscillator(),g=actx.createGain();o.type=type;o.frequency.value=f;g.gain.value=v;g.gain.exponentialRampToValueAtTime(.0001,actx.currentTime+d);o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+d);}catch{}}

// ---------- log / banners ----------
function log(text){const li=document.createElement('li');li.textContent=text;const list=$('logList');list.prepend(li);while(list.children.length>16)list.lastChild.remove();}
let bannerMsg='',bannerT=0;
function flash(text,sec=2.2){bannerMsg=text;bannerT=sec;}
function nextWaveText(w){const n={};for(const t of C.waveDef(w))n[t]=(n[t]||0)+1;return Object.entries(n).map(([t,k])=>`${C.ETYPES[t].name} ${k}`).join(' · ');}
function banner(){const g=ui.game;let text='',warn=false;
 if(bannerT>0)text=bannerMsg;
 else if(!g||!ui.running)text='';
 else if(ui.mode==='build')text=`⛵ 초록 칸을 눌러 배를 세우세요 (${g.shipCost()}냥) · Esc 취소`;
 else if(ui.mode==='move')text='↔ 옮길 칸을 누르세요 · Esc 취소';
 else if(g.phase==='build')text=g.wave===0?'정비 시간: ⛵ 배를 세우고 ⚓ 출항을 누르세요':`다음 ${g.wave+1}웨이브: ${nextWaveText(g.wave+1)}`,warn=g.wave>0&&(g.wave+1)%5===0;
 else if(sheetOpen())text='';
 else if(g.phase==='battle')text=`${g.wave}웨이브 · 남은 적 ${g.queue.length+g.enemies.length}척`;
 const b=$('banner');if(b.textContent!==text)b.textContent=text;b.hidden=!text;b.classList.toggle('warn',warn);}
let bigT=0;
function big(title,sub,kind=''){const b=$('bigBanner');b.className='nd-big '+kind;$('bigTitle').textContent=title;$('bigSub').textContent=sub||'';b.hidden=false;void b.offsetWidth;b.classList.add('show');bigT=kind==='boss'?2.4:1.8;}
function hitFlash(){const s=$('stage');s.classList.remove('hit');void s.offsetWidth;s.classList.add('hit');ui.fx.shake=Math.max(ui.fx.shake,.35);}

// ---------- overlays ----------
const views=['menuView','pauseView','resultView'];
function show(id){$('overlay').hidden=!id;views.forEach(v=>$(v).hidden=v!==id);}
function setDiff(d){ui.diff=d;store.set('navyDefenseDiff',d);document.querySelectorAll('[data-diff]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.diff)===d)));$('diffNote').textContent=DIFF_NOTE[d];}
function best(){return{score:Number(store.get('navyDefenseBest',0))||0,wave:Number(store.get('navyDefenseBestWave',0))||0};}
function renderBest(){const b=best();$('bestScore').textContent=b.score?`${b.score.toLocaleString('ko-KR')}점 · ${b.wave}웨이브`:'아직 기록이 없습니다';}

function startGame(){
 ui.game=new C.NavyGame({diff:ui.diff});ui.running=true;ui.paused=false;ui.mode='none';ui.selected=null;ui.speed=1;ui.fx=A.newState();
 $('logList').innerHTML='';closeSheet();show(null);$('pauseBtn').disabled=false;$('bigBanner').hidden=true;
 log(`⚓ ${ui.game.D.name} 해역 출전. 적 해역 섬 ${ui.game.islandCount('enemy')}칸, 아군 진형 섬 ${ui.game.islandCount('ally')}칸.`);
 log('🎖️ 격군장(★1)이 합류했습니다. 배를 세우고 상세 화면에서 태우세요.');
 refreshPaths();renderRoster();fitView();big('출전 준비','배를 세우고 ⚓ 출항을 누르세요');
}
function fitView(){const col=document.querySelector('.nd-col'),hd=document.querySelector('site-header'),top=col.getBoundingClientRect().top,head=hd&&getComputedStyle(hd).position==='sticky'?hd.getBoundingClientRect().height:0,want=head+4;if(Math.abs(top-want)>8)window.scrollBy({top:top-want,behavior:'auto'});}
function showResult(){
 const g=ui.game,s=g.summary();ui.running=false;$('pauseBtn').disabled=true;closeSheet();ui.mode='none';$('bigBanner').hidden=true;
 $('resultView').classList.toggle('won',s.won);
 $('resultEmblem').textContent=s.won?(s.baseHp>=C.BASE_HP?'🏆':'🎖️'):'⚓';
 const starN=s.won?(s.baseHp>=C.BASE_HP?3:s.baseHp>=10?2:1):0;$('resultStars').innerHTML=[0,1,2].map(i=>`<i class="${i<starN?'on':''}">★</i>`).join('');$('resultStars').setAttribute('aria-label',`별 ${starN}개`);
 $('resultKicker').textContent=s.won?'VICTORY · 바다를 지켰다':'DEFEAT · 본진 함락';
 $('resultTitle').textContent=s.won?(s.baseHp>=C.BASE_HP?'단 한 척도 지나가지 못했다!':`${C.WAVES}웨이브 승리! 남은 본진 ${s.baseHp}`):`${s.wave}웨이브에서 물길이 뚫렸다`;
 const stats=[['막은 웨이브',`${s.cleared}/${C.WAVES}`],['격침',`${s.kills}척`],['점수',s.score.toLocaleString('ko-KR')],['배',`${s.ships}척`],['놓친 적',`${s.leaks}척`],['난이도',s.diff]];
 $('resultStats').innerHTML=stats.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('');
 const b=best();let msg='';if(s.score>b.score){store.set('navyDefenseBest',s.score);store.set('navyDefenseBestWave',Math.max(b.wave,s.cleared));msg='🎉 최고 기록!';}else{if(s.cleared>b.wave)store.set('navyDefenseBestWave',s.cleared);msg=`최고 기록 ${b.score.toLocaleString('ko-KR')}점`;}
 $('resultBest').textContent=msg;renderBest();show('resultView');
}
function pause(on){if(!ui.running)return;ui.paused=on;show(on?'pauseView':null);}

// ---------- ship detail sheet ----------
const sheetOpen=()=>!$('shipSheet').hidden;
function openSheet(id){ui.selected=id;$('shipSheet').hidden=false;renderSheet(true);}
function closeSheet(){ui.selected=null;$('shipSheet').hidden=true;}
// Stats the ship would have after one more level in `part` (for the button preview).
function previewStats(g,s,part){const parts={...s.parts,[part]:s.parts[part]+1};return{st:g.shipStats({...s,parts,size:Math.max(s.size,C.sizeFor(C.partTotal(parts)))}),size:C.sizeFor(C.partTotal(parts))};}
const DELTA={deck:st=>[`체력 ${st.maxHp}`,`방어 ${Math.round(st.def*100)}%`],cannon:st=>[`포격 ${st.cannonDmg.toFixed(0)}`,`범위 ${st.splash.toFixed(2)}`],archer:st=>[`화살 ${st.arrowDmg.toFixed(0)}`,`사거리 ${st.range.toFixed(1)}`],oar:st=>[`연사 ${(1/st.arrowCd).toFixed(2)}`,`포 ${(1/st.cannonCd).toFixed(2)}`]};
let sheetSig='';
function renderSheet(force){
 const g=ui.game,s=g&&g.ships.find(x=>x.id===ui.selected);if(!s){if(sheetOpen())closeSheet();return;}
 const st=g.shipStats(s),gen=g.general(s);
 const sig=[s.id,s.size,s.r,s.c,C.PARTS.map(p=>s.parts[p]).join(),Math.ceil(s.hp),g.gold,g.phase,gen&&gen.uid,g.generals.length,g.generals.map(x=>x.ship).join()].join('|');
 if(!force&&sig===sheetSig)return;sheetSig=sig;
 $('shipTitle').textContent=`${st.cls} · ${s.size}칸${s.down?' (대파)':''}`;$('sheetPause').hidden=g.phase!=='battle';
 $('shipSub').textContent=`격침 ${s.kills}척 · 부품 합 ${C.partTotal(s.parts)}`;
 const hpf=s.hp/st.maxHp;$('shipHpFill').style.width=(hpf*100)+'%';$('shipHpFill').className=hpf>.5?'':hpf>.25?'mid':'low';$('shipHpText').textContent=`${Math.ceil(s.hp)}/${st.maxHp}`;
 $('shipStatsBox').innerHTML=[['🏹','화살',st.arrowDmg.toFixed(0)],['💥','포격',st.cannonDmg.toFixed(0)],['🎯','사거리',st.range.toFixed(1)+'칸'],['🛡️','방어',Math.round(st.def*100)+'%'],['⚡','연사',(1/st.arrowCd).toFixed(2)+'/초'],['🌀','포 범위',st.splash.toFixed(2)+'칸']].map(([i,k,v])=>`<span><i>${i}</i>${k} <b>${v}</b></span>`).join('');
 const rows=$('partRows');rows.innerHTML='';
 C.PARTS.forEach((p,i)=>{const info=C.PART_INFO[p],L=s.parts[p],cost=g.partCost(s,p),row=document.createElement('div');row.className='part-row';
  let nextTxt='최고 레벨';if(cost!==null){const pv=previewStats(g,s,p),now=DELTA[p](st),nx=DELTA[p](pv.st);nextTxt=now.map((v,k)=>v===nx[k]?v:`${v}→${nx[k].replace(/^\S+ /,'')}`).join(' · ')+(pv.size>s.size?` · ⬆ ${C.SHIP_CLASS[pv.size]}!`:'');}
  row.innerHTML=`<span class="pi">${info.icon}</span><div><b>${info.name}<span class="pips">${Array.from({length:C.MAX_PART},(_,k)=>`<i class="${k<L?'on':''}"></i>`).join('')}</span></b><small>${nextTxt}</small></div>`;
  const afford=cost!==null&&g.gold>=cost;row.classList.toggle('afford',afford);
  const b=document.createElement('button');b.dataset.part=p;b.innerHTML=cost===null?'최대':`<em>${i+1}</em>${cost}냥`;b.disabled=cost===null||!afford||g.phase==='won'||g.phase==='lost';
  b.addEventListener('click',()=>doUpgrade(p));row.appendChild(b);rows.appendChild(row);});
 const tot=C.partTotal(s.parts),steps=[[4,1],[7,2],[11,3],[16,4]],next=steps.find(([n])=>tot<n),prev=[...steps].reverse().find(([n])=>tot>=n);
 $('growFill').style.width=next?((tot-prev[0])/(next[0]-prev[0])*100)+'%':'100%';
 $('growHint').textContent=next?`${C.SHIP_CLASS[next[1]]}(${next[1]}칸)까지 부품 ${next[0]-tot}레벨`:'최종 단계 · 귀선(거북선)';
 const sel=$('genSelect');sel.innerHTML='<option value="">— 태우지 않음 —</option>'+g.generals.filter(x=>!x.ship||x.ship===s.id).map(x=>{const G=C.GENERALS[x.id];return`<option value="${x.uid}"${gen&&gen.uid===x.uid?' selected':''}>${'★'.repeat(G.star)} ${G.name} · ${G.skillName}</option>`;}).join('');
 $('genDesc').innerHTML=gen?`<b style="color:${STAR_COL[gen.star]}">${stars(gen.star)}</b> ${gen.name} · 공격력 +${gen.star*7}%<br>${gen.skillName} — ${gen.desc}`:'장수를 태우면 별 하나마다 공격력 +7%, 그리고 장수마다 특수 기술이 붙습니다.';
 $('genPortrait').hidden=!gen;if(gen)A.general(gpctx,gen.id);
 $('moveBtn').disabled=g.phase!=='build';$('sellBtn').disabled=g.phase!=='build';$('sellBtn').textContent=`🪓 해체 +${Math.floor(s.spent*.5)}냥`;
 A.portrait(pctx,s,ui.t);
}
function doUpgrade(p){const g=ui.game,s=g&&g.ships.find(x=>x.id===ui.selected);if(!s)return;const r=g.upgrade(s.id,p);
 if(!r.ok){flash(REASON[r.reason]||'강화할 수 없습니다.');beep(160,.12,'sawtooth');}else{upgradedOnce=true;A.callout(ui.fx,(s.c+.5)*A.CELL,s.r*A.CELL,`${C.PART_INFO[p].name} Lv.${s.parts[p]}`,'#ffd27a');beep(780,.08,'triangle');refreshPaths();const row=$('partRows').children[C.PARTS.indexOf(p)];renderSheet(true);const nr=$('partRows').children[C.PARTS.indexOf(p)];nr&&nr.classList.add('pop');}renderSheet();}
$('shipClose').addEventListener('click',closeSheet);
$('genSelect').addEventListener('change',e=>{const g=ui.game;if(!g||!ui.selected)return;const uid=Number(e.target.value)||null;g.assignGeneral(ui.selected,uid);if(uid){const G=C.GENERALS[g.generals.find(x=>x.uid===uid).id];log(`🎖️ ${G.name}(${'★'.repeat(G.star)})이(가) 승선했습니다.`);}renderSheet(true);renderRoster();});
$('moveBtn').addEventListener('click',()=>{if(ui.game?.phase!=='build')return;ui.mode='move';$('shipSheet').hidden=true;});
$('sellBtn').addEventListener('click',()=>{const g=ui.game;if(!g||!ui.selected)return;const r=g.sellShip(ui.selected);if(r.ok){log(`🪓 배를 해체해 ${r.refund}냥을 돌려받았습니다.`);closeSheet();refreshPaths();renderRoster();}else flash(REASON[r.reason]);});

// ---------- roster ----------
function renderRoster(){const g=ui.game,list=$('rosterList');if(!g){list.innerHTML='<li class="empty">출전하면 장수가 합류합니다.</li>';return;}
 list.innerHTML=g.generals.map((x,i)=>{const G=C.GENERALS[x.id],ship=x.ship&&g.ships.find(s=>s.id===x.ship);return`<li><canvas width="64" height="64" data-gen="${x.id}"></canvas><div><b>${G.name}</b> <span class="st" style="color:${STAR_COL[G.star]}">${'★'.repeat(G.star)}</span><small>${G.skillName}</small></div><em class="${ship?'on':''}">${ship?`${C.SHIP_CLASS[ship.size]}`:'대기'}</em></li>`;}).join('');
 list.querySelectorAll('canvas[data-gen]').forEach(cv=>A.general(cv.getContext('2d'),cv.dataset.gen));}

// ---------- commands ----------
function toggleBuild(){const g=ui.game;if(!ui.running||ui.paused||!g)return;if(g.phase!=='build'){flash(REASON.phase);return;}
 if(ui.mode==='build'){ui.mode='none';return;}if(g.ships.length>=C.MAX_SHIPS){flash('배는 최대 12척입니다.');return;}if(g.gold<g.shipCost()){flash(REASON.gold);return;}closeSheet();ui.mode='build';}
function recruit(){const g=ui.game;if(!ui.running||ui.paused||!g)return;const r=g.drawGeneral();
 if(!r.ok){flash(r.reason==='max'?'장수는 최대 12명입니다.':REASON[r.reason]||'모집할 수 없습니다.');return;}
 const G=C.GENERALS[r.general.id];log(`🎖️ 장수 모집: ${'★'.repeat(G.star)} ${G.name} — ${G.skillName}`);showRecruit(r.general.id);beep(G.star>=4?1046:660,.2,'triangle',.06);renderRoster();if(sheetOpen())renderSheet(true);}
function showRecruit(id){const G=C.GENERALS[id],box=$('recruitCard');A.general($('recruitPortrait').getContext('2d'),id);$('recruitStars').textContent=stars(G.star);$('recruitStars').style.color=STAR_COL[G.star];$('recruitName').textContent=G.name;$('recruitSkill').textContent=`${G.skillName} — ${G.desc}`;
 box.className='nd-recruit s'+G.star;box.hidden=false;void box.offsetWidth;box.classList.add('show');clearTimeout(showRecruit.t);showRecruit.t=setTimeout(()=>{box.hidden=true;},2600);}
$('recruitCard').addEventListener('click',()=>{$('recruitCard').hidden=true;});
function launch(){const g=ui.game;if(!ui.running||ui.paused||!g||g.phase!=='build')return;if(!g.ships.length){flash('먼저 배를 한 척 이상 세우세요.');return;}ui.mode='none';closeSheet();g.startWave();}
function toggleSpeed(){ui.speed=ui.speed===1?2:1;}
$('buildBtn').addEventListener('click',toggleBuild);$('generalBtn').addEventListener('click',recruit);$('waveBtn').addEventListener('click',launch);$('speedBtn').addEventListener('click',toggleSpeed);

// ---------- board input ----------
function cellAt(ev){const r=sea.getBoundingClientRect();return{c:Math.floor((ev.clientX-r.left)/r.width*C.COLS),r:Math.floor((ev.clientY-r.top)/r.height*C.ROWS)};}
function hoverAt(c,r){const g=ui.game;if(!g)return null;if(ui.mode==='build')return{c,r,size:1,ok:g.canPlace(c,r,1).ok};
 if(ui.mode==='move'){const s=g.ships.find(x=>x.id===ui.selected);if(!s)return null;return{c,r,size:s.size,ok:g.canPlace(c,r,s.size,s.id).ok};}return null;}
sea.addEventListener('pointermove',ev=>{const {c,r}=cellAt(ev);ui.hover=hoverAt(c,r);});
sea.addEventListener('pointerleave',()=>{ui.hover=null;});
sea.addEventListener('click',ev=>{const {c,r}=cellAt(ev);tapCell(c,r);});
function tapCell(c,r){
 const g=ui.game;if(!g||!ui.running||ui.paused)return;
 if(ui.mode==='build'){const res=g.buildShip(c,r);if(res.ok){ui.mode='none';log(`⛵ 협선을 (${c+1},${r+1})에 세웠습니다.`);beep(520,.1,'triangle');refreshPaths();splashAt(c+.5,r+.5);openSheet(res.ship.id);}else{flash(REASON[res.reason]||'세울 수 없습니다.');beep(160,.12,'sawtooth');}return;}
 if(ui.mode==='move'){const res=g.moveShip(ui.selected,c,r);if(res.ok){ui.mode='none';refreshPaths();splashAt(c+.5,r+.5);openSheet(ui.selected);}else if(g.shipAt(c,r)?.id===ui.selected){ui.mode='none';openSheet(ui.selected);}else flash(REASON[res.reason]||'옮길 수 없습니다.');return;}
 const s=g.shipAt(c,r);if(s){if(ui.selected===s.id&&sheetOpen())closeSheet();else openSheet(s.id);}else closeSheet();
}
function splashAt(x,y){for(let i=0;i<10;i++){const a=Math.random()*6.28,v=15+Math.random()*30;ui.fx.parts.push({kind:'drop',x:x*A.CELL,y:y*A.CELL,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,dur:.5,size:1.8,col:'#e8fbff'});}ui.fx.parts.push({kind:'ring',x:x*A.CELL,y:y*A.CELL,t:0,dur:.7,size:6});}
ui.tapCell=tapCell;
function refreshPaths(){const g=ui.game;if(!g)return;const cols=g.spawnColumns();const pick=[cols[0],cols[Math.floor(cols.length/2)],cols[cols.length-1]].filter((v,i,a)=>v!==undefined&&a.indexOf(v)===i);ui.paths=pick.map(c=>g.previewPath(c));}

// ---------- keys ----------
document.addEventListener('keydown',e=>{
 if(e.target&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
 if(e.composedPath&&e.composedPath().some(n=>n.tagName==='SITE-HEADER'))return;
 if(!ui.running)return;
 if(e.code==='KeyP'){e.preventDefault();pause(!ui.paused);return;}
 if(e.code==='Escape'){e.preventDefault();if(ui.mode!=='none'){ui.mode='none';if(ui.selected)openSheet(ui.selected);}else if(sheetOpen())closeSheet();else pause(!ui.paused);return;}
 if(ui.paused)return;
 if(e.code==='KeyB'){e.preventDefault();toggleBuild();}
 else if(e.code==='KeyG'){e.preventDefault();recruit();}
 else if(e.code==='Space'){e.preventDefault();launch();}
 else if(e.code==='KeyF'){e.preventDefault();toggleSpeed();}
 else{const n=['Digit1','Digit2','Digit3','Digit4'].indexOf(e.code);if(n>=0&&sheetOpen()){e.preventDefault();doUpgrade(C.PARTS[n]);}}
});
window.addEventListener('blur',()=>{if(ui.running&&ui.game?.phase==='battle'&&!ui.paused)pause(true);});
document.querySelectorAll('[data-diff]').forEach(b=>b.addEventListener('click',()=>setDiff(Number(b.dataset.diff))));
$('startBtn').addEventListener('click',startGame);$('retryBtn').addEventListener('click',startGame);
$('menuBtn').addEventListener('click',()=>{ui.running=false;show('menuView');});
$('quitBtn').addEventListener('click',()=>{ui.running=false;ui.paused=false;$('pauseBtn').disabled=true;closeSheet();show('menuView');});
$('resumeBtn').addEventListener('click',()=>pause(false));$('pauseBtn').addEventListener('click',()=>pause(!ui.paused));
$('soundToggle').checked=sound;$('soundToggle').addEventListener('change',e=>{sound=e.target.checked;store.set('navyDefenseSound',sound?'1':'0');beep(660);});

// ---------- events from rules ----------
function handle(e){
 switch(e.type){
  case 'waveStart':log(e.boss?`🚩 ${e.wave}웨이브: 대장선이 이끄는 함대가 몰려온다!`:`⚔️ ${e.wave}웨이브 왜군 함대 출현!`);if(e.boss)big('대장선 출현!',`${e.wave}웨이브 · 거대한 적선이 온다`,'boss');else big(`${e.wave}웨이브`,nextWaveText(e.wave),'wave');beep(e.boss?220:440,.3,'sawtooth',.06);refreshPaths();break;
  case 'waveClear':log(`🏁 ${e.wave}웨이브 격퇴! 보상 +${e.bonus}냥. 부서진 배는 모두 수리됐다.`);if(e.wave<C.WAVES)big(`${e.wave}웨이브 격퇴`,`보상 +${e.bonus}냥 · 배 수리 완료`,'clear');beep(880,.2,'triangle',.06);refreshPaths();break;
  case 'leak':log(`💢 ${C.ETYPES[e.enemy].name}이(가) 빠져나갔다! 본진 −${e.dmg} (남은 ${e.hp})`);hitFlash();beep(150,.2,'sawtooth',.06);break;
  case 'kill':if(e.boss){log(`🔥 대장선 격침! +${e.gold}냥`);big('대장선 격침!',`+${e.gold}냥`,'clear');}beep(e.boss?330:900,.05,'square',.03);break;
  case 'shipDown':log(`🛟 ${e.cls}이(가) 대파됐다. 웨이브가 끝나면 수리됩니다.`);beep(200,.2,'sawtooth',.05);break;
  case 'grow':log(`🛠️ 배가 커졌다! ${e.name} (${e.size}칸)`);big(`${e.name} 진수!`,`${e.size}칸으로 커지고 공격력이 크게 올랐다`,'grow');beep(1046,.25,'triangle',.06);break;
  case 'skill':{const G=Object.values(C.GENERALS).find(x=>x.skill===e.skill);if(G&&['crane','fire','tide'].includes(e.skill))log(`✨ ${G.name}: ${G.skillName}!`);
   const s=ui.game.ships.find(x=>x.id===e.ship);if(G&&s&&['crane','volley','tide','repair','fire'].includes(e.skill))A.callout(ui.fx,(s.c+.5)*A.CELL,s.r*A.CELL,G.skillName,STAR_COL[G.star],G.id);beep(1300,.06,'sine',.03);break;}
  case 'fire':if(e.kind==='ball')beep(110,.06,'square',.025);break;
  case 'won':big('승리!','바다를 지켜 냈다','clear');break;
 }
}

// ---------- HUD ----------
function hud(){
 const g=ui.game;if(!g)return;
 $('hudWave').textContent=`${g.wave}/${C.WAVES}`;$('hudBase').textContent=g.baseHp;$('hudGold').textContent=g.gold.toLocaleString('ko-KR');$('hudShips').textContent=`${g.ships.length}/${C.MAX_SHIPS}`;$('hudScore').textContent=g.score.toLocaleString('ko-KR');
 const bf=g.baseHp/C.BASE_HP;$('baseFill').style.width=(bf*100)+'%';$('baseFill').className=bf>.5?'':bf>.25?'mid':'low';
 const total=g.phase==='battle'?C.waveDef(g.wave).length:0,left=g.queue.length+g.enemies.length;$('waveFill').style.width=(total?(1-left/total)*100:0)+'%';
 const build=g.phase==='build';
 $('buildBtn').disabled=!build||g.ships.length>=C.MAX_SHIPS;$('buildBtn').classList.toggle('on',ui.mode==='build');$('buildCost').textContent=g.ships.length>=C.MAX_SHIPS?'최대 12척':`B · ${g.shipCost()}냥`;
 $('generalBtn').disabled=g.gold<C.GENERAL_COST||g.generals.length>=C.MAX_SHIPS||!['build','battle'].includes(g.phase);
 $('waveBtn').disabled=!build;$('waveBtn').classList.toggle('ready',build&&g.ships.length>0);$('waveNote').textContent=build?`Space · ${g.wave+1}웨이브`:`${g.wave}웨이브 전투 중`;
 $('speedBtn').firstChild.textContent=`×${ui.speed}`;$('speedBtn').classList.toggle('on',ui.speed>1);
 if(sheetOpen())renderSheet();banner();coach();
}
// First-game coach marks: point at the next thing to press until wave 1 is launched.
let upgradedOnce=false;
function coach(){const g=ui.game,el=$('coach');let text='',at='';
 if(g&&ui.running&&!ui.paused&&g.phase==='build'&&g.wave===0&&!sheetOpen()&&ui.mode==='none'&&$('recruitCard').hidden){
  if(!g.ships.length){text='⛵ 먼저 배를 세워 보세요';at='at-build';}
  else if(!upgradedOnce&&!g.ships.some(s=>C.partTotal(s.parts)>4)){text='👆 배를 누르면 강화할 수 있어요';at='at-board';}
  else{text='⚓ 준비됐으면 출항!';at='at-wave';}}
 el.hidden=!text;if(text&&$('coachText').textContent!==text){$('coachText').textContent=text;el.className='nd-coach '+at;}}

// ---------- loop ----------
let last=0,acc=0,rosterSig='';const STEP=1/60;
function step(n=1){const g=ui.game;if(!g)return;for(let i=0;i<n;i++){const before=g.phase;g.step(STEP);for(const e of g.drainEvents())handle(e);if(g.phase!==before&&(g.phase==='won'||g.phase==='lost')){showResult();break;}}A.update(g,ui.fx,0);}
ui.step=step;
function frame(now){
 const dt=Math.min(.1,(now-last)/1000||0);last=now;ui.t+=dt;if(bannerT>0)bannerT-=dt;
 if(bigT>0){bigT-=dt;if(bigT<=0)$('bigBanner').hidden=true;}
 const g=ui.game;
 const frozen=ui.paused||(sheetOpen()&&g&&g.phase==='battle');
 if(g&&ui.running&&!frozen){acc+=dt*ui.speed;let n=0;while(acc>=STEP&&n++<12){step(1);acc-=STEP;if(!ui.running)break;}if(n>=12)acc=0;}
 if(g){A.update(g,ui.fx,frozen?0:dt*ui.speed);const sel=ui.mode==='move'&&g.ships.find(s=>s.id===ui.selected);
  A.draw(ctx,g,ui.t,{mode:ui.mode,hover:ui.hover,selected:ui.selected,path:ui.paths,fx:ui.fx,ghostParts:sel?sel.parts:null});hud();
  const sig=g.generals.map(x=>x.ship+':'+x.id).join()+g.ships.map(s=>s.size).join();if(sig!==rosterSig){rosterSig=sig;renderRoster();}}
 else drawIdle(dt);
 requestAnimationFrame(frame);
}
// Menu background: a small demo battle.
let idle=null,idleFx=A.newState();
function newIdle(){idle=new C.NavyGame({seed:Math.random()*1e6|0,diff:0});idle.gold=1e5;const spots=[[3,10],[7,11],[10,10],[5,13],[12,12]];for(const [c,r] of spots)idle.buildShip(c,r);idle.ships.forEach((s,i)=>{for(let k=0;k<i*3+1;k++)idle.upgrade(s.id,C.PARTS[k%4]);});idle.gold=0;idle.startWave();idleFx=A.newState();}
function drawIdle(dt){if(!idle||idle.phase!=='battle')newIdle();for(let i=0;i<Math.round(dt*60);i++)idle.step(STEP);idle.drainEvents();A.update(idle,idleFx,dt);A.draw(ctx,idle,ui.t,{fx:idleFx});}
for(const [id,k] of [['icoWave','wave'],['icoBase','base'],['icoCoin','coin'],['icoShip','ship']])A.icon($(id).getContext('2d'),k);
A.emblem($('titleEmblem').getContext('2d'));
setDiff(Math.min(2,Math.max(0,ui.diff)));renderBest();renderRoster();show('menuView');requestAnimationFrame(frame);
})();
