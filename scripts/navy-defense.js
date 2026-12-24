'use strict';
// 학익진 디펜스 v2 — loop, input (tap / long-press menu / drag to move), HUD, ship sheet, barracks, overlays, sound.
// Rules: navy-core.js, drawing: navy-art.js.
(function(){
const C=window.NavyCore,A=window.NavyArt,$=id=>document.getElementById(id);
const sea=$('seaCanvas'),ctx=sea.getContext('2d'),pctx=$('portrait').getContext('2d');
const store={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:v;}catch{return d;}},set(k,v){try{localStorage.setItem(k,v);}catch{}}};
// v2 keeps its own save keys so the old 1~4칸 version's records stay untouched.
const AUTO_KEY='navyDefenseAuto';
const KEY={best:'navyDefenseV2Best',wave:'navyDefenseV2BestWave',cleared:'navyDefenseV2Cleared',stage:'navyDefenseV2Stage',sound:'navyDefenseSound'};
const ui={game:null,running:false,paused:false,stage:Number(store.get(KEY.stage,0))||0,t:0,mode:'none',hover:null,selected:null,selUnit:null,speed:1,paths:[],fx:A.newState(),tab:'up',drag:null,auto:store.get(AUTO_KEY,'0')==='1',autoT:0,ready:new Set()};
window.navyUI=ui;
const REASON={res:'자원이 모자랍니다.',max:'더 이상 늘릴 수 없습니다.',area:'가운데 선 아래 아군 진형에만 둘 수 있습니다.',island:'섬에는 배를 둘 수 없습니다.',ship:'이미 배가 있는 칸입니다.',enemy:'적선이 있는 칸입니다.',block:'물길을 완전히 막을 수는 없습니다.',phase:'정비 시간에만 할 수 있습니다.',space:'배가 커질 자리가 없습니다. 둘레를 비워 주세요.',none:'대상을 찾을 수 없습니다.',locked:'이 해전에서는 아직 열리지 않은 단계입니다.',tree:'테크트리에 없는 진화입니다.',nopart:'이 함선에는 없는 부품입니다.',fixed:'고정형 함선은 전투 중에 옮길 수 없습니다.',down:'대파된 배는 옮길 수 없습니다.',last:'마지막 배는 해체할 수 없습니다.',full:'더 태울 자리가 없습니다.',oneGeneral:'장수는 배마다 한 명만 태웁니다.',generalShip:'장수는 섬이 아니라 배에 태웁니다.',notIsland:'섬 칸을 골라 주세요.',taken:'그 섬 칸에는 이미 병사가 있습니다.',need:'재료 병사가 모자랍니다.',owned:'이미 있는 장수입니다.',same:'같은 자리입니다.',npc:'아군 NPC 배는 조종할 수 없습니다.'};
// Keyboard hints (B, G, Space, F) only where there is a keyboard and a mouse.
const KB=window.matchMedia?matchMedia('(hover:hover) and (pointer:fine)').matches:true;document.documentElement.classList.toggle('nd-touch',!KB);
const key=k=>KB?k+' · ':'';
// Write text only when it changes: the HUD runs every frame and DOM writes are the costly part on phones.
const setText=(el,v)=>{v=String(v);if(el.textContent!==v)el.textContent=v;};
const STAR_COL=['','#cfd8e3','#7fd0ff','#b98cff','#f7a948','#ffd34d'];
const stars=n=>'★'.repeat(n)+'☆'.repeat(5-n);
const costHtml=(c,g)=>'<span class="cost">'+C.RES.filter(k=>c[k]).map(k=>`<i class="${g&&g.res[k]<c[k]?'lack':''}">${{wood:'🪵',iron:'⛓️',coin:'🪙'}[k]}${c[k]}</i>`).join('')+'</span>';
const costIcons=c=>C.RES.filter(k=>c[k]).map(k=>({wood:'🪵',iron:'⛓️',coin:'🪙'}[k])+c[k]).join(' ');
const costText=c=>C.RES.filter(k=>c[k]).map(k=>C.RES_NAME[k]+' '+c[k]).join(' · ');

// ---------- sound (off by default) ----------
let actx=null,sound=store.get(KEY.sound,'0')==='1',lastBeep=0;
function beep(f,d=.08,type='square',v=.05){if(!sound)return;const now=performance.now();if(now-lastBeep<25)return;lastBeep=now;try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();const o=actx.createOscillator(),g=actx.createGain();o.type=type;o.frequency.value=f;g.gain.value=v;g.gain.exponentialRampToValueAtTime(.0001,actx.currentTime+d);o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+d);}catch{}}
// Short filtered noise for cannon, wood and drum hits; tune() plays a few notes in a row (result jingles).
let lastNoise=0;
function noise(d=.15,v=.06,freq=600){if(!sound)return;const now=performance.now();if(now-lastNoise<60)return;lastNoise=now;try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();const n=Math.floor(actx.sampleRate*d),b=actx.createBuffer(1,n,actx.sampleRate),x=b.getChannelData(0);for(let i=0;i<n;i++)x[i]=(Math.random()*2-1)*(1-i/n)**2;const s=actx.createBufferSource(),f=actx.createBiquadFilter(),g=actx.createGain();f.type='lowpass';f.frequency.value=freq;g.gain.value=v;s.buffer=b;s.connect(f).connect(g).connect(actx.destination);s.start();}catch{}}
function tune(notes,step=.12,type='triangle',v=.06){notes.forEach((f,i)=>setTimeout(()=>beep(f,.24,type,v),i*step*1000));}

// ---------- log / banners ----------
function log(text){const li=document.createElement('li');li.textContent=text;const list=$('logList');list.prepend(li);while(list.children.length>16)list.lastChild.remove();}
let bannerMsg='',bannerT=0;
function flash(text,sec=2.2){bannerMsg=text;bannerT=sec;}
function nextWaveText(w){const n={};for(const t of C.waveDef(w))n[t]=(n[t]||0)+1;return Object.entries(n).map(([t,k])=>`${C.ETYPES[t].name} ${k}`).join(' · ');}
const panelOpen=()=>!$('shipSheet').hidden||!$('barracks').hidden;
function banner(){const g=ui.game;let text='',warn=false;
 if(bannerT>0)text=bannerMsg;
 else if(!g||!ui.running||panelOpen())text='';
 else if(ui.mode==='build')text=`⛵ 초록 칸을 눌러 사후선을 세우세요 (${costText(g.buildCost())})`+(KB?' · Esc 취소':'');
 else if(ui.mode==='island')text='🏝️ 노랗게 깜빡이는 섬 칸을 눌러 병사를 두세요'+(KB?' · Esc 취소':'');
 else if(ui.drag)text='↔ 놓을 칸으로 끌어 오세요';
 else if(g.phase==='build')text=g.wave===0?'정비 시간: 배를 세우고 ⚓ 출항을 누르세요':(ui.auto&&ui.autoT>0?`⏩ ${Math.ceil(ui.autoT)}초 뒤 자동 출항 · `:'')+`다음 ${g.wave+1}웨이브: ${nextWaveText(g.wave+1)}`,warn=g.wave>0&&(g.wave+1)%5===0;
 else if(g.phase==='battle')text=`${g.wave}웨이브 · 남은 적 ${g.queue.length+g.enemies.filter(e=>!C.isFort(e)).length}척`+(g.tide?(g.tide.high?' · 🌊 밀물':' · 🌊 썰물'):'');
 const b=$('banner');if(b.textContent!==text)b.textContent=text;b.hidden=!text;b.classList.toggle('warn',warn);}
let bigT=0;
function big(title,sub,kind=''){const b=$('bigBanner');b.className='nd-big '+kind;$('bigTitle').textContent=title;$('bigSub').textContent=sub||'';b.hidden=false;void b.offsetWidth;b.classList.add('show');bigT=kind==='boss'?2.4:1.8;}
function hitFlash(){const s=$('stage');s.classList.remove('hit');void s.offsetWidth;s.classList.add('hit');ui.fx.shake=Math.max(ui.fx.shake,.35);}

// ---------- menu / stages ----------
const views=['menuView','pauseView','resultView'];
function show(id){$('overlay').hidden=!id;views.forEach(v=>$(v).hidden=v!==id);}
const cleared=()=>Number(store.get(KEY.cleared,0))||0;
function renderStages(){const box=$('stageList');box.innerHTML='';C.STAGES.forEach((S,i)=>{const b=document.createElement('button');b.dataset.stage=i;b.disabled=i>cleared();b.setAttribute('aria-pressed',String(i===ui.stage));
  b.innerHTML=`<em>${S.id}</em><span><b>${S.name}${i>cleared()?' 🔒':i<cleared()?' ✓':''}</b><small>${S.sub} · ${S.waves}웨이브 · ${S.note}</small></span>`;b.addEventListener('click',()=>setStage(i));box.appendChild(b);});
 const S=C.STAGES[ui.stage];$('stageNote').textContent=`${S.id} ${S.name}: 아군 진형 섬 ${S.allyIslands}칸, 함선 ${S.maxTier}단계까지`+(S.gimmick?` · ${S.gimmick.text}`:'');}
function setStage(i){if(i>cleared())return;ui.stage=i;store.set(KEY.stage,i);renderStages();}
function best(){return{score:Number(store.get(KEY.best,0))||0,wave:Number(store.get(KEY.wave,0))||0};}
function renderBest(){const b=best();$('bestScore').textContent=b.score?`${b.score.toLocaleString('ko-KR')}점 · ${b.wave}웨이브`:'아직 기록이 없습니다';}

function startGame(){
 ui.game=new C.NavyGame({stage:ui.stage});ui.running=true;ui.paused=false;ui.mode='none';ui.selected=null;ui.selUnit=null;ui.speed=1;ui.fx=A.newState();ui.drag=null;
 $('logList').innerHTML='';closePanels();show(null);$('pauseBtn').disabled=false;$('bigBanner').hidden=true;
 const g=ui.game;log(`⚓ ${g.S.id} ${g.S.name} 출전. 적 해역 섬 ${g.islandCount('enemy')}칸, 아군 진형 섬 ${g.islandCount('ally')}칸.`);
 log('🚢 판옥선 1척이 기본으로 배치됐습니다. 군영에 나무꾼·창병이 대기 중입니다.');
 if(g.S.gimmick)log('📜 '+g.S.gimmick.text);
 ui.autoT=0;refreshPaths();renderRoster();fitView();big(`${g.S.id} ${g.S.name}`,`${g.S.waves}웨이브를 막아라`+({ally:' · 원균 합류',tide:' · 밀물과 썰물',fort:' · 절벽 포대'}[g.gimmick]||''));
}
function fitView(){const col=document.querySelector('.nd-col'),hd=document.querySelector('site-header'),top=col.getBoundingClientRect().top,head=hd&&getComputedStyle(hd).position==='sticky'?hd.getBoundingClientRect().height:0,want=head+4;if(Math.abs(top-want)>8)window.scrollBy({top:top-want,behavior:'auto'});}
function showResult(){
 const g=ui.game,s=g.summary();if(s.won)tune([523,659,784,1046]);else tune([330,247,196],.16,'sawtooth',.05);ui.running=false;$('pauseBtn').disabled=true;closePanels();ui.mode='none';$('bigBanner').hidden=true;
 window.dispatchEvent(new CustomEvent('partygame:score',{detail:{gameId:'navy-defense',score:s.score,wave:s.cleared}}));
 $('resultView').classList.toggle('won',s.won);
 $('resultEmblem').textContent=s.won?(s.people>=C.PEOPLE?'🏆':'🎖️'):'⚓';
 const starN=s.won?(s.people>=80?3:s.people>=40?2:1):0;$('resultStars').innerHTML=[0,1,2].map(i=>`<i class="${i<starN?'on':''}">★</i>`).join('');$('resultStars').setAttribute('aria-label',`별 ${starN}개`);
 $('resultKicker').textContent=s.won?`VICTORY · ${s.stage} ${s.stageName}`:'DEFEAT · '+(s.lostBy==='fleet'?'함대 전멸':'백성을 지키지 못했다');
 $('resultTitle').textContent=s.won?(s.people>=C.PEOPLE?'백성 한 명도 잃지 않았다!':`${s.waves}웨이브 승리! 남은 백성 ${s.people}`):`${s.wave}웨이브에서 물길이 뚫렸다`;
 const stats=[['막은 웨이브',`${s.cleared}/${s.waves}`],['격침',`${s.kills}척`],['점수',s.score.toLocaleString('ko-KR')],['배',`${s.ships}척`],['남은 백성',`${s.people}`],['해전',s.stage]];
 $('resultStats').innerHTML=stats.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('');
 const b=best();let msg='';if(s.score>b.score){store.set(KEY.best,s.score);msg='🎉 최고 기록!';}else msg=`최고 기록 ${b.score.toLocaleString('ko-KR')}점`;if(s.cleared>b.wave)store.set(KEY.wave,s.cleared);
 if(s.won&&ui.stage>=cleared()&&ui.stage<C.STAGES.length-1){store.set(KEY.cleared,ui.stage+1);msg+=` · ${C.STAGES[ui.stage+1].id} ${C.STAGES[ui.stage+1].name} 해금!`;}else if(s.won&&ui.stage>=cleared())store.set(KEY.cleared,Math.max(cleared(),ui.stage+1));
 $('resultBest').textContent=msg;renderBest();renderStages();show('resultView');
}
function pause(on){if(!ui.running)return;ui.paused=on;show(on?'pauseView':null);}

// ---------- ship sheet ----------
function openSheet(id,tab){ui.selected=id;closeBarracks();hideCtx();$('shipSheet').hidden=false;setTab(tab||ui.tab||'up');renderSheet(true);}
function closeSheet(){$('shipSheet').hidden=true;}
function closePanels(){closeSheet();closeBarracks();hideCtx();}
function setTab(t){ui.tab=t;document.querySelectorAll('.sheet-tabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===t)));document.querySelectorAll('.sheet-pane').forEach(p=>p.hidden=p.dataset.pane!==t);renderSheet(true);}
document.querySelectorAll('.sheet-tabs button').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
let sheetSig='';
function renderSheet(force){
 const g=ui.game,s=g&&g.ships.find(x=>x.id===ui.selected);if(!s||$('shipSheet').hidden){if(!s&&!$('shipSheet').hidden)closeSheet();return;}
 const st=g.shipStats(s),crew=g.crewOf(s);
 const sig=[s.id,s.type,s.c,s.r,C.PARTS.map(p=>s.parts[p]).join(),Math.ceil(s.hp),C.RES.map(k=>g.res[k]).join(),g.phase,crew.map(u=>u.uid).join(),g.units.length,ui.tab].join('|');
 if(!force&&sig===sheetSig)return;sheetSig=sig;
 $('shipTitle').textContent=`${st.name} · ${st.tier}단계 ${st.w}×${st.h}${s.down?' (대파)':''}`;$('sheetPause').hidden=g.phase!=='battle';
 $('shipSub').textContent=`${st.role} · 격침 ${s.kills}척 · 병사 ${crew.length}/${st.crew}`;
 const hpf=s.hp/st.maxHp;$('shipHpFill').style.width=(hpf*100)+'%';$('shipHpFill').className=hpf>.5?'':hpf>.25?'mid':'low';$('shipHpText').textContent=`${Math.ceil(s.hp)}/${st.maxHp}`;
 A.portrait(pctx,s,ui.t);
 if(ui.tab==='up'){
  const rows=$('partRows');rows.innerHTML='';
  C.PARTS.forEach((p,i)=>{const info=C.PART_INFO[p],avail=g.partAvailable(s,p),L=s.parts[p],cost=g.partCost(s,p),row=document.createElement('div');row.className='part-row'+(avail?'':' na');
   row.innerHTML=`<span class="pi">${info.icon}</span><div><b>${info.name}<span class="pips">${Array.from({length:C.MAX_PART},(_,k)=>`<i class="${avail&&k<L?'on':''}"></i>`).join('')}</span></b><small>${avail?info.desc+' · Lv.'+L+(cost?' · '+costHtml(cost,g):''):'이 함선에는 없는 부품'}</small></div>`;
   const ok=cost&&g.canPay(cost);row.classList.toggle('afford',!!ok);const b=document.createElement('button');b.dataset.part=p;b.innerHTML=!avail?'없음':cost?`<em>${i+1}</em>강화`:'최대';b.disabled=!ok||g.phase==='won'||g.phase==='lost';
   b.addEventListener('click',()=>doUpgrade(p));row.appendChild(b);rows.appendChild(row);});
  const evo=$('evoList');evo.innerHTML='';const all=C.SHIPS[s.type].next;
  if(!all.length)evo.innerHTML='<p class="gen-desc">최종 단계 함선입니다.</p>';
  for(const to of all){const T=C.SHIPS[to],cost=C.shipCost(to),locked=T.tier>g.S.maxTier,b=document.createElement('button');b.className='evo';b.dataset.evo=to;b.disabled=locked||!g.canPay(cost);
   b.innerHTML=`<canvas width="88" height="116"></canvas><span><b>${T.name}</b><small>${T.tier}단계 ${C.SIZE[T.tier].join('×')} · ${T.role}</small><small>${locked?'🔒 이 해전에서는 잠김':costHtml(cost,g)}</small></span>`;
   A.portrait(b.querySelector('canvas').getContext('2d'),{parts:s.parts},ui.t,to);b.addEventListener('click',()=>doEvolve(to));evo.appendChild(b);}
 }else if(ui.tab==='info'){
  const sk=C.SHIP_SKILL[s.type]||{};
  $('shipStatsBox').innerHTML=[['💥','포격',st.cannon?st.cannon.toFixed(0):'—'],['🏹','화살',st.archer?st.archer.toFixed(0):'—'],['🪝','충차',st.ram?st.ram.toFixed(0):'—'],['🛡️','방어',st.def+(st.dr?` · 피해 −${Math.round(st.dr*100)}%`:'')],['⏱','공격 간격',st.interval.toFixed(2)+'초'],['🎯','사거리',st.range.toFixed(1)+'칸'],['🚣','노',st.speed?`Lv.${st.oar} · ${st.speed.toFixed(1)}칸/초`:'고정'],['🧱','저지',st.block+'척'],['🎖️','병사',`${crew.length}/${st.crew}`]].map(([i,k,v])=>`<span><i>${i}</i>${k} <b>${v}</b></span>`).join('');
  // each piece in its own span so the English word list can translate it on its own
  const sks=g.skillsOf(s),gen=g.genOf(s),sp=t=>`<span>${t}</span>`;$('shipNote').innerHTML=sp(st.note)+(gen?' · '+sp(`${gen.name} 패시브: ${gen.passiveText}`):'')+(sks.length?' · '+sp('필살기:')+' '+sks.map(x=>sp(x.name)+' '+sp(`(${x.cd}초)`)).join(', ')+(g.phase==='battle'?' · '+sp(`다음 발동까지 ${Math.max(0,s.cd.s).toFixed(0)}초`):''):' · '+sp('필살기 없음(장수를 태우면 생김)'));
  $('moveBtn').disabled=!st.speed&&g.phase==='battle';$('sellBtn').disabled=g.phase!=='build'||g.fleet().length<=1;$('sellBtn').textContent=`🪓 해체 +${costText({wood:Math.floor(s.spent.wood/2),iron:Math.floor(s.spent.iron/2)})||'0'}`;
 }else{
  const slots=$('crewSlots');slots.innerHTML='';
  for(let i=0;i<st.crew;i++){const u=crew[i],d=document.createElement('div');d.className='crew-slot'+(u?' full':'');
   if(u){d.dataset.uid=u.uid;d.title='눌러서 내리기';d.innerHTML=`<canvas width="68" height="68"></canvas><span><span>${g.unitName(u)}</span> ✕<small>${u.gen?C.GENERALS[u.gen].active.name:'+'+Math.round(8*(u.grade+1))+'% '+EFFECT[u.line]}</small></span>`;drawUnitIcon(d.querySelector('canvas'),u);d.addEventListener('click',()=>{g.unboard(u.uid);renderSheet(true);renderRoster();});}
   else d.textContent='빈 자리';slots.appendChild(d);}
  const gu=crew.find(u=>u.gen);
  $('genDesc').innerHTML=gu?(()=>{const G=C.GENERALS[gu.gen];const sp=t=>`<span>${t}</span>`;return`<b style="color:${STAR_COL[G.star]}">${stars(G.star)} ${sp(G.name)}</b> ${sp(`(${G.grade})`)} · ${sp('탑승:')} ${sp(G.bonusText)} · ${sp('필살기:')} ${sp(G.active.name)} ${sp(`(${G.active.cd}초)`)} · ${sp('패시브')} ${sp(G.passive)}: ${sp(G.passiveText)} · ${sp('추천:')} ${sp(G.ships)}`;})():'병사는 계열마다 창병=충차, 궁수=화살, 광부=포탑, 나무꾼=갑판, 상인=전리품을 올립니다. 자포 장수는 배마다 한 명 태웁니다.';
  const list=$('boardList');list.innerHTML='';const free=g.units.filter(u=>!u.ship);
  if(!free.length)list.innerHTML='<p class="gen-desc">태울 병사가 없습니다. 군영에서 뽑아 오세요.</p>';
  for(const u of free){const b=unitButton(u);b.addEventListener('click',()=>{const r=g.board(u.uid,s.id);if(!r.ok)flash(REASON[r.reason]||'태울 수 없습니다.');else{log(`🎖️ ${g.unitName(u)} 승선 (${st.name}).`);beep(700,.08,'triangle');}renderSheet(true);renderRoster();});list.appendChild(b);}
 }
}
const EFFECT={spear:'충차',archer:'궁수',miner:'포탑',wood:'갑판',merchant:'전리품'};
function drawUnitIcon(cv,u){const g=cv.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);A.unit(g,cv.width/2,cv.height*.55,cv.width*.32,u.line,u.grade,0,u.gen);}
function unitButton(u){const g=ui.game,b=document.createElement('button');b.className='unit g'+u.grade+(ui.selUnit===u.uid?' sel':'');b.dataset.uid=u.uid;
 const where=u.isl?'섬':u.ship?'배':'대기';b.innerHTML=`<span class="where ${u.isl||u.ship?'on':''}">${where}</span><canvas width="80" height="80"></canvas>${g.unitName(u)}<small>${u.gen?C.GENERALS[u.gen].grade+' 장수':C.GRADES[u.grade]+' · '+EFFECT[u.line]}</small>`;drawUnitIcon(b.querySelector('canvas'),u);return b;}
function doUpgrade(p){const g=ui.game,s=g&&g.ships.find(x=>x.id===ui.selected);if(!s)return;const r=g.upgrade(s.id,p);
 if(!r.ok){flash(REASON[r.reason]||'강화할 수 없습니다.');beep(160,.12,'sawtooth');}else{const [cx,cy]=g.shipCenter(s);A.callout(ui.fx,cx*A.CELL,(cy-1)*A.CELL,`${C.PART_INFO[p].name} Lv.${s.parts[p]}`,'#ffd27a');beep(780,.08,'triangle');}renderSheet(true);}
function doEvolve(to){const g=ui.game,s=g&&g.ships.find(x=>x.id===ui.selected);if(!s)return;const r=g.evolve(s.id,to);
 if(!r.ok){flash(REASON[r.reason]||'진화할 수 없습니다.');beep(160,.12,'sawtooth');}else{refreshPaths();upgradedOnce=true;}renderSheet(true);}
$('shipClose').addEventListener('click',closeSheet);
$('moveBtn').addEventListener('click',()=>{const g=ui.game;if(!g||!ui.selected)return;closeSheet();flash('배를 끌어서 놓을 칸에 내려놓으세요',2.4);});
$('sellBtn').addEventListener('click',()=>{const g=ui.game;if(!g||!ui.selected)return;const r=g.sellShip(ui.selected);if(r.ok){log(`🪓 배를 해체해 ${costText(r.refund)}을 돌려받았습니다.`);ui.selected=null;closeSheet();refreshPaths();renderRoster();}else flash(REASON[r.reason]);});

// ---------- barracks ----------
function openBarracks(){if(!ui.running||!ui.game)return;closeSheet();hideCtx();$('barracks').hidden=false;renderBarracks(true);}
function closeBarracks(){$('barracks').hidden=true;}
let barrSig='';
function renderBarracks(force){
 const g=ui.game;if(!g||$('barracks').hidden)return;
 const sig=[g.units.map(u=>u.uid+(u.isl?'i':u.ship?'s':'')).join(),g.res.coin,ui.selUnit,g.phase].join('|');if(!force&&sig===barrSig)return;barrSig=sig;
 $('barrPause').hidden=g.phase!=='battle';$('recruitBtn').disabled=g.res.coin<C.RECRUIT_COST;$('recruit5Btn').disabled=g.res.coin<C.RECRUIT_COST*5;$('combineAllBtn').hidden=g.combinable().length<2&&!(g.combinable().length===1&&g.freeUnits().filter(u=>!u.gen&&u.line===g.combinable()[0].line&&u.grade===g.combinable()[0].grade).length>=6);$('barrCoin').textContent=`🪙 ${Math.floor(g.res.coin)}`;
 const cl=$('combineList');cl.innerHTML='';for(const {line,grade} of g.combinable()){const b=document.createElement('button');b.dataset.combine=line+':'+grade;b.textContent=`🔀 ${C.LINES[line].names[grade]} ×3 → ${C.LINES[line].names[grade+1]}`;b.addEventListener('click',()=>{const r=g.combine(line,grade);if(r.ok){log(r.sameLine?`🔀 합치기 성공: ${g.unitName(r.unit)}!`:`🔀 진화가 엇나가 ${g.unitName(r.unit)}이(가) 됐다.`);beep(900,.12,'triangle');}renderBarracks(true);renderRoster();});cl.appendChild(b);}
 const grid=$('unitGrid');grid.innerHTML='';const list=[...g.units].sort((a,b)=>(b.gen?9:b.grade)-(a.gen?9:a.grade)||a.line.localeCompare(b.line));
 $('unitCount').textContent=`${g.units.length}명 · 대기 ${g.freeUnits().length}`;
 for(const u of list){const b=unitButton(u);b.addEventListener('click',()=>{ui.selUnit=ui.selUnit===u.uid?null:u.uid;renderBarracks(true);});grid.appendChild(b);}
 const su=g.units.find(u=>u.uid===ui.selUnit);$('unitActions').hidden=!su;
 if(su){$('unitSel').innerHTML=`<b>${g.unitName(su)}</b> · <span>${su.gen?'장수(배에만 탑승)':C.LINES[su.line].role}</span>`;$('toIslandBtn').disabled=!!su.gen;$('unplaceBtn').disabled=!su.isl&&!su.ship;}
 const rl=$('recipeList');rl.innerHTML='';
 const gens=Object.values(C.GENERALS).map(G=>({G,st:g.recipeState(G.id)})).sort((a,b)=>(b.st.ready-a.st.ready)||(b.st.have.filter(Boolean).length-a.st.have.filter(Boolean).length));
 for(const {G,st} of gens){const d=document.createElement('div');d.className='recipe'+(st.owned?' owned':'');
  d.title=G.passiveText;d.innerHTML=`<canvas width="68" height="68"></canvas><span><b style="color:${STAR_COL[G.star]}">${G.name}</b> <small>${G.grade}</small> · <small>${G.passiveText}</small><br>${G.recipe.map((n,i)=>`<i class="${st.have[i]?'ok':''}">${n}</i>`).join(' + ')}</span>`;
  A.general(d.querySelector('canvas').getContext('2d'),G.id);const b=document.createElement('button');b.dataset.gen=G.id;b.textContent=st.owned?'보유':'조합';b.disabled=st.owned||!st.ready;
  b.addEventListener('click',()=>{const r=g.formGeneral(G.id);if(r.ok){showRecruit(G.id);log(`🎖️ 자포 장수 ${G.name} 합류!`);}renderBarracks(true);renderRoster();});d.appendChild(b);rl.appendChild(d);}
}
$('barrClose').addEventListener('click',closeBarracks);
$('recruitBtn').addEventListener('click',()=>{const g=ui.game;if(!g)return;const r=g.recruit();if(!r.ok){flash(REASON[r.reason]);return;}const u=r.unit;ui.selUnit=u.uid;log(`🪙 수군 모집: ${C.GRADES[u.grade]} ${g.unitName(u)}`);if(u.grade>=2)big(`${C.GRADES[u.grade]} · ${g.unitName(u)}`,'귀한 병사가 왔다','grow');beep(u.grade>=2?1046:620,.12,'triangle');renderBarracks(true);renderRoster();});
// 5명 모집 and 모두 합치기: the same actions repeated, one log line each
function recruitN(n){const g=ui.game;if(!g)return;let got=[];for(let i=0;i<n;i++){const r=g.recruit();if(!r.ok)break;got.push(r.unit);}if(!got.length){flash(REASON.res);return;}
 const best=got.reduce((a,b)=>b.grade>a.grade?b:a);ui.selUnit=best.uid;log(`🪙 수군 모집 ×${got.length}: `+got.map(u=>g.unitName(u)).join(', '));if(best.grade>=2)big(`${C.GRADES[best.grade]} · ${g.unitName(best)}`,'귀한 병사가 왔다','grow');beep(best.grade>=2?1046:620,.12,'triangle');renderBarracks(true);renderRoster();}
$('recruit5Btn').addEventListener('click',()=>recruitN(5));
$('combineAllBtn').addEventListener('click',()=>{const g=ui.game;if(!g)return;let n=0,guard=0,made=[];for(let c=g.combinable();c.length&&guard++<60;c=g.combinable()){const r=g.combine(c[0].line,c[0].grade);if(!r.ok)break;n++;made.push(g.unitName(r.unit));}
 if(n){log(`🔀 모두 합치기 ${n}번: ${made.join(', ')}`);beep(900,.12,'triangle');}renderBarracks(true);renderRoster();});
$('toIslandBtn').addEventListener('click',()=>{if(!ui.selUnit)return;closeBarracks();ui.mode='island';});
$('unplaceBtn').addEventListener('click',()=>{const g=ui.game;if(!g||!ui.selUnit)return;g.unboard(ui.selUnit);renderBarracks(true);renderRoster();});
function showRecruit(id){const G=C.GENERALS[id],box=$('recruitCard');A.general($('recruitPortrait').getContext('2d'),id);$('recruitStars').textContent=stars(G.star);$('recruitStars').style.color=STAR_COL[G.star];$('recruitName').textContent=G.name;$('recruitSkill').innerHTML=`<span>${G.active.name}</span> — <span>${G.bonusText}</span> · <span>${G.passiveText}</span>`;
 box.className='nd-recruit s'+G.star;box.hidden=false;void box.offsetWidth;box.classList.add('show');clearTimeout(showRecruit.t);showRecruit.t=setTimeout(()=>{box.hidden=true;},2600);beep(1046,.2,'triangle',.06);}
$('recruitCard').addEventListener('click',()=>{$('recruitCard').hidden=true;});

// ---------- side roster ----------
function renderRoster(){const g=ui.game,list=$('rosterList');if(!g){list.innerHTML='<li class="empty">출전하면 군영 병사가 여기에 보입니다.</li>';return;}
 const items=[...g.units].sort((a,b)=>(b.gen?9:b.grade)-(a.gen?9:a.grade)).slice(0,14);
 list.innerHTML=items.map(u=>{const ship=u.ship&&g.ships.find(s=>s.id===u.ship);return`<li><canvas width="52" height="52" data-uid="${u.uid}"></canvas><div><b>${g.unitName(u)}</b><small>${u.gen?C.GENERALS[u.gen].grade:C.GRADES[u.grade]}</small></div><em class="${ship||u.isl?'on':''}">${ship?C.SHIPS[ship.type].name:u.isl?'섬':'대기'}</em></li>`;}).join('')+(g.units.length>14?`<li class="empty">외 ${g.units.length-14}명</li>`:'');
 list.querySelectorAll('canvas[data-uid]').forEach(cv=>{const u=g.units.find(x=>x.uid===Number(cv.dataset.uid));if(u)drawUnitIcon(cv,u);});}

// ---------- context menu (long press) ----------
function showCtx(s){const g=ui.game,m=$('ctxMenu'),r=sea.getBoundingClientRect(),stage=$('stage').getBoundingClientRect(),[cx,cy]=g.shipCenter(s);
 m.hidden=false;const x=(cx/C.COLS)*r.width+r.left-stage.left,y=(cy/C.ROWS)*r.height+r.top-stage.top;const w=m.offsetWidth||130,h=m.offsetHeight||120;
 m.style.left=Math.max(4,Math.min(stage.width-w-4,x-w/2))+'px';m.style.top=Math.max(4,Math.min(stage.height-h-4,y-h-14))+'px';}
function hideCtx(){$('ctxMenu').hidden=true;}
document.querySelectorAll('#ctxMenu button').forEach(b=>b.addEventListener('click',()=>{if(ui.selected)openSheet(ui.selected,b.dataset.tab);}));

// ---------- commands ----------
function toggleBuild(){const g=ui.game;if(!ui.running||ui.paused||!g)return;if(g.phase!=='build'){flash(REASON.phase);return;}
 if(ui.mode==='build'){ui.mode='none';return;}if(g.fleet().length>=C.MAX_SHIPS){flash('배는 최대 12척입니다.');return;}if(!g.canPay(g.buildCost())){flash(REASON.res);return;}closePanels();ui.mode='build';}
function launch(){const g=ui.game;if(!ui.running||ui.paused||!g||g.phase!=='build')return;ui.mode='none';ui.autoT=0;closePanels();g.startWave();}
function toggleSpeed(){ui.speed=ui.speed===1?2:1;}
function toggleAuto(){ui.auto=!ui.auto;store.set(AUTO_KEY,ui.auto?'1':'0');ui.autoT=0;flash(ui.auto?'⏩ 자동 출항: 웨이브가 끝나면 5초 뒤 다음 웨이브를 시작합니다':'자동 출항을 껐습니다');}
$('buildBtn').addEventListener('click',toggleBuild);$('barracksBtn').addEventListener('click',()=>$('barracks').hidden?openBarracks():closeBarracks());$('waveBtn').addEventListener('click',launch);$('speedBtn').addEventListener('click',toggleSpeed);$('autoBtn').addEventListener('click',toggleAuto);

// ---------- board input: tap, long press, drag ----------
function cellOf(ev){const r=sea.getBoundingClientRect();return{x:(ev.clientX-r.left)/r.width*C.COLS,y:(ev.clientY-r.top)/r.height*C.ROWS};}
function anchorFor(s,x,y){const [w,h]=C.SIZE[C.SHIPS[s.type].tier];return{c:Math.round(x-w/2),r:Math.round(y-h/2)};}
let press=null;
sea.addEventListener('pointerdown',ev=>{if(!ui.game||!ui.running||ui.paused)return;const p=cellOf(ev),c=Math.floor(p.x),r=Math.floor(p.y),s=ui.game.shipAt(c,r);
 press={x:ev.clientX,y:ev.clientY,c,r,ship:s&&s.id,long:false,moved:false};try{sea.setPointerCapture(ev.pointerId);}catch{}
 clearTimeout(press.timer);if(s&&!s.npc&&ui.mode==='none')press.timer=setTimeout(()=>{if(!press||press.moved)return;press.long=true;ui.selected=s.id;closeSheet();closeBarracks();showCtx(s);beep(520,.05,'sine');},480);});
sea.addEventListener('pointermove',ev=>{const g=ui.game;if(!g)return;const p=cellOf(ev),c=Math.floor(p.x),r=Math.floor(p.y);
 if(press&&press.ship&&!press.long&&ui.mode==='none'&&Math.hypot(ev.clientX-press.x,ev.clientY-press.y)>10&&press.ship===ui.selected){press.moved=true;clearTimeout(press.timer);hideCtx();ui.drag={x:p.x,y:p.y};const s=g.ships.find(x=>x.id===press.ship);if(s){const a=anchorFor(s,p.x,p.y);ui.hover={c:a.c,r:a.r,type:s.type,ok:g.canPlace(a.c,a.r,s.type,s.id).ok};}return;}
 if(press&&press.ship&&!press.moved&&Math.hypot(ev.clientX-press.x,ev.clientY-press.y)>10){clearTimeout(press.timer);}
 if(ui.mode==='build')ui.hover={c,r,type:'sahu',ok:g.canPlace(c,r,'sahu').ok};else if(!ui.drag)ui.hover=null;});
sea.addEventListener('pointerup',ev=>{const g=ui.game,pr=press;press=null;if(!g||!pr)return;clearTimeout(pr.timer);
 if(ui.drag){const s=g.ships.find(x=>x.id===pr.ship),p=cellOf(ev);ui.drag=null;ui.hover=null;if(s){const a=anchorFor(s,p.x,p.y);dropShip(s,a.c,a.r);}return;}
 if(pr.long)return;tapCell(pr.c,pr.r);});
sea.addEventListener('pointercancel',()=>{if(press)clearTimeout(press.timer);press=null;ui.drag=null;ui.hover=null;});
sea.addEventListener('pointerleave',()=>{if(!press)ui.hover=ui.mode==='build'?null:ui.hover;});
sea.addEventListener('contextmenu',e=>e.preventDefault());
function dropShip(s,c,r){const g=ui.game,res=g.moveShip(s.id,c,r);if(res.ok){refreshPaths();splashAt(c+.5,r+.5);if(g.phase==='battle')log(`🚣 ${C.SHIPS[s.type].name}이(가) 새 자리로 항해한다.`);beep(480,.08,'triangle');}else if(res.reason!=='same')flash(REASON[res.reason]||'옮길 수 없습니다.');}
function tapCell(c,r){
 const g=ui.game;if(!g||!ui.running||ui.paused)return;hideCtx();
 if(ui.mode==='build'){const res=g.buildShip(c,r);if(res.ok){ui.mode='none';log(`⛵ 사후선을 (${c+1},${r+1})에 세웠습니다.`);beep(520,.1,'triangle');refreshPaths();splashAt(c+.5,r+.5);ui.selected=res.ship.id;openSheet(res.ship.id,'up');}else{flash(REASON[res.reason]||'세울 수 없습니다.');beep(160,.12,'sawtooth');}return;}
 if(ui.mode==='island'){const res=g.placeOnIsland(ui.selUnit,c,r);if(res.ok){const u=g.units.find(x=>x.uid===ui.selUnit);log(`🏝️ ${g.unitName(u)}을(를) 섬에 두었습니다.`);ui.mode='none';splashAt(c+.5,r+.5);renderRoster();beep(640,.08,'triangle');}else flash(REASON[res.reason]||'둘 수 없습니다.');return;}
 const s=g.shipAt(c,r);
 if(s&&s.npc){ui.selected=s.id;closePanels();flash(`${s.npc.name}: 함께 싸우는 아군 NPC라 조종할 수 없습니다`+(s.npc.ttl?` (${Math.ceil(s.npc.ttl)}초 뒤 떠남)`:''));return;}
 if(s){if(ui.selected===s.id)openSheet(s.id,ui.tab);else{ui.selected=s.id;closePanels();}return;}
 const u=g.unitOnIsland(c,r);if(u){ui.selUnit=u.uid;openBarracks();return;}
 ui.selected=null;closePanels();
}
ui.tapCell=tapCell;ui.dropShip=(id,c,r)=>{const s=ui.game.ships.find(x=>x.id===id);if(s)dropShip(s,c,r);};ui.longPress=id=>{const s=ui.game.ships.find(x=>x.id===id);if(s){ui.selected=id;showCtx(s);}};
function splashAt(x,y){for(let i=0;i<10;i++){const a=Math.random()*6.28,v=15+Math.random()*30;ui.fx.parts.push({kind:'drop',x:x*A.CELL,y:y*A.CELL,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,dur:.5,size:1.8,col:'#e8fbff'});}ui.fx.parts.push({kind:'ring',x:x*A.CELL,y:y*A.CELL,t:0,dur:.7,size:6});}
function refreshPaths(){const g=ui.game;if(!g)return;const cols=g.spawnColumns();const pick=[cols[0],cols[Math.floor(cols.length/2)],cols[cols.length-1]].filter((v,i,a)=>v!==undefined&&a.indexOf(v)===i);ui.paths=pick.map(c=>g.previewPath(c));}

// ---------- keys ----------
document.addEventListener('keydown',e=>{
 if(e.target&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
 if(e.composedPath&&e.composedPath().some(n=>n.tagName==='SITE-HEADER'))return;
 if(!ui.running)return;
 if(e.code==='KeyP'){e.preventDefault();pause(!ui.paused);return;}
 if(e.code==='Escape'){e.preventDefault();if(ui.mode!=='none')ui.mode='none';else if(panelOpen()||!$('ctxMenu').hidden)closePanels();else pause(!ui.paused);return;}
 if(ui.paused)return;
 if(e.code==='KeyB'){e.preventDefault();toggleBuild();}
 else if(e.code==='KeyG'){e.preventDefault();$('barracks').hidden?openBarracks():closeBarracks();}
 else if(e.code==='Space'){e.preventDefault();launch();}
 else if(e.code==='KeyF'){e.preventDefault();toggleSpeed();}
 else if(e.code==='KeyA'){e.preventDefault();toggleAuto();}
 else{const n=['Digit1','Digit2','Digit3','Digit4','Digit5'].indexOf(e.code);if(n>=0&&!$('shipSheet').hidden){e.preventDefault();doUpgrade(C.PARTS[n]);}}
});
window.addEventListener('blur',()=>{if(ui.running&&ui.game?.phase==='battle'&&!ui.paused)pause(true);});
$('startBtn').addEventListener('click',startGame);$('retryBtn').addEventListener('click',startGame);
$('menuBtn').addEventListener('click',()=>{ui.running=false;renderStages();show('menuView');});
$('quitBtn').addEventListener('click',()=>{ui.running=false;ui.paused=false;$('pauseBtn').disabled=true;closePanels();renderStages();show('menuView');});
$('resumeBtn').addEventListener('click',()=>pause(false));$('pauseBtn').addEventListener('click',()=>pause(!ui.paused));
$('soundToggle').checked=sound;$('soundToggle').addEventListener('change',e=>{sound=e.target.checked;store.set(KEY.sound,sound?'1':'0');beep(660);});

// ---------- events from rules ----------
function handle(e){
 const g=ui.game;
 switch(e.type){
  case 'waveStart':log(e.boss?`🚩 ${e.wave}웨이브: ${C.ETYPES.boss.name}이 이끄는 함대!`:`⚔️ ${e.wave}웨이브 왜군 함대 출현!`);if(e.boss)big(`${C.ETYPES.boss.name} 출현!`,`${e.wave}웨이브 · 거대한 적선이 온다`,'boss');else big(`${e.wave}웨이브`,nextWaveText(e.wave),'wave');noise(.22,.09,320);setTimeout(()=>noise(.22,.09,320),180);if(e.boss)setTimeout(()=>{noise(.35,.11,260);beep(110,.4,'sawtooth',.04);},360);refreshPaths();break;
  case 'waveClear':if(ui.auto&&e.wave<g.WAVES)ui.autoT=5;log(`🏁 ${e.wave}웨이브 격퇴! ${costText(e.bonus)} 획득. 배는 모두 수리됐다.`);if(e.wave<g.WAVES)big(`${e.wave}웨이브 격퇴`,costText(e.bonus),'clear');beep(880,.2,'triangle',.06);refreshPaths();break;
  case 'leak':log(`💢 ${C.ETYPES[e.enemy].name}이(가) 빠져나갔다! 백성 −${e.dmg} (남은 ${e.people})`);hitFlash();beep(150,.2,'sawtooth',.06);break;
  case 'kill':if(e.fort){log(`🏯 절벽 포대 파괴! ${C.RES_NAME[e.res]} +${e.n}`);noise(.5,.12,380);}if(e.boss){log(`🔥 ${C.ETYPES.boss.name} 격침! ${C.RES_NAME[e.res]} +${e.n}`);big(`${C.ETYPES.boss.name} 격침!`,`${C.RES_NAME[e.res]} +${e.n}`,'clear');}if(e.boss){noise(.7,.13,420);tune([523,659,784],.1,'triangle',.05);}else noise(.18,.06,1100);break;
  case 'shipDown':log(`🛟 ${e.name}이(가) 대파됐다. 웨이브가 끝나면 수리됩니다.`);ui.ready.clear();beep(200,.2,'sawtooth',.05);break;
  case 'revive':log(e.ship==='geobuk'?'🐢 불침 해상 요새! 거북선이 다시 일어섰다.':'🛡️ 불사신 무장! 배가 다시 일어섰다.');break;
  case 'tide':log(e.high?'🌊 밀물이 들어온다! 적선이 빨라진다.':'🌊 썰물이다. 적선이 느려진다.');flash(e.high?'🌊 밀물: 적 이동 +25%':'🌊 썰물: 적 이동 −20%',1.8);beep(e.high?330:250,.3,'sine',.04);break;
  case 'allyJoin':if(e.ok){log(`🤝 ${e.name}이(가) 합류했다! 함께 싸우는 아군 NPC입니다.`);big('원군 합류!',e.name,'grow');const s=g.ships.find(x=>x.id===e.id);if(s){const [cx,cy]=g.shipCenter(s);splashAt(cx,cy);}refreshPaths();}else log(`🤝 ${e.name}이(가) 합류하려 했지만 자리가 없다.`);break;
  case 'summon':{const s=g.ships.find(x=>x.id===e.id);if(s){const [cx,cy]=g.shipCenter(s);splashAt(cx,cy);A.callout(ui.fx,cx*A.CELL,(cy-1)*A.CELL,'지원군 소환','#7fd0ff');}log('🚣 수송선단이 지원 협선을 불렀다 (20초).');refreshPaths();break;}
  case 'fortRebuilt':log(`🏯 왜군이 절벽 포대를 다시 세웠다 (${e.n}곳).`);flash('🏯 절벽 포대가 다시 섰다!');break;
  case 'evolve':log(`🛠️ 진화! ${e.name} (${e.tier}단계)`);big(`${e.name} 진수!`,`${e.tier}단계 · ${C.SIZE[e.tier].join('×')}칸`,'grow');beep(1046,.25,'triangle',.06);break;
  case 'skill':{const s=g.ships.find(x=>x.id===e.ship);if(s){const [cx,cy]=g.shipCenter(s);A.callout(ui.fx,cx*A.CELL,(cy-1)*A.CELL,e.name,e.gen?STAR_COL[C.GENERALS[e.gen].star]:'#9fe8ff',e.gen);}if(['crane','focus','bind','charge'].includes(e.kind))log(`✨ ${e.who}: ${e.name}!`);beep(1300,.06,'sine',.03);break;}
  case 'fire':if(e.kind==='ball')noise(.09,.035,650);break;
  case 'won':big('승리!','바다를 지켜 냈다','clear');break;
 }
}

// ---------- HUD ----------
let upgradedOnce=false;
let readyT=0;
function hud(){
 const g=ui.game;if(!g)return;const fleetN=g.fleet().length;
 setText($('hudWave'),`${g.wave}/${g.WAVES}`);setText($('hudPeople'),g.people);for(const k of C.RES)setText($('hud'+k[0].toUpperCase()+k.slice(1)),Math.floor(g.res[k]).toLocaleString('ko-KR'));setText($('hudShips'),`${fleetN}/${C.MAX_SHIPS}`);
 setText($('scoreSide'),`점수 ${g.score.toLocaleString('ko-KR')}`);
 const pf=g.people/C.PEOPLE,pw=(pf*100)+'%';if($('peopleFill').style.width!==pw){$('peopleFill').style.width=pw;$('peopleFill').className=pf>.5?'':pf>.25?'mid':'low';}
 const total=g.phase==='battle'?C.waveDef(g.wave).length:0,left=g.queue.length+g.enemies.filter(e=>!C.isFort(e)).length,ww=(total?(1-left/total)*100:0)+'%';if($('waveFill').style.width!==ww)$('waveFill').style.width=ww;
 const build=g.phase==='build';
 $('buildBtn').disabled=!build||fleetN>=C.MAX_SHIPS;$('buildBtn').classList.toggle('on',ui.mode==='build');setText($('buildCost'),fleetN>=C.MAX_SHIPS?'최대 12척':`${key('B')}사후선 ${costIcons(g.buildCost())}`);
 const cmb=g.combinable().length,genReady=ui.genReady;
 setText($('barracksNote'),`${key('G')}병사 ${g.units.length}`+(genReady?' · 장수!':cmb?' · 합치기!':''));$('barracksBtn').classList.toggle('on',!$('barracks').hidden);$('barracksBtn').classList.toggle('alert',genReady||cmb>0);
 $('waveBtn').disabled=!build;$('waveBtn').classList.toggle('ready',build);setText($('waveNote'),build?(ui.auto&&ui.autoT>0?`자동 ${Math.ceil(ui.autoT)}초`:`${key('Space')}${g.wave+1}웨이브`):`${g.wave}웨이브 전투 중`);
 setText($('speedBtn').firstChild,`×${ui.speed}`);$('speedBtn').classList.toggle('on',ui.speed>1);$('autoBtn').classList.toggle('on',ui.auto);$('autoBtn').setAttribute('aria-pressed',String(ui.auto));
 // ships with an affordable upgrade or evolution get a small ⬆ mark (checked a few times a second)
 if((readyT-=1)<=0){readyT=15;ui.genReady=Object.keys(C.GENERALS).some(id=>{const r=g.recipeState(id);return r.ready&&!r.owned;});ui.ready.clear();if(build)for(const s of g.ships){if(s.npc)continue;const ok=C.PARTS.some(p=>{const c=g.partCost(s,p);return c&&g.canPay(c);})||g.evolveOptions(s).some(t=>g.canPay(C.shipCost(t)));if(ok)ui.ready.add(s.id);}}
 renderSheet();renderBarracks();banner();coach();
}
function coach(){const g=ui.game,el=$('coach');let text='',at='';
 if(g&&ui.running&&!ui.paused&&g.phase==='build'&&g.wave===0&&!panelOpen()&&ui.mode==='none'&&$('recruitCard').hidden){
  if(g.fleet().length<2){text='⛵ 조선소에서 사후선을 세워 보세요';at='at-build';}
  else if(!upgradedOnce){text='👆 배를 두 번 누르거나 길게 누르면 강화·진화 메뉴';at='at-board';}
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
 const frozen=ui.paused||(panelOpen()&&g&&g.phase==='battle');
 // auto launch counts down only while nothing is open, so the player can still shop between waves
 if(g&&ui.running&&!ui.paused&&ui.auto&&g.phase==='build'&&ui.autoT>0&&!panelOpen()&&ui.mode==='none'){ui.autoT-=dt;if(ui.autoT<=0){ui.autoT=0;launch();}}
 if(g&&ui.running&&!frozen){acc+=dt*ui.speed;let n=0;while(acc>=STEP&&n++<12){step(1);acc-=STEP;if(!ui.running)break;}if(n>=12)acc=0;}
 if(g){A.update(g,ui.fx,frozen?0:dt*ui.speed);
  A.draw(ctx,g,ui.t,{ready:ui.ready,mode:ui.mode,hover:ui.hover,selected:ui.selected,selectedUnit:ui.selUnit,path:ui.paths,fx:ui.fx,drag:ui.drag,dragId:ui.drag&&ui.selected,ghostParts:ui.drag?g.ships.find(s=>s.id===ui.selected)?.parts:null});hud();
  const sig=g.units.map(u=>u.uid+':'+(u.ship||'')+(u.isl?'i':'')).join()+g.ships.map(s=>s.type).join();if(sig!==rosterSig){rosterSig=sig;renderRoster();}}
 else drawIdle(dt);
 requestAnimationFrame(frame);
}
// Menu background: a small demo battle.
let idle=null,idleFx=A.newState();
function newIdle(){idle=new C.NavyGame({seed:Math.random()*1e6|0,stage:2});idle.res={wood:1e5,iron:1e5,coin:1e5};
 const spots=[[2,10],[10,10],[4,13],[11,13]],path=['hyeop','somaeng','daemaeng'];spots.forEach(([c,r],i)=>{const s=idle.buildShip(c,r).ship;if(!s)return;for(let k=0;k<Math.min(i+1,3);k++)idle.evolve(s.id,path[k]);});idle.startWave();idleFx=A.newState();}
function drawIdle(dt){if(!idle||idle.phase!=='battle')newIdle();for(let i=0;i<Math.round(dt*60);i++)idle.step(STEP);idle.drainEvents();A.update(idle,idleFx,dt);A.draw(ctx,idle,ui.t,{fx:idleFx});}
for(const [id,k] of [['icoWave','wave'],['icoPeople','people'],['icoWood','wood'],['icoIron','iron'],['icoCoin','coin'],['icoShip','ship']])A.icon($(id).getContext('2d'),k);
A.emblem($('titleEmblem').getContext('2d'));
// generated pictures arrive after the first frames: redraw the DOM canvases that used the code drawings
window.addEventListener('navy-img',()=>{renderRoster();renderBarracks(true);renderSheet(true);A.emblem($('titleEmblem').getContext('2d'));});
// warm the picture cache for every ship type and the starting units
for(const id of Object.keys(C.SHIPS))A.img('ship_'+id);for(const id of Object.keys(C.ETYPES))A.img('enemy_'+id);for(const k of A.FX_KEYS||[])A.img('fx_'+k);
if(ui.stage>cleared())ui.stage=0;renderStages();renderBest();renderRoster();show('menuView');requestAnimationFrame(frame);
})();
