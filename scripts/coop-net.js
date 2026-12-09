'use strict';
// 함께 하기(협동): 리그오브배틀쉽 서버(ship.partygame.pe.kr)의 /coop 중계에 붙는 공용 연결과 방 화면.
// 방장 브라우저가 게임을 돌리고, 서버는 방 코드로 짝을 지어 손님 입력은 방장에게, 방장 화면 상태는 손님에게 넘긴다.
// 던전엔드레곤(rift)과 1945EX(shooter)가 함께 쓴다.
(()=>{
const DEFAULT_URL='wss://ship.partygame.pe.kr/coop';
// 시험용: ?coop=ws://localhost:8091/coop (로컬 주소나 partygame.pe.kr 주소만 받는다)
function serverUrl(){
 const ok=u=>typeof u==='string'&&/^(ws:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?|wss:\/\/([a-z0-9-]+\.)*partygame\.pe\.kr)\/coop$/.test(u);
 const q=new URLSearchParams(location.search).get('coop');if(ok(q))return q;
 try{const s=localStorage.getItem('coopServer');if(ok(s))return s;}catch{}
 return DEFAULT_URL;
}
const REASONS={'no-room':'그 코드의 방이 없습니다','full':'방이 가득 찼습니다','started':'이미 게임을 시작한 방입니다','busy':'서버가 바쁩니다. 잠시 뒤 다시 해 주세요','bad-game':'지원하지 않는 게임입니다','closed':'방장이 나가서 방이 닫혔습니다','network':'서버에 연결할 수 없습니다'};

function connect({game,mode,code,name}){
 const p=new URLSearchParams({game,mode});if(code)p.set('code',code);if(name)p.set('name',name);
 const ws=new WebSocket(serverUrl()+'?'+p);
 const handlers={};let byMe=false,errReason='';
 const fire=(t,...a)=>{for(const fn of handlers[t]||[])try{fn(...a);}catch(e){console.error(e);}};
 let pingT=0;
 const conn={slot:-1,code:'',players:[],open:false,mode,rtt:120,rttN:0,get isHost(){return this.slot===0;},get connected(){return ws.readyState===1;},
  on(t,fn){(handlers[t]||(handlers[t]=[])).push(fn);return conn;},
  off(t){delete handlers[t];return conn;},
  send(o){if(ws.readyState===1)ws.send(typeof o==='string'?o:JSON.stringify(o));},
  close(){byMe=true;try{ws.close();}catch{}},
  name(slot){return conn.players.find(x=>x.slot===slot)?.name||`P${slot+1}`;}};
 ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}
  if(m.t==='roster'){conn.slot=m.you;conn.code=m.code;conn.players=m.players;conn.open=!!m.open;
   // 손님은 2초마다 방장에게 핑을 보내 왕복 지연(rtt, ms)을 잰다. 지연 보정(Smooth)이 이 값만큼 앞을 내다본다.
   if(m.you>0&&!pingT){const ping=()=>conn.send({t:'ping',c:Math.round(performance.now())});ping();pingT=setInterval(ping,2000);}fire('roster',m);return;}
  if(m.t==='g'){if(m.d&&typeof m.d==='object'){if(m.d.t==='ping'){conn.send({t:'pong',s:m.s,c:m.d.c});return;}fire('guest',m.s,m.d);}return;}
  if(m.t==='pong'){if(m.s===conn.slot&&typeof m.c==='number'){const ms=Math.min(1000,Math.max(0,performance.now()-m.c));conn.rtt=conn.rttN++?conn.rtt*.7+ms*.3:ms;}return;}
  if(m.t==='error'){errReason=m.reason;return;}
  if(m.t==='closed'){errReason='closed';return;}
  fire(m.t,m);};
 ws.onclose=()=>{clearInterval(pingT);pingT=0;fire('close',{byMe,reason:errReason||(byMe?'':'network'),text:REASONS[errReason||'network']||'연결이 끊겼습니다'});};
 ws.onerror=()=>{};
 return conn;
}

let styled=false;
function injectStyle(){if(styled)return;styled=true;const s=document.createElement('style');s.textContent=`
.coop-box{display:flex;flex-direction:column;gap:10px;align-items:center;max-width:420px;margin:0 auto;text-align:center}
.coop-box[hidden]{display:none}
.coop-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;width:100%}
.coop-box input{background:#0d0c18;border:1px solid #3b3558;color:#fff;border-radius:10px;min-height:40px;padding:6px 12px;font-size:15px;font-weight:700;width:150px;text-align:center}
.coop-box input.coop-code{width:110px;letter-spacing:.2em;font-size:18px}
.coop-room-title{font-size:18px;font-weight:900;color:#ffe2b0;margin:0}
.coop-lobby-rooms{width:100%}.coop-lobby-rooms .coop-rooms{margin:4px 0 0;max-width:none}
.coop-rooms .g[hidden]{display:none}
.coop-players{list-style:none;margin:0;padding:0;display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.coop-players li{padding:6px 12px;border-radius:999px;background:#ffffff14;border:1px solid #ffffff22;color:#efeaff;font-size:13px;font-weight:800}
.coop-players li.me{border-color:#ffc27a;color:#ffe2b0}
.coop-msg{min-height:1.4em;font-size:13px;color:#b9b3d6;margin:0}
.coop-msg.err{color:#ff9a9a}
.coop-rooms{margin:12px auto 0;max-width:520px;text-align:left}
.coop-rooms h3{font-size:13px;font-weight:900;color:#efeaff;margin:0 0 6px;display:flex;justify-content:space-between;align-items:center}
.coop-rooms h3 small{font-weight:700;color:#9a94b8;font-size:11px}
.coop-rooms ul{list-style:none;margin:0;padding:0;display:grid;gap:6px;max-height:190px;overflow:auto}
.coop-rooms li button{width:100%;display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:10px;border:1px solid #ffffff22;background:#ffffff0d;color:#efeaff;font-size:13px;cursor:pointer;text-align:left}
.coop-rooms li button:hover{border-color:#ffc27a;background:#ffffff18}
.coop-rooms .g{font-size:11px;font-weight:900;padding:2px 7px;border-radius:999px;background:#ffffff1c;white-space:nowrap}
.coop-rooms .g.rift{color:#ffb38a}.coop-rooms .g.shooter{color:#7fe3ff}.coop-rooms .g.ship{color:#9fffb0}
.coop-rooms .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800}
.coop-rooms .n{font-size:12px;color:#b9b3d6;white-space:nowrap}
.coop-rooms .empty{font-size:12px;color:#9a94b8;padding:6px 2px}`;document.head.append(s);}

/** 방 만들기/참가 화면을 root에 그린다.
 *  opts: {game, max, btnClass, primaryClass, hint, onJoin(conn), onStart(conn), onBack(), onClose(info)} */
function lobby(root,opts){
 injectStyle();
 let conn=null;
 const el=(tag,props={},kids=[])=>{const e=document.createElement(tag);Object.assign(e,props);e.append(...kids);return e;};
 const btn=(text,primary,onclick)=>el('button',{type:'button',className:(opts.btnClass||'')+(primary?' '+(opts.primaryClass||''):''),textContent:text,onclick});
 let savedName='';try{savedName=localStorage.getItem('coopName')||'';}catch{}
 const nameIn=el('input',{maxLength:12,placeholder:'내 이름',value:savedName,ariaLabel:'내 이름'});
 const msg=el('p',{className:'coop-msg',role:'status'});
 const say=(t,err)=>{msg.textContent=t;msg.classList.toggle('err',!!err);};
 const codeIn=el('input',{className:'coop-code',maxLength:4,placeholder:'방 코드',inputMode:'numeric',autocomplete:'off',ariaLabel:'방 코드 4자리'});
 const joinByCode=()=>{const c=codeIn.value.replace(/\D/g,'');if(/^\d{4}$/.test(c))go('join',c);else{say('방 코드 4자리를 넣어 주세요',true);codeIn.focus();}};
 codeIn.oninput=()=>{codeIn.value=codeIn.value.replace(/\D/g,'').slice(0,4);};
 codeIn.onkeydown=e=>{if(e.key==='Enter')joinByCode();};
 const pick=el('div',{className:'coop-box'});
 const room=el('div',{className:'coop-box',hidden:true});
 const roomTitle=el('h3',{className:'coop-room-title'}),list=el('ul',{className:'coop-players'}),wait=el('p',{className:'coop-msg'});
 const rooms=el('div',{className:'coop-lobby-rooms'});
 const startBtn=btn('함께 시작 →',true,()=>{if(conn?.isHost&&conn.players.length>=2)opts.onStart?.(conn);});
 const leaveBtn=btn('방 나가기',false,()=>leave());
 // 방 공유: 이 링크를 연 친구는 이 방 대기실로 바로 들어온다(?join=코드).
 const shareBtn=btn('🔗 방 공유',false,()=>shareRoom());
 async function shareRoom(){
  if(!conn?.code)return;const url=location.origin+location.pathname+'?join='+conn.code;
  const title=document.title.split(/[·|]/)[0].trim()||'PartyGame';
  if(navigator.share){try{await navigator.share({title:`${title} 함께 하기`,text:`${conn.name(0)} 님의 ${title} 방에 들어와요`,url});return;}catch(e){if(e&&e.name==='AbortError')return;}}
  try{await navigator.clipboard.writeText(url);say('방 링크를 복사했어요. 친구에게 보내 주세요.');}
  catch{say('이 링크를 친구에게 보내 주세요: '+url);}
 }
 pick.append(
  el('p',{className:'coop-msg',textContent:opts.hint||`친구와 최대 ${opts.max}명까지 함께 합니다.`}),
  el('div',{className:'coop-row'},[nameIn]),
  // 빠른 매칭: 기다리는 방이 있으면 들어가고, 없으면 방을 열어 다음 사람을 기다린다.
  el('div',{className:'coop-row'},[btn('⚡ 빠른 매칭',true,()=>go('quick')),btn('방 만들기',false,()=>go('create'))]),
  el('div',{className:'coop-row'},[codeIn,btn('코드로 입장',false,joinByCode)]),
  rooms,
  btn('← 혼자 하기로',false,()=>{leave();opts.onBack?.();}));
 room.append(roomTitle,list,wait,el('div',{className:'coop-row'},[startBtn,shareBtn,leaveBtn]));
 root.replaceChildren(pick,room,msg);
 let roomsView=null;
 function render(){
  const inRoom=!!conn&&conn.slot>=0;pick.hidden=inRoom;room.hidden=!inRoom;if(!inRoom)return;
  roomTitle.textContent=`대기실 · 코드 ${conn.code} · ${conn.players.length}/${opts.max}명`;
  list.replaceChildren(...conn.players.map(p=>el('li',{className:p.slot===conn.slot?'me':'',textContent:(p.slot===0?'👑 ':'')+p.name})));
  startBtn.hidden=!conn.isHost;startBtn.disabled=conn.players.length<2;shareBtn.hidden=conn.players.length>=opts.max;
  const full=conn.players.length>=opts.max;
  wait.textContent=conn.isHost?(conn.players.length<2?(conn.open?'같이 할 사람을 찾는 중… 다 모이면 바로 시작합니다':'방 코드를 알려 주거나 방을 공유하세요. 친구는 방 목록에서도 들어올 수 있습니다')
   :conn.open&&full?'다 모였습니다. 곧 시작합니다':`${conn.players.length}명 모였습니다. 시작을 누르세요`):'방장이 시작하길 기다리는 중…';
  // 빠른 매칭 방이 꽉 차면 방장 화면에서 저절로 시작한다.
  if(conn.isHost&&conn.open&&full&&!autoT){const c=conn;autoT=setTimeout(()=>{autoT=0;if(conn===c&&c.isHost&&c.players.length>=opts.max)opts.onStart?.(c);},1200);}
 }
 let autoT=0;
 function go(mode,code){
  leave(true);const name=nameIn.value.trim().slice(0,12);try{localStorage.setItem('coopName',name);}catch{}
  say(mode==='quick'?'같이 할 사람을 찾는 중…':'연결하는 중…');
  const c=conn=connect({game:opts.game,mode,code,name});
  c.on('roster',()=>{if(conn!==c)return;say('');render();opts.onRoster?.(c);});
  c.on('close',info=>{if(conn!==c)return;conn=null;render();if(!info.byMe){say(info.text,true);opts.onClose?.(info);}});
  opts.onJoin?.(c);
 }
 function leave(silent){clearTimeout(autoT);autoT=0;if(conn){const c=conn;conn=null;c.close();}render();if(!silent)say('');roomsView?.refresh();}
 render();
 roomsView=roomList(rooms,{game:opts.game,only:true,onJoin:code=>go('join',code)});
 return{get conn(){return conn;},leave,render,say,
  /** 방 목록에서 누른 방으로 바로 들어간다. */
  joinCode(code){if(/^\d{4}$/.test(code))go('join',code);},
  /** 게임이 끝나 방 화면으로 돌아올 때(연결은 그대로). */
  show(){render();}};
}

const GAME_INFO={rift:{name:'던전엔드레곤',page:'/arcade/rift-blade.html'},shooter:{name:'1945EX',page:'/arcade/space-shooter.html'},ship:{name:'리그오브배틀쉽',page:'https://ship.partygame.pe.kr/'}};
/** 열린 방 목록(던전엔드레곤·1945EX·리그오브배틀쉽). 같은 게임 방은 onJoin(code), 다른 게임 방은 그 게임 페이지로 보낸다. */
function roomList(root,{game,onJoin,only}={}){
 injectStyle();
 const box=document.createElement('div');box.className='coop-rooms';box.setAttribute('aria-live','polite');
 const head=document.createElement('h3');head.textContent='지금 열린 방';const note=document.createElement('small');head.append(note);
 const ul=document.createElement('ul');box.append(head,ul);root.append(box);
 const url=serverUrl().replace(/^ws/,'http')+'/rooms';let timer=0,busy=false;
 function draw(rooms){
  ul.replaceChildren();if(only)rooms=rooms.filter(r=>r.game===game);
  if(!rooms.length){const li=document.createElement('li');li.className='empty';li.textContent=only?'열린 방이 없습니다. 방을 만들면 친구 화면의 방 목록에 나타납니다.':'열린 방이 없습니다. 방을 만들어 친구를 불러 보세요.';ul.append(li);return;}
  rooms.sort((a,b)=>(a.game===game?0:1)-(b.game===game?0:1));
  for(const r of rooms){const info=GAME_INFO[r.game];if(!info)continue;
   const li=document.createElement('li'),b=document.createElement('button');b.type='button';
   const g=document.createElement('span');g.className='g '+r.game;g.textContent=info.name;
   const t=document.createElement('span');t.className='t';t.textContent=(r.locked?'🔒 ':'')+(r.game==='ship'?r.host:`${r.host} 님의 방`);if(only)g.hidden=true;
   const n=document.createElement('span');n.className='n';n.textContent=`${r.players}/${r.max}명${r.playing?' · 진행 중':''} 참가 →`;
   b.append(g,t,n);b.onclick=()=>{
    if(r.game===game&&onJoin)onJoin(String(r.code));
    else if(r.game==='ship')location.href=info.page+'?room='+encodeURIComponent(r.code);
    else location.href=info.page+'?join='+encodeURIComponent(r.code);};
   li.append(b);ul.append(li);}
 }
 async function refresh(){
  if(busy||document.hidden||!box.isConnected||!box.offsetParent)return;busy=true;
  try{const res=await fetch(url,{cache:'no-store'});const j=await res.json();draw(Array.isArray(j.rooms)?j.rooms:[]);note.textContent='5초마다 새로 고침';}
  catch{ul.replaceChildren();const li=document.createElement('li');li.className='empty';li.textContent='방 목록 서버에 연결할 수 없습니다.';ul.append(li);note.textContent='';}
  finally{busy=false;}
 }
 refresh();timer=setInterval(refresh,5000);document.addEventListener('visibilitychange',refresh);
 return{refresh,stop(){clearInterval(timer);}};
}
/** 지연 보정. 방장이 보낸 위치는 (왕복 지연 + 받은 뒤 지난 시간)만큼 늦은 것이라,
 *  두 스냅샷 사이 속도로 그만큼 앞을 내다본 곳을 목표로 삼는다. 화면 위치가 목표와 어긋난 몫은 순간이동 없이 조금씩 줄인다.
 *  track(o,x,y,t,prev,lead): 새 스냅샷. t는 보낸 쪽 시계(초), prev는 같은 대상의 이전 객체(없으면 처음 본 것), lead는 내다볼 시간(초).
 *  step(o,dt,lead): 매 프레임 화면 위치(o.x,o.y)를 갱신. */
const Smooth={AGE_MAX:.15,TAU:.12,JUMP:140,VMAX:1600,VNEW:.6,
 lead(conn,max=.25){return conn&&!conn.isHost?Math.min(max,(conn.rtt||0)/1000):0;},
 track(o,x,y,t,prev,lead=0){
  const now=performance.now()/1000;if(typeof t!=='number'||!isFinite(t))t=now;
  let vx=0,vy=0;const rx=prev&&typeof prev.x==='number'?prev.x:x,ry=prev&&typeof prev.y==='number'?prev.y:y;
  if(prev&&prev.sT!==undefined){const d=t-prev.sT,mx=x-prev.sX,my=y-prev.sY;
   if(Math.hypot(mx,my)>Smooth.JUMP){vx=vy=0;}
   else if(d>.005&&d<.6){vx=mx/d*Smooth.VNEW+(prev.sVx||0)*(1-Smooth.VNEW);vy=my/d*Smooth.VNEW+(prev.sVy||0)*(1-Smooth.VNEW);}
   else{vx=prev.sVx||0;vy=prev.sVy||0;}
   const v=Math.hypot(vx,vy);if(v>Smooth.VMAX){vx*=Smooth.VMAX/v;vy*=Smooth.VMAX/v;}}
  o.sX=x;o.sY=y;o.sT=t;o.sAt=now;o.sVx=vx;o.sVy=vy;
  o.oX=rx-(x+vx*lead);o.oY=ry-(y+vy*lead);if(Math.hypot(o.oX,o.oY)>Smooth.JUMP)o.oX=o.oY=0;
  o.x=rx;o.y=ry;return o;},
 step(o,dt,lead=0){
  if(o.sT===undefined)return;const age=Math.min(Smooth.AGE_MAX,performance.now()/1000-o.sAt),k=Math.exp(-dt/Smooth.TAU),ahead=lead+Math.max(0,age);
  o.oX*=k;o.oY*=k;o.x=o.sX+o.sVx*ahead+o.oX;o.y=o.sY+o.sVy*ahead+o.oY;}
};
/** ?join=1234 로 들어오면 그 방 코드 */
const joinParam=()=>{const c=new URLSearchParams(location.search).get('join');return c&&/^\d{4}$/.test(c)?c:null;};

window.CoopNet={connect,lobby,roomList,joinParam,serverUrl,REASONS,Smooth};
})();
