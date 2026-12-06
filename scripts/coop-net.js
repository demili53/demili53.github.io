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
 const conn={slot:-1,code:'',players:[],get isHost(){return this.slot===0;},get connected(){return ws.readyState===1;},
  on(t,fn){(handlers[t]||(handlers[t]=[])).push(fn);return conn;},
  off(t){delete handlers[t];return conn;},
  send(o){if(ws.readyState===1)ws.send(typeof o==='string'?o:JSON.stringify(o));},
  close(){byMe=true;try{ws.close();}catch{}},
  name(slot){return conn.players.find(x=>x.slot===slot)?.name||`P${slot+1}`;}};
 ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}
  if(m.t==='roster'){conn.slot=m.you;conn.code=m.code;conn.players=m.players;fire('roster',m);return;}
  if(m.t==='g'){if(m.d&&typeof m.d==='object')fire('guest',m.s,m.d);return;}
  if(m.t==='error'){errReason=m.reason;return;}
  if(m.t==='closed'){errReason='closed';return;}
  fire(m.t,m);};
 ws.onclose=()=>fire('close',{byMe,reason:errReason||(byMe?'':'network'),text:REASONS[errReason||'network']||'연결이 끊겼습니다'});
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
.coop-code-big{font-size:34px;font-weight:900;letter-spacing:.25em;color:#ffe2b0;line-height:1.1}
.coop-players{list-style:none;margin:0;padding:0;display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.coop-players li{padding:6px 12px;border-radius:999px;background:#ffffff14;border:1px solid #ffffff22;color:#efeaff;font-size:13px;font-weight:800}
.coop-players li.me{border-color:#ffc27a;color:#ffe2b0}
.coop-msg{min-height:1.4em;font-size:13px;color:#b9b3d6;margin:0}
.coop-msg.err{color:#ff9a9a}`;document.head.append(s);}

/** 방 만들기/참가 화면을 root에 그린다.
 *  opts: {game, max, btnClass, primaryClass, hint, onJoin(conn), onStart(conn), onBack(), onClose(info)} */
function lobby(root,opts){
 injectStyle();
 let conn=null;
 const el=(tag,props={},kids=[])=>{const e=document.createElement(tag);Object.assign(e,props);e.append(...kids);return e;};
 const btn=(text,primary,onclick)=>el('button',{type:'button',className:(opts.btnClass||'')+(primary?' '+(opts.primaryClass||''):''),textContent:text,onclick});
 let savedName='';try{savedName=localStorage.getItem('coopName')||'';}catch{}
 const nameIn=el('input',{maxLength:12,placeholder:'내 이름',value:savedName,ariaLabel:'내 이름'});
 const codeIn=el('input',{className:'coop-code',maxLength:4,inputMode:'numeric',placeholder:'코드',ariaLabel:'방 코드'});
 codeIn.oninput=()=>{codeIn.value=codeIn.value.replace(/\D/g,'').slice(0,4);};
 const msg=el('p',{className:'coop-msg',role:'status'});
 const say=(t,err)=>{msg.textContent=t;msg.classList.toggle('err',!!err);};
 const pick=el('div',{className:'coop-box'});
 const room=el('div',{className:'coop-box',hidden:true});
 const codeBig=el('div',{className:'coop-code-big'}),list=el('ul',{className:'coop-players'}),wait=el('p',{className:'coop-msg'});
 const startBtn=btn('함께 시작 →',true,()=>{if(conn?.isHost&&conn.players.length>=2)opts.onStart?.(conn);});
 const leaveBtn=btn('방 나가기',false,()=>leave());
 pick.append(
  el('p',{className:'coop-msg',textContent:opts.hint||`친구와 최대 ${opts.max}명까지 함께 합니다. 방을 만들고 코드를 알려 주세요.`}),
  el('div',{className:'coop-row'},[nameIn]),
  el('div',{className:'coop-row'},[btn('방 만들기',true,()=>go('create')),btn('빠른 참가',false,()=>go('quick'))]),
  el('div',{className:'coop-row'},[codeIn,btn('코드로 참가',false,()=>{if(codeIn.value.length!==4){say('방 코드 4자리를 넣어 주세요',true);codeIn.focus();return;}go('join',codeIn.value);})]),
  btn('← 혼자 하기로',false,()=>{leave();opts.onBack?.();}));
 room.append(el('small',{textContent:'방 코드',style:'color:#b9b3d6;font-weight:800'}),codeBig,list,wait,el('div',{className:'coop-row'},[startBtn,leaveBtn]));
 root.replaceChildren(pick,room,msg);
 function render(){
  const inRoom=!!conn&&conn.slot>=0;pick.hidden=inRoom;room.hidden=!inRoom;if(!inRoom)return;
  codeBig.textContent=conn.code;
  list.replaceChildren(...conn.players.map(p=>el('li',{className:p.slot===conn.slot?'me':'',textContent:(p.slot===0?'👑 ':'')+p.name})));
  startBtn.hidden=!conn.isHost;startBtn.disabled=conn.players.length<2;
  wait.textContent=conn.isHost?(conn.players.length<2?'친구가 들어오길 기다리는 중… 코드를 알려 주세요':`${conn.players.length}명 모였습니다. 시작을 누르세요`):'방장이 시작하길 기다리는 중…';
 }
 function go(mode,code){
  leave(true);const name=nameIn.value.trim().slice(0,12);try{localStorage.setItem('coopName',name);}catch{}
  say('연결하는 중…');
  const c=conn=connect({game:opts.game,mode,code,name});
  c.on('roster',()=>{if(conn!==c)return;say('');render();opts.onRoster?.(c);});
  c.on('close',info=>{if(conn!==c)return;conn=null;render();if(!info.byMe){say(info.text,true);opts.onClose?.(info);}});
  opts.onJoin?.(c);
 }
 function leave(silent){if(conn){const c=conn;conn=null;c.close();}render();if(!silent)say('');}
 render();
 return{get conn(){return conn;},leave,render,say,
  /** 게임이 끝나 방 화면으로 돌아올 때(연결은 그대로). */
  show(){render();}};
}

window.CoopNet={connect,lobby,serverUrl,REASONS};
})();
