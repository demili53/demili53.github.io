'use strict';
// 학익진 디펜스 v2 — pure rules. No DOM. Node: require('./navy-core.js'); browser: window.NavyCore.
// Data comes from the planning spreadsheets (함선 정의, 유닛 조합표, 장수 종류 및 능력, 싱글 시나리오), simplified for the web game.
// Board: 14 x 16 cells. Rows 0-7 enemy sea, rows 8-15 our formation. Enemies sail around islands and ships to the bottom edge;
// every one that gets through costs 백성 (people). Lose at 0 people or when every ship is knocked out at once.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NavyCore=api;})(typeof self!=='undefined'?self:this,function(){

const COLS=14,ROWS=16,MID=8,MAX_SHIPS=12,MAX_PART=5,PEOPLE=100;
const RES=['wood','iron','coin'],RES_NAME={wood:'나무',iron:'철',coin:'엽전'};
const PARTS=['deck','cannon','archer','ram','oar'];
const PART_INFO={deck:{name:'갑판',icon:'🛡️',desc:'체력·방어력'},cannon:{name:'포탑',icon:'💥',desc:'범위 포격'},archer:{name:'궁수',icon:'🏹',desc:'화살 공격력'},ram:{name:'충차',icon:'🪝',desc:'들이받기·기절'},oar:{name:'노',icon:'🚣',desc:'이동 속도'}};
// footprint (w x h cells) by tier: 1, 1x2, 1x3, 2x2, 2x3
const SIZE=[null,[1,1],[1,2],[1,3],[2,2],[2,3]];
const CREW=[0,1,2,3,4,4];
// 21 ships from 이순신디팬스_함선 정의.xlsx: cost, hp, def, cannon, archer, ram, attack interval (s), oar level, range (tiles), block count.
const SHIP_ROWS=[
 ['sahu','사후선',1,'공통/정찰','',50,150,5,0,18,0,.8,4,4.5,1,'저렴한 기본 정찰선, 빠른 궁수 연사'],
 ['hyeop','협선',2,'공격/기동','sahu',110,260,10,25,30,0,1.1,4,4.5,1,'소형 화포와 불화살, 뛰어난 기동성'],
 ['bangpae','방패선',2,'방어/지원','sahu',120,450,25,0,22,15,1.3,2,2.5,2,'측면 대형 방패: 받는 피해 −20%'],
 ['somaeng','소맹선',3,'화력 포격','hyeop',220,480,20,85,25,0,2.2,2,5.5,1,'초기형 총통, 강한 폭발 포격'],
 ['bigeodo','비거도선',3,'기동/화공','hyeop',200,350,15,40,35,60,1,5,3,1,'고속 접근, 갈고리·화약통 기습'],
 ['chang','창선',3,'돌격/근접','bangpae',230,720,35,0,20,110,1.4,3,1.5,3,'뱃머리 쇠못으로 들이받는 근접 전함'],
 ['pojak','포작선',3,'지원/수리','bangpae',180,400,15,0,10,0,2,3,3.5,1,'웨이브마다 나무·철 생산, 이웃 배 수리'],
 ['daemaeng','대맹선',4,'광역 포격','somaeng',420,850,35,165,40,0,2.4,2,6.5,2,'다연장 신기전: 포격 범위가 넓다'],
 ['nu','누선',4,'초장거리 저격','somaeng,chang',450,780,30,140,75,0,2.6,1,8.5,1,'높은 망루에서 초장거리 저격'],
 ['geom','검선',4,'고속 돌격','bigeodo',380,680,40,55,50,135,.9,5,2,2,'칼날·송곳 고속 연사 돌격'],
 ['hwagong','화공선',4,'특수 전술','bigeodo',350,420,15,220,0,180,3,4,2.5,1,'포탄이 떨어진 곳에 불바다'],
 ['jungbang','중무장 방패선',4,'철벽 탱커','chang',440,1450,65,30,35,95,1.6,1,2,4,'철갑 방패: 받는 피해 −35%'],
 ['byeong','병선',4,'지휘/보조','pojak',360,650,25,45,30,0,1.5,3,5,1,'주변 아군 공속 +15%, 적 이동 −15%'],
 ['panok','판옥선',5,'표준 주력함','daemaeng',850,1800,60,340,80,70,2.2,2,7,3,'천자총통 일제사격(18초)'],
 ['tongje','통제영 전선',5,'함대 기함','daemaeng,nu',1000,2100,65,410,95,0,2.5,2,9,2,'학익진 지휘 오라 · 총통 총공세(25초)'],
 ['bigyeok','비격진천뢰 누선',5,'저격/군중제어','nu',900,1550,45,380,110,0,3.2,1,10,1,'비격진천뢰 투하: 광역 기절(20초)'],
 ['gwiseon','귀선(좌수영형)',5,'돌격형 탱커','geom,jungbang',950,2600,90,240,0,280,1.4,4,3,4,'철갑 덮개 · 용두 화염 돌격(16초)'],
 ['geobuk','통제영 거북선',5,'고정형 요새','jungbang',1050,3500,110,290,0,150,1.8,0,4.5,5,'불침 요새 · 사방 전방위 포화(15초)'],
 ['yunseon','화약 윤선',5,'기습 특화함','hwagong,geom',820,1350,40,260,45,210,1,6,3,2,'화약선 기습 유폭(22초)'],
 ['myeongnyang','명량 철쇄 지휘선',5,'전술 제어함','byeong',880,1600,50,120,60,0,1.6,3,6.5,2,'주변 적 −25% · 해저 철쇄 속박(24초)'],
 ['susong','좌수영 수송선단',5,'자원/소환함','byeong',800,1500,45,60,50,0,1.8,2,5.5,1,'10초마다 자원 · 주변 수리']
];
const SHIPS={};for(const [id,name,tier,role,prev,cost,hp,def,cannon,archer,ram,spd,oar,range,block,note] of SHIP_ROWS)SHIPS[id]={id,name,tier,role,prev:prev?prev.split(','):[],next:[],cost,hp,def,cannon,archer,ram,spd,oar,range,block,note};
for(const s of Object.values(SHIPS))for(const p of s.prev)SHIPS[p].next.push(s.id);
// ship skills: passive aura/defence numbers and one active skill for the tier-5 ships
const SHIP_SKILL={
 bangpae:{dr:.2},jungbang:{dr:.35},gwiseon:{dr:.3,active:{name:'용두 화염 돌격',cd:16,kind:'charge',mult:3,cells:3}},
 pojak:{waveRes:{wood:20,iron:10},heal:.01,healR:1.2},daemaeng:{splash:1},
 byeong:{auraSlow:.15,auraHaste:.15,auraR:3},hwagong:{fireShot:true},
 panok:{active:{name:'천자총통 일제사격',cd:18,kind:'blast',mult:2.8,r:1.6,slow:4}},
 tongje:{auraHaste:.25,auraR:2.6,active:{name:'총통 총공세',cd:25,kind:'barrage',mult:1.8,n:6}},
 bigyeok:{active:{name:'비격진천뢰 투하',cd:20,kind:'blast',mult:3.5,r:1.3,stun:3}},
 geobuk:{revive:.5,active:{name:'사방 전방위 포화',cd:15,kind:'nova',mult:2.2,r:2.3,stun:2}},
 yunseon:{active:{name:'화약선 기습 유폭',cd:22,kind:'blast',mult:3.2,r:1.6,fire:4}},
 myeongnyang:{auraSlow:.25,auraR:2.3,active:{name:'해저 철쇄 인양',cd:24,kind:'bind',r:1.5,secs:4}},
 susong:{tickRes:12,heal:.02,healR:1.6}
};
// Units (유닛_조합표): five lines x four grades; three of a kind merge into the next grade.
const GRADES=['백의','녹포','청포','홍포','자포'],GRADE_P=[.8,.16,.035,.005],RECRUIT_COST=50;
const LINES={
 spear:{names:['창병','교관','장수','절도사'],role:'근접 방어 · 배: 충차'},
 archer:{names:['궁수','포병','명사수','어영대장'],role:'원거리 방어 · 배: 궁수'},
 miner:{names:['광부','대장장이','화포장','별기장'],role:'섬: 철 · 배: 포탑'},
 wood:{names:['나무꾼','목수','조선장','도편수'],role:'섬: 나무 · 배: 갑판'},
 merchant:{names:['상인','거상','대행수','도방'],role:'섬: 엽전 · 배: 전리품'}
};
const LINE_IDS=Object.keys(LINES);
const UNIT_BY_NAME={};for(const l of LINE_IDS)LINES[l].names.forEach((n,g)=>UNIT_BY_NAME[n]={line:l,grade:g});
// Named generals (장수 종류 및 능력 + 자포 조합식). bonus is the boarding bonus text; active is a simplified skill.
const GEN_ROWS=[
 ['yisunsin','이순신','전설','통제영 전선, 판옥선','화포 +30%, 사거리 +1.5, 전체 아군 공속 +10%','불패의 통제사','절도사+어영대장+목수+상인',{name:'필사즉생 학익진',cd:35,kind:'crane',secs:8}],
 ['yieokgi','이억기','전설','판옥선, 통제영 전선','화포 +25%, 체력 +25%, 저지 수 +1','전라우수영의 기백','절도사+어영대장+교관+궁수',{name:'우수영 일제 포격',cd:26,kind:'focus',n:3,mult:4,stun:3}],
 ['jeonggeol','정걸','전설','통제영 전선, 판옥선','화포 +25%, 사거리 +1.0','수군 원로의 지혜','도편수+별기장+포병+나무꾼',{name:'노장의 사자후',cd:30,kind:'healAll',pct:.25}],
 ['gwonjun','권준','영웅','귀선(좌수영형), 검선','충차 +35%, 방어력 +25, 노병레벨 +1','선봉 돌파','도편수+도방+대장장이+창병',{name:'천군만마 돌진',cd:20,kind:'charge',mult:3.5,cells:5}],
 ['eoyeongdam','어영담','영웅','명량 철쇄 지휘선, 누선','사거리 +2.0, 공속 +20%','물길의 지배자','도방+대행수+거상+나무꾼',{name:'역조류 유도',cd:24,kind:'knock',cells:3}],
 ['nadaeyong','나대용','영웅','통제영 거북선, 귀선','방어력 +40, 체력 +35%','철갑 개량 설계','도편수+조선장+대장장이+광부',{name:'비격포 연쇄 점화',cd:22,kind:'nova',mult:2.5,r:2,fire:6}],
 ['jeongun','정운','영웅','귀선(좌수영형), 판옥선','화포 +20%, 충차 +25%','불퇴전의 맹세','어영대장+별기장+포병+창병',{name:'결사 돌격포',cd:22,kind:'blast',mult:3.8,r:1.4}],
 ['baeheungrip','배흥립','영웅','통제영 거북선, 중무장 방패선','체력 +40%, 방어력 +35, 저지 수 +2','난공불락 진형','별기장+화포장+대장장이+광부',{name:'철벽 방어 진형',cd:25,kind:'shield',dr:.7,secs:6,r:1.5}],
 ['gimeokchu','김억추','영웅','판옥선, 대맹선','화포 +25%, 체력 +20%, 공격속도 +15%','우수영의 반격','절도사+장수+교관+창병',{name:'격랑의 일제포화',cd:23,kind:'blast',mult:3.2,r:1.5,slow:3}],
 ['choeho','최호','영웅','통제영 거북선, 판옥선','체력 +35%, 화포 +20%, 저지 수 +1','옥쇄의 각오','절도사+장수+교관+궁수',{name:'최후의 포격전',cd:25,kind:'nova',mult:3.5,r:2.3,stun:2.5}],
 ['iginam','이기남','영웅','귀선(좌수영형), 화약 윤선','충차 +40%, 노병레벨 +2','귀선 선봉 돌격','장수+조선장+교관+상인',{name:'용두 화염 돌파',cd:18,kind:'charge',mult:4,cells:4,fire:5}],
 ['yuhyeong','유형','영웅','귀선(좌수영형), 중무장 방패선','방어력 +35, 체력 +30%','불사신 무장','절도사+도방+거상+광부',{name:'혈전 돌파',cd:22,kind:'nova',mult:2.8,r:1.3,useRam:true}],
 ['ieonryang','이언량','영웅','귀선(좌수영형), 통제영 거북선','충차 +30%, 화포 +20%, 방어력 +25','쌍두 귀선 연계','도편수+화포장+대장장이+창병',{name:'유황 연기 매복',cd:21,kind:'shield',dr:.4,secs:6,r:2}],
 ['bangdeokryong','방덕룡','영웅','판옥선, 창선','체력 +30%, 충차 +30%, 공격력 +15%','사수의 결의','별기장+조선장+포병+궁수',{name:'노량의 혈전',cd:23,kind:'nova',mult:3.4,r:2.3}],
 ['gimwan','김완','희귀','비격진천뢰 누선, 누선','사거리 +1.5, 궁수 +30%','정밀 조준 사격','별기장+명사수+교관+궁수',{name:'약점 관통 화전',cd:18,kind:'focus',n:1,mult:4.5,boss:true}],
 ['yisunsin2','이순신(무의공)','희귀','화약 윤선, 화공선','화포 +25%, 노병레벨 +2','신출귀몰 기습','도편수+대행수+포병+상인',{name:'유황 불바다',cd:20,kind:'zone',secs:7,mult:1}],
 ['songhuirip','송희립','희귀','병선, 좌수영 수송선단','공속 +15%, 자원획득 +25%','전술 보급 지원','도방+대행수+거상+상인',{name:'전군 사기 진작',cd:28,kind:'haste',pct:.4,secs:8,r:2.6}],
 ['hwangsedeuk','황세득','희귀','판옥선, 대맹선','화포 +20%, 궁수 +20%, 광역범위 +20%','연쇄 포격술','장수+명사수+포병+궁수',{name:'일제 화전 세례',cd:21,kind:'zone',secs:4,mult:1.2,slow:4}],
 ['anwi','안위','희귀','판옥선, 창선','체력 +20%, 충차 +20%, 공격속도 +15%','사즉생의 반격','어영대장+명사수+목수+나무꾼',{name:'구원 돌진',cd:23,kind:'healLow',pct:.3}],
 ['gimeungham','김응함','희귀','판옥선, 명량 철쇄 지휘선','사거리 +1.5, 공속 +20%','전열 유지','장수+대행수+거상+창병',{name:'연환 포격진',cd:21,kind:'bind',r:1.3,secs:4}],
 ['jinmuseong','진무성','희귀','비격진천뢰 누선, 검선','궁수 +35%, 화포 +15%','백발백중 명사수','명사수+화포장+대장장이+광부',{name:'필살 철전 사격',cd:19,kind:'focus',n:1,mult:4.2,boss:true}],
 ['iyeongnam','이영남','희귀','검선, 비거도선','노병레벨 +2, 공속 +25%','신속 기동 전술','어영대장+화포장+목수+나무꾼',{name:'기습 협공',cd:18,kind:'blast',mult:2.4,r:1.3}],
 ['uchijeok','우치적','일반','창선, 중무장 방패선','충차 +25%, 방어력 +20, 저지 수 +1','돌격 선봉의 결기','조선장+화포장+목수+나무꾼',{name:'선체 충각 강타',cd:20,kind:'focus',n:1,mult:3,useRam:true,knock:2}],
 ['sinyeoryang','신여량','일반','화약 윤선, 화공선','화포 +20%, 자원획득 +10%','화공의 달인','도방+명사수+거상+광부',{name:'화약선 유인 폭파',cd:22,kind:'blast',mult:2.6,r:1.6,fire:4}],
 ['byeonjonseo','변존서','일반','통제영 거북선, 병선','방어력 +20, 자원획득 +15%','좌수영 병기 보급','대행수+조선장+목수+상인',{name:'긴급 선체 보수',cd:25,kind:'healNear',pct:.2,r:2}]
];
const GEN_STAR={전설:5,영웅:4,희귀:3,일반:2};
function parseBonus(t){const b={cannon:0,archer:0,ram:0,hp:0,def:0,range:0,aspd:0,oar:0,loot:0,block:0,all:0,splash:0,fleetAspd:0};
 for(const part of t.split(',').map(s=>s.trim())){const m=part.match(/^(.+?)\s*\+([\d.]+)(%?)$/);if(!m)continue;const k=m[1].trim(),v=+m[2]/(m[3]?100:1);
  const map={화포:'cannon',궁수:'archer',충차:'ram',체력:'hp',방어력:'def',사거리:'range',공속:'aspd',공격속도:'aspd',노병레벨:'oar',자원획득:'loot','저지 수':'block',공격력:'all',광역범위:'splash','전체 아군 공속':'fleetAspd'};
  if(map[k])b[map[k]]+=v;}return b;}
const GENERALS={};for(const [id,name,grade,ships,bonus,passive,recipe,active] of GEN_ROWS)GENERALS[id]={id,name,grade,star:GEN_STAR[grade],ships,bonusText:bonus,bonus:parseBonus(bonus),passive,recipe:recipe.split('+'),active};
// Single-player campaign, chapter 1 (싱글모드 시나리오정의): the first three stages.
const STAGES=[
 {id:'1-1',name:'옥포 해전',sub:'튜토리얼 · 기본 방어',waves:10,maxTier:2,enemyIslands:[6,8],allyIslands:0,hp:.8,start:{wood:300,iron:180,coin:200},note:'1~2단계 함선(사후선·협선·방패선)'},
 {id:'1-2',name:'합포·적진포 해전',sub:'추격 섬멸 · 길목 방어',waves:15,maxTier:3,enemyIslands:[7,9],allyIslands:3,hp:.9,start:{wood:280,iron:170,coin:200},note:'3단계 함선(소맹선·창선 등) 해금'},
 {id:'1-3',name:'사천 해전',sub:'거북선 첫 등장',waves:20,maxTier:5,enemyIslands:[8,10],allyIslands:5,hp:1,start:{wood:260,iron:160,coin:180},note:'4~5단계 함선 · 귀선 해금'}
];
const ETYPES={
 scout:{name:'소조선',hp:80,speed:.9,dmg:10,range:1.3,cd:1.2,loot:8,leak:4,armor:0,score:10},
 raider:{name:'관선',hp:170,speed:.72,dmg:16,range:1.5,cd:1.3,loot:12,leak:6,armor:0,score:20},
 heavy:{name:'안택선',hp:480,speed:.5,dmg:30,range:1.9,cd:1.6,loot:25,leak:12,armor:.2,score:50},
 boss:{name:'왜장 대장선',hp:3000,speed:.38,dmg:70,range:2.4,cd:1.8,loot:150,leak:40,armor:.25,score:400,boss:true}
};

function rng(seed){let a=seed>>>0||1;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const cellsOf=(c,r,w,h)=>{const o=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)o.push([c+x,r+y]);return o;};
function rectDist(px,py,c,r,w,h){const dx=Math.max(c-px,0,px-(c+w)),dy=Math.max(r-py,0,py-(r+h));return Math.hypot(dx,dy);}
const shipCost=type=>{const c=SHIPS[type].cost;return{wood:Math.round(c*.6/5)*5,iron:Math.round(c*.4/5)*5,coin:0};};
function partCostOf(part,L){if(part==='deck'||part==='ram')return{wood:10*L,iron:20*L,coin:0};if(part==='cannon')return{wood:10*L,iron:15*L,coin:0};return{wood:20*L,iron:5*L,coin:0};}
function waveDef(w){const list=[],boss=w%5===0,n=boss?4+Math.floor(w*.8):6+Math.floor(w*1.5);
 for(let i=0;i<n;i++){let t='scout';const k=(i*7+w*3)%10;if(w>=2&&k<4)t='raider';if(w>=4&&k<1+Math.floor(w/5))t='heavy';list.push(t);}
 if(boss)list.splice(Math.floor(list.length/2),0,'boss');return list;}

class NavyGame{
 constructor(o={}){
  this.seed=o.seed??(Math.random()*1e9|0);this.rand=rng(this.seed);
  this.stageIndex=Math.max(0,Math.min(STAGES.length-1,o.stage??0));this.S=STAGES[this.stageIndex];this.WAVES=this.S.waves;
  this.phase='build';this.wave=0;this.people=PEOPLE;this.res={...this.S.start};this.score=0;this.kills=0;this.leaks=0;this.time=0;
  this.ships=[];this.enemies=[];this.shots=[];this.fx=[];this.zones=[];this.events=[];this.queue=[];this.spawnT=0;this.nextId=1;
  this.units=[];this.buffs={haste:0,hasteT:0,crane:0};this.prodAcc={wood:0,iron:0,coin:0};
  this.makeIslands();
  // the plan: one 판옥선 waits in the formation at the start
  const sc=Math.floor(COLS/2)-1;for(const r of [ROWS-3,ROWS-4,ROWS-5]){if(this.canPlace(sc,r,'panok').ok){this.addShip('panok',sc,r);break;}}
  for(const line of ['wood','spear'])this.addUnit(line,0);
 }
 rnd(a,b){return a+this.rand()*(b-a);}
 ri(a,b){return Math.floor(this.rnd(a,b+1));}
 emit(e){this.events.push(e);}
 drainEvents(){const e=this.events;this.events=[];return e;}
 canPay(c){return RES.every(k=>this.res[k]>=(c[k]||0));}
 pay(c){for(const k of RES)this.res[k]-=c[k]||0;}
 gain(k,n){n=Math.max(0,Math.round(n));this.res[k]+=n;return n;}

 // ---------- map ----------
 makeIslands(){
  for(let tries=0;tries<60;tries++){
   const isl=Array.from({length:ROWS},()=>Array(COLS).fill(false));
   const grow=(count,r0,r1)=>{let placed=0,guard=0;while(placed<count&&guard++<400){const c=this.ri(0,COLS-1),r=this.ri(r0,r1);if(isl[r][c])continue;
     const size=this.ri(1,3);let cc=c,rr=r;for(let k=0;k<size&&placed<count;k++){if(rr>=r0&&rr<=r1&&cc>=0&&cc<COLS&&!isl[rr][cc]){isl[rr][cc]=true;placed++;}if(this.rand()<.5)cc+=this.rand()<.5?-1:1;else rr+=this.rand()<.5?-1:1;}}};
   grow(this.ri(this.S.enemyIslands[0],this.S.enemyIslands[1]),1,MID-2);
   if(this.S.allyIslands)grow(this.S.allyIslands,MID+1,ROWS-5);
   this.island=isl;const d=this.flow();const open=[];for(let c=0;c<COLS;c++)if(d[0][c]<Infinity)open.push(c);
   if(open.length>=8){this.dist=d;return;}
  }
  this.island=Array.from({length:ROWS},()=>Array(COLS).fill(false));this.dist=this.flow();
 }
 islandCount(side){let n=0;for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(this.island[r][c]&&(side==='ally'?r>=MID:side==='enemy'?r<MID:true))n++;return n;}
 dims(s){return SIZE[SHIPS[s.type].tier];}
 occupied(ignoreId){const o=Array.from({length:ROWS},()=>Array(COLS).fill(0));for(const s of this.ships){if(s.id===ignoreId)continue;const [w,h]=this.dims(s);for(const [c,r] of cellsOf(s.c,s.r,w,h))o[r][c]=s.id;}return o;}
 blocked(ignoreId,extra){const o=this.occupied(ignoreId);return(c,r)=>this.island[r][c]||o[r][c]>0||(extra&&extra.has(r*COLS+c));}
 flow(isBlocked){
  const b=isBlocked||this.blocked(),d=Array.from({length:ROWS},()=>Array(COLS).fill(Infinity)),q=[];
  for(let c=0;c<COLS;c++)if(!b(c,ROWS-1)){d[ROWS-1][c]=0;q.push([c,ROWS-1]);}
  for(let i=0;i<q.length;i++){const [c,r]=q[i];for(const [dc,dr] of [[0,-1],[-1,0],[1,0],[0,1]]){const nc=c+dc,nr=r+dr;if(nc<0||nc>=COLS||nr<0||nr>=ROWS||b(nc,nr)||d[nr][nc]<=d[r][c]+1)continue;d[nr][nc]=d[r][c]+1;q.push([nc,nr]);}}
  return d;
 }
 refreshFlow(){this.dist=this.flow();}
 shipAt(c,r){return this.ships.find(s=>{const [w,h]=this.dims(s);return c>=s.c&&c<s.c+w&&r>=s.r&&r<s.r+h;})||null;}
 canPlace(c,r,type,ignoreId=0){
  const [w,h]=SIZE[SHIPS[type].tier],cells=cellsOf(c,r,w,h);
  for(const [cc,rr] of cells){if(cc<0||cc>=COLS||rr<MID||rr>=ROWS)return{ok:false,reason:'area'};if(this.island[rr][cc])return{ok:false,reason:'island'};}
  const o=this.occupied(ignoreId);if(cells.some(([cc,rr])=>o[rr][cc]))return{ok:false,reason:'ship'};
  const set=new Set(cells.map(([cc,rr])=>rr*COLS+cc));
  for(const e of this.enemies){for(const [ec,er] of [[Math.floor(e.x),Math.floor(e.y)],[e.tc,e.tr]])if(set.has(er*COLS+ec))return{ok:false,reason:'enemy'};}
  const d=this.flow(this.blocked(ignoreId,set));
  if(!d[0].some(v=>v<Infinity))return{ok:false,reason:'block'};
  for(const e of this.enemies){const ec=Math.max(0,Math.min(COLS-1,Math.floor(e.x))),er=Math.floor(e.y);if(er>=0&&er<ROWS&&d[er][ec]===Infinity&&!set.has(er*COLS+ec))return{ok:false,reason:'block'};}
  return{ok:true};
 }
 previewPath(c){
  if(!(this.dist[0][c]<Infinity))return[];const pts=[[c+.5,0]];let cc=c,r=0,guard=0;pts.push([cc+.5,.5]);
  while(r<ROWS-1&&guard++<400){let best=null,bv=this.dist[r][cc];for(const [dc,dr] of [[0,1],[-1,0],[1,0],[0,-1]]){const nc=cc+dc,nr=r+dr;if(nc<0||nc>=COLS||nr<0||nr>=ROWS)continue;if(this.dist[nr][nc]<bv){bv=this.dist[nr][nc];best=[nc,nr];}}if(!best)break;[cc,r]=best;pts.push([cc+.5,r+.5]);}
  pts.push([cc+.5,ROWS]);return pts;
 }
 spawnColumns(){const out=[];for(let c=0;c<COLS;c++)if(this.dist[0][c]<Infinity)out.push(c);return out;}

 // ---------- ships ----------
 addShip(type,c,r){const s={id:this.nextId++,type,c,r,parts:{deck:1,cannon:1,archer:1,ram:1,oar:1},hp:0,down:false,cd:{a:.3,c:.6,r:.4,s:4},spent:{wood:0,iron:0,coin:0},kills:0,flash:0,sail:null,revived:0,shield:0,shieldT:0};
  s.hp=this.shipStats(s).maxHp;this.ships.push(s);this.refreshFlow();return s;}
 buildCost(){return shipCost('sahu');}
 buildShip(c,r){
  if(this.phase!=='build')return{ok:false,reason:'phase'};
  if(this.ships.length>=MAX_SHIPS)return{ok:false,reason:'max'};
  const cost=this.buildCost();if(!this.canPay(cost))return{ok:false,reason:'res'};
  const p=this.canPlace(c,r,'sahu');if(!p.ok)return p;
  this.pay(cost);const s=this.addShip('sahu',c,r);for(const k of RES)s.spent[k]+=cost[k];this.emit({type:'build',id:s.id});return{ok:true,ship:s};
 }
 // Evolve along the tech tree; the footprint grows, sliding up/left when blocked.
 evolveOptions(s){return SHIPS[s.type].next.filter(n=>SHIPS[n].tier<=this.S.maxTier);}
 evolve(id,to){
  if(this.phase==='won'||this.phase==='lost')return{ok:false,reason:'phase'};
  const s=this.ships.find(x=>x.id===id);if(!s)return{ok:false,reason:'none'};
  if(!SHIPS[s.type].next.includes(to))return{ok:false,reason:'tree'};
  if(SHIPS[to].tier>this.S.maxTier)return{ok:false,reason:'locked'};
  const cost=shipCost(to);if(!this.canPay(cost))return{ok:false,reason:'res'};
  const [w,h]=SIZE[SHIPS[to].tier],[ow,oh]=this.dims(s);let at=null;
  for(let dy=0;dy<h&&!at;dy++)for(let dx=0;dx<w&&!at;dx++){const c=s.c-dx,r=s.r-dy+(oh-1)-(oh-1);if(this.canPlace(c,r,to,s.id).ok)at=[c,r];}
  if(!at)return{ok:false,reason:'space'};
  const before=this.shipStats(s);this.pay(cost);for(const k of RES)s.spent[k]+=cost[k];
  s.type=to;s.c=at[0];s.r=at[1];this.refreshFlow();const after=this.shipStats(s);s.hp=s.down?0:Math.min(after.maxHp,s.hp+(after.maxHp-before.maxHp));
  for(const p of PARTS)if(!this.partAvailable(s,p))s.parts[p]=1;
  this.trimCrew(s);this.emit({type:'evolve',id:s.id,to,name:SHIPS[to].name,tier:SHIPS[to].tier});return{ok:true};
 }
 partAvailable(s,p){const B=SHIPS[s.type];return p==='deck'||(p==='oar'?B.oar>0:B[p]>0);}
 partCost(s,p){const L=s.parts[p];return!this.partAvailable(s,p)||L>=MAX_PART?null:partCostOf(p,L);}
 upgrade(id,part){
  if(this.phase==='won'||this.phase==='lost')return{ok:false,reason:'phase'};
  const s=this.ships.find(x=>x.id===id);if(!s||!PARTS.includes(part))return{ok:false,reason:'none'};
  if(!this.partAvailable(s,part))return{ok:false,reason:'nopart'};
  const cost=this.partCost(s,part);if(!cost)return{ok:false,reason:'max'};if(!this.canPay(cost))return{ok:false,reason:'res'};
  const before=this.shipStats(s);this.pay(cost);for(const k of RES)s.spent[k]+=cost[k];s.parts[part]++;
  const after=this.shipStats(s);if(!s.down)s.hp=Math.min(after.maxHp,s.hp+(after.maxHp-before.maxHp));return{ok:true};
 }
 // In the build phase a ship jumps; in battle it sails there at its oar speed (and cannot fire meanwhile).
 moveShip(id,c,r){
  if(this.phase==='won'||this.phase==='lost')return{ok:false,reason:'phase'};
  const s=this.ships.find(x=>x.id===id);if(!s)return{ok:false,reason:'none'};
  if(c===s.c&&r===s.r)return{ok:false,reason:'same'};
  const p=this.canPlace(c,r,s.type,id);if(!p.ok)return p;
  if(this.phase==='battle'){const st=this.shipStats(s);if(!st.speed)return{ok:false,reason:'fixed'};if(s.down)return{ok:false,reason:'down'};
   const d=Math.hypot(c-s.c,r-s.r);s.sail={fx:s.c,fy:s.r,t:0,dur:d/st.speed};}
  s.c=c;s.r=r;this.refreshFlow();return{ok:true};
 }
 sellShip(id){
  if(this.phase!=='build')return{ok:false,reason:'phase'};
  if(this.ships.length<=1)return{ok:false,reason:'last'};
  const i=this.ships.findIndex(x=>x.id===id);if(i<0)return{ok:false,reason:'none'};
  const s=this.ships[i],refund={};for(const k of RES){refund[k]=Math.floor(s.spent[k]*.5);this.res[k]+=refund[k];}
  for(const u of this.units)if(u.ship===id)u.ship=null;this.ships.splice(i,1);this.refreshFlow();return{ok:true,refund};
 }
 crewOf(s){return this.units.filter(u=>u.ship===s.id);}
 crewCap(s){return CREW[SHIPS[s.type].tier];}
 trimCrew(s){const c=this.crewOf(s),cap=this.crewCap(s);for(const u of c.slice(cap))u.ship=null;}
 shipStats(s){
  const B=SHIPS[s.type],sk=SHIP_SKILL[s.type]||{},m=p=>1+.15*(s.parts[p]-1);
  const b={cannon:0,archer:0,ram:0,hp:0,def:0,range:0,aspd:0,oar:0,loot:0,block:0,all:0,splash:0,fleetAspd:0};
  for(const u of this.crewOf(s)){
   if(u.gen){const G=GENERALS[u.gen].bonus;for(const k in b)b[k]+=G[k];continue;}
   const p=.08*(u.grade+1);
   if(u.line==='spear'){b.ram+=p;b.hp+=p/2;}else if(u.line==='archer')b.archer+=p;else if(u.line==='miner')b.cannon+=p;else if(u.line==='wood'){b.def+=4*(u.grade+1);b.hp+=p/2;}else b.loot+=p*1.5;
  }
  let aspd=(1+b.aspd)*(1+this.fleetAspd())*(1+this.auraHaste(s))*(this.buffs.crane>0?2:1)*(s.hasteT>0?1+s.haste:1);
  const oar=B.oar>0?B.oar+(s.parts.oar-1)+b.oar:0;
  return{
   name:B.name,tier:B.tier,role:B.role,note:B.note,w:SIZE[B.tier][0],h:SIZE[B.tier][1],
   maxHp:Math.round(B.hp*m('deck')*(1+b.hp)),def:Math.round(B.def*m('deck')+b.def),dr:sk.dr||0,
   cannon:B.cannon*m('cannon')*(1+b.cannon+b.all),archer:B.archer*m('archer')*(1+b.archer+b.all),ram:B.ram*m('ram')*(1+b.ram+b.all),
   interval:B.spd/aspd,range:(B.range+b.range)*.65,oar,speed:oar>0?.8+.35*oar:0,block:B.block+b.block,
   splash:(sk.splash||.7)*(1+b.splash),loot:b.loot,crew:this.crewCap(s)
  };
 }
 fleetAspd(){let v=0;for(const s of this.ships)for(const u of this.crewOf(s))if(u.gen)v+=GENERALS[u.gen].bonus.fleetAspd;return v;}
 auraHaste(s){let v=0;for(const o of this.ships){if(o===s||o.down)continue;const sk=SHIP_SKILL[o.type];if(!sk||!sk.auraHaste)continue;const [w,h]=this.dims(o);if(rectDist(s.c+.5,s.r+.5,o.c,o.r,w,h)<=sk.auraR)v=Math.max(v,sk.auraHaste);}return v;}

 // ---------- units (군영) ----------
 addUnit(line,grade,gen){const u={uid:this.nextId++,line,grade,gen:gen||null,ship:null,isl:null};this.units.push(u);return u;}
 unitName(u){return u.gen?GENERALS[u.gen].name:LINES[u.line].names[u.grade];}
 freeUnits(){return this.units.filter(u=>!u.ship&&!u.isl);}
 recruit(){
  if(this.phase==='won'||this.phase==='lost')return{ok:false,reason:'phase'};
  if(this.res.coin<RECRUIT_COST)return{ok:false,reason:'res'};
  this.res.coin-=RECRUIT_COST;let x=this.rand(),g=0;while(g<3&&x>=GRADE_P[g]){x-=GRADE_P[g];g++;}
  const u=this.addUnit(LINE_IDS[Math.floor(this.rand()*LINE_IDS.length)],g);this.emit({type:'recruit',uid:u.uid,name:this.unitName(u),grade:g});return{ok:true,unit:u};
 }
 // three free units of one line and grade → next grade (80% same line, 20% another line)
 combinable(){const out=[];for(const l of LINE_IDS)for(let g=0;g<3;g++)if(this.freeUnits().filter(u=>!u.gen&&u.line===l&&u.grade===g).length>=3)out.push({line:l,grade:g});return out;}
 combine(line,grade){
  const pool=this.freeUnits().filter(u=>!u.gen&&u.line===line&&u.grade===grade);if(grade>=3||pool.length<3)return{ok:false,reason:'need'};
  for(const u of pool.slice(0,3))this.units.splice(this.units.indexOf(u),1);
  let nl=line;if(this.rand()>=.8){const others=LINE_IDS.filter(l=>l!==line);nl=others[Math.floor(this.rand()*others.length)];}
  const u=this.addUnit(nl,grade+1);this.emit({type:'combine',name:this.unitName(u),grade:grade+1,lucky:nl===line});return{ok:true,unit:u,sameLine:nl===line};
 }
 recipeState(id){const G=GENERALS[id],free=this.freeUnits().filter(u=>!u.gen),used=new Set();
  const have=G.recipe.map(n=>{const k=UNIT_BY_NAME[n];const u=free.find(x=>!used.has(x)&&x.line===k.line&&x.grade===k.grade);if(u)used.add(u);return!!u;});
  return{have,ready:have.every(Boolean),owned:this.units.some(u=>u.gen===id),units:[...used]};}
 formGeneral(id){
  if(!GENERALS[id])return{ok:false,reason:'none'};const st=this.recipeState(id);if(st.owned)return{ok:false,reason:'owned'};if(!st.ready)return{ok:false,reason:'need'};
  for(const u of st.units)this.units.splice(this.units.indexOf(u),1);const g=this.addUnit('spear',4,id);this.emit({type:'general',id,name:GENERALS[id].name});return{ok:true,unit:g};
 }
 board(uid,shipId){
  const u=this.units.find(x=>x.uid===uid);const s=this.ships.find(x=>x.id===shipId);if(!u||!s)return{ok:false,reason:'none'};
  if(u.ship===shipId)return{ok:true};
  if(this.crewOf(s).length>=this.crewCap(s))return{ok:false,reason:'full'};
  if(u.gen&&this.crewOf(s).some(x=>x.gen))return{ok:false,reason:'oneGeneral'};
  const before=this.shipStats(s);u.isl=null;u.ship=shipId;const after=this.shipStats(s);if(!s.down)s.hp=Math.max(1,Math.min(after.maxHp,s.hp+(after.maxHp-before.maxHp)));
  return{ok:true};
 }
 unboard(uid){const u=this.units.find(x=>x.uid===uid);if(!u)return{ok:false,reason:'none'};const s=this.ships.find(x=>x.id===u.ship);u.ship=null;u.isl=null;if(s&&!s.down)s.hp=Math.min(s.hp,this.shipStats(s).maxHp);return{ok:true};}
 unitOnIsland(c,r){return this.units.find(u=>u.isl&&u.isl[0]===c&&u.isl[1]===r)||null;}
 placeOnIsland(uid,c,r){
  const u=this.units.find(x=>x.uid===uid);if(!u)return{ok:false,reason:'none'};if(u.gen)return{ok:false,reason:'generalShip'};
  if(!this.island[r]||!this.island[r][c])return{ok:false,reason:'notIsland'};
  const o=this.unitOnIsland(c,r);if(o&&o!==u)return{ok:false,reason:'taken'};
  const s=this.ships.find(x=>x.id===u.ship);u.ship=null;u.isl=[c,r];u.cd=0;if(s&&!s.down)s.hp=Math.min(s.hp,this.shipStats(s).maxHp);return{ok:true};
 }

 // ---------- waves ----------
 startWave(){
  if(this.phase!=='build')return false;
  this.wave++;this.phase='battle';this.queue=waveDef(this.wave);this.spawnT=.4;
  for(const s of this.ships){s.cd.s=Math.min(s.cd.s,4);}
  this.emit({type:'waveStart',wave:this.wave,boss:this.queue.includes('boss')});return true;
 }
 spawn(type){
  const T=ETYPES[type],open=this.spawnColumns();const c=open[Math.floor(this.rand()*open.length)]??0;
  const hp=Math.round(T.hp*Math.pow(1.10,this.wave-1)*this.S.hp);
  this.enemies.push({id:this.nextId++,type,x:c+.5,y:-.6,tc:c,tr:0,hp,maxHp:hp,cd:T.cd*this.rand(),slow:0,slowAmt:0,stun:0,bind:0,dir:Math.PI/2,bob:this.rand()*6});
 }
 step(dt){
  if(this.phase!=='battle')return;
  this.time+=dt;
  if(this.buffs.crane>0)this.buffs.crane-=dt;
  if(this.queue.length){this.spawnT-=dt;if(this.spawnT<=0){this.spawn(this.queue.shift());this.spawnT=Math.max(.45,1-.025*this.wave)*(this.queue[0]==='boss'?2:1);}}
  this.moveEnemies(dt);this.sailShips(dt);this.shipsAct(dt);this.islandsAct(dt);this.enemiesAct(dt);this.updateShots(dt);
  for(const z of this.zones){z.t-=dt;for(const e of this.enemies)if(!e.gone&&Math.hypot(e.x-z.x,e.y-z.y)<z.r){if(z.dps)this.hurt(e,z.dps*dt,z.ship,true);if(z.slow){e.slow=Math.max(e.slow,.3);e.slowAmt=Math.max(e.slowAmt,z.slow);}}}
  this.zones=this.zones.filter(z=>z.t>0);
  for(const f of this.fx)f.t+=dt;this.fx=this.fx.filter(f=>f.t<f.dur);
  for(const s of this.ships){if(s.flash>0)s.flash-=dt;if(s.shieldT>0)s.shieldT-=dt;if(s.hasteT>0)s.hasteT-=dt;}
  this.enemies=this.enemies.filter(e=>!e.gone);
  if(this.people<=0){this.phase='lost';this.lostBy='people';this.emit({type:'lost',wave:this.wave,by:'people'});return;}
  if(this.ships.length&&this.ships.every(s=>s.down)){this.phase='lost';this.lostBy='fleet';this.emit({type:'lost',wave:this.wave,by:'fleet'});return;}
  if(!this.queue.length&&!this.enemies.length)this.endWave();
 }
 endWave(){
  const w=this.wave,bonus={coin:30+8*w,wood:25+8*w,iron:18+6*w};
  for(const s of this.ships){const sk=SHIP_SKILL[s.type];if(sk&&sk.waveRes){bonus.wood+=sk.waveRes.wood;bonus.iron+=sk.waveRes.iron;}}
  for(const k of RES)this.res[k]+=bonus[k];this.score+=w*100;this.shots=[];this.zones=[];
  for(const s of this.ships){s.down=false;s.hp=this.shipStats(s).maxHp;s.revived=0;s.sail=null;}
  this.emit({type:'waveClear',wave:w,bonus});
  if(w>=this.WAVES){this.phase='won';this.score+=this.people*20;this.emit({type:'won'});return;}
  this.phase='build';
 }
 moveEnemies(dt){
  for(const e of this.enemies){
   if(e.stun>0){e.stun-=dt;continue;}if(e.bind>0){e.bind-=dt;continue;}
   const T=ETYPES[e.type];let slow=e.slow>0?e.slowAmt:0;for(const s of this.ships){const sk=SHIP_SKILL[s.type];if(!sk||!sk.auraSlow||s.down)continue;const [w,h]=this.dims(s);if(rectDist(e.x,e.y,s.c,s.r,w,h)<=sk.auraR)slow=Math.max(slow,sk.auraSlow);}
   let sp=T.speed*(1-Math.min(.8,slow))*dt;if(e.slow>0)e.slow-=dt;e.bob+=dt;
   while(sp>0&&!e.gone){
    const tx=e.tc+.5,ty=e.tr+.5,dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy);
    if(d>1e-6)e.dir=Math.atan2(dy,dx);
    if(d>sp){e.x+=dx/d*sp;e.y+=dy/d*sp;sp=0;break;}
    e.x=tx;e.y=ty;sp-=d;if(e.tr>=ROWS){e.gone=true;this.leak(e);break;}this.pickNext(e);
   }
  }
 }
 pickNext(e){
  const c=e.tc,r=e.tr;if(r===ROWS-1){e.tr=ROWS;return;}
  const here=this.dist[r]?.[c]??Infinity;let best=null,bv=here;
  const order=e.id%2?[[0,1],[-1,0],[1,0],[0,-1]]:[[0,1],[1,0],[-1,0],[0,-1]];
  for(const [dc,dr] of order){const nc=c+dc,nr=r+dr;if(nc<0||nc>=COLS||nr<0||nr>=ROWS)continue;const v=this.dist[nr][nc];if(v<bv){bv=v;best=[nc,nr];}}
  if(!best)best=[c,r+1];e.tc=best[0];e.tr=best[1];
 }
 leak(e){const T=ETYPES[e.type];this.people=Math.max(0,this.people-T.leak);this.leaks++;this.emit({type:'leak',enemy:e.type,dmg:T.leak,people:this.people});}
 sailShips(dt){for(const s of this.ships){if(!s.sail)continue;s.sail.t+=dt;if(s.sail.t>=s.sail.dur)s.sail=null;}}
 shipPos(s){const [w,h]=this.dims(s);if(!s.sail)return{x:s.c,y:s.r,w,h};const k=Math.min(1,s.sail.t/s.sail.dur);return{x:s.sail.fx+(s.c-s.sail.fx)*k,y:s.sail.fy+(s.r-s.sail.fy)*k,w,h};}
 shipCenter(s){const p=this.shipPos(s);return[p.x+p.w/2,p.y+p.h/2];}
 distTo(e,s){const p=this.shipPos(s);return rectDist(e.x,e.y,p.x,p.y,p.w,p.h);}
 inRange(s,range){return this.enemies.filter(e=>!e.gone&&e.y>=0&&e.hp>0&&this.distTo(e,s)<=range);}
 targetFor(s,range){let best=null,bv=Infinity;for(const e of this.inRange(s,range)){const v=(this.dist[Math.min(ROWS-1,Math.floor(e.y))]?.[Math.floor(e.x)]??99)-e.y*.01;if(v<bv){bv=v;best=e;}}return best;}
 power(st){return Math.max(st.cannon,st.archer,st.ram,25);}
 shipsAct(dt){
  for(const s of this.ships){
   if(s.down||s.sail)continue;const st=this.shipStats(s),sk=SHIP_SKILL[s.type]||{},[sx,sy]=this.shipCenter(s);
   s.cd.a-=dt;s.cd.c-=dt;s.cd.r-=dt;s.cd.s-=dt;
   if(sk.heal){for(const o of this.ships){if(o.down)continue;const [w,h]=this.dims(o);if(o===s||rectDist(sx,sy,o.c,o.r,w,h)<=sk.healR){const m=this.shipStats(o).maxHp;o.hp=Math.min(m,o.hp+m*sk.heal*dt);}}}
   if(sk.tickRes){s.tick=(s.tick||0)+dt;if(s.tick>=10){s.tick=0;const k=RES[Math.floor(this.time/10)%3];const n=this.gain(k,sk.tickRes);this.fx.push({kind:'res',x:sx,y:sy-1,t:0,dur:1,res:k,n});}}
   if(st.archer>0&&s.cd.a<=0){const t=this.targetFor(s,st.range);if(t){s.cd.a=st.interval;this.shots.push({kind:'arrow',x:sx,y:sy-.4,target:t.id,dmg:st.archer,ship:s.id,speed:9});this.emit({type:'fire',kind:'arrow'});}else s.cd.a=.1;}
   if(st.cannon>0&&s.cd.c<=0){const t=this.targetFor(s,st.range+.3);if(t){s.cd.c=st.interval*1.5;this.shots.push({kind:'ball',x:sx,y:sy,target:t.id,dmg:st.cannon,splash:st.splash,ship:s.id,speed:5.5,fire:!!sk.fireShot});this.emit({type:'fire',kind:'ball'});}else s.cd.c=.15;}
   if(st.ram>0&&s.cd.r<=0){const near=this.inRange(s,1.1).slice(0,st.block);if(near.length){s.cd.r=st.interval;for(const e of near){this.hurt(e,st.ram,s.id);e.stun=Math.max(e.stun,ETYPES[e.type].boss?.25:.5);}this.fx.push({kind:'ram',x:sx,y:sy,t:0,dur:.35});this.emit({type:'fire',kind:'ram'});}else s.cd.r=.15;}
   if(s.cd.s<=0)this.useSkills(s,st,sx,sy);
  }
 }
 useSkills(s,st,sx,sy){
  const gen=this.crewOf(s).find(u=>u.gen),acts=[];if(gen)acts.push({...GENERALS[gen.gen].active,who:GENERALS[gen.gen].name,gen:gen.gen});const shipAct=(SHIP_SKILL[s.type]||{}).active;if(shipAct)acts.push({...shipAct,who:SHIPS[s.type].name});
  if(!acts.length){s.cd.s=99;return;}
  s.skillIx=((s.skillIx||0)+1)%acts.length;const a=acts[s.skillIx];
  if(this.cast(s,st,sx,sy,a)){s.cd.s=a.cd;s.cdMax=a.cd;s.lastSkill=a.name;if(this.fx.length<120)this.fx.push({kind:'cast',sk:a.kind,x:sx,y:sy,w:st.w,h:st.h,r:a.r||st.range,gen:!!a.gen,t:0,dur:1.1});this.emit({type:'skill',ship:s.id,name:a.name,who:a.who,gen:a.gen||null,kind:a.kind});}else s.cd.s=.6;
 }
 skillsOf(s){const out=[];const gen=this.crewOf(s).find(u=>u.gen);if(gen)out.push({...GENERALS[gen.gen].active,gen:gen.gen});const sa=(SHIP_SKILL[s.type]||{}).active;if(sa)out.push(sa);return out;}
 cast(s,st,sx,sy,a){
  const P=a.useRam?st.ram||this.power(st):this.power(st),list=this.inRange(s,st.range+.5);
  const strongest=()=>list.reduce((b,e)=>!b||e.hp>b.hp?e:b,null);
  switch(a.kind){
   case 'crane':{if(!list.length&&!this.enemies.length)return false;for(const o of this.ships){o.cd.a=0;o.cd.c=0;}this.buffs.crane=a.secs;this.fx.push({kind:'ring',x:sx,y:sy,r:6,t:0,dur:1,color:'#ffd66b'});return true;}
   case 'focus':{if(!list.length)return false;let ts=[...list].sort((x,y)=>(a.boss?(ETYPES[y.type].boss?1:0)-(ETYPES[x.type].boss?1:0):0)||y.hp-x.hp).slice(0,a.n);
    for(const e of ts){this.hurt(e,P*a.mult,s.id);if(a.stun)e.stun=Math.max(e.stun,ETYPES[e.type].boss?a.stun/2:a.stun);if(a.knock)this.knock(e,a.knock);this.fx.push({kind:'boom',x:e.x,y:e.y,r:.6,t:0,dur:.45});this.fx.push({kind:'beam',x:sx,y:sy,tx:e.x,ty:e.y,t:0,dur:.5});}return true;}
   case 'blast':{const t=strongest();if(!t)return false;this.fx.push({kind:'mark',x:t.x,y:t.y,r:a.r,sx,sy,t:0,dur:.9,fire:!!a.fire,stun:!!a.stun});this.aoe(t.x,t.y,a.r,P*a.mult,s.id,a);if(a.fire)this.zones.push({kind:'fire',x:t.x,y:t.y,r:a.r*.8,t:a.fire,dps:P*.4,ship:s.id});return true;}
   case 'nova':{if(!list.length)return false;this.aoe(sx,sy,a.r+Math.max(st.w,st.h)/2,P*a.mult,s.id,a);if(a.fire)this.zones.push({kind:'fire',x:sx,y:sy,r:a.r,t:a.fire,dps:P*.3,ship:s.id});return true;}
   case 'barrage':{if(!list.length)return false;for(let i=0;i<a.n;i++){const t=list[Math.floor(this.rand()*list.length)];this.shots.push({kind:'ball',x:sx+(this.rand()-.5),y:sy,target:t.id,dmg:P*a.mult,splash:.9,ship:s.id,speed:6+i*.3});}return true;}
   case 'charge':{const ahead=this.enemies.filter(e=>!e.gone&&e.y>=0&&e.y<sy&&sy-e.y<=a.cells+1&&Math.abs(e.x-sx)<=1.3);if(!ahead.length)return false;for(const e of ahead){this.hurt(e,P*a.mult,s.id);this.knock(e,1.5);e.stun=Math.max(e.stun,.8);}if(a.fire)this.zones.push({kind:'fire',x:sx,y:sy-a.cells/2,r:1.2,t:a.fire,dps:P*.3,ship:s.id});this.fx.push({kind:'charge',x:sx,y:sy,len:a.cells,t:0,dur:.6});return true;}
   case 'knock':{if(!list.length)return false;for(const e of list)this.knock(e,a.cells);this.fx.push({kind:'ring',x:sx,y:sy,r:st.range,t:0,dur:.9,color:'#7fd8ff'});return true;}
   case 'bind':{const t=strongest();if(!t)return false;for(const e of this.enemies)if(!e.gone&&Math.hypot(e.x-t.x,e.y-t.y)<=a.r)e.bind=Math.max(e.bind,ETYPES[e.type].boss?a.secs:a.secs);this.fx.push({kind:'chain',x:t.x,y:t.y,r:a.r,t:0,dur:a.secs});return true;}
   case 'zone':{const t=strongest();if(!t)return false;this.fx.push({kind:'mark',x:t.x,y:t.y,r:1.3,sx,sy,t:0,dur:.9,fire:true});this.zones.push({kind:'fire',x:t.x,y:t.y,r:1.3,t:a.secs,dps:P*a.mult*.5,slow:a.slow?.3:0,ship:s.id});return true;}
   case 'shield':{if(!list.length)return false;for(const o of this.ships){const [w,h]=this.dims(o);if(o===s||rectDist(sx,sy,o.c,o.r,w,h)<=a.r){o.shield=a.dr;o.shieldT=a.secs;}}this.fx.push({kind:'ring',x:sx,y:sy,r:a.r+1,t:0,dur:.8,color:'#9fe8ff'});return true;}
   case 'haste':{if(!list.length)return false;for(const o of this.ships){const [w,h]=this.dims(o);if(rectDist(sx,sy,o.c,o.r,w,h)<=a.r){o.haste=a.pct;o.hasteT=a.secs;}}this.fx.push({kind:'ring',x:sx,y:sy,r:a.r,t:0,dur:.8,color:'#ffe08a'});return true;}
   case 'healAll':case 'healNear':case 'healLow':{let ts=this.ships.filter(o=>!o.down&&o.hp<this.shipStats(o).maxHp);if(a.kind==='healNear')ts=ts.filter(o=>{const [w,h]=this.dims(o);return rectDist(sx,sy,o.c,o.r,w,h)<=a.r;});if(a.kind==='healLow')ts=ts.sort((x,y)=>x.hp/this.shipStats(x).maxHp-y.hp/this.shipStats(y).maxHp).slice(0,1);
    if(!ts.length)return false;for(const o of ts){const m=this.shipStats(o).maxHp;o.hp=Math.min(m,o.hp+m*a.pct);const [cx,cy]=this.shipCenter(o);this.fx.push({kind:'heal',x:cx,y:cy,t:0,dur:.8});}return true;}
  }
  return false;
 }
 aoe(x,y,r,dmg,shipId,a={}){this.fx.push({kind:'boom',x,y,r,t:0,dur:.5});for(const e of this.enemies){if(e.gone||Math.hypot(e.x-x,e.y-y)>r)continue;this.hurt(e,dmg,shipId);if(a.stun)e.stun=Math.max(e.stun,ETYPES[e.type].boss?a.stun/2:a.stun);if(a.slow){e.slow=Math.max(e.slow,a.slow);e.slowAmt=Math.max(e.slowAmt,.3);}}}
 knock(e,cells){const boss=ETYPES[e.type].boss;const k=boss?cells/2:cells;let r=Math.max(0,Math.floor(e.y-k));let c=Math.floor(e.x);for(let tries=0;tries<4&&(this.island[r]?.[c]||this.shipAt(c,r));tries++)r=Math.max(0,r-1);if(this.island[r]?.[c]||this.shipAt(c,r))return;e.y=Math.min(e.y,r+.5);e.tr=r;e.tc=c;e.x=c+.5;}
 islandsAct(dt){
  for(const u of this.units){if(!u.isl)continue;const [c,r]=u.isl,x=c+.5,y=r+.5,g=u.grade;
   if(u.line==='wood'||u.line==='miner'||u.line==='merchant'){const k=u.line==='wood'?'wood':u.line==='miner'?'iron':'coin';this.prodAcc[k]+=.35*Math.pow(g+1,1.3)*dt;if(this.prodAcc[k]>=5){const n=Math.floor(this.prodAcc[k]);this.prodAcc[k]-=n;this.res[k]+=n;this.fx.push({kind:'res',x,y:y-.6,t:0,dur:.9,res:k,n});}continue;}
   u.cd=(u.cd||0)-dt;if(u.cd>0)continue;
   const melee=u.line==='spear',range=melee?1.3:2.8,dmg=(melee?15:12)*Math.pow(g+1,1.6);
   let t=null,bd=range;for(const e of this.enemies){if(e.gone||e.y<0)continue;const d=Math.hypot(e.x-x,e.y-y);if(d<=bd){bd=d;t=e;}}
   if(!t){u.cd=.15;continue;}u.cd=melee?1:1.2;
   if(melee){this.hurt(t,dmg,0);this.fx.push({kind:'hit',x:t.x,y:t.y,t:0,dur:.25});}else this.shots.push({kind:'arrow',x,y,target:t.id,dmg,ship:0,speed:9});
  }
 }
 enemiesAct(dt){
  for(const e of this.enemies){
   if(e.y<0||e.stun>0)continue;const T=ETYPES[e.type];e.cd-=dt;if(e.cd>0)continue;
   let best=null,bd=T.range;for(const s of this.ships){if(s.down)continue;const d=this.distTo(e,s);if(d<=bd){bd=d;best=s;}}
   if(!best){e.cd=.2;continue;}e.cd=T.cd;
   const dmg=T.dmg*Math.pow(1.06,this.wave-1)*this.S.hp;
   this.shots.push({kind:T.boss||e.type==='heavy'?'eball':'earrow',x:e.x,y:e.y,ship:best.id,dmg,speed:T.boss?6:8});
  }
 }
 updateShots(dt){
  const keep=[];
  for(const sh of this.shots){
   let tx,ty,tgt=null;
   if(sh.kind==='earrow'||sh.kind==='eball'){tgt=this.ships.find(s=>s.id===sh.ship);if(!tgt)continue;[tx,ty]=this.shipCenter(tgt);}
   else{tgt=this.enemies.find(e=>e.id===sh.target&&!e.gone&&e.hp>0);if(!tgt){if(sh.kind==='ball'&&sh.lx!==undefined){tx=sh.lx;ty=sh.ly;}else continue;}else{tx=tgt.x;ty=tgt.y;sh.lx=tx;sh.ly=ty;}}
   const dx=tx-sh.x,dy=ty-sh.y,d=Math.hypot(dx,dy),mv=sh.speed*dt;sh.ang=Math.atan2(dy,dx);
   if(d>mv&&d>.15){sh.x+=dx/d*mv;sh.y+=dy/d*mv;keep.push(sh);continue;}
   if(sh.kind==='arrow'){if(tgt)this.hurt(tgt,sh.dmg,sh.ship);}
   else if(sh.kind==='ball'){this.fx.push({kind:'boom',x:tx,y:ty,r:sh.splash,t:0,dur:.45});for(const e of this.enemies)if(!e.gone&&e.hp>0&&Math.hypot(e.x-tx,e.y-ty)<=sh.splash)this.hurt(e,sh.dmg*(e===tgt?1:.7),sh.ship);if(sh.fire)this.zones.push({kind:'fire',x:tx,y:ty,r:.9,t:3,dps:sh.dmg*.15,ship:sh.ship});}
   else this.hurtShip(tgt,sh.dmg,sh.kind==='eball');
  }
  this.shots=keep;
 }
 hurt(e,dmg,shipId,dot){
  if(e.gone||e.hp<=0)return;const T=ETYPES[e.type];e.hp-=dmg*(1-T.armor);
  if(!dot)this.fx.push({kind:'hit',x:e.x+(this.rand()-.5)*.3,y:e.y+(this.rand()-.5)*.3,t:0,dur:.25});
  if(e.hp<=0){
   e.gone=true;this.kills++;const s=this.ships.find(x=>x.id===shipId),loot=s?this.shipStats(s).loot:0;
   const k=RES[Math.floor(this.rand()*3)],n=this.gain(k,T.loot*Math.pow(1.05,this.wave-1)*(1+loot));this.score+=T.score;if(s)s.kills++;
   this.fx.push({kind:'sink',x:e.x,y:e.y,t:0,dur:1.1,type:e.type});this.fx.push({kind:'res',x:e.x,y:e.y,t:0,dur:.9,res:k,n});
   this.emit({type:'kill',enemy:e.type,res:k,n,boss:!!T.boss});
  }
 }
 hurtShip(s,dmg,big){
  if(s.down)return;const st=this.shipStats(s);let d=dmg*100/(100+st.def)*(1-st.dr);if(s.shieldT>0)d*=1-s.shield;s.hp-=d;s.flash=.15;
  const [cx,cy]=this.shipCenter(s);this.fx.push({kind:big?'boom':'hit',x:cx+(this.rand()-.5)*st.w*.6,y:cy+(this.rand()-.5)*st.h*.6,r:.4,t:0,dur:.3});
  if(s.hp<=0){const sk=SHIP_SKILL[s.type];if(sk&&sk.revive&&!s.revived){s.revived=1;s.hp=st.maxHp*sk.revive;this.emit({type:'revive',id:s.id});return;}s.hp=0;s.down=true;s.sail=null;this.emit({type:'shipDown',id:s.id,name:st.name});}
 }
 summary(){return{wave:this.wave,waves:this.WAVES,cleared:this.phase==='won'?this.WAVES:Math.max(0,this.wave-(this.phase==='lost'?1:0)),score:this.score,kills:this.kills,leaks:this.leaks,people:this.people,ships:this.ships.length,won:this.phase==='won',stage:this.S.id,stageName:this.S.name,lostBy:this.lostBy||null};}
}

return{COLS,ROWS,MID,MAX_SHIPS,MAX_PART,PEOPLE,RES,RES_NAME,PARTS,PART_INFO,SIZE,CREW,SHIPS,SHIP_SKILL,GRADES,GRADE_P,RECRUIT_COST,LINES,LINE_IDS,UNIT_BY_NAME,GENERALS,STAGES,ETYPES,NavyGame,waveDef,shipCost,partCostOf,parseBonus,rectDist,rng};
});
