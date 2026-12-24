'use strict';
// 우리동네 디펜스 — loop, input, HUD, shop sheet, overlays, sound. Rules: town-core.js, drawing: town-art.js.
(function(){
const C=window.TownCore,A=window.TownArt,$=id=>document.getElementById(id),S=A.S;
const cv=$('townCanvas'),ctx=cv.getContext('2d');
const store={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:v;}catch{return d;}},set(k,v){try{localStorage.setItem(k,v);}catch{}}};
const ui={game:null,demo:null,running:false,paused:false,diff:Math.min(2,Math.max(0,Number(store.get('townDefenseDiff',1))||0)),t:0,sel:null,hover:null,preview:null,speed:1,fx:[]};
window.townUI=ui;
const SK_REASON={phase:'동네 스킬은 전투 중에만 쓸 수 있습니다.',cooldown:'아직 준비 중입니다.',empty:'지금은 괴물이 없습니다.'};
const REASON={coins:'동전이 모자랍니다.',road:'골목길에는 가게를 차릴 수 없습니다.',taken:'이미 가게가 있습니다.',max:'이미 3단계입니다.',meeting:'먼저 반상회에서 행사를 고르세요.',phase:'지금은 할 수 없습니다.',over:'판이 끝났습니다.'};
const DIFF_NOTE=['괴물이 약하고 시작 동전이 230입니다.','기본 난이도. 시작 동전 200.','괴물이 35% 더 튼튼하고 시작 동전이 170입니다.'];
const fmt=n=>Math.round(n).toLocaleString('ko-KR');
const num=v=>Number.isInteger(v)?String(v):v.toFixed(1);

// ---------- sound (off by default) ----------
let actx=null,sound=store.get('townDefenseSound','0')==='1',lastBeep=0;
function beep(f,d=.07,type='square',v=.04){if(!sound)return;const now=performance.now();if(now-lastBeep<30)return;lastBeep=now;try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();const o=actx.createOscillator(),g=actx.createGain();o.type=type;o.frequency.value=f;g.gain.value=v;g.gain.exponentialRampToValueAtTime(.0001,actx.currentTime+d);o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+d);}catch{}}
// Short filtered noise for cannon, wood and drum hits; tune() plays a few notes in a row (result jingles).
let lastNoise=0;
function noise(d=.15,v=.06,freq=600){if(!sound)return;const now=performance.now();if(now-lastNoise<60)return;lastNoise=now;try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();const n=Math.floor(actx.sampleRate*d),b=actx.createBuffer(1,n,actx.sampleRate),x=b.getChannelData(0);for(let i=0;i<n;i++)x[i]=(Math.random()*2-1)*(1-i/n)**2;const s=actx.createBufferSource(),f=actx.createBiquadFilter(),g=actx.createGain();f.type='lowpass';f.frequency.value=freq;g.gain.value=v;s.buffer=b;s.connect(f).connect(g).connect(actx.destination);s.start();}catch{}}
function tune(notes,step=.12,type='triangle',v=.06){notes.forEach((f,i)=>setTimeout(()=>beep(f,.24,type,v),i*step*1000));}

function log(text){const li=document.createElement('li');li.textContent=text;const list=$('logList');list.prepend(li);while(list.children.length>16)list.lastChild.remove();}
let bannerMsg='',bannerT=0;
function flash(text,sec=2.2){bannerMsg=text;bannerT=sec;}
function bannerText(){const g=ui.game;if(bannerT>0)return bannerMsg;if(!g||!ui.running)return '';
 if(g.phase==='build'&&$('sheet').hidden){if(g.wave===0&&!g.shops.length)return '① 점선이 있는 골목 옆 빈 칸을 눌러 가게를 차리세요';
  if(g.wave===0)return '② 준비되면 출동! 버튼에 이번에 올 괴물이 보입니다';
  if(g.wave===1&&g.shops.every(s=>s.lv===1))return '③ 가게를 누르면 승급할 수 있어요 (초록 화살표)';}
 if(g.phase==='battle'&&$('sheet').hidden){for(const id of C.SKILL_IDS)if(g.wave===C.SKILLS[id].unlock&&g.skillCd[id]<=0&&g.enemies.length)return `새 동네 스킬 ‘${C.SKILLS[id].name}’ 준비 완료! 아래 버튼(${C.SKILLS[id].key})`;}
 return '';}

// ---------- best ----------
function best(){return{score:Number(store.get('townDefenseBest',0))||0,wave:Number(store.get('townDefenseBestWave',0))||0};}
function renderBest(){const b=best();$('bestScore').textContent=b.score?`${fmt(b.score)}점 · ${b.wave}웨이브`:'아직 기록이 없습니다';}

// ---------- overlays ----------
function show(view){$('overlay').hidden=!view;for(const v of ['menuView','meetingView','pauseView','resultView'])$(v).hidden=v!==view;}
function setDiff(d){ui.diff=d;store.set('townDefenseDiff',d);document.querySelectorAll('[data-diff]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.diff)===d)));$('diffNote').textContent=DIFF_NOTE[d];}
function fitView(){const col=document.querySelector('.td-col'),hd=document.querySelector('site-header'),top=col.getBoundingClientRect().top,head=hd&&getComputedStyle(hd).position==='sticky'?hd.getBoundingClientRect().height:0,want=head+4;if(Math.abs(top-want)>8)window.scrollBy({top:top-want,behavior:'auto'});}
// A small staged town behind the menu so the first screen already looks like the game.
function makeDemo(){const g=new C.TownGame({seed:11,map:0});g.coins=1e5;const picks=[[0,1,'bunsik',2],[2,1,'conv',1],[3,3,'hardware',3],[5,3,'taekwon',2],[6,1,'laundry',1],[8,3,'chicken',2],[2,6,'laundry',2],[4,6,'bunsik',1],[6,6,'hardware',1],[8,7,'conv',3],[0,7,'taekwon',1],[3,9,'chicken',1],[5,9,'bunsik',3]];
 for(const [c,r,id,lv] of picks){const res=g.build(c,r,id);if(res.ok)for(let i=1;i<lv;i++)g.upgrade(res.shop.id);}
 g.wave=4;const T=g.routes[0].total;[['bag',.1],['flyer',.2],['bin',.33],['umbrella',.47],['bag',.6],['tire',.72],['bag',.85]].forEach(([t,k])=>g.spawn(t,T*k));g.drainEvents();return g;}
function start(){
 ui.game=new C.TownGame({diff:ui.diff});ui.running=true;ui.paused=false;ui.sel=null;ui.fx=[];stripKey='';closeSheet();show(null);$('logList').textContent='';
 $('eventList').innerHTML='<li>5·10·15웨이브가 끝나면 반상회가 열립니다.</li>';
 log(`오늘 밤 지킬 동네: ${ui.game.map.name} (${ui.game.map.desc})`);flash(`${ui.game.map.name} · ${ui.game.map.desc}`,2.6);
 requestAnimationFrame(fitView);lastCoins=ui.game.coins;lastLives=ui.game.lives;syncHud();
}
function rating(g){return g.phase==='won'?(g.lives>=15?3:g.lives>=8?2:1):0;}
function showResult(){
 const g=ui.game,won=g.phase==='won';if(won)tune([523,659,784,1046]);else tune([330,247,196],.16,'sawtooth',.05);ui.running=false;closeSheet();
 window.dispatchEvent(new CustomEvent('partygame:score',{detail:{gameId:'town-defense',score:g.score,wave:g.wave}}));
 const b=best(),isBest=g.score>b.score;if(isBest){store.set('townDefenseBest',g.score);store.set('townDefenseBestWave',g.wave);}else if(g.wave>b.wave)store.set('townDefenseBestWave',g.wave);
 const st=rating(g);$('resultKicker').textContent=won?'VICTORY':'DEFEAT';$('resultStars').textContent=won?'★'.repeat(st)+'☆'.repeat(3-st):'';$('resultStars').hidden=!won;
 $('resultTitle').textContent=won?'동네를 지켜 냈습니다!':`${g.wave}웨이브에서 동네가 무너졌습니다`;
 const stats=[['점수',fmt(g.score)],['웨이브',`${g.wave}/${C.MAX_WAVE}`],['남은 인심',g.lives],['처치',fmt(g.kills)],['가게',g.shops.length],['동네',g.map.name]];
 $('resultStats').innerHTML=stats.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('');
 const mvp=[...g.shops].sort((a,b)=>b.kills-a.kills)[0];$('resultMvp').textContent=mvp&&mvp.kills?`오늘의 일등 사장님: ${C.SHOPS[mvp.type].name} ${'★'.repeat(mvp.lv)} · 처치 ${mvp.kills}`:'';
 $('resultBest').textContent=isBest?'새 최고 기록입니다!':`최고 기록 ${fmt(Math.max(b.score,g.score))}점`;renderBest();show('resultView');syncHud();
}
function showMeeting(){const g=ui.game;$('meetingTitle').textContent=`${g.wave}웨이브 뒤 반상회`;
 const ICON={flea:'🧺',patrol:'🔦',kimjang:'🥬',lamp:'💡',banchan:'🍱',feast:'🎉',guard:'👮'};
 $('eventChoices').innerHTML=g.offer.map(id=>`<button data-event="${id}"><span>${ICON[id]}</span><div><b>${C.EVENTS[id].name}</b><small>${C.EVENTS[id].desc}</small></div></button>`).join('');show('meetingView');}
function pause(on){if(!ui.running)return;ui.paused=on;show(on?'pauseView':null);syncHud();}

// ---------- sheet ----------
function shopPortrait(type,lv){const c=document.createElement('canvas');c.width=c.height=88;A.portrait(c.getContext('2d'),type,lv);return c;}
function openSheet(c,r){
 const g=ui.game;ui.sel={c,r};ui.preview=null;const s=g.shopAt(c,r);$('sheet').hidden=false;
 if(s){$('shopGrid').hidden=true;$('shopView').hidden=false;renderShopView(s);}
 else{$('shopGrid').hidden=false;$('shopView').hidden=true;$('shopTitle').textContent='어떤 사장님을 모실까요?';renderGrid();}
}
function closeSheet(){$('sheet').hidden=true;ui.sel=null;ui.preview=null;}
function renderGrid(){const g=ui.game,grid=$('shopGrid');
 if(!grid.children.length){C.SHOP_IDS.forEach((id,i)=>{const d=C.SHOPS[id],b=document.createElement('button');b.dataset.shop=id;b.append(shopPortrait(id,1));
  b.insertAdjacentHTML('beforeend',`<b>${d.name}</b><span class="tags">${A.LOOK[id].tags.map(t=>`<em>${t}</em>`).join('')}</span><small><kbd>${i+1}</kbd>${d.cost}원</small><u class="nb" hidden></u>`);b.title=d.desc;
  b.style.setProperty('--c',A.LOOK[id].awning[0]);b.addEventListener('mouseenter',()=>{ui.preview=id;});b.addEventListener('mouseleave',()=>{if(ui.preview===id)ui.preview=null;});grid.append(b);});}
 for(const b of grid.children){const id=b.dataset.shop,lack=g.coins<C.SHOPS[id].cost;b.disabled=lack;b.classList.toggle('lack',lack);const nb=b.querySelector('.nb');let text='';
  if(ui.sel){if(id==='chicken'){let n=0;for(const o of g.shops)if(o.type!=='chicken'&&Math.max(Math.abs(o.c-ui.sel.c),Math.abs(o.r-ui.sel.r))<=1)n++;if(n)text=`배달 ${n}곳`;}else{let n=0;for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){const o=g.shopAt(ui.sel.c+dc,ui.sel.r+dr);if(o&&o.type!==id)n++;}if(n)text=`이웃 +${Math.round(n*C.NEIGHBOR*100)}%`;}}
  if(nb.textContent!==text)nb.textContent=text;nb.hidden=!text;}}
function renderShopView(s){const g=ui.game,st=g.stats(s),d=C.SHOPS[s.type],next=s.lv<3?g.stats({...s,lv:s.lv+1}):null;
 $('shopTitle').innerHTML=`${d.name} <span class="lv">${'★'.repeat(s.lv)}${'☆'.repeat(3-s.lv)}</span>`;A.portrait($('portrait').getContext('2d'),s.type,s.lv);
 $('shopDesc').textContent=d.desc;const spc=C.SPECIALS[s.type];$('shopSpecial').innerHTML=`<b>${s.lv>=3?'필살기':'3단계 필살기'} · ${spc.name}</b>${spc.desc}`;$('shopSpecial').classList.toggle('on',s.lv>=3);
 const row=(k,v,nv)=>`<span><small>${k}</small> <em><b>${v}</b>${nv!=null&&nv!==v?`<i>→ ${nv}</i>`:''}</em></span>`;
 const rows=s.type==='chicken'?[row('웨이브 수입',`${st.income}원`,next&&`${next.income}원`),row('배달 공속',`+${Math.round(st.auraGive*100)}%`,next&&`+${Math.round(next.auraGive*100)}%`)]:
  [row('피해',num(st.dmg),next&&num(next.dmg)),row('사거리',`${st.range.toFixed(1)}칸`,next&&`${next.range.toFixed(1)}칸`),row('공격 간격',`${st.cd.toFixed(2)}초`,next&&`${next.cd.toFixed(2)}초`)];
 if(st.slow!=null)rows.push(row('감속',`${Math.round((1-st.slow)*100)}%`,next&&`${Math.round((1-next.slow)*100)}%`));
 if(st.chain)rows.push(row('연쇄',`${st.chain}마리`,next&&`${next.chain}마리`));
 if(s.type!=='chicken'){rows.push(row('이웃 효과',`+${Math.round(st.neighbors*C.NEIGHBOR*100)}%`));rows.push(row('배달',st.aura?`+${Math.round(st.aura*100)}%`:'없음'));}
 rows.push(row('처치',s.kills));$('shopStats').innerHTML=rows.join('');
 const p=g.upgradePrice(s);$('upBtn').innerHTML=s.lv>=3?'최고 단계':`⬆ ${s.lv+1}단계 승급 <small>U · ${p}원</small>`;$('upBtn').disabled=s.lv>=3||g.coins<p;$('sellBtn').innerHTML=`내놓기 <small>+${g.sellValue(s)}원</small>`;}
function refreshSheet(){if($('sheet').hidden||!ui.sel)return;const s=ui.game.shopAt(ui.sel.c,ui.sel.r);if(s&&!$('shopView').hidden)renderShopView(s);else if(!s&&!$('shopGrid').hidden)renderGrid();}
function tapCell(c,r){
 const g=ui.game;if(!ui.running||ui.paused||!g||g.phase==='meeting')return;
 if(c<0||r<0||c>=C.COLS||r>=C.ROWS)return;
 if(g.isRoad(c,r)){closeSheet();flash(REASON.road,1.4);return;}
 if(ui.sel&&ui.sel.c===c&&ui.sel.r===r&&!$('sheet').hidden){closeSheet();return;}
 openSheet(c,r);beep(660,.04);
}
ui.tapCell=tapCell;
function buildHere(id){const g=ui.game;if(!ui.sel)return;const res=g.build(ui.sel.c,ui.sel.r,id);if(!res.ok){flash(REASON[res.reason]||'차릴 수 없습니다.');beep(140,.12,'sawtooth');return;}
 res.shop.pop=.3;ui.fx.push({kind:'build',x:(res.shop.c+.5)*S,y:(res.shop.r+.5)*S,color:A.LOOK[id].awning[0],t:0,life:A.fxLife.build});
 log(`${C.SHOPS[id].name}이(가) 가게를 열었습니다.`);beep(880,.08,'triangle');openSheet(ui.sel.c,ui.sel.r);syncHud();}
function upgradeSel(){const g=ui.game,s=ui.sel&&g.shopAt(ui.sel.c,ui.sel.r);if(!s)return;const res=g.upgrade(s.id);if(!res.ok){flash(REASON[res.reason]||'승급할 수 없습니다.');return;}
 s.pop=.3;ui.fx.push({kind:'build',x:(s.c+.5)*S,y:(s.r+.5)*S,color:'#ffd24a',t:0,life:A.fxLife.build});log(`${C.SHOPS[s.type].name} ${s.lv}단계 승급!`);beep(990,.1,'triangle');renderShopView(s);syncHud();}
function sellSel(){const g=ui.game,s=ui.sel&&g.shopAt(ui.sel.c,ui.sel.r);if(!s)return;const res=g.sell(s.id);log(`${C.SHOPS[s.type].name} 가게를 내놓았습니다 (+${res.value}원).`);closeSheet();syncHud();}

// ---------- events from the rules ----------
function shake(){const st=$('stage');st.classList.remove('shake');void st.offsetWidth;st.classList.add('shake');}
function handle(e){const g=ui.game;
 if(e.type==='shot'){ui.fx.push({kind:e.kind,x:e.x*S,y:e.y*S,tx:(e.tx??e.x)*S,ty:(e.ty??e.y)*S,chain:e.chain?.map(([a,b])=>[a*S,b*S]),r:(e.radius??(C.SHOPS[e.kind].splash?C.SHOPS[e.kind].splash+.15:0))*S,special:!!e.special,t:0,life:A.fxLife[e.kind]*(e.special?1.5:1)});if(e.kind==='hardware')beep(420,.03);}
 else if(e.type==='kill'){ui.fx.push({kind:'poof',x:e.x*S,y:e.y*S,color:A.poofColor(e.enemy.type),big:e.boss,t:0,life:e.boss?.9:A.fxLife.poof},{kind:'coin',x:e.x*S,y:e.y*S,v:e.coin,t:0,life:A.fxLife.coin});beep(e.boss?220:740,.05,'triangle');if(e.boss){log(`${C.ENEMIES[e.enemy.type].name}을(를) 물리쳤습니다!`);flash(`${C.ENEMIES[e.enemy.type].name} 퇴치!`);shake();}}
 else if(e.type==='leak'){ui.fx.push({kind:'leak',x:(g.hall.c+.5)*S,y:(g.hall.r+.2)*S,v:e.lives,t:0,life:A.fxLife.leak});beep(110,.15,'sawtooth');noise(.15,.05,500);shake();}
 else if(e.type==='freeze'){ui.fx.push({kind:'frost',x:e.x*S,y:e.y*S,r:e.radius*S,t:0,life:A.fxLife.frost});if(e.shops.length)flash('❄ 냉기에 가게가 얼었습니다!',1.5);}
 else if(e.type==='wave'){ui.waveMax=g.queue.length;log(`${e.wave}웨이브 시작${e.boss?' · 보스 등장!':''}`);flash(e.boss?`⚠ ${e.wave}웨이브 · 보스가 옵니다!`:`${e.wave}웨이브 출동!`,1.6);}
 else if(e.type==='waveClear'){log(`${e.wave}웨이브 막음 · 수입 +${e.income}원${e.leaked?` · 인심 −${e.leaked}`:''}`);flash(e.leaked?`${e.wave}웨이브 막음 · +${e.income}원`:`${e.wave}웨이브 완벽 방어! +${e.income}원`);beep(1040,.12,'triangle');ui.cheerT=1.6;let base=e.income;for(const s of g.shops)if(s.type==='chicken'){const v=g.stats(s).income;base-=v;ui.fx.push({kind:'coin',x:(s.c+.5)*S,y:(s.r+.3)*S,v,t:0,life:1.2});}ui.fx.push({kind:'coin',x:(g.hall.c+.5)*S,y:(g.hall.r+.2)*S,v:base,t:0,life:1.2});}
 else if(e.type==='special'){ui.fx.push({kind:'callout',x:e.x*S,y:(e.y-.5)*S,text:e.name,color:A.LOOK[e.shop.type].awning[0],t:0,life:A.fxLife.callout});if(e.shop.type==='chicken')ui.fx.push({kind:'party',x:e.x*S,y:e.y*S,t:0,life:A.fxLife.party});beep(1180,.06,'triangle');}
 else if(e.type==='skill'){const k=C.SKILLS[e.id];ui.fx.push({kind:'sk_'+e.id,x:e.x*S,y:e.y*S,r:(e.radius||0)*S,t:0,life:A.fxLife['sk_'+e.id]});ui.flashT=.3;ui.flashC={megaphone:'255,225,120',hydrant:'140,215,255',delivery:'255,150,70'}[e.id];log(`동네 스킬 · ${k.name}`);flash(`📣 ${k.name}!`,1.3);beep(e.id==='hydrant'?300:900,.18,'triangle',.06);if(e.id==='hydrant')shake();}
 else if(e.type==='meeting'){showMeeting();}
 else if(e.type==='event'){const ev=C.EVENTS[e.id];log(`반상회 결정: ${ev.name} (${ev.desc})`);const list=$('eventList');if(list.firstChild&&!list.firstChild.dataset.ev)list.textContent='';const li=document.createElement('li');li.dataset.ev=e.id;li.innerHTML=`<b>${ev.name}</b> · ${ev.desc}`;list.append(li);}
}
const STEP=1/60;
function step(n=1){const g=ui.game;if(!g)return;for(let i=0;i<n;i++){g.step(STEP);for(const e of g.drainEvents())handle(e);if(g.phase==='won'||g.phase==='lost'){showResult();break;}if(g.phase!=='battle')break;}}
ui.step=step;

// ---------- HUD ----------
let lastCoins=0,lastLives=0,stripKey='',trackKey='';
function bump(el,cls){el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);}
// The launch button shows what the next wave brings; during a wave it counts what is left.
function renderStrip(){const g=ui.game,note=$('waveNote');
 if(g.phase==='battle'){const left=g.queue.length+g.enemies.length,key='b'+left;if(key===stripKey)return;stripKey=key;note.textContent=`남은 괴물 ${left}`;return;}
 const w=Math.min(C.MAX_WAVE,g.wave+1),key='n'+w+g.phase;if(key===stripKey)return;stripKey=key;
 if(g.phase==='won'||g.phase==='lost'){note.textContent='';return;}
 const count=new Map();for(const q of C.waveDef(w))count.set(q.type,(count.get(q.type)||0)+1);
 note.textContent='';for(const [type,n] of count){const i=document.createElement('i');if(C.ENEMIES[type].boss)i.className='boss';const c=document.createElement('canvas');c.width=c.height=40;A.enemyIcon(c,type);i.title=`${C.ENEMIES[type].name}: ${n}마리`;const s2=document.createElement('s');s2.textContent=n;i.append(c,s2);note.append(i);}}
function syncHud(){const g=ui.game;if(!g)return;$('hudWave').textContent=`${g.wave}/${C.MAX_WAVE}`;$('hudLives').textContent=g.lives;$('hudCoins').textContent=fmt(g.coins);$('hudScore').textContent=fmt(g.score);
 if(g.coins>lastCoins)bump($('hudCoins').parentElement,'bump');if(g.lives<lastLives)bump($('hudLives').parentElement,'hurt');lastCoins=g.coins;lastLives=g.lives;
 $('hudLives').parentElement.classList.toggle('low',ui.running&&g.lives<=5);const tk=g.wave+g.phase;if(tk!==trackKey){trackKey=tk;[...$('waveTrack').children].forEach((el,i)=>{el.classList.toggle('done',i<g.wave-(g.phase==='battle'?1:0));el.classList.toggle('now',g.phase==='battle'&&i===g.wave-1);});}
 const can=ui.running&&g.phase==='build';$('waveBtn').disabled=!can;$('waveLabel').textContent=g.phase==='battle'?`${g.wave}웨이브 진행 중`:`🌙 ${Math.min(C.MAX_WAVE,g.wave+1)}웨이브 출동`;renderStrip();
 $('pauseBtn').disabled=!ui.running;$('speedBtn').firstChild.textContent='×'+ui.speed;$('speedBtn').classList.toggle('on',ui.speed>1);refreshSheet();}
// ---------- town skills ----------
function buildSkills(){for(const id of C.SKILL_IDS){const k=C.SKILLS[id],b=document.createElement('button');b.dataset.skill=id;b.title=`${k.name} (${k.key}) · ${k.desc} · 재사용 ${k.cd}초`;b.setAttribute('aria-label',`${k.name}: ${k.desc}`);const c=document.createElement('canvas');c.width=c.height=72;A.skillIcon(c,id);b.append(c);b.insertAdjacentHTML('beforeend',`<b>${k.name}</b><i class="cd"></i><u></u><kbd>${k.key}</kbd>`);$('skills').append(b);
  const li=document.createElement('li'),c2=document.createElement('canvas');c2.width=c2.height=72;A.skillIcon(c2,id);li.append(c2);li.insertAdjacentHTML('beforeend',`<div><b>${k.name} <kbd>${k.key}</kbd></b><span>${k.desc} ${k.unlock}웨이브부터 · 재사용 ${k.cd}초</span></div>`);$('skillGuide').append(li);}
 for(const id of C.SHOP_IDS){const li=document.createElement('li');li.className='sp';li.innerHTML=`<b>${C.SPECIALS[id].name}</b><span>${C.SHOPS[id].name.split(' ')[0]} ★★★</span>`;li.title=C.SPECIALS[id].desc;$('skillGuide').append(li);}
 for(let w=1;w<=C.MAX_WAVE;w++){const i=document.createElement('i');if(w===10||w===20)i.className='boss';else if(C.MEETING_WAVES.includes(w))i.className='meet';$('waveTrack').append(i);}}
function useSkill(id){const g=ui.game;if(!ui.running||ui.paused||!g||!C.SKILLS[id])return;const res=g.castSkill(id);
 if(!res.ok){flash(res.reason==='locked'?`${C.SKILLS[id].name}: ${C.SKILLS[id].unlock}웨이브부터 쓸 수 있습니다.`:SK_REASON[res.reason]||'지금은 쓸 수 없습니다.',1.4);beep(140,.1,'sawtooth');return;}
 for(const e of g.drainEvents())handle(e);if(g.phase==='won'||g.phase==='lost')showResult();syncHud();}
ui.useSkill=useSkill;
function syncSkills(){const g=ui.game;for(const b of $('skills').children){const id=b.dataset.skill,k=C.SKILLS[id];let state='idle',text='',cd=0;
 if(!g||!ui.running)state='idle';else if(Math.max(1,g.wave)<k.unlock){state='locked';text=`${k.unlock}웨이브`;}else if(g.skillCd[id]>0){state='cool';cd=g.skillCd[id]/k.cd;text=String(Math.ceil(g.skillCd[id]));}else state=g.phase==='battle'?'ready':'idle';
 const key=state+text;if(b.dataset.key!==key){b.dataset.key=key;b.dataset.state=state;b.lastElementChild.previousElementSibling.textContent=text;}
 const v=cd.toFixed(3);if(b.dataset.cd!==v){b.dataset.cd=v;b.style.setProperty('--cd',v);}}}
function syncProg(){const g=ui.game,el=$('progFill');let k=0;const on=!!(g&&ui.running&&g.phase==='battle');if(on){const left=g.queue.length+g.enemies.length;ui.waveMax=Math.max(ui.waveMax||1,left);k=1-left/ui.waveMax;}const w=(k*100).toFixed(1)+'%';if(el.style.width!==w)el.style.width=w;if($('prog').hidden===on)$('prog').hidden=!on;}
function syncBoss(){const g=ui.game,bar=$('bossBar');let boss=null;if(g&&ui.running)for(const e of g.enemies)if(C.ENEMIES[e.type].boss&&(!boss||e.maxHp>boss.maxHp))boss=e;
 if(!boss){if(!bar.hidden)bar.hidden=true;return;}if(bar.hidden)bar.hidden=false;const nm='👑 '+C.ENEMIES[boss.type].name;if($('bossName').textContent!==nm)$('bossName').textContent=nm;$('bossFill').style.width=Math.max(0,boss.hp/boss.maxHp*100).toFixed(1)+'%';}

// ---------- draw ----------
function draw(){const g=ui.game||ui.demo;ctx.clearRect(0,0,cv.width,cv.height);
 ctx.drawImage(A.background(g),0,0);
 const live0=g===ui.game;A.ambient(ctx,g,ui.t,{route:live0&&ui.running&&g.phase==='build',portal:g.phase==='battle'&&g.queue.length>0,alarm:live0&&ui.running&&g.lives<=5});
 const live=g===ui.game,sel=live&&ui.sel&&!$('sheet').hidden?ui.sel:null,selShop=sel&&g.shopAt(sel.c,sel.r);
 if(selShop){if(selShop.type!=='chicken')A.range(ctx,selShop.c,selShop.r,g.stats(selShop).range,'#ffd36b');}
 else if(sel&&ui.preview){const d=C.SHOPS[ui.preview];A.range(ctx,sel.c,sel.r,d.range*g.mods.range,A.LOOK[ui.preview].awning[0]);}
 const showUp=live&&ui.running&&g.phase==='build';
 const cheer=live&&ui.cheerT>0;for(const s of [...g.shops].sort((a,b)=>a.r-b.r))A.shop(ctx,g,s,ui.t,{cheer,canUpgrade:showUp&&s.lv<3&&g.coins>=g.upgradePrice(s)});
 if(selShop)A.links(ctx,g,selShop,ui.t);
 if(sel)A.cursor(ctx,sel.c,sel.r,true,ui.t);
 else if(live&&ui.hover&&ui.running&&!ui.paused&&ui.hover.c>=0&&ui.hover.c<C.COLS&&ui.hover.r>=0&&ui.hover.r<C.ROWS&&!g.isRoad(ui.hover.c,ui.hover.r))A.cursor(ctx,ui.hover.c,ui.hover.r,true,0);
 const es=[...g.enemies].sort((a,b)=>a.y-b.y);for(const e of es)A.enemy(ctx,e,ui.t);
 for(const f of ui.fx)A.effect(ctx,f);
 if(live&&g.hasteT>0)A.haste(ctx,g,ui.t);
 if(ui.flashT>0){ctx.fillStyle=`rgba(${ui.flashC},${(ui.flashT/.3*.22).toFixed(3)})`;ctx.fillRect(0,0,cv.width,cv.height);}
}
let last=performance.now(),acc=0;
function frame(now){const dt=Math.min(.1,(now-last)/1000);last=now;ui.t+=dt;
 const g=ui.game,sheetOpen=!$('sheet').hidden;
 if(g&&ui.running&&!ui.paused&&g.phase==='battle'&&!sheetOpen){acc+=dt*ui.speed;let n=0;while(acc>=STEP&&n<20){step(1);acc-=STEP;n++;}if(n)syncHud();}else acc=0;
 if(!ui.paused){for(const f of ui.fx)f.t+=dt;if(g)for(const s of g.shops)if(s.pop>0)s.pop-=dt;}ui.fx=ui.fx.filter(f=>f.t<f.life);
 if(ui.cheerT>0)ui.cheerT-=dt;if(ui.flashT>0)ui.flashT-=dt;if(bannerT>0)bannerT-=dt;const bt=bannerText();if($('banner').textContent!==bt)$('banner').textContent=bt;
 syncBoss();syncProg();syncSkills();draw();requestAnimationFrame(frame);}

// ---------- input ----------
function cellAt(ev){const r=cv.getBoundingClientRect();return{c:Math.floor((ev.clientX-r.left)/r.width*C.COLS),r:Math.floor((ev.clientY-r.top)/r.height*C.ROWS)};}
cv.addEventListener('click',ev=>{const p=cellAt(ev);tapCell(p.c,p.r);});
cv.addEventListener('mousemove',ev=>{ui.hover=cellAt(ev);});cv.addEventListener('mouseleave',()=>{ui.hover=null;});
$('shopGrid').addEventListener('click',ev=>{const b=ev.target.closest('button[data-shop]');if(b)buildHere(b.dataset.shop);});
$('upBtn').addEventListener('click',upgradeSel);$('sellBtn').addEventListener('click',sellSel);$('sheetClose').addEventListener('click',closeSheet);
function launch(){const g=ui.game;if(!ui.running||ui.paused)return;const res=g.startWave();if(!res.ok){flash(REASON[res.reason]||'지금은 출동할 수 없습니다.');return;}closeSheet();for(const e of g.drainEvents())handle(e);syncHud();}
$('waveBtn').addEventListener('click',launch);
$('skills').addEventListener('click',ev=>{const b=ev.target.closest('button[data-skill]');if(b)useSkill(b.dataset.skill);});
function toggleSpeed(){ui.speed=ui.speed===1?2:1;syncHud();if(!ui.game){$('speedBtn').firstChild.textContent='×'+ui.speed;$('speedBtn').classList.toggle('on',ui.speed>1);}}
$('speedBtn').addEventListener('click',toggleSpeed);
$('pauseBtn').addEventListener('click',()=>pause(!ui.paused));
$('resumeBtn').addEventListener('click',()=>pause(false));
function toMenu(){ui.running=false;ui.paused=false;ui.game=null;ui.fx=[];closeSheet();show('menuView');}
$('quitBtn').addEventListener('click',toMenu);$('retryBtn').addEventListener('click',start);$('menuBtn').addEventListener('click',toMenu);
$('startBtn').addEventListener('click',start);
document.querySelectorAll('[data-diff]').forEach(b=>b.addEventListener('click',()=>setDiff(Number(b.dataset.diff))));
$('eventChoices').addEventListener('click',ev=>{const b=ev.target.closest('button[data-event]');if(!b)return;const g=ui.game;if(g.chooseEvent(b.dataset.event).ok){for(const e of g.drainEvents())handle(e);show(null);beep(880,.15,'triangle');syncHud();}});
$('soundToggle').checked=sound;$('soundToggle').addEventListener('change',e=>{sound=e.target.checked;store.set('townDefenseSound',sound?'1':'0');beep(660);});
document.addEventListener('keydown',ev=>{if(ev.target.closest&&ev.target.closest('input,select,textarea'))return;const g=ui.game;
 if(ev.code==='Space'){ev.preventDefault();if(!ui.running&&!$('menuView').hidden)start();else launch();}
 else if(ev.code==='KeyF')toggleSpeed();
 else if(ev.code==='KeyP'&&ui.running&&g.phase!=='meeting')pause(!ui.paused);
 else if(ev.code==='Escape'){if(!$('sheet').hidden)closeSheet();}
 else if(ev.code==='KeyU'&&!$('sheet').hidden)upgradeSel();
 else if(ev.code==='KeyQ'||ev.code==='KeyW'||ev.code==='KeyE')useSkill(C.SKILL_IDS[['KeyQ','KeyW','KeyE'].indexOf(ev.code)]);
 else if(/^Digit[1-6]$/.test(ev.code)&&!$('sheet').hidden&&!$('shopGrid').hidden)buildHere(C.SHOP_IDS[Number(ev.code.slice(5))-1]);
});
window.addEventListener('blur',()=>{if(ui.running&&ui.game?.phase==='battle'&&!ui.paused)pause(true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&ui.running&&ui.game?.phase==='battle'&&!ui.paused)pause(true);});

const TRAIT={bag:'빠르고 약함',flyer:'쓰러지면 두 장으로 갈라짐',bin:'느리고 튼튼함',umbrella:'피해 40% 막음',tire:'매우 빠름 · 감속 절반만',wardrobe:'보스 · 10웨이브부터',fridge:'보스 · 20웨이브 · 가게를 얼림'};
for(const id of Object.keys(TRAIT)){const li=document.createElement('li'),c=document.createElement('canvas');c.width=c.height=56;c.dataset.enemy=id;A.enemyIcon(c,id);li.append(c);li.insertAdjacentHTML('beforeend',`<div><b>${C.ENEMIES[id].name}</b><span>${TRAIT[id]}</span></div>`);$('bestiary').append(li);}
buildSkills();A.icon($('icoWave'),'wave');A.icon($('icoHeart'),'heart');A.icon($('icoCoin'),'coin');
// Unit pictures arrive after the first paint: redraw every small icon that was drawn from code.
A.ready.then(()=>{document.querySelectorAll('canvas[data-enemy]').forEach(c=>A.enemyIcon(c,c.dataset.enemy));A.icon($('icoWave'),'wave');stripKey='';for(const b of $('shopGrid').children)A.portrait(b.querySelector('canvas').getContext('2d'),b.dataset.shop,1);
 for(const b of $('skills').children)A.skillIcon(b.querySelector('canvas'),b.dataset.skill);[...$('skillGuide').querySelectorAll('canvas')].forEach((c,i)=>A.skillIcon(c,C.SKILL_IDS[i]));if(ui.game)syncHud();ui.unitsReady=true;});
ui.demo=makeDemo();setDiff(ui.diff);renderBest();show('menuView');requestAnimationFrame(frame);
})();
