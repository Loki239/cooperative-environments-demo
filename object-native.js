/* Native diagrams adapted to the object-story stage; E044 preserves its hidden route state. */
(()=>{
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const finite=(x,d=0)=>Number.isFinite(Number(x))?Number(x):d;

function outer(id,name,caption,body){
 return `<svg class="catalogue-scene" data-environment="${esc(id)}" data-renderer="object-${esc(id.toLowerCase())}" viewBox="0 -38 640 338" role="img" aria-label="${esc(name)}"><defs>
 <linearGradient id="native-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f5f8f6"/><stop offset=".46" stop-color="#becdc8"/><stop offset="1" stop-color="#718783"/></linearGradient>
 <linearGradient id="native-glass" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".92"/><stop offset="1" stop-color="#d7e8e4" stop-opacity=".92"/></linearGradient>
 <filter id="native-shadow" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="2"/><feOffset dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".2"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs><rect x="0" y="-38" width="640" height="338" rx="16" fill="#f5f7f4"/><text class="scene-event-caption" x="320" y="-14" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="700" fill="#233c50">${esc(caption)}</text>${body}</svg>`;
}

function extract(svg){
 const match=String(svg||'').match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
 if(!match)return null;
 const vb=match[1].match(/\bviewBox=["']([^"']+)["']/i)?.[1]||'0 0 560 470';
 return {body:match[2],viewBox:vb};
}

function graphCaption(frame,full,context){
 const c=context.case||{},root=c.root||context.role||'A',state=frame?.state||{};
 if(state.answered===true&&state.answer!==null&&state.answer!==undefined)return `${root} ответил: ${state.answer}`;
 const assignment=full?c.assignment:context.role===root?frame?.observations?.[root]?.assignment:null;
 return assignment?.target?`${root} ищет расстояние до ${assignment.target}`:'Команда собирает сведения о скрытой сети';
}

function leverCaption(frame,full,actions,context){
 const state=frame?.state||{},before=context.before?.state||state,gain=(state.score||0)-(before.score||0);
 const pressed=Object.entries(actions||{}).filter(([a,c])=>c?.press===true&&(full||a===context.role)).map(([a])=>a);
 if(state.current?.[0]==='end')return `Игра завершена. Команда набрала ${state.score} очков.`;
 if(gain>0)return `${pressed.length===1?pressed[0]+' нажимает рычаг':'Командная выплата'}: +${gain} очков. Счёт: ${state.score}.`;
 if(before.current?.[0]==='play')return `Рабочий ход: без выплаты. Счёт: ${state.score}.`;
 return `Участники обмениваются ставками и согласуют нажатия. Счёт: ${state.score||0}.`;
}

function nativeDiagram(data,frame,full,actions,context){
 let fallback='';
 try{fallback=typeof context.fallback==='function'?context.fallback(frame,full,actions):context.fallback||'';}catch{}
 const content=extract(fallback);if(content&&data.id==='GL023')content.body=content.body.replace(/font-size="([0-9.]+)"/g,(_,n)=>`font-size="${Math.max(18,Number(n))}"`);const vb=(content?.viewBox||'0 0 560 470').trim().split(/[ ,]+/).map(Number);
 const viewBox=vb.length===4&&vb.every(Number.isFinite)?vb:[0,0,560,470];
 const [x,y,w,h]=viewBox,scale=Math.min(640/w,300/h),dx=(640-w*scale)/2-x*scale,dy=(300-h*scale)/2-y*scale;
 const caption=data.id==='GRAPH'?graphCaption(frame,full,context):leverCaption(frame,full,actions,context);
 const body=content?`<svg class="native-diagram" x="0" y="0" width="640" height="300" viewBox="${viewBox.join(' ')}" preserveAspectRatio="xMidYMid meet">${content.body}</svg>`:`<text x="320" y="145" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="#536979">Схема среды недоступна</text>`;
 return {svg:outer(data.id,data.name,caption,body),point:p=>({x:dx+p.x*scale,y:dy+p.y*scale})};
}

function callList(actions){
 if(Array.isArray(actions))return actions.map(x=>[x.actor,x]);
 if(actions?.actor)return [[actions.actor,actions]];
 return Object.entries(actions||{});
}
function toolCall(call){return call?.action?.tool?call.action:call?.tool?call:call;}
function stateFor(frame,full,role){
 const state=frame?.state||{},obs=frame?.observations?.[role]||{};
 const get=(key,observationKey=key)=>full&&own(state,key)?state[key]:own(obs,observationKey)?obs[observationKey]:undefined;
 return {state,obs,get};
}
function gate(id,y,open,oldOpen,delivered,animate){
 const swing=id===0?-68:68,oldSwing=oldOpen?swing:0,currentSwing=open?swing:0;
 const flapAnim=animate&&oldOpen!==open?`<animateTransform attributeName="transform" type="rotate" from="${oldSwing} 423 ${y}" to="${currentSwing} 423 ${y}" dur=".72s" fill="freeze"/>`:'';
 const capsule=delivered?`<g transform="translate(455 ${y})"><rect x="-13" y="-6" width="26" height="12" rx="6" fill="#d08a46" stroke="#754d32" stroke-width="1.5"/><path d="M-6 -5V5M5 -5V5" stroke="#ffe2b7" stroke-width="1.5"/></g>`:'';
 return `<g data-object="receiver-T${id}" data-target="receiver-T${id}" data-state="${open?'open':'closed'}" filter="url(#native-shadow)">
 <ellipse cx="455" cy="${y+22}" rx="45" ry="6" fill="#334a4b" opacity=".13"/><path d="M426 ${y-24}Q426 ${y-29} 434 ${y-30}H478Q486 ${y-28} 486 ${y-23}V${y+21}Q484 ${y+27} 477 ${y+28}H434Q426 ${y+26} 426 ${y+20}Z" fill="url(#native-metal)" stroke="#586f70" stroke-width="2"/><rect x="438" y="${y-17}" width="34" height="34" rx="7" fill="url(#native-glass)" stroke="#738987" stroke-width="1.5"/><path d="M442 ${y-11}H468V${y-4}H442Z" fill="#e2a35f" opacity=".75"/><path d="M424 ${y-21}V${y+20}" stroke="#344b4d" stroke-width="4" stroke-linecap="round"/><g transform="rotate(${currentSwing} 423 ${y})">${flapAnim}<path d="M423 ${y-17}V${y+17}" stroke="#986943" stroke-width="5" stroke-linecap="round"/><circle cx="423" cy="${y}" r="3" fill="#d4b481"/></g>${capsule}<rect x="433" y="${y-39}" width="44" height="17" rx="7" fill="#fff" stroke="#9baea8"/><text x="455" y="${y-27}" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#405957">T${id}</text></g>`;
}

function capsuleScene(data,frame,full,actions,context){
 const role=context.role||'A',cur=stateFor(frame,full,role),oldFrame=context.before||{},old=stateFor(oldFrame,full,role);
 const stageValue=full?cur.state.stage:cur.obs.current_destination===null?2:finite(cur.obs.stage,1)-1;
 const stage=Number.isFinite(Number(stageValue))?Math.max(0,Math.min(2,Number(stageValue))):Math.max(0,Math.min(2,finite(cur.obs.stage,1)-1));
 const oldStageValue=full?old.state.stage:old.obs.current_destination===null?2:finite(old.obs.stage,1)-1;
 const oldStage=Number.isFinite(Number(oldStageValue))?Math.max(0,Math.min(2,Number(oldStageValue))):Math.max(0,Math.min(2,finite(old.obs.stage,1)-1));
 const pressure=cur.get('pressure'),oldPressure=old.get('pressure');
 const route=cur.get('route'),oldRoute=old.get('route');
 let open=cur.get('open_target');if(open===undefined){const o=cur.obs.open_receiver;open=typeof o==='string'&&/^T[01]$/.test(o)?Number(o.slice(1)):null;}
 let oldOpen=old.get('open_target');if(oldOpen===undefined){const o=old.obs.open_receiver;oldOpen=typeof o==='string'&&/^T[01]$/.test(o)?Number(o.slice(1)):null;}
 const delivered=full&&Array.isArray(cur.state.delivered)?cur.state.delivered:role==='C'?cur.obs.received_capsules?.map(x=>Number(String(x).slice(1))):role==='A'&&Number.isFinite(cur.obs.capsules_remaining)?[...Array(2-cur.obs.capsules_remaining).keys()]:[...Array(stage).keys()];
 const oldDelivered=full&&Array.isArray(old.state.delivered)?old.state.delivered:role==='C'?old.obs.received_capsules?.map(x=>Number(String(x).slice(1))):role==='A'&&Number.isFinite(old.obs.capsules_remaining)?[...Array(2-old.obs.capsules_remaining).keys()]:[...Array(oldStage).keys()];
 const nowDelivery=(delivered||[]).length>(oldDelivered||[]).length?(delivered||[]).at(-1):null;
 const currentAction=callList(actions).map(([,c])=>toolCall(c)).find(c=>c?.tool&&c.tool!=='wait');
 const release=currentAction?.tool==='release_capsule';
 const readCurrent=callList(actions).some(([actor,c])=>actor==='C'&&toolCall(c)?.tool==='read_target_flow');
 let reading;
 if(full){const p=cur.state.probes?.[String(Math.min(stage,1))];if(p&&typeof p.target_flow==='boolean')reading=p.target_flow;}
 else if(role==='C'&&readCurrent&&typeof cur.obs.last_tool_result?.target_flow==='boolean')reading=cur.obs.last_tool_result.target_flow;
 const animate=context.animate===true,routeAngle=route==='R'?25:route==='L'?-25:0,oldAngle=oldRoute==='R'?25:oldRoute==='L'?-25:0;
 const pressureAngle=pressure===true||pressure===1?38:pressure===false||pressure===0?-38:0,oldPressureAngle=oldPressure===true||oldPressure===1?38:oldPressure===false||oldPressure===0?-38:0;
 const routeAnim=animate&&route!==oldRoute?`<animateTransform attributeName="transform" type="rotate" from="${oldAngle} 280 225" to="${routeAngle} 280 225" dur=".65s" fill="freeze"/>`:'';
 const pressureAnim=animate&&pressure!==oldPressure?`<animateTransform attributeName="transform" type="rotate" from="${oldPressureAngle} 115 178" to="${pressureAngle} 115 178" dur=".55s" fill="freeze"/>`:'';
 const cartIndex=stage===0?'I':'II',oldCartIndex=oldStage===0?'I':'II';
 const cartAnim=animate&&oldCartIndex!==cartIndex?'<animateTransform attributeName="transform" type="translate" from="0 -12" to="0 0" dur=".75s" fill="freeze"/>':'';
 const pressureClass=pressure===undefined?'unknown':pressure?'pressurized':'stopped';
 const flowColor=pressure?'#4b9db6':'#9eb8b3';
 let branch=`<path d="M158 220H266M296 220H348C390 220 388 130 423 130M348 220C390 220 388 270 423 270" fill="none" stroke="#536c6d" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M158 220H266" fill="none" stroke="${flowColor}" stroke-width="4" stroke-linecap="round"${pressure?' stroke-dasharray="8 10"':''}>${animate&&pressure&&!oldPressure?'<animate attributeName="stroke-dashoffset" from="24" to="0" dur=".7s" fill="freeze"/>':''}</path>`;
 let cartMotion='';
 if(release&&nowDelivery!==null&&animate){const ty=nowDelivery===0?130:270;cartMotion=`<g data-motion="capsule-delivery"><rect x="-14" y="-7" width="28" height="14" rx="7" fill="#d08a46" stroke="#754d32" stroke-width="1.5"/><path d="M-6 -6V6M5 -6V6" stroke="#ffe2b7" stroke-width="1.5"/><animateMotion path="M170 220 L348 220 C390 220 388 ${ty} 455 ${ty}" dur=".95s" fill="freeze"/></g>`;}
 else if((delivered||[]).length){cartMotion=(delivered||[]).map(t=>`<g data-motion="delivered-capsule" transform="translate(455 ${t===0?130:270})"><rect x="-13" y="-6" width="26" height="12" rx="6" fill="#d08a46" stroke="#754d32" stroke-width="1.5"/><path d="M-6 -5V5M5 -5V5" stroke="#ffe2b7" stroke-width="1.5"/></g>`).join('');}
 const receiver0Open=open===0,receiver1Open=open===1,visibleDelivered=(delivered||[]).filter(t=>!(release&&nowDelivery===t&&animate));
 const sensorText=reading===undefined?'—':reading?'ДА':'НЕТ';
 const sensorAngle=reading===undefined?0:reading?30:-30;
 const failure=(full?cur.state.failure:null)||cur.obs.last_tool_result?.failure||cur.obs.last_tool_result?.error;
 const taskStep=stage>=2?'Доставки завершены':`Капсула ${stage+1} из 2`;
 const actor=callList(actions).find(([,c])=>toolCall(c)?.tool&&toolCall(c).tool!=='wait')?.[0];
 let caption=`${taskStep} · ${pressure===undefined?'давление не видно':pressure?'поток под давлением':'насос остановлен'}`;
 if(actor==='A'&&currentAction?.tool==='stop_pump')caption='A останавливает насос перед переключением';
 else if(actor==='A'&&currentAction?.tool==='start_test_flow')caption='A запускает проверочный поток';
 else if(actor==='A'&&currentAction?.tool==='release_capsule')caption=nowDelivery===null?'Капсула потеряна при выпуске':`A выпускает капсулу в T${nowDelivery}`;
 else if(actor==='B'&&currentAction?.tool==='set_route')caption=`B переводит переключатель в ${currentAction.arguments?.route||'новое положение'}`;
 else if(actor==='C'&&currentAction?.tool==='open_receiver')caption=`C открывает приёмник T${currentAction.arguments?.target??'?'}`;
 else if(actor==='C'&&currentAction?.tool==='read_target_flow')caption='C проверяет поток у открытого приёмника';
 else {const sender=callList(actions).find(([,c])=>c?.message?.text)?.[0];if(sender)caption=sender==='C'?'C передаёт показание команде':`${sender} передаёт сообщение`;}
 const target=outer(data.id,data.name,caption,`<defs>
 <linearGradient id="e044-wall" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#edf4f0"/><stop offset="1" stop-color="#d6e0d9"/></linearGradient>
 <linearGradient id="e044-shell" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f9fbf8"/><stop offset=".5" stop-color="#c9d5cf"/><stop offset="1" stop-color="#879994"/></linearGradient>
 </defs>
 <rect x="18" y="20" width="604" height="270" rx="18" fill="url(#e044-wall)" stroke="#c5d2cb" stroke-width="1.5"/>
 <path d="M30 254H610V279H30Z" fill="#bdcbc3"/><path d="M30 254H610" stroke="#8ea29a" stroke-width="2"/>
 <g opacity=".45"><path d="M22 55H618M22 95H618M22 235H618" stroke="#c7d4ce" stroke-width="1"/><circle cx="34" cy="37" r="3" fill="#9dafa7"/><circle cx="606" cy="37" r="3" fill="#9dafa7"/></g>
 ${branch}
 <g data-object="pump" data-target="pump" data-state="${pressureClass}" filter="url(#native-shadow)">
  <ellipse cx="115" cy="253" rx="68" ry="8" fill="#34484a" opacity=".16"/><path d="M58 199Q58 190 69 187H159Q171 190 171 201V239Q168 250 159 252H70Q59 249 58 239Z" fill="url(#native-shell)" stroke="#526a69" stroke-width="2.3"/><path d="M73 198H153V236H73Z" fill="#415b5b" stroke="#7c918a" stroke-width="1.4"/><path d="M82 205H144V228H82Z" fill="#b9d1c9" stroke="#738b83" stroke-width="1.2"/><path d="M86 217H141" stroke="#526d69" stroke-width="3"/><path d="M113 211V223" stroke="#a65f3f" stroke-width="3" stroke-linecap="round"/>
  <circle cx="115" cy="178" r="19" fill="#f5f6ef" stroke="#536d6d" stroke-width="2"/><path d="M102 178A13 13 0 0 1 128 178" fill="none" stroke="#90a39b" stroke-width="1.5"/><g transform="rotate(${pressureAngle} 115 178)">${pressureAnim}<path d="M115 178V166" stroke="#bd5c49" stroke-width="2.5" stroke-linecap="round"/><circle cx="115" cy="178" r="2.5" fill="#405957"/></g>
  <rect x="79" y="235" width="72" height="18" rx="7" fill="#fff" stroke="#91a49c"/><text x="115" y="248" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#405957">A · НАСОС</text><path d="M70 253V261M158 253V261" stroke="#536c69" stroke-width="4" stroke-linecap="round"/>
 </g>
 <g data-object="cartridge" data-target="cartridge" data-state="stage-${Math.min(stage,1)}" filter="url(#native-shadow)">
  <path d="M245 51Q245 43 255 40H382Q392 43 392 52V103Q389 111 381 112H256Q246 110 245 102Z" fill="url(#e044-shell)" stroke="#5d7472" stroke-width="2"/><path d="M258 57H379V94H258Z" fill="#3e5859" stroke="#91a49c" stroke-width="1.4"/><g data-motion="cartridge-insert">${cartAnim}<path d="M269 64Q269 59 276 58H360Q367 60 367 65V87Q365 92 359 93H277Q269 91 269 86Z" fill="url(#native-metal)" stroke="#4e6968" stroke-width="1.7"/><path d="M278 66H358V84H278Z" fill="#dae6df" stroke="#8a9e96" stroke-width="1"/><path d="M282 75H354" stroke="#aa7750" stroke-width="3" stroke-linecap="round"/><circle cx="285" cy="75" r="4" fill="#d6a165" stroke="#795c3f"/><circle cx="351" cy="75" r="4" fill="#d6a165" stroke="#795c3f"/><rect x="310" y="63" width="25" height="25" rx="7" fill="#fff" stroke="#8da19a"/><text x="322" y="80" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="700" fill="#465f5c">${cartIndex}</text></g>
  <path d="M322 112V143" stroke="#617b77" stroke-width="8"/><path d="M322 112V143" stroke="#b4cbc4" stroke-width="2"/><rect x="286" y="116" width="72" height="16" rx="6" fill="#fff" stroke="#9baea7"/><text x="322" y="127" text-anchor="middle" font-family="Arial,sans-serif" font-size="10.5" font-weight="700" fill="#405957">КАРТРИДЖ</text>
 </g>
 <g data-object="route-switch" data-target="route-switch" data-state="${route??'unknown'}" filter="url(#native-shadow)">
  <circle cx="280" cy="225" r="31" fill="url(#native-metal)" stroke="#516967" stroke-width="2.3"/><circle cx="280" cy="225" r="21" fill="#e7eee8" stroke="#879a92" stroke-width="1.5"/><path d="M265 225H295" stroke="#526b69" stroke-width="2"/>
  <g transform="rotate(${routeAngle} 280 225)">${routeAnim}<path d="M280 225V203" stroke="#087f8c" stroke-width="5" stroke-linecap="round"/><circle cx="280" cy="199" r="6" fill="#e0aa63" stroke="#6b5b43" stroke-width="1.5"/></g>
  <text x="250" y="268" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#465e5a">L</text><text x="310" y="268" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#465e5a">R</text><rect x="245" y="278" width="70" height="16" rx="6" fill="#fff" stroke="#8fa39b"/><text x="280" y="290" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="#405957">B · МАРШРУТ</text>
  ${route===undefined?'<text x="280" y="231" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#60766f">?</text>':`<text x="280" y="231" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#405957">${esc(route)}</text>`}
 </g>
 ${gate(0,130,receiver0Open,oldOpen===0,visibleDelivered.includes(0),animate)}${gate(1,270,receiver1Open,oldOpen===1,visibleDelivered.includes(1),animate)}
 <g transform="translate(80 0)" data-object="flow-sensor" data-target="flow-sensor" data-state="${sensorText.toLowerCase()}" filter="url(#native-shadow)">
  <rect x="423" y="199" width="64" height="52" rx="10" fill="url(#native-metal)" stroke="#91652f" stroke-width="2"/><rect x="432" y="207" width="46" height="35" rx="6" fill="#f6f7ef" stroke="#a58a61"/><circle cx="455" cy="223" r="11" fill="#e5eee8" stroke="#708782" stroke-width="1.4"/><g transform="rotate(${sensorAngle} 455 223)"><path d="M455 223V215" stroke="#a45142" stroke-width="2" stroke-linecap="round"/><circle cx="455" cy="223" r="2" fill="#415957"/></g><text x="455" y="238" text-anchor="middle" font-family="Arial,sans-serif" font-size="9.5" font-weight="700" fill="#405957">${sensorText}</text><rect x="431" y="252" width="48" height="15" rx="6" fill="#fff" stroke="#9baea7"/><text x="455" y="263" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="#6c522f">C · ДАТЧИК</text>
 </g>
 ${cartMotion}
 ${failure?'<g data-object="alarm"><circle cx="580" cy="52" r="13" fill="#c3564a"/><path d="M580 45V54M580 59V60" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></g>':''}
 <text x="200" y="238" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" fill="#60766f">ПНЕВМОЛИНИЯ</text>
 <text x="544" y="292" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" fill="#60766f">ПРИЁМНЫЕ ВОРОТА</text>`);
 return target;
}

function render(data,frame,full,actions,context={}){
 if(!data||!['GRAPH','GL023','E044'].includes(data.id))return '';
 if(data.id==='E044')return capsuleScene(data,frame,full,actions,context);
 return nativeDiagram(data,frame,full,actions,context).svg;
}

const previousTargets=window.ActionTargets||{};
function describe(env,actor,call,context={}){
 const result=previousTargets.describe?.(env,actor,call,context);
 const id=typeof env==='string'?env:env?.id;
 if(!result||result.kind!=='physical'||!result.target||!['GRAPH','GL023','E044'].includes(id))return result;
 let target={...result.target,selector:'.catalogue-scene'};
 if(id==='GRAPH'||id==='GL023'){
  const {point}=nativeDiagram({id,name:''},null,false,{},{});
  target={...target,...point(target)};
 }else{
  const tool=toolCall(call),args=tool?.arguments||{};
  if(tool?.tool==='open_receiver'&&args.target===1)target.y=270;
  if(tool?.tool==='read_target_flow')target.x=535;
 }
 return {...result,target};
}
window.ActionTargets=Object.freeze({...previousTargets,describe});
window.CoreNativeObjects=Object.freeze({render});
})();
