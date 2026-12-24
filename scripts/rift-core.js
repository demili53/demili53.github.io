'use strict';
// 던전엔드레곤 (formerly 균열의 검) — pure game rules. No DOM, no canvas: the renderer reads state and drains `events`.
const RIFT_FLOOR={left:40,right:920,top:290,bottom:505};
const RIFT_HEROES={
 blade:{name:'검사',title:'균열의 검사',role:'근접 · 연속 베기',desc:'세 번째 베기로 적을 띄우고, 회전베기로 포위를 뚫습니다.',color:'#7fe6d3',hp:190,mp:100,speed:235,atk:23,
  basic:[{dur:.28,at:.11,kind:'melee',range:105,width:42,mult:1,kb:70},{dur:.28,at:.11,kind:'melee',range:105,width:42,mult:1.15,kb:70},{dur:.44,at:.17,kind:'melee',range:125,width:48,mult:2,kb:180,launch:470,heavy:true}],
  skill:{name:'회전베기',cost:30,cd:2.4,dur:.52,hits:[{at:.16,kind:'ring',rx:135,ry:58,mult:1.5,kb:120},{at:.34,kind:'ring',rx:145,ry:62,mult:1.7,kb:190,launch:380,heavy:true}]},
  ult:{name:'균열참',dur:.95,hits:[{at:.25,kind:'lane',range:620,width:70,mult:2.6,kb:60},{at:.5,kind:'lane',range:620,width:70,mult:2.6,kb:60},{at:.75,kind:'lane',range:640,width:80,mult:4,kb:260,launch:560,heavy:true}]}},
 arcanist:{name:'마법사',title:'별빛 마법사',role:'원거리 · 빙결 제어',desc:'마력탄으로 거리를 벌리고, 서리 폭발로 적을 얼립니다.',color:'#b9a2ff',hp:120,mp:140,speed:215,atk:18,
  basic:[{dur:.3,at:.12,kind:'shot',speed:640,mult:1.1,r:11,shot:'bolt'},{dur:.3,at:.12,kind:'shot',speed:640,mult:1.2,r:11,shot:'bolt'},{dur:.46,at:.2,kind:'shot',speed:560,mult:2.1,r:18,shot:'orb',pierce:3,kb:150,heavy:true}],
  skill:{name:'서리 폭발',cost:34,cd:3,dur:.5,hits:[{at:.22,kind:'ring',rx:175,ry:78,mult:2.1,kb:90,freeze:1.8,heavy:true}]},
  ult:{name:'유성우',dur:1,hits:[{at:.2,kind:'meteors',count:7,r:80,mult:3.3}]}},
 ranger:{name:'궁수',title:'바람 궁수',role:'원거리 · 관통 사격',desc:'가장 빠른 영웅. 관통 화살로 일렬의 적을 꿰뚫습니다.',color:'#a6eb8f',hp:130,mp:110,speed:255,atk:16,
  basic:[{dur:.24,at:.09,kind:'shot',speed:980,mult:1,r:8,shot:'arrow'},{dur:.24,at:.09,kind:'shot',speed:980,mult:1.05,r:8,shot:'arrow'},{dur:.4,at:.15,kind:'fan',count:3,spread:.14,speed:980,mult:1.1,r:8,shot:'arrow',heavy:true}],
  skill:{name:'관통 사격',cost:26,cd:2.1,dur:.48,hits:[{at:.24,kind:'shot',speed:1250,mult:3,r:14,shot:'lance',pierce:99,kb:200,heavy:true}]},
  ult:{name:'화살비',dur:1.15,hits:[{at:.15,kind:'rain',width:430,duration:1.6,ticks:9,mult:1.15}]}}
};
// Three weapons per hero. Each changes the basic combo and adds an element; level 3 awakens a weapon trait, level 6 is legendary.
const RIFT_ELEMENTS={
 rift:{name:'균열',color:'#7fe6d3',desc:'기본 공격 균열 게이지 +40%'},
 fire:{name:'화염',color:'#ff8a3a',desc:'화상: 2.5초 동안 지속 피해'},
 ice:{name:'냉기',color:'#9fe2ff',desc:'냉기 5중첩 시 빙결'},
 shock:{name:'번개',color:'#ffe66a',desc:'30% 확률로 옆의 적에게 전이'},
 poison:{name:'맹독',color:'#9dff6a',desc:'중독이 최대 6중첩까지 쌓임'},
 arcane:{name:'비전',color:'#b9a2ff',desc:'적중마다 마력 회복'},
 wind:{name:'바람',color:'#c8ffe0',desc:'넉백 +50% · 관통 +1'}
};
// Where shots leave each character, measured on the FLUX art (art.json anchors, game units = image px / 2).
// [forward from the feet, height above the floor]. Shots then ease down toward body height (zTo) while flying.
const RIFT_MUZZLE={
 hero:{'blade-steel':[66,62],'blade-ember':[66,62],'blade-twin':[66,62],'arcanist-star':[62,71],'arcanist-frost':[66,73],'arcanist-storm':[48,75],'ranger-long':[68,94],'ranger-venom':[68,94],'ranger-blaze':[62,90]},
 enemy:{archer:[45,68],shaman:[25,87],imp:[26,53]},
 boss:{dragon:[94,130],treant:[92,140],witch:[4,185]},
 shotZ:54
};
const RIFT_WEAPON_MAX=6;
const RIFT_WEAPONS={
 blade:[
  {id:'steel',name:'균열 장검',elem:'rift',art:'sword',desc:'균형 잡힌 3연 베기.',awaken:'세 번째 베기가 검기를 날립니다.',
   basic:RIFT_HEROES.blade.basic},
  {id:'ember',name:'화염 대검',elem:'fire',art:'flamesword',desc:'느리지만 넓고 묵직한 베기.',awaken:'강타가 화염 폭발을 일으킵니다.',
   basic:[{dur:.36,at:.15,kind:'melee',range:120,width:50,mult:1.35,kb:110},{dur:.36,at:.15,kind:'melee',range:120,width:50,mult:1.5,kb:110},{dur:.56,at:.24,kind:'melee',range:145,width:58,mult:2.7,kb:240,launch:520,heavy:true}]},
  {id:'twin',name:'뇌명 쌍검',elem:'shock',art:'dagger',desc:'아주 빠른 연속 찌르기. 마지막은 2연타.',awaken:'모든 공격이 번개를 두 번 전이합니다.',
   basic:[{dur:.2,at:.07,kind:'melee',range:92,width:40,mult:.78,kb:40},{dur:.2,at:.07,kind:'melee',range:92,width:40,mult:.84,kb:40},{dur:.38,hits:[{at:.08,kind:'melee',range:100,width:44,mult:.9,kb:60},{at:.2,kind:'melee',range:112,width:46,mult:1.35,kb:170,launch:430,heavy:true}]}]}
 ],
 arcanist:[
  {id:'star',name:'별빛 지팡이',elem:'arcane',art:'staff',desc:'마력탄 두 발 뒤 관통 구체.',awaken:'구체가 적을 추적하고 터집니다.',
   basic:RIFT_HEROES.arcanist.basic},
  {id:'frost',name:'서리 지팡이',elem:'ice',art:'icestaff',desc:'얼음 파편을 흩뿌리고 서리 폭발이 더 오래 얼립니다.',awaken:'얼거나 냉기에 걸린 적이 30% 더 아파합니다.',
   basic:[{dur:.3,at:.12,kind:'fan',count:2,spread:.12,speed:700,mult:.72,r:9,shot:'ice'},{dur:.3,at:.12,kind:'fan',count:2,spread:.12,speed:700,mult:.76,r:9,shot:'ice'},{dur:.46,at:.2,kind:'shot',speed:520,mult:1.9,r:20,shot:'iceorb',pierce:3,kb:100,heavy:true}],
   skill:{freeze:2.6}},
  {id:'storm',name:'뇌전 홀',elem:'shock',art:'stormrod',desc:'가장 가까운 적에게 번개가 바로 꽂힙니다.',awaken:'번개가 한 명 더 튑니다.',
   basic:[{dur:.3,at:.12,kind:'zap',range:400,mult:1.05,jumps:0,kb:40},{dur:.3,at:.12,kind:'zap',range:400,mult:1.1,jumps:1,kb:40},{dur:.48,at:.22,kind:'zap',range:440,mult:1.55,jumps:2,kb:130,heavy:true}]}
 ],
 ranger:[
  {id:'long',name:'바람 장궁',elem:'wind',art:'bow',desc:'멀리 날아가 밀쳐내는 화살.',awaken:'세 번째 사격이 화살 다섯 발이 됩니다.',
   basic:RIFT_HEROES.ranger.basic},
  {id:'venom',name:'독사 단궁',elem:'poison',art:'venombow',desc:'빠른 독화살로 중독을 쌓습니다.',awaken:'중독된 적이 쓰러지면 독이 퍼집니다.',
   basic:[{dur:.22,at:.08,kind:'shot',speed:900,mult:.85,r:8,shot:'venom'},{dur:.22,at:.08,kind:'shot',speed:900,mult:.88,r:8,shot:'venom'},{dur:.4,at:.15,kind:'fan',count:3,spread:.2,speed:900,mult:.9,r:8,shot:'venom',heavy:true}]},
  {id:'blaze',name:'화염 석궁',elem:'fire',art:'crossbow',desc:'느린 폭발 화살. 맞은 곳 주변까지 태웁니다.',awaken:'폭발 범위 +50% · 폭발 피해 80%.',
   basic:[{dur:.34,at:.14,kind:'shot',speed:820,mult:1.3,r:10,shot:'firebolt',splash:70},{dur:.34,at:.14,kind:'shot',speed:820,mult:1.35,r:10,shot:'firebolt',splash:70},{dur:.5,at:.2,kind:'shot',speed:760,mult:2.3,r:14,shot:'firebolt',splash:115,kb:180,heavy:true}]}
 ]
};
const RIFT_WEAPON_LEVELS=['','기본','피해 +10%','각성 · 피해 +10%','피해 +10%','속성 효과 ×1.5 · 피해 +10%','전설 · 궁극기 +30% · 피해 +10%'];
const RIFT_ENEMIES={
 grunt:{name:'균열 병사',hp:105,speed:105,dmg:16,range:78,wind:.5,cd:1.35,score:100},
 archer:{name:'그림자 궁수',hp:78,speed:92,dmg:14,range:440,wind:.72,cd:2.1,score:120,ranged:true},
 brute:{name:'철갑 거인',hp:320,speed:66,dmg:30,range:120,wind:.85,cd:2.4,score:220,armor:true},
 wraith:{name:'망령',hp:95,speed:130,dmg:19,range:330,wind:.6,cd:2.3,score:150,float:true,dasher:true},
 imp:{name:'불씨 임프',hp:62,speed:120,dmg:15,range:380,wind:.85,cd:2.5,score:110,ranged:true,float:true},
 shaman:{name:'해골 주술사',hp:125,speed:80,dmg:12,range:320,wind:1,cd:3.4,score:220,ranged:true},
 slime:{name:'균열 점액',hp:150,speed:72,dmg:18,range:74,wind:.55,cd:1.6,score:90},
 hound:{name:'그림자 사냥개',hp:82,speed:175,dmg:15,range:250,wind:.45,cd:1.9,score:120,dasher:true}
};
// Elite enemies (region 2+) carry one affix; they are bigger, glow gold and heal the player a little when killed.
const RIFT_AFFIXES={
 swift:{name:'신속',color:'#9fe8ff',desc:'빠르게 움직이고 자주 공격'},
 iron:{name:'강철',color:'#c8d0e0',desc:'받는 피해 −30%, 강타에만 밀림'},
 volatile:{name:'폭발',color:'#ff8a3a',desc:'쓰러지면 폭발'},
 vampiric:{name:'흡혈',color:'#ff5a7a',desc:'공격이 맞으면 체력 회복'}
};
const RIFT_BOSSES=[
 {id:'warden',name:'철갑 수문장',hp:1700,speed:85,dmg:26,cd:1.7,patterns:['slam','charge','quake'],rage:['ripple'],color:'#f1b46a'},
 {id:'treant',name:'고목 수호자',hp:2300,speed:60,dmg:26,cd:1.7,patterns:['erupt','volley','slam','summon'],rage:['thorns'],color:'#9be07a'},
 {id:'witch',name:'서리 마녀',hp:2800,speed:100,dmg:28,cd:1.6,patterns:['beam','erupt','nova','volley'],rage:['blizzard'],color:'#9fe2ff'},
 {id:'knight',name:'화염 기사',hp:3400,speed:110,dmg:31,cd:1.5,patterns:['charge','slam','beam','erupt'],rage:['meteor'],color:'#ff9a5c'},
 {id:'dragon',name:'심연의 용',hp:4600,speed:72,dmg:34,cd:1.45,patterns:['breath','tail','fireball','wing','dive'],rage:['inferno','summon'],color:'#ff6a4a'}
];
const RIFT_REGIONS=[
 {name:'잿빛 성문',sub:'THE ASHEN GATE',color:'#e9b77d',fights:[['grunt','grunt','hound','grunt'],['grunt','slime','archer','grunt','archer']]},
 {name:'이끼 숲',sub:'MOSSWOOD',color:'#9be07a',fights:[['slime','archer','hound','grunt','slime'],['brute','grunt','hound','wraith','archer']]},
 {name:'서리 동굴',sub:'FROST HOLLOW',color:'#9fe2ff',fights:[['wraith','imp','archer','slime','grunt','hound'],['brute','shaman','wraith','grunt','imp']]},
 {name:'화염 제단',sub:'EMBER ALTAR',color:'#ff9a5c',fights:[['brute','imp','shaman','hound','grunt','archer'],['brute','slime','wraith','imp','shaman','hound']]},
 {name:'용의 둥지',sub:"THE DRAGON'S END",color:'#ff6a4a',fights:[['brute','hound','imp','wraith','shaman','archer','hound'],['brute','brute','shaman','imp','wraith','hound','slime']]}
];
const RIFT_BLESSINGS=[
 {id:'edge',name:'예리한 칼날',desc:'모든 피해 +15%',max:3,icon:'⚔'},
 {id:'swift',name:'질풍',desc:'이동 속도 +12% · 대시 대기 −0.15초',max:2,icon:'➶'},
 {id:'leech',name:'피의 맹약',desc:'준 피해의 3%만큼 체력 회복',max:3,icon:'♥'},
 {id:'flow',name:'마력의 샘',desc:'마력 회복 +45%',max:2,icon:'✦'},
 {id:'resonance',name:'균열 공명',desc:'균열 게이지 충전 +35%',max:2,icon:'◈'},
 {id:'guard',name:'강철 피부',desc:'받는 피해 −12%',max:3,icon:'⛨'},
 {id:'execute',name:'처형자',desc:'체력 30% 이하의 적에게 피해 +40%',max:2,icon:'✖'},
 {id:'afterimage',name:'잔상',desc:'대시로 통과한 적에게 공격력의 80% 피해',max:2,icon:'≋'},
 {id:'chain',name:'연쇄 번개',desc:'기본 공격 4회마다 주변 적 2명에게 번개',max:2,icon:'ϟ'},
 {id:'vigor',name:'생명력',desc:'최대 체력 +25 · 즉시 25 회복',max:3,icon:'✚'},
 {id:'riposte',name:'반격의 호흡',desc:'완벽 회피 후 다음 공격 피해 2배',max:1,icon:'↺'},
 {id:'artistry',name:'기술 연마',desc:'기술 마력 −20% · 기술 피해 +20%',max:2,icon:'✧'}
];
const RIFT_DASH={time:.2,speed:760,inv:.3,cd:.72,perfect:.2};
const clampN=(v,a,b)=>Math.max(a,Math.min(b,v));

class RiftGame{
 constructor(heroId='blade',random=Math.random,weaponId){
  this.random=typeof random==='function'?random:Math.random;
  this.state='ready';this.setHero(Object.hasOwn(RIFT_HEROES,heroId)?heroId:'blade',weaponId);
 }
 setWeapon(id){
  if(this.state!=='ready')return false;const w=RIFT_WEAPONS[this.heroId].find(x=>x.id===id);if(!w)return false;
  this.weapon=w;this.weaponId=w.id;return true;
 }
 setHero(id,weaponId){
  if(this.state!=='ready'||!Object.hasOwn(RIFT_HEROES,id))return false;
  const h=RIFT_HEROES[id];this.heroId=id;this.hero=h;this.weapon=RIFT_WEAPONS[id][0];this.weaponId=this.weapon.id;if(weaponId)this.setWeapon(weaponId);this.wlv=1;
  this.region=0;this.fight=0;this.time=0;this.score=0;this.kills=0;this.combo=0;this.comboT=0;this.maxCombo=0;this.perfects=0;this.damageTaken=0;this.fightDamage=0;
  this.blessings={};this.offers=[];this.enemies=[];this.hazards=[];this.shots=[];this.blasts=[];this.rains=[];this.queue=[];this.events=[];
  this.hitstop=0;this.slow=0;this.clearT=0;this.serial=0;this.basicCount=0;
  this.player=RiftGame.newPlayer(h);this.squad=null;this._cur=null;
  return true;
 }
 static newPlayer(h){return{x:220,y:400,z:0,vz:0,vx:0,face:1,hp:h.hp,maxHp:h.hp,mp:h.mp,maxMp:h.mp,rift:0,inv:0,hurt:0,dash:0,dashCd:0,dashStart:-9,perfectUsed:true,riposte:false,skillCd:0,act:null,step:0,stepT:0,buffer:null,moving:false,dashHits:[],down:false};}

 // ---------- co-op squad ----------
 // Solo play keeps squad=null and nothing below changes it. In co-op every hero has its own context (player, hero,
 // weapon, weapon level); the rules run unchanged with `this.player`/`this.hero`/... swapped to the acting hero.
 addAlly(heroId,weaponId,name=''){
  if(this.state!=='ready')return -1;
  if(!this.squad){this.squad=[{pid:0,name:'',input:{},player:this.player,heroId:this.heroId,hero:this.hero,weapon:this.weapon,weaponId:this.weaponId,wlv:this.wlv,basicCount:this.basicCount}];this._cur=this.squad[0];}
  const id=Object.hasOwn(RIFT_HEROES,heroId)?heroId:'blade',h=RIFT_HEROES[id],w=RIFT_WEAPONS[id].find(x=>x.id===weaponId)||RIFT_WEAPONS[id][0];
  const c={pid:this.squad.length,name,input:{},player:RiftGame.newPlayer(h),heroId:id,hero:h,weapon:w,weaponId:w.id,wlv:1,basicCount:0};
  this.squad.push(c);return c.pid;
 }
 _swap(c){const o=this._cur;if(o){o.wlv=this.wlv;o.basicCount=this.basicCount;}this._cur=c;this.player=c.player;this.heroId=c.heroId;this.hero=c.hero;this.weapon=c.weapon;this.weaponId=c.weaponId;this.wlv=c.wlv;this.basicCount=c.basicCount;}
 as(c,fn){if(!this.squad||!c||c===this._cur)return fn();const prev=this._cur;this._swap(c);try{return fn();}finally{this._swap(prev);}}
 ctxOf(pid){return this.squad?this.squad[pid]||this.squad[0]:null;}
 get pid(){return this._cur?this._cur.pid:0;}
 /** run fn once for every hero still standing, with that hero as `this.player` */
 eachHero(fn){if(!this.squad)return fn();for(const c of this.squad)if(!c.player.down&&!c.gone)this.as(c,fn);}
 eachAll(fn){if(!this.squad)return fn();for(const c of this.squad)this.as(c,fn);}
 targetFor(e){let best=null,bd=1e9;for(const c of this.squad){const p=c.player;if(p.down||c.gone)continue;const d=Math.abs(p.x-e.x)+Math.abs(p.y-e.y)*1.6;if(d<bd){bd=d;best=c;}}return best||this.squad[0];}
 /** a co-op partner's button press (attack/skill/ult/dash) */
 actAs(pid,kind,face){const c=this.ctxOf(pid);if(!c||c.player.down||c.gone)return false;return this.as(c,()=>{if(kind==='dash'){if(face===1||face===-1)this.player.face=face;return this.dashMove();}return kind==='attack'?this.attack():kind==='skill'?this.skill():kind==='ult'?this.ultimate():false;});}
 setAllyInput(pid,input){const c=this.ctxOf(pid);if(c&&pid>0)c.input=input||{};}
 dropAlly(pid){const c=this.ctxOf(pid);if(!c||pid===0)return;c.gone=true;c.player.down=true;this.checkWipe();}
 checkWipe(){if(this.state!=='playing')return;if(this.squad.every(c=>c.player.down||c.gone)){this.state='lost';this.emit('defeat',{});}}

 rank(id){return this.blessings[id]||0;}
 get damageMult(){return 1+.15*this.rank('edge');}
 get speed(){return this.hero.speed*(1+.12*this.rank('swift'));}
 get dashCooldown(){return RIFT_DASH.cd-.15*this.rank('swift');}
 get mpRegen(){return 9*(1+.45*this.rank('flow'));}
 get guard(){return Math.min(.6,.12*this.rank('guard'));}
 get skillCost(){return Math.round(this.hero.skill.cost*(1-.2*this.rank('artistry')));}
 get weaponMult(){return 1+.1*(this.wlv-1);}
 get awakened(){return this.wlv>=3;}
 get legendary(){return this.wlv>=RIFT_WEAPON_MAX;}
 get elemPower(){return this.wlv>=5?1.5:1;}
 get elem(){return this.weapon.elem;}
 get skillDef(){const m=this.weapon.skill;if(!m)return this.hero.skill;return{...this.hero.skill,hits:this.hero.skill.hits.map(h=>({...h,...m}))};}
 upgradeWeapon(){if(this.wlv>=RIFT_WEAPON_MAX)return false;this.wlv++;this.emit('forge',{lv:this.wlv,awaken:this.wlv===3,legend:this.wlv===RIFT_WEAPON_MAX,x:this.player.x,y:this.player.y,pid:this.pid,weapon:this.weapon.id,elem:this.weapon.elem});return true;}
 get regionData(){return RIFT_REGIONS[this.region];}
 get isBossFight(){return this.fight===2;}
 get enemyScale(){const n=this.squad?this.squad.length:1;return{hp:(1+this.region*.66)*(1+.65*(n-1)),dmg:1+this.region*.36};}
 get alive(){return this.enemies.filter(e=>!e.dead);}
 emit(type,data={}){this.events.push({type,...data});if(this.events.length>300)this.events.splice(0,this.events.length-300);}
 drainEvents(){const e=this.events;this.events=[];return e;}

 start(){if(this.state!=='ready')return false;this.state='playing';this.beginFight();return true;}
 pause(){if(this.state==='playing'){this.state='paused';return true;}if(this.state==='paused'){this.state='playing';return true;}return false;}
 beginFight(){
  this.enemies=[];this.hazards=[];this.shots=[];this.blasts=[];this.rains=[];this.queue=[];this.clearT=0;this.fightDamage=0;
  const p=this.player;p.x=200;p.y=400;p.z=0;p.vz=0;p.act=null;p.buffer=null;
  if(this.squad)this.squad.forEach((c,i)=>{const q=c.player;q.x=200-(i%2)*60;q.y=[400,340,460,370][i]||400;q.z=0;q.vz=0;q.act=null;q.buffer=null;q.dash=0;q.hurt=0;if(q.down&&!c.gone){q.down=false;q.hp=Math.round(q.maxHp*.4);q.inv=1.5;this.emit('revive',{x:q.x,y:q.y,pid:c.pid});}});
  if(this.isBossFight){
   const b=RIFT_BOSSES[this.region],s=this.enemyScale;
   this.enemies.push(this.makeEnemy('boss',{x:780,y:390,hp:Math.round(b.hp*(1+this.region*.08)*(this.squad?1+.7*(this.squad.length-1):1)),boss:b,dmgMult:s.dmg}));
   this.emit('boss',{name:b.name});
  }else{
   const roster=this.regionData.fights[this.fight],list=[...roster,...roster.slice(0,Math.ceil(roster.length/2))];const eliteRate=this.region>=2?.1+.05*this.region:this.region===1&&this.fight===1?.12:0;let forced=this.region>=1&&this.fight===1?Math.floor(list.length*.6):-1;
   list.forEach((type,i)=>this.queue.push({type,delay:.35+i*(i<3?.45:1.1),side:i%3===2?-1:1,elite:i===forced||i>2&&this.random()<eliteRate}));
   this.emit('fight',{region:this.region,fight:this.fight});
  }
 }
 makeEnemy(type,o={}){
  const d=type==='boss'?o.boss:RIFT_ENEMIES[type],s=this.enemyScale,affix=o.elite?Object.keys(RIFT_AFFIXES)[Math.floor(this.random()*4)]:null;
  const hp=o.hp||Math.round(d.hp*s.hp*(o.small?.4:1)*(affix?2.3:1));
  return{id:++this.serial,type,x:o.x??(o.side<0?-40:1000),y:o.y??clampN(300+this.random()*190,RIFT_FLOOR.top+10,RIFT_FLOOR.bottom-10),z:0,vz:0,vx:0,vy:0,face:-1,hp,maxHp:hp,
   dmgMult:(o.dmgMult||s.dmg)*(affix?1.15:1),affix,small:!!o.small,scale:(o.small?.62:1)*(affix?1.22:1),ward:0,wardMax:0,state:'enter',t:0,cd:.6+this.random()*.8,flash:0,stun:0,freeze:0,air:false,dead:false,deadT:0,boss:o.boss||null,enraged:false,pattern:0,dash:null,hitBy:{}};
 }

 // ---------- player actions ----------
 canAct(){const p=this.player;return this.state==='playing'&&p.hurt<=0&&p.dash<=0&&p.z<=0;}
 attack(){return this.tryAction('basic');}
 skill(){return this.tryAction('skill');}
 ultimate(){return this.tryAction('ult');}
 tryAction(kind){
  const p=this.player;if(this.state!=='playing')return false;
  if(p.act&&!this.cancellable(kind)){p.buffer={kind,t:.3};return false;}
  if(p.hurt>0||p.dash>0){p.buffer={kind,t:.3};return false;}
  if(kind==='skill'&&(p.skillCd>0||p.mp<this.skillCost))return false;
  if(kind==='ult'&&p.rift<100)return false;
  let def;
  if(kind==='basic'){if(p.stepT<=0)p.step=0;def=this.weapon.basic[p.step];p.step=(p.step+1)%3;p.stepT=.75;this.basicCount++;}
  else if(kind==='skill'){def=this.skillDef;p.mp-=this.skillCost;p.skillCd=this.hero.skill.cd;}
  else{def=this.hero.ult;p.rift=0;p.inv=Math.max(p.inv,def.dur);}
  // 2026-12-20 태민: 공격할 때 가까운 적 쪽으로 저절로 돌지 않는다. 방향은 이동 입력으로만 바뀐다(연타 중에도 방향키를 누르고 있으면 다음 공격이 그쪽).
  if(Math.abs(p.inX||0)>.15)p.face=p.inX>0?1:-1;
  p.act={kind,step:kind==='basic'?(p.step+2)%3:0,t:0,dur:def.dur,hits:def.hits||[def],fired:0,def};p.buffer=null;
  this.emit('act',{kind,step:p.act.step,hero:this.heroId,pid:this.pid});
  return true;
 }
 cancellable(next){const a=this.player.act;if(!a)return true;if(a.kind==='ult')return false;const last=a.hits[a.hits.length-1];return a.fired>=a.hits.length&&a.t>=last.at+.06&&(next!=='basic'||a.kind==='basic'||a.t>=a.dur*.85);}
 dashMove(){
  const p=this.player;if(this.state!=='playing'||p.dashCd>0||p.hurt>0&&p.hurt>.12||p.act?.kind==='ult')return false;
  p.act=null;p.dash=RIFT_DASH.time;p.dashCd=this.dashCooldown;p.inv=Math.max(p.inv,RIFT_DASH.inv);p.dashStart=this.time;p.perfectUsed=false;p.dashHits=[];p.hurt=0;
  this.emit('dash',{x:p.x,y:p.y,face:p.face,pid:this.pid});return true;
 }
 nearestTarget(maxD,front=false){const p=this.player;let best=null,bd=maxD;for(const e of this.alive){if(e.state==='enter'&&(e.x<0||e.x>960))continue;if(front&&(e.x-p.x)*p.face<-20)continue;const d=Math.abs(e.x-p.x)+Math.abs(e.y-p.y)*1.6;if(d<bd){bd=d;best=e;}}return best;}
fireHit(h){const nb=this.blasts.length,nr=this.rains.length;this._fireHit(h);for(let i=nb;i<this.blasts.length;i++)this.blasts[i].pid??=this.pid;for(let i=nr;i<this.rains.length;i++)this.rains[i].pid??=this.pid;}
 _fireHit(h){
  const p=this.player,w=this.weapon,aw=this.awakened,kind=p.act.kind,skill=kind!=='basic';
  const atk=this.hero.atk*this.damageMult*this.weaponMult,mult=h.mult*(skill?1+.2*this.rank('artistry'):1)*(kind==='ult'&&this.legendary?1.3:1);
  const wind=w.elem==='wind';
  const base={dmg:atk*mult,kb:(h.kb||40)*(wind?1.5:1),launch:h.launch||0,heavy:!!h.heavy,freeze:h.freeze||0,kind,elem:w.elem};
  if(h.kind==='melee'||h.kind==='lane'){
   let n=0,fx=p.x+p.face*h.range*.55;for(const e of this.alive){const dx=(e.x-p.x)*p.face;if(dx>-25&&dx<h.range+(e.boss?45:0)&&Math.abs(e.y-p.y)<h.width+(e.boss?30:0)){this.damageEnemy(e,base);n++;fx=e.x;}}
   this.emit('slash',{x:p.x,y:p.y,face:p.face,range:h.range,kind,step:p.act.step,hit:n>0,elem:w.elem,weapon:w.id,lv:this.wlv});
   if(aw&&kind==='basic'&&h.heavy){
    if(w.id==='steel')this.addShot({x:p.x+p.face*this.muzzle()[0],z:this.muzzle()[1]-4,zTo:44,vx:p.face*820,vy:0,r:22,life:.6,dmg:atk*1.2,kb:90,pierce:99,kind:'wave',skill:'basic',heavy:true});
    if(w.id==='ember'&&n>0)this.blasts.push({x:clampN(fx,40,920),y:p.y,r:95,t:0,max:.01,dmg:atk*1.1,kind:'flame',launch:0,hitKind:'skill',elem:'fire'});
   }
  }else if(h.kind==='ring'){
   for(const e of this.alive)if(((e.x-p.x)/(h.rx+(e.boss?40:0)))**2+((e.y-p.y)/(h.ry+(e.boss?20:0)))**2<=1)this.damageEnemy(e,{...base,dir:Math.sign(e.x-p.x)||p.face});
   this.emit('ring',{x:p.x,y:p.y,rx:h.rx,ry:h.ry,kind:this.heroId,elem:w.elem});
  }else if(h.kind==='shot'||h.kind==='fan'){
   const n=(h.count||1)+(aw&&w.id==='long'&&h.heavy&&kind==='basic'?2:0),spread=h.spread*(n>3?.8:1)||0,[mf,mz]=this.muzzle();
   for(let i=0;i<n;i++){const a=(i-(n-1)/2)*spread;
    const orb=aw&&w.id==='star'&&h.shot==='orb';
    this.addShot({x:p.x+p.face*mf,z:mz,zTo:RIFT_MUZZLE.shotZ,vx:Math.cos(a)*h.speed*p.face,vy:Math.sin(a)*h.speed*.35,r:h.r,dmg:base.dmg,kb:base.kb,heavy:base.heavy,pierce:(h.pierce||1)+(wind?1:0),kind:h.shot,skill:kind,
     splash:orb?80:h.splash?h.splash*(aw&&w.id==='blaze'?1.5:1):0,splashMult:aw&&w.id==='blaze'?.8:.5,homing:orb});}
   this.emit('shoot',{x:p.x,y:p.y,face:p.face,kind:h.shot,elem:w.elem,pid:this.pid,mf,mz});
  }else if(h.kind==='zap'){
   const [mf,mz]=this.muzzle(),pts=[[p.x+p.face*mf,p.y]],hit=[];let from=this.nearestTarget(h.range,true),dmg=base.dmg;
   const jumps=(h.jumps||0)+(aw?1:0);
   if(from){for(let j=0;from&&j<=jumps;j++){hit.push(from.id);pts.push([from.x,from.y-from.z]);this.damageEnemy(from,{...base,dmg,dir:Math.sign(from.x-p.x)||p.face});dmg*=.72;
     const src=from;from=null;let bd=210;for(const e of this.alive){if(hit.includes(e.id))continue;const d=Math.hypot(e.x-src.x,e.y-src.y);if(d<bd){bd=d;from=e;}}}}
   else pts.push([p.x+p.face*h.range*.6,p.y+(this.random()-.5)*30]);
   this.emit('zap',{pts,heavy:!!h.heavy,hit:hit.length>0,z0:mz});
  }else if(h.kind==='meteors'){
   const targets=this.alive.slice().sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x));
   for(let i=0;i<h.count;i++){const t=targets[i%Math.max(1,targets.length)],x=t?t.x+(i>=targets.length?(this.random()-.5)*160:0):p.x+p.face*(120+i*80),y=t?t.y+(i>=targets.length?(this.random()-.5)*60:0):p.y;this.blasts.push({x:clampN(x,40,920),y:clampN(y,RIFT_FLOOR.top,RIFT_FLOOR.bottom),r:h.r,t:.35+i*.12,max:.35+i*.12,dmg:base.dmg,kind:'meteor',launch:380,elem:w.elem});}
  }else if(h.kind==='rain'){
   this.rains.push({x:p.x+p.face*(h.width/2+40),y:p.y,w:h.width,h:150,t:h.duration,max:h.duration,tick:0,interval:h.duration/h.ticks,dmg:base.dmg,elem:w.elem});this.emit('rain',{x:p.x,face:p.face});
  }
 }
 muzzle(){return RIFT_MUZZLE.hero[this.heroId+'-'+(this.weapon?.id||'')]||[30,48];}
 addShot(o){const s={id:++this.serial,pid:this.pid,friendly:true,y:this.player.y,z:48,life:1.1,launch:0,hit:[],pierce:1,elem:this.weapon.elem,...o};this.shots.push(s);return s;}
 applyStatus(e,o){
  const el=o.elem,pw=this.elemPower,atk=this.hero.atk*this.weaponMult;
  if(el==='fire'){e.burn={t:2.5,tick:e.burn?.tick??.5,dps:atk*.42*pw*(o.heavy?1.4:1)};}
  else if(el==='poison'){const st=Math.min(6,(e.poison?.stacks||0)+1);e.poison={t:4,tick:e.poison?.tick??.5,stacks:st,dps:atk*.13*pw};}
  else if(el==='ice'){const need=e.boss?7:5,st=(e.chill?.stacks||0)+(o.heavy?2:1);
   if(st>=need){e.chill=null;e.freeze=Math.max(e.freeze,(e.boss?.5:1.3)*pw);this.emit('freeze',{x:e.x,y:e.y,id:e.id,boss:!!e.boss});}else e.chill={t:3,stacks:st};}
  else if(el==='shock'){const twin=this.weapon.id==='twin'&&this.awakened;
   if(o.heavy||twin||this.random()<.3*pw){let src=e;const hit=[e.id];for(let j=0;j<(twin?2:1);j++){let best=null,bd=175;for(const t of this.alive){if(hit.includes(t.id))continue;const d=Math.hypot(t.x-src.x,t.y-src.y);if(d<bd){bd=d;best=t;}}if(!best)break;hit.push(best.id);
     this.emit('chain',{x1:src.x,y1:src.y-src.z,x2:best.x,y2:best.y-best.z,elem:'shock'});this.damageEnemy(best,{dmg:o.dmg*.5*pw,kb:0,kind:'chain',elem:'shock',status:true});if(!best.boss)best.stun=Math.max(best.stun,.22);src=best;}}}
  else if(el==='arcane')this.player.mp=Math.min(this.player.maxMp,this.player.mp+1.5);
 }
 updateStatus(e,dt){
  for(const k of ['burn','poison']){const s=e[k];if(!s||e.dead)continue;s.t-=dt;s.tick-=dt;
   if(s.tick<=0){s.tick+=.5;this.damageEnemy(e,{dmg:s.dps*.5*(s.stacks||1),kb:0,kind:'dot',elem:k==='burn'?'fire':'poison',status:true});}
   if(s.t<=0)e[k]=null;}
  if(e.chill){e.chill.t-=dt;if(e.chill.t<=0)e.chill=null;}
 }
 damageEnemy(e,o){
  if(e.dead)return 0;const p=this.player;
  let dmg=o.dmg*(e.hp<=e.maxHp*.3?1+.4*this.rank('execute'):1);
  if(this.weapon.id==='frost'&&this.awakened&&(e.freeze>0||e.chill))dmg*=1.3;
  if(p.riposte&&o.kind!=='dot'){dmg*=2;p.riposte=false;}
  if(e.affix==='iron')dmg*=.7;
  dmg=Math.max(1,Math.round(dmg*(.92+this.random()*.16)));
  if(e.ward>0){const ab=Math.min(e.ward,dmg);e.ward-=ab;dmg-=ab;e.flash=.08;if(e.ward<=0)this.emit('wardBreak',{x:e.x,y:e.y-e.z,id:e.id});else if(!o.status)this.emit('wardHit',{x:e.x,y:e.y-e.z});if(dmg<=0){if(!o.status&&o.kind!=='dot'){this.combo++;this.comboT=2.2;this.hitstop=Math.max(this.hitstop,.03);}return 0;}}
  const dealt=Math.min(e.hp,dmg);e.hp-=dmg;e.flash=.12;
  const leech=o.status||o.kind==='dot'?0:.03*this.rank('leech');if(leech)p.hp=Math.min(p.maxHp,p.hp+dealt*leech);
  if(o.kind!=='dot'&&o.kind!=='chain'){
   p.rift=Math.min(100,p.rift+(o.kind==='ult'?0:(o.kind==='basic'?3.2*(o.elem==='rift'?1.4:1):2.2))*(1+.35*this.rank('resonance')));
   this.combo++;this.comboT=2.2;this.maxCombo=Math.max(this.maxCombo,this.combo);
   this.hitstop=Math.max(this.hitstop,o.heavy?.085:.045);
  }
  const dir=o.dir||Math.sign(e.x-p.x)||p.face,armored=e.boss||e.type==='brute'&&e.state==='wind'||e.affix==='iron'&&!o.heavy;
  if(o.status){if(e.boss)this.staggerBoss(e,dealt*.5);}
  else if(!armored){
   e.vx=dir*o.kb*(e.type==='brute'?.45:1);e.stun=Math.max(e.stun,o.heavy?.5:.28);
   if(e.state==='wind'){e.state='idle';e.cd=Math.max(e.cd,.6);this.cancelOwned(e);}
   if(o.launch&&e.type!=='brute'&&e.affix!=='iron'){e.vz=o.launch*(e.small?1.15:1);e.air=true;}
  }else if(e.boss)this.staggerBoss(e,dealt);
  if(o.freeze){e.freeze=Math.max(e.freeze,o.freeze*(e.boss?.5:1));e.chill=null;}
  this.emit('hit',{x:e.x,y:e.y,z:e.z,dmg,heavy:o.heavy,boss:!!e.boss,kind:o.kind,id:e.id,crit:dmg>=this.hero.atk*3,elem:o.elem||null,status:!!o.status});
  if(e.hp>0&&o.elem&&!o.status)this.applyStatus(e,o);
  if(e.hp<=0&&!e.dead)this.killEnemy(e);
  else if(e.boss&&!e.enraged&&e.hp<=e.maxHp*.5){e.enraged=true;this.emit('enrage',{x:e.x,y:e.y,name:e.boss.name});}
  return dealt;
 }
 staggerBoss(e,dealt){e.poise=(e.poise||0)+dealt;if(e.poise>=e.maxHp*.12&&e.state!=='stagger'){e.poise=0;e.state='stagger';e.t=1.4;this.cancelOwned(e);e.dash=null;this.emit('stagger',{x:e.x,y:e.y});}}
 cancelOwned(e){this.hazards=this.hazards.filter(h=>h.owner!==e.id||h.wind<=0);}
 killEnemy(e){
  e.dead=true;e.deadT=0;e.hp=0;this.kills++;this.cancelOwned(e);
  if(e.poison&&this.weapon.id==='venom'&&this.awakened){const ids=[];for(const t of this.alive)if(Math.hypot(t.x-e.x,t.y-e.y)<160){const st=Math.min(6,(t.poison?.stacks||0)+3);t.poison={t:4,tick:t.poison?.tick??.5,stacks:st,dps:this.hero.atk*this.weaponMult*.13*this.elemPower};ids.push(t.id);}this.emit('cloud',{x:e.x,y:e.y,n:ids.length});}
  if(e.type==='slime'&&!e.small)for(const sd of [-1,1]){const m=this.makeEnemy('slime',{x:clampN(e.x+sd*24,50,910),y:clampN(e.y+sd*18,RIFT_FLOOR.top,RIFT_FLOOR.bottom),small:true});m.state='idle';m.cd=.8+this.random()*.5;m.vx=sd*160;m.stun=.3;this.enemies.push(m);this.emit('split',{x:e.x,y:e.y});}
  if(e.affix==='volatile')this.addHazard({shape:'circle',x:e.x,y:e.y,rx:100,ry:42,wind:.75,dmg:RIFT_ENEMIES[e.type].dmg*e.dmgMult*1.2,owner:-1,kind:'burst'});
  if(e.affix){const p=this.player;p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.08);this.emit('elite',{x:e.x,y:e.y,affix:e.affix});}
  const pts=(e.boss?3000+this.region*1000:RIFT_ENEMIES[e.type].score*(e.small?.4:1))*(e.affix?2.5:1);this.score+=Math.round(pts*(1+this.region*.25)*(1+Math.min(this.combo,50)/50));
  this.hitstop=Math.max(this.hitstop,e.boss?.35:.07);if(e.boss)this.slow=Math.max(this.slow,1.1);
  this.player.mp=Math.min(this.player.maxMp,this.player.mp+(e.boss?60:6));
  this.emit('kill',{x:e.x,y:e.y,z:e.z,type:e.type,boss:!!e.boss,id:e.id,frozen:e.freeze>0,burning:!!e.burn});
 }
 hitPlayer(dmg,src={}){
  const p=this.player;if(this.state!=='playing')return 0;
  if(p.inv>0){
   if(p.dash>0&&!p.perfectUsed&&this.time-p.dashStart<=RIFT_DASH.perfect){p.perfectUsed=true;this.perfects++;this.slow=Math.max(this.slow,.55);p.rift=Math.min(100,p.rift+18);p.mp=Math.min(p.maxMp,p.mp+10);if(this.rank('riposte')){p.riposte=true;p.dashCd=0;}this.score+=150;this.emit('perfect',{x:p.x,y:p.y,pid:this.pid});}
   return 0;
  }
  const d=Math.max(1,Math.round(dmg*(1-this.guard)));p.hp=Math.max(0,p.hp-d);this.damageTaken+=d;this.fightDamage+=d;
  p.inv=.75;p.hurt=.26;p.act=null;p.buffer=null;p.vx=(src.dir||(src.x!=null?Math.sign(p.x-src.x):-p.face)||1)*260;this.combo=0;
  this.emit('hurt',{x:p.x,y:p.y,dmg:d,pid:this.pid});
  if(p.hp<=0){if(this.squad){p.down=true;p.act=null;p.dash=0;this.emit('down',{x:p.x,y:p.y,pid:this.pid});this.checkWipe();}else{this.state='lost';this.emit('defeat',{});}}
  return d;
 }

 // ---------- simulation ----------
 step(rawDt,input={}){
  if(this.state!=='playing')return;rawDt=clampN(rawDt,0,.05);
  if(this.hitstop>0){this.hitstop=Math.max(0,this.hitstop-rawDt);return;}
  let dt=rawDt;if(this.slow>0){this.slow=Math.max(0,this.slow-rawDt);dt*=.35;}
  this.time+=dt;
  if(this.squad){for(const c of this.squad)if(!c.player.down&&!c.gone)this.as(c,()=>this.updatePlayer(dt,c.pid===0?input:c.input));}else this.updatePlayer(dt,input);
  this.updateQueue(dt);
  for(const e of this.enemies){if(this.squad&&!e.dead)this.as(this.targetFor(e),()=>this.updateEnemy(e,dt));else this.updateEnemy(e,dt);}
  this.updateHazards(dt);this.updateShots(dt);this.updateBlasts(dt);
  this.comboT-=dt;if(this.comboT<=0)this.combo=0;
  this.enemies=this.enemies.filter(e=>!e.dead||(e.deadT+=dt)<.9);
  this.checkClear(dt);
 }
 updatePlayer(dt,input){
  const p=this.player;
  for(const k of ['inv','hurt','skillCd','dashCd'])p[k]=Math.max(0,p[k]-dt);p.stepT-=dt;
  p.mp=Math.min(p.maxMp,p.mp+this.mpRegen*dt);
  if(p.buffer){p.buffer.t-=dt;if(p.buffer.t<=0)p.buffer=null;}
  let mx=clampN(Number(input.x)||0,-1,1),my=clampN(Number(input.y)||0,-1,1);const len=Math.hypot(mx,my);if(len>1){mx/=len;my/=len;}p.inX=mx;
  if(p.dash>0){p.dash-=dt;p.x+=p.face*RIFT_DASH.speed*dt;
   if(this.rank('afterimage'))for(const e of this.alive)if(!p.dashHits.includes(e.id)&&Math.abs(e.x-p.x)<38&&Math.abs(e.y-p.y)<40){p.dashHits.push(e.id);this.damageEnemy(e,{dmg:this.hero.atk*this.damageMult*.8*this.rank('afterimage'),kb:20,kind:'dot'});}
  }else if(p.hurt>0){p.x+=p.vx*dt;p.vx*=Math.pow(.02,dt);}
  else if(p.act){
   const a=p.act;a.t+=dt;
   if(a.kind==='basic'&&a.t<a.def.at)p.x+=p.face*(this.heroId==='blade'?150:40)*dt;
   while(a.fired<a.hits.length&&a.t>=a.hits[a.fired].at){this.fireHit(a.hits[a.fired]);a.fired++;
    if(a.kind==='basic'&&this.rank('chain')&&this.basicCount%4===0&&a.fired===1)this.chainLightning();}
   if(a.t>=a.dur)p.act=null;
   else if(a.kind!=='ult'&&a.fired>=a.hits.length&&len>.3&&a.t>a.dur*.7)p.act=null;
  }else{
   p.x+=mx*this.speed*dt;p.y+=my*this.speed*.62*dt;if(Math.abs(mx)>.15)p.face=mx>0?1:-1;
  }
  p.moving=!p.act&&p.dash<=0&&p.hurt<=0&&len>.15;
  if(!p.act&&p.buffer&&this.canAct()){const b=p.buffer;p.buffer=null;this.tryAction(b.kind);}
  else if(p.act&&p.buffer&&this.cancellable(p.buffer.kind)){const b=p.buffer;p.buffer=null;p.act=null;this.tryAction(b.kind);}
  if(input.attack&&!p.act&&this.canAct())this.attack();
  p.x=clampN(p.x,RIFT_FLOOR.left,RIFT_FLOOR.right);p.y=clampN(p.y,RIFT_FLOOR.top,RIFT_FLOOR.bottom);
 }
 chainLightning(){
  const p=this.player,targets=this.alive.slice().sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y)).slice(0,2);
  for(const t of targets){this.emit('chain',{x1:p.x,y1:p.y,x2:t.x,y2:t.y});this.damageEnemy(t,{dmg:this.hero.atk*this.damageMult*(.9+.6*this.rank('chain')),kb:30,kind:'chain'});}
 }
 updateQueue(dt){
  if(!this.queue.length)return;const active=this.alive.length;
  for(const q of this.queue)q.delay-=dt;
  const cap=this.squad?6+2*(this.squad.length-1):6;while(this.queue.length&&this.queue[0].delay<=0&&active+1<=cap){const q=this.queue.shift();this.enemies.push(this.makeEnemy(q.type,{side:q.side,elite:q.elite}));if(this.alive.length>=cap)break;}
 }
 updateEnemy(e,dt){
  if(e.dead)return;const p=this.player;
  e.flash=Math.max(0,e.flash-dt);e.stun=Math.max(0,e.stun-dt);
  this.updateStatus(e,dt);if(e.dead)return;
  const frozen=e.freeze>0;if(frozen)e.freeze=Math.max(0,e.freeze-dt);
  if(e.air||e.z>0){e.vz-=1500*dt;e.z+=e.vz*dt;e.x+=e.vx*dt;if(e.z<=0){e.z=0;e.vz=0;if(e.air){e.air=false;e.stun=Math.max(e.stun,.45);this.emit('land',{x:e.x,y:e.y});}}}
  else if(e.vx){e.x+=e.vx*dt;e.vx*=Math.pow(.004,dt);if(Math.abs(e.vx)<5)e.vx=0;}
  e.x=e.state==='enter'?e.x:clampN(e.x,RIFT_FLOOR.left,RIFT_FLOOR.right);
  if(e.stun>0||e.air||e.z>0)return;
  const pace=(frozen?.25:e.enraged?1.25:1)*(e.chill?1-.09*e.chill.stacks:1)*(e.affix==='swift'?1.3:1);dt*=pace;
  if(e.boss)return this.updateBoss(e,dt);
  const d=RIFT_ENEMIES[e.type],dx=p.x-e.x,dy=p.y-e.y;
  if(e.state==='enter'){e.x+=Math.sign(480-e.x)*d.speed*1.3*dt;e.face=Math.sign(480-e.x)||-1;if(e.x>70&&e.x<890)e.state='idle';return;}
  if(e.state==='dash'){const k=Math.min(1,dt/Math.max(.001,e.dash.t));e.x+=(e.dash.x-e.x)*k;e.y+=(e.dash.y-e.y)*k;e.dash.t-=dt;if(e.dash.t<=0){e.state='idle';e.dash=null;e.cd=d.cd;}return;}
  if(e.state==='wind'){e.t-=dt;if(e.t<=0){e.state='recover';e.t=.35;}return;}
  if(e.state==='recover'){e.t-=dt;if(e.t<=0){e.state='idle';e.cd=d.cd*(.8+this.random()*.4)*(e.affix==='swift'?.7:1);}return;}
  e.cd-=dt;e.face=dx>=0?1:-1;
  const adx=Math.abs(dx),melee=!d.ranged&&!d.dasher;let mx=0,ty=p.y;
  if(d.ranged){const keep=e.type==='shaman'?280:220;mx=adx<keep?-Math.sign(dx):adx>d.range?Math.sign(dx):0;}
  else if(e.type==='hound'){if(e.cd>.4){const orbit=190;mx=adx<orbit-30?-Math.sign(dx):adx>orbit+30?Math.sign(dx):0;ty=p.y+Math.sin(this.time*2+e.id)*70;}else mx=adx>d.range-20?Math.sign(dx):0;}
  else if(d.dasher)mx=adx>d.range-30?Math.sign(dx):0;
  else{
   // melee flank: when several melee enemies are up, every other one walks around to the player's far side
   let crowd=0;for(const o of this.alive)if(!o.boss&&o!==e&&!RIFT_ENEMIES[o.type].ranged&&!RIFT_ENEMIES[o.type].dasher&&Math.sign(o.x-p.x)===Math.sign(e.x-p.x)&&Math.abs(o.x-p.x)<260)crowd++;
   if(crowd>=2&&e.id%2===0&&!e.flank)e.flank=-Math.sign(e.x-p.x)||1;if(crowd<1)e.flank=0;
   if(e.flank){const tx=p.x+e.flank*(d.range-16),fdx=tx-e.x;mx=Math.abs(fdx)>10?Math.sign(fdx):0;if(Math.sign(e.x-p.x)!==e.flank&&adx<110)ty=p.y+(e.id%4<2?60:-60);if(Math.sign(e.x-p.x)===e.flank&&adx<d.range)e.face=dx>=0?1:-1;}
   else mx=adx>d.range-12?Math.sign(dx):0;}
  // keep a little vertical spacing so groups don't stack on one lane
  let sep=0;for(const o of this.alive)if(o!==e&&Math.abs(o.x-e.x)<40&&Math.abs(o.y-e.y)<26)sep+=e.y>=o.y?1:-1;
  const sp=d.speed*(e.small?1.25:1);e.x+=mx*sp*dt;e.y+=clampN((ty-e.y)*(d.ranged?.6:1.4),-sp*.7,sp*.7)*dt+sep*30*dt;e.y=clampN(e.y,RIFT_FLOOR.top,RIFT_FLOOR.bottom);
  e.moving=mx!==0;const inRange=adx<=d.range*(e.small?.8:1)&&Math.abs(dy)<(d.ranged||d.dasher?70:34);
  if(e.cd<=0&&inRange)this.enemyAttack(e,d);
 }
 enemyAttack(e,d){
  const p=this.player,dmg=d.dmg*e.dmgMult;e.state='wind';e.t=d.wind+.05;
  if(e.type==='grunt')this.addHazard({shape:'rect',x1:e.face>0?e.x:e.x-d.range,x2:e.face>0?e.x+d.range:e.x,y:e.y,h:30,wind:d.wind,dmg,owner:e.id,kind:'slash'});
  else if(e.type==='brute')this.addHazard({shape:'circle',x:e.x+e.face*70,y:e.y,rx:95,ry:42,wind:d.wind,dmg,owner:e.id,kind:'slam'});
  else if(e.type==='archer')this.addHazard({shape:'aim',...this.enemyMuzzle(e,p),y1:e.y,x2:p.x,y2:p.y,wind:d.wind,dmg,owner:e.id,kind:'arrow'});
  else if(e.type==='wraith'||e.type==='hound'){const L=e.type==='hound'?260:330,tx=clampN(e.x+Math.sign(p.x-e.x)*L,60,900),ty=clampN(p.y,RIFT_FLOOR.top,RIFT_FLOOR.bottom);this.addHazard({shape:'line',x1:e.x,y1:e.y,x2:tx,y2:ty,w:e.type==='hound'?30:34,wind:d.wind,dmg,owner:e.id,kind:e.type==='hound'?'pounce':'dash'});}
  else if(e.type==='slime'){const sc=e.small?.65:1;this.addHazard({shape:'circle',x:e.x+e.face*30*sc,y:e.y,rx:82*sc,ry:34*sc,wind:d.wind,dmg:dmg*sc,owner:e.id,kind:'slime'});}
  else if(e.type==='imp')this.addHazard({shape:'circle',x:clampN(p.x+(this.random()-.5)*30,50,910),y:p.y,rx:64,ry:28,wind:d.wind+.15,dmg,owner:e.id,kind:'bomb',fromX:this.enemyMuzzle(e,p).x1,fromY:e.y,fromZ:this.enemyMuzzle(e,p).z});
  else if(e.type==='shaman'){const allies=this.alive.filter(o=>o!==e&&!o.boss&&o.type!=='shaman'&&o.ward<=0&&o.state!=='enter').sort((a,b)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y)).slice(0,2);
   if(allies.length){const w=Math.round(38*this.enemyScale.hp);for(const o of allies){o.ward=o.wardMax=w;}this.emit('ward',{x:e.x,y:e.y,targets:allies.map(o=>({x:o.x,y:o.y,id:o.id}))});}
   else this.addHazard({shape:'aim',...this.enemyMuzzle(e,p),y1:e.y,x2:p.x,y2:p.y,wind:d.wind*.8,dmg,owner:e.id,kind:'skull',speed:330});}
 }
 /** Where an enemy's shot leaves its art (x1 and height z), facing the player. */
 enemyMuzzle(e,p){const m=(e.boss?RIFT_MUZZLE.boss[e.boss.id]:RIFT_MUZZLE.enemy[e.type])||[0,46],k=e.scale||1,f=Math.sign(p.x-e.x)||e.face||1;return{x1:e.x+f*m[0]*k,z:m[1]*k};}
 vampHeal(e,dealt){if(e.affix!=='vampiric'||e.dead)return;const h=Math.min(e.maxHp-e.hp,Math.round(e.maxHp*.15));if(h>0){e.hp+=h;this.emit('vamp',{x:e.x,y:e.y,heal:h});}}
 addHazard(h){h.maxWind=h.wind;h.life=.35;h.done=false;this.hazards.push(h);return h;}
 inHazard(h,x,y){
  if(h.shape==='circle'){const d=((x-h.x)/h.rx)**2+((y-h.y)/h.ry)**2;return d<=1&&(!h.ring||d>=(h.ring/h.rx)**2);}
  if(h.shape==='rect')return x>=h.x1-12&&x<=h.x2+12&&Math.abs(y-h.y)<=h.h;
  if(h.shape==='line'){const vx=h.x2-h.x1,vy=h.y2-h.y1,l2=vx*vx+vy*vy||1,t=clampN(((x-h.x1)*vx+(y-h.y1)*vy)/l2,0,1);return Math.hypot(x-(h.x1+vx*t),(y-(h.y1+vy*t))*1.3)<=h.w;}
  return false;
 }
 updateHazards(dt){
  for(const h of this.hazards){
   if(h.wind>0){h.wind-=dt;if(h.wind>0)continue;}
   if(!h.done){h.done=true;const owner=this.enemies.find(e=>e.id===h.owner);
    if(h.shape==='aim'){const a=Math.atan2(h.y2-h.y1,h.x2-h.x1),sp=h.speed||560;this.shots.push({id:++this.serial,friendly:false,x:h.x1,y:h.y1,z:h.z??46,zTo:RIFT_MUZZLE.shotZ,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:12,life:1.6,dmg:h.dmg,kind:['seed','shard','skull','fireball'].includes(h.kind)?h.kind:'arrow',hit:[],owner:h.owner});}
    else{if((h.kind==='dash'||h.kind==='pounce')&&owner&&!owner.dead){owner.state='dash';owner.dash={x:h.x2,y:h.y2,t:h.kind==='pounce'?.16:.18};}
     if(h.kind==='charge'&&owner&&!owner.dead){owner.state='dash';owner.dash={x:h.tx,y:owner.y,t:.3};}
     this.eachHero(()=>{const p=this.player;if(this.inHazard(h,p.x,p.y)){const dealt=this.hitPlayer(h.dmg,{x:h.x??h.x1});if(dealt&&owner)this.vampHeal(owner,dealt);if(h.push&&dealt)p.vx=Math.sign(p.x-(owner?.x??480))*520;}});
     this.emit('impact',{kind:h.kind,x:h.x??(h.x1+h.x2)/2,y:h.y??h.y1,shape:h.shape,h});}
   }
   h.life-=dt;
  }
  this.hazards=this.hazards.filter(h=>h.wind>0||h.life>0);
 }
 updateShots(dt){
  for(const s of this.shots){
   s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;if(s.zTo!=null&&s.z!=null)s.z+=(s.zTo-s.z)*Math.min(1,dt*6);
   if(s.y<RIFT_FLOOR.top-30||s.y>RIFT_FLOOR.bottom+20||s.x<-60||s.x>1020)s.life=0;
   if(s.life<=0)continue;
   if(s.friendly&&this.squad&&s.pid!==this.pid){this.as(this.ctxOf(s.pid),()=>this.friendlyShot(s,dt));continue;}
   if(s.friendly){this.friendlyShot(s,dt);continue;}
   this.eachHero(()=>{const p=this.player;if(s.life>0&&Math.abs(p.x-s.x)<s.r+16&&Math.abs(p.y-s.y)<s.r+18){const dealt=this.hitPlayer(s.dmg,{dir:Math.sign(s.vx)});if(dealt&&s.owner){const o=this.enemies.find(e=>e.id===s.owner);if(o)this.vampHeal(o,dealt);}if(dealt||p.dash<=0)s.life=0;}});
  }
  this.shots=this.shots.filter(s=>s.life>0);
 }
 friendlyShot(s,dt){
    if(s.homing){let best=null,bd=420;for(const e of this.alive){if(s.hit.includes(e.id))continue;const d=Math.hypot(e.x-s.x,e.y-s.y);if(d<bd&&(e.x-s.x)*Math.sign(s.vx)>-20){bd=d;best=e;}}if(best){const sp=Math.hypot(s.vx,s.vy),a=Math.atan2(s.vy,s.vx),want=Math.atan2(best.y-s.y,best.x-s.x);let da=want-a;while(da>Math.PI)da-=Math.PI*2;while(da<-Math.PI)da+=Math.PI*2;const na=a+clampN(da,-4*dt,4*dt);s.vx=Math.cos(na)*sp;s.vy=Math.sin(na)*sp;}}
    for(const e of this.alive){if(s.hit.includes(e.id))continue;const reach=s.r+(e.boss?55:22);if(Math.abs(e.x-s.x)<reach&&Math.abs(e.y-s.y)<reach*.9+(e.boss?20:8)){s.hit.push(e.id);this.damageEnemy(e,{dmg:s.dmg,kb:s.kb||45,heavy:s.heavy,kind:s.skill,dir:Math.sign(s.vx),elem:s.elem});
     if(s.splash){for(const o of this.alive)if(o!==e&&((o.x-e.x)/s.splash)**2+((o.y-e.y)/(s.splash*.5))**2<=1)this.damageEnemy(o,{dmg:s.dmg*s.splashMult,kb:60,kind:s.skill,dir:Math.sign(o.x-e.x)||1,elem:s.elem});this.emit('blast',{x:e.x,y:e.y,r:s.splash,elem:s.elem,small:true});}
     s.pierce--;if(s.pierce<=0){s.life=0;break;}}}
 }
 updateBlasts(dt){
  for(const b of this.blasts){b.t-=dt;if(b.t<=0&&!b.done){b.done=true;this.as(this.ctxOf(b.pid),()=>{for(const e of this.alive)if(((e.x-b.x)/(b.r+(e.boss?40:0)))**2+((e.y-b.y)/(b.r*.5+(e.boss?20:0)))**2<=1)this.damageEnemy(e,{dmg:b.dmg,kb:120,launch:b.launch,heavy:true,kind:b.hitKind||'ult',dir:Math.sign(e.x-b.x)||1,elem:b.elem});});this.emit('blast',{x:b.x,y:b.y,r:b.r,elem:b.elem,small:b.kind==='flame'});}}
  this.blasts=this.blasts.filter(b=>!b.done||b.t>-.4);
  for(const r of this.rains){r.t-=dt;r.tick-=dt;if(r.tick<=0&&r.t>0){r.tick=r.interval;this.as(this.ctxOf(r.pid),()=>{for(const e of this.alive)if(Math.abs(e.x-r.x)<=r.w/2&&Math.abs(e.y-r.y)<=r.h)this.damageEnemy(e,{dmg:r.dmg,kb:10,kind:'dot',elem:r.elem});});}}
  this.rains=this.rains.filter(r=>r.t>0);
 }
 // ---------- bosses ----------
 updateBoss(e,dt){
  const p=this.player,b=e.boss,dx=p.x-e.x;
  if(e.state==='enter')e.state='idle';
  if(e.state==='stagger'){e.t-=dt;if(e.t<=0){e.state='idle';e.cd=.8;}return;}
  if(e.state==='dash'){const k=Math.min(1,dt/Math.max(.001,e.dash.t));e.x+=(e.dash.x-e.x)*k;e.y+=(e.dash.y-e.y)*k;e.dash.t-=dt;if(e.dash.t<=0){e.state='recover';e.t=.5;e.dash=null;}return;}
  if(e.state==='wind'||e.state==='recover'){e.t-=dt;if(e.t<=0){if(e.state==='wind'){e.state='recover';e.t=.55;}else{e.state='idle';e.cd=b.cd*(e.enraged?.62:1);}}return;}
  e.face=dx>=0?1:-1;e.cd-=dt;
  const desired=150;if(Math.abs(dx)>desired)e.x+=Math.sign(dx)*b.speed*dt;e.y+=clampN(p.y-e.y,-b.speed*.6,b.speed*.6)*dt;e.y=clampN(e.y,RIFT_FLOOR.top+10,RIFT_FLOOR.bottom-10);
  if(e.cd<=0){const list=e.enraged&&b.rage?[...b.patterns,...b.rage,...b.rage]:b.patterns;const name=list[e.pattern%list.length];e.pattern+=1+(this.random()<.35?1:0);this.bossAttack(e,name);}
 }
 bossAttack(e,name){
  const p=this.player,b=e.boss,dmg=b.dmg*e.dmgMult,fast=e.enraged?.8:1;let wind=.9*fast;
  const H=o=>this.addHazard({owner:e.id,dmg,...o});
  if(name==='slam'){H({shape:'circle',x:e.x+e.face*90,y:e.y,rx:150,ry:62,wind,kind:'slam'});if(e.enraged)H({shape:'circle',x:e.x-e.face*90,y:e.y,rx:120,ry:52,wind:wind+.35,kind:'slam'});}
  else if(name==='charge'){const tx=e.face>0?900:60;H({shape:'rect',x1:Math.min(e.x,tx),x2:Math.max(e.x,tx),y:e.y,h:44,wind,kind:'charge',tx});}
  else if(name==='quake'){for(let i=0;i<4;i++)H({shape:'circle',x:clampN(e.x+e.face*(110+i*150),60,900),y:clampN(e.y+(p.y-e.y)*(i+1)/4,RIFT_FLOOR.top,RIFT_FLOOR.bottom),rx:80,ry:36,wind:wind*.7+i*.22,kind:'quake'});wind+=.66;}
  else if(name==='erupt'){const n=e.enraged?5:4;for(let i=0;i<n;i++)H({shape:'circle',x:clampN(p.x+(i?(this.random()-.5)*300:0),60,900),y:clampN(p.y+(i?(this.random()-.5)*130:0),RIFT_FLOOR.top,RIFT_FLOOR.bottom),rx:62,ry:28,wind:wind+i*.12,kind:b.id==='witch'?'ice':b.id==='knight'||b.id==='devourer'?'fire':'root'});wind+=n*.12;}
  else if(name==='volley'){const n=e.enraged?7:5,base=Math.atan2(p.y-e.y,p.x-e.x);for(let i=0;i<n;i++){const a=base+(i-(n-1)/2)*.2;H({shape:'aim',...this.enemyMuzzle(e,p),y1:e.y-10,x2:e.x+Math.cos(a)*700,y2:e.y+Math.sin(a)*700,wind:wind*.8,kind:b.id==='treant'?'seed':'shard',speed:430,dmg:dmg*.6});}}
  else if(name==='beam'){H({shape:'rect',x1:40,x2:920,y:p.y,h:30,wind:wind+.15,kind:'beam'});if(e.enraged)H({shape:'rect',x1:40,x2:920,y:clampN(p.y+(p.y>400?-80:80),RIFT_FLOOR.top,RIFT_FLOOR.bottom),h:30,wind:wind+.55,kind:'beam'});wind+=.2;}
  else if(name==='nova'){H({shape:'circle',x:e.x,y:e.y,rx:230,ry:100,wind:wind+.25,kind:'nova'});wind+=.25;}
  else if(name==='summon'){if(this.alive.length<4){const kinds=b.id==='dragon'?['imp','imp']:b.id==='treant'?['slime','archer']:['grunt','archer'];kinds.forEach((k,i)=>this.enemies.push(this.makeEnemy(k,{side:i?-1:1})));}wind=.6;}
  // phase-two patterns (added to the rotation after the boss enrages)
  else if(name==='ripple'){for(let i=0;i<3;i++)H({shape:'circle',x:e.x,y:e.y,rx:110+i*95,ry:46+i*40,wind:wind*.8+i*.38,kind:'quake',ring:i?110+(i-1)*95:0});wind+=.8;}
  else if(name==='thorns'){const rows=[RIFT_FLOOR.top+25,(RIFT_FLOOR.top+RIFT_FLOOR.bottom)/2,RIFT_FLOOR.bottom-25],safe=Math.floor(this.random()*3);rows.forEach((y,i)=>{if(i!==safe)H({shape:'rect',x1:40,x2:920,y,h:34,wind:wind+.2+i*.05,kind:'thorn'});});wind+=.3;}
  else if(name==='blizzard'){for(let i=0;i<7;i++)H({shape:'circle',x:clampN(80+this.random()*800,60,900),y:clampN(RIFT_FLOOR.top+this.random()*(RIFT_FLOOR.bottom-RIFT_FLOOR.top),RIFT_FLOOR.top,RIFT_FLOOR.bottom),rx:70,ry:30,wind:wind+i*.16,kind:'ice'});H({shape:'circle',x:p.x,y:p.y,rx:70,ry:30,wind:wind+1.2,kind:'ice'});wind+=1.2;}
  else if(name==='meteor'){for(let i=0;i<4;i++)H({shape:'circle',x:clampN(p.x+(i?(this.random()-.5)*120:0),60,900),y:clampN(p.y+(i?(this.random()-.5)*60:0),RIFT_FLOOR.top,RIFT_FLOOR.bottom),rx:85,ry:36,wind:wind+.15+i*.45,kind:'fire',meteor:true});wind+=1.5;}
  // dragon
  else if(name==='breath'){const x1=e.face>0?e.x+60:40,x2=e.face>0?920:e.x-60;H({shape:'rect',x1,x2,y:clampN(p.y,RIFT_FLOOR.top,RIFT_FLOOR.bottom),h:46,wind:wind+.2,kind:'breath'});if(e.enraged)H({shape:'rect',x1,x2,y:clampN(p.y+(p.y>400?-95:95),RIFT_FLOOR.top,RIFT_FLOOR.bottom),h:46,wind:wind+.65,kind:'breath'});wind+=.35;}
  else if(name==='tail'){H({shape:'circle',x:e.x-e.face*110,y:e.y,rx:170,ry:66,wind:wind*.85,kind:'slam'});H({shape:'circle',x:e.x+e.face*60,y:e.y,rx:120,ry:50,wind:wind*.85+.45,kind:'slam'});wind+=.45;}
  else if(name==='fireball'){const n=e.enraged?5:3;for(let i=0;i<n;i++){const ty=clampN(p.y+(i-(n-1)/2)*55,RIFT_FLOOR.top,RIFT_FLOOR.bottom);H({shape:'aim',...this.enemyMuzzle(e,p),y1:e.y,x2:p.x,y2:ty,wind:wind*.7+i*.18,kind:'fireball',speed:520,dmg:dmg*.7});}wind+=n*.18;}
  else if(name==='wing'){H({shape:'rect',x1:e.face>0?e.x:40,x2:e.face>0?920:e.x,y:(RIFT_FLOOR.top+RIFT_FLOOR.bottom)/2,h:(RIFT_FLOOR.bottom-RIFT_FLOOR.top)/2+10,wind:wind+.3,kind:'gust',push:true,dmg:dmg*.45});wind+=.3;}
  else if(name==='dive'){const tx=e.face>0?880:80;H({shape:'rect',x1:Math.min(e.x,tx),x2:Math.max(e.x,tx),y:e.y,h:58,wind:wind+.1,kind:'charge',tx});}
  else if(name==='inferno'){for(let i=0;i<9;i++)H({shape:'circle',x:clampN(60+((i*97+this.random()*60)%840),60,900),y:clampN(RIFT_FLOOR.top+((i*53)%(RIFT_FLOOR.bottom-RIFT_FLOOR.top)),RIFT_FLOOR.top,RIFT_FLOOR.bottom),rx:66,ry:28,wind:wind+.1+i*.1,kind:'fire'});H({shape:'circle',x:p.x,y:p.y,rx:66,ry:28,wind:wind+1,kind:'fire'});wind+=1;}
  e.cast=name;e.state='wind';e.t=wind+.05;this.emit('bossCast',{name,x:e.x,y:e.y});
 }
 // ---------- progression ----------
 checkClear(dt){
  if(this.queue.length||this.alive.length)return;
  this.clearT+=dt;if(this.clearT<1.1)return;
  if(this.fightDamage===0)this.score+=500*(1+this.region);
  if(this.isBossFight&&this.region===RIFT_REGIONS.length-1){this.score+=Math.max(0,Math.round(20000-this.time*12));this.state='won';this.emit('victory',{});return;}
  if(this.isBossFight)this.eachAll(()=>{const p=this.player;if(!p.down)p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.4);this.upgradeWeapon();});
  this.offers=this.rollOffers();this.state=this.offers.length?'choice':'playing';
  if(this.state==='playing')this.advance();
 }
 rollOffers(){const pool=RIFT_BLESSINGS.filter(b=>this.rank(b.id)<b.max),out=[];if(this.wlv<RIFT_WEAPON_MAX&&!this.isBossFight&&this.random()<.35)out.push('forge');while(pool.length&&out.length<3)out.push(pool.splice(Math.floor(this.random()*pool.length),1)[0].id);return out;}
 choose(id){
  if(this.state!=='choice'||!this.offers.includes(id))return false;
  if(id==='forge'){let up=false;this.eachAll(()=>{if(this.upgradeWeapon())up=true;});if(!up)return false;this.offers=[];this.state='playing';this.advance();return true;}
  const b=RIFT_BLESSINGS.find(x=>x.id===id);if(this.rank(id)>=b.max)return false;
  this.blessings[id]=this.rank(id)+1;if(id==='vigor')this.eachAll(()=>{this.player.maxHp+=25;this.player.hp=Math.min(this.player.maxHp,this.player.hp+25);});
  this.offers=[];this.state='playing';this.advance();return true;
 }
 advance(){if(this.fight<2)this.fight++;else{this.fight=0;this.region++;}this.beginFight();}
 get progress(){return this.region*3+this.fight;}
}
if(typeof module!=='undefined')module.exports={RIFT_MUZZLE,RIFT_AFFIXES,RiftGame,RIFT_HEROES,RIFT_WEAPONS,RIFT_ELEMENTS,RIFT_WEAPON_MAX,RIFT_WEAPON_LEVELS,RIFT_ENEMIES,RIFT_BOSSES,RIFT_REGIONS,RIFT_BLESSINGS,RIFT_FLOOR,RIFT_DASH};
