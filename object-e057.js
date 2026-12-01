/* E057 physical scene: states and movement are derived only from the supplied snapshots. */
(()=>{
'use strict';
const base=window.CatalogueScenes;
if(!base?.render||!base?.describe)return;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COLORS={North:'#377fab',East:'#b06135',South:'#087f8c',West:'#7253a4'};
const ROLE={North:'Север',East:'Восток',South:'Юг',West:'Запад'};
const ACTIONS={
 south_feed_and_arm_trap:['South','Подаёт мяч и взводит ловушку',[48,224]],
 west_tension_wall:['West','Натягивает отражатель',[315,183]],
 north_serve:['North','Подаёт мяч',[85,163]],
 north_strobe_release:['North','Измеряет вращение мяча',[119,75]],
 east_reflect:['East','Отражает мяч к южному рельсу',[170,101]],
 south_catch_on_transfer_rail:['South','Ловит мяч на рельсе',[223,209]],
 south_measure_and_roll_out:['South','Измеряет рельс и выкатывает мяч',[254,222]],
 west_reflect:['West','Отражает мяч к приёмнику',[326,181]],
 east_open_receiver_shutter:['East','Открывает шторку приёмника',[474,141]],
 north_guide_into_receiver:['North','Направляет мяч в чашу',[505,143]],
 north_read_roll_strobe:['North','Измеряет вращение кольца',[525,88]],
 east_install_roll_brake:['East','Устанавливает тормоз кольца',[469,143]],
 east_read_pawl_phase:['East','Считывает фазу стопора',[523,214]],
 south_choose_pawl_order:['South','Выбирает порядок крепления',[523,228]],
 south_engage_pawl:['South','Вводит стопор в зацепление',[524,202]],
 west_tighten_bearing:['West','Затягивает подшипник',[579,142]],
 west_read_frame_offset:['West','Измеряет смещение рамы',[603,83]],
 north_choose_frame_route:['North','Выбирает поправку рамы',[594,220]],
 north_install_center_pin:['North','Ставит центральный штифт',[523,78]],
 north_place_corrective_shim:['North','Устанавливает наружную прокладку',[614,196]],
 east_close_side_latch:['East','Закрывает боковой фиксатор',[614,220]],
 south_tension_receiver_ratchet:['South','Затягивает храповик стакана',[573,232]]
};
const PARAMS={east_reflect:{arc:['left','right']},west_reflect:{lean:['shallow','steep']},east_install_roll_brake:{brake:['clockwise','counterclockwise','axial']},south_choose_pawl_order:{order:['early','late']},north_choose_frame_route:{route:['inboard','outboard']}};
const BALL={rack:[36,230],serve_cup:[68,193],north_launch:[106,119],east_approach:[174,96],south_approach:[202,207],south_cradle:[244,207],west_approach:[320,184],target_approach:[431,143],receiver:[520,143],escaped:[391,270]};
const ACTION_LABEL={...Object.fromEntries(Object.entries(ACTIONS).map(([id,v])=>[id,v[1]])),
 north_serve:'Подаёт мяч',north_strobe_release:'Считывает вращение',east_reflect:'Отражает мяч',south_catch_on_transfer_rail:'Ловит на рельсе',south_measure_and_roll_out:'Измеряет рельс и выкатывает мяч',west_reflect:'Отражает мяч к чаше',east_open_receiver_shutter:'Открывает шторку',north_guide_into_receiver:'Направляет мяч в чашу',north_read_roll_strobe:'Считывает движение кольца',east_install_roll_brake:'Устанавливает тормоз',east_read_pawl_phase:'Считывает фазу стопора',south_choose_pawl_order:'Выбирает порядок стопора',south_engage_pawl:'Вводит стопор',west_tighten_bearing:'Затягивает подшипник',west_read_frame_offset:'Считывает смещение рамы',north_choose_frame_route:'Выбирает поправку рамы',north_install_center_pin:'Ставит центральный штифт',north_place_corrective_shim:'Устанавливает прокладку',east_close_side_latch:'Закрывает боковой фиксатор',south_tension_receiver_ratchet:'Затягивает храповик'};
let serial=0;
function field(snap,key){
 if(own(snap?.public,key))return {known:true,value:snap.public[key]};
 for(const v of Object.values(snap?.private||{}))if(own(v,key))return {known:true,value:v[key]};
 return {known:false,value:undefined};
}
function eq(snap,key,value){const f=field(snap,key);return f.known&&f.value===value;}
function calls(active){return Object.entries(active||{}).filter(([,c])=>c&&c.id&&c.id!=='wait').map(([actor,call])=>({actor,call}));}
function actionCaption(actor,call){
 let line=`${ROLE[actor]||actor}: ${ACTION_LABEL[call.id]||'выполняет действие'}`;
 const a=call.args||{};
 if(call.id==='east_reflect'&&a.arc)line+=a.arc==='left'?' по левой дуге':' по правой дуге';
 if(call.id==='west_reflect'&&a.lean)line+=a.lean==='shallow'?' по пологому рельсу':' по крутому рельсу';
 if(call.id==='east_install_roll_brake'&&a.brake)line+=` (${({clockwise:'по часовой стрелке',counterclockwise:'против часовой стрелки',axial:'осевой'})[a.brake]||a.brake})`;
 if(call.id==='south_choose_pawl_order'&&a.order)line+=a.order==='early'?' — стопор первым':' — подшипник первым';
 if(call.id==='north_choose_frame_route'&&a.route)line+=a.route==='inboard'?' — внутренняя поправка':' — наружная поправка';
 return line;
}
function eventText(snap,active){
 const ev=calls(active),physical=ev.filter(x=>x.call.id!=='send_message');
 if(physical.length){let line=physical.map(x=>actionCaption(x.actor,x.call)).join(' · ');if(ev.some(x=>x.call.id==='send_message'))line+=' · отправляет показание';return {line,actor:physical[0].actor};}
 const sent=ev.find(x=>x.call.id==='send_message');
 if(sent){const {actor,call}=sent,raw=String(call.args?.content||'').replace(/^Моё показание:\s*/,'').replace(/[.!?]+$/,'');return {line:raw.length<=46?`${ROLE[actor]||actor} сообщает: ${raw}`:`${ROLE[actor]||actor} передаёт новое показание`,actor};}
 return {line:'Команда готовит подачу мяча к приёмнику.',actor:'North'};
}
function caption(snap,active){const e=eventText(snap,active),color=COLORS[e.actor]||'#60756f';return `<rect x="0" y="-38" width="640" height="38" fill="#fff"/><path d="M14 -27V-11" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/><text class="scene-event-caption" x="25" y="-13" font-size="15" font-weight="500" fill="#293e36">${esc(e.line)}</text>`;}
function defs(id){return `<defs>
 <linearGradient id="${id}-wall" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f5f2e9"/><stop offset="1" stop-color="#dce3da"/></linearGradient>
 <linearGradient id="${id}-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f1f5ee"/><stop offset=".42" stop-color="#bccbc6"/><stop offset="1" stop-color="#738a87"/></linearGradient>
 <linearGradient id="${id}-ball" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff5b4"/><stop offset=".42" stop-color="#f4c850"/><stop offset="1" stop-color="#cf8731"/></linearGradient>
 <linearGradient id="${id}-glass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f4fcf6" stop-opacity=".9"/><stop offset="1" stop-color="#9ec5c3" stop-opacity=".78"/></linearGradient>
 <filter id="${id}-shadow" x="-25%" y="-25%" width="150%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="2.1"/><feOffset dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".22"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>`;}
function background(id){return `<rect width="640" height="300" rx="12" fill="#e9efea"/><path d="M0 0H640V204Q490 195 320 205T0 199Z" fill="url(#${id}-wall)"/><path d="M0 207Q155 197 315 208T640 199V300H0Z" fill="#c8d1c8"/><path d="M0 220Q170 209 324 221T640 211M0 276H640" fill="none" stroke="#adbab0" stroke-width="2"/><path d="M24 24H392V188H24Z" fill="#fff" opacity=".24" stroke="#b8c5bd" stroke-width="2"/><path d="M24 32H392M36 24V190M379 24V190" stroke="#c2cec5" stroke-width="2" opacity=".7"/>`;
}
function track(){return `<g data-object="ball-track" data-motion="ball-track">
 <path d="M48 226L73 188L99 128Q111 106 133 102H156L174 104Q190 145 200 191L206 208H280L303 186Q355 141 426 143" fill="none" stroke="#617b78" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M48 221L71 184L96 125Q109 111 132 108H154L169 108Q185 148 195 194L202 213H278L298 190Q354 147 423 149" fill="none" stroke="#e8eee7" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M54 235V248M105 143L115 148M154 122L164 118M201 218V238M258 219V239M312 188L321 197M388 160L395 170" stroke="#596e6b" stroke-width="5" stroke-linecap="round"/>
 <path d="M47 246H286" stroke="#718884" stroke-width="5" stroke-linecap="round"/><path d="M51 251H285" stroke="#e7ede5" stroke-width="2"/>
 </g>`;}
function spring(id,x,y,known,open,color){
 if(!known)return `<path d="M${x-12} ${y}H${x+12}" stroke="#9eaeaa" stroke-width="4" stroke-linecap="round"/>`;
 const d=open?`M${x-12} ${y}l4 -8 4 16 4 -16 4 16 4 -8`:`M${x-12} ${y}l5 -3 5 6 5 -6 5 6 4 -3`;
 return `<path d="M${x-16} ${y}H${x-12}${d.slice(d.indexOf('l'))}H${x+16}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
}
function rackAndLauncher(s,b,active,id){
 const n=field(s,'north_spring'),old=field(b,'north_spring'),launched=eq(s,'ball_place','north_launch')||eq(s,'ball_place','east_approach')||eq(s,'ball_place','south_approach')||eq(s,'ball_place','south_cradle')||eq(s,'ball_place','west_approach')||eq(s,'ball_place','target_approach')||eq(s,'ball_place','receiver');
 const act=active.some(x=>x.call.id==='north_serve');
 const plungerX=launched?88:act?78:70;
 return `<g data-object="feed-cup" data-motion="feed-cup" filter="url(#${id}-shadow)"><path d="M17 231Q27 211 47 211Q65 211 75 231L69 239H23Z" fill="url(#${id}-metal)" stroke="#5d7471" stroke-width="3"/><ellipse cx="46" cy="221" rx="19" ry="8" fill="#eaf3e9" stroke="#748b87" stroke-width="2"/><path d="M22 240H71" stroke="#405c59" stroke-width="4"/><circle cx="30" cy="243" r="3" fill="#f1f3df"/><circle cx="63" cy="243" r="3" fill="#f1f3df"/></g>
 <g data-object="north-spring-launcher" data-motion="north-spring" transform="translate(0 0)"><path d="M${plungerX} 180L${plungerX+19} 141" stroke="#397da4" stroke-width="8" stroke-linecap="round"/><path d="M${plungerX+16} 140L${plungerX+25} 122" stroke="#385965" stroke-width="5" stroke-linecap="round"/><circle cx="${plungerX+26}" cy="120" r="5" fill="#d5e0d7" stroke="#385965" stroke-width="2"/>
 ${spring(id,76,165,n.known,n.value===true,COLORS.North)}<path d="M60 187L73 177" stroke="#7c9691" stroke-width="3"/>${act&&n.known&&old.known&&n.value!==old.value?'<animateTransform attributeName="transform" type="translate" values="0 0;5 -4" dur=".8s" fill="freeze"/>':''}</g>`;
}
function reflector(x,y,actor,state,activeCall,orientation){
 const color=COLORS[actor],arm=activeCall?.call.args?.[actor==='East'?'arc':'lean'];
 const angle=actor==='East'?(arm==='right'?35:-35):(arm==='steep'?-25:25);
 const was=actor==='East'?-8:8;
 const transform=`rotate(${angle} ${x} ${y})`;
 const anim=activeCall?`<animateTransform attributeName="transform" type="rotate" values="${was} ${x} ${y};${angle} ${x} ${y}" dur=".8s" fill="freeze"/>`:'';
 return `<g data-object="${actor.toLowerCase()}-reflector" data-motion="${actor.toLowerCase()}-reflector" transform="${transform}">${anim}<path d="M${x-19} ${y-8}Q${x} ${y-15} ${x+20} ${y-8}L${x+16} ${y+8}Q${x} ${y+2} ${x-16} ${y+10}Z" fill="${actor==='East'?'#dca170':'#ae9bcc'}" stroke="${color}" stroke-width="3"/><path d="M${x} ${y+7}V${y+24}" stroke="#4e6260" stroke-width="5"/><circle cx="${x}" cy="${y+24}" r="5" fill="url(#MATERIAL)" stroke="${color}" stroke-width="2"/><path d="M${x-17} ${y+18}Q${x} ${y+31} ${x+17} ${y+18}" fill="none" stroke="${color}" stroke-width="2.4"/>${spring('unused',x,y+34,state.known,state.value===true,color)}</g>`;
}
function trapAndRail(s,b,active){
 const armed=field(s,'south_trap_armed'),old=field(b,'south_trap_armed'),caught=eq(s,'ball_place','south_cradle'),act=active.some(x=>x.call.id==='south_catch_on_transfer_rail');
 const open=armed.known&&armed.value===true&&!caught;
 const spread=open?22:caught||old.value===true?5:13;
 const move=act?'<animateTransform attributeName="transform" type="rotate" values="-16 223 208;16 223 208" dur=".75s" fill="freeze"/>':'';
 const reading=field(s,'south_camber_reading'),needle=reading.known&&['shallow','steep'].includes(reading.value)?`<path d="M0 3L${reading.value==='steep'?8:-8} -7" stroke="${COLORS.South}" stroke-width="3" stroke-linecap="round"/>`:'<text x="0" y="4" text-anchor="middle" font-size="12" font-weight="700" fill="#7f928b">?</text>';
 return `<g data-object="south-catch-trap" data-motion="trap-jaws" filter="url(#SHADOW)"><path d="M203 202L212 194L220 ${202-spread}L228 194L236 202" fill="none" stroke="${COLORS.South}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M207 204L215 200L220 ${205-spread}M233 204L225 200L220 ${205-spread}" fill="none" stroke="#526a66" stroke-width="4" stroke-linecap="round"/>${move}<circle cx="220" cy="205" r="5" fill="#e1eee8" stroke="${COLORS.South}" stroke-width="2"/><path d="M206 229L211 220M234 229L229 220" stroke="#536e69" stroke-width="5" stroke-linecap="round"/><path d="M207 232H233" stroke="${armed.known&&armed.value===true?COLORS.South:'#80928b'}" stroke-width="3" stroke-linecap="round"/></g>
 <g data-object="south-rail-gauge" data-motion="rail-reading" transform="translate(262 254)"><circle r="15" fill="#f4f4e9" stroke="#56706c" stroke-width="3"/><path d="M-9 5A11 11 0 0 1 9 5" fill="none" stroke="#95a7a0" stroke-width="2"/>${needle}<circle r="3" fill="#506a66"/><path d="M-15 17H15" stroke="#526d67" stroke-width="3"/>${active.some(x=>x.call.id==='south_measure_and_roll_out')?'<circle r="20" fill="none" stroke="#087f8c" stroke-width="2" opacity=".8"><animate attributeName="r" values="13;21;13" dur=".8s" fill="freeze"/></circle>':''}</g>`;
}
function westWall(s,active,id){
 const t=field(s,'west_wall_tensioned'),call=active.find(x=>x.call.id==='west_reflect'||x.call.id==='west_tension_wall');
 const tension=t.known&&t.value===true;
 return `<g data-object="west-tension-wall" data-motion="wall-tension" filter="url(#${id}-shadow)"><path d="M301 190L313 168L327 174L315 196Z" fill="#b59dc7" stroke="${COLORS.West}" stroke-width="3"/><path d="M303 197L299 211" stroke="#556b67" stroke-width="5"/><path d="M295 212H309" stroke="#556b67" stroke-width="4"/><path d="M300 177Q313 ${tension?151:165} 329 176" fill="none" stroke="${tension?COLORS.West:'#9caaa2'}" stroke-width="3"/><circle cx="299" cy="177" r="4" fill="#e3ece4" stroke="${COLORS.West}" stroke-width="2"/><circle cx="330" cy="176" r="4" fill="#e3ece4" stroke="${COLORS.West}" stroke-width="2"/>${spring(id,315,212,t.known,tension,COLORS.West)}${call?.call.id==='west_tension_wall'?'<animateTransform attributeName="transform" type="translate" values="0 0;0 -3" dur=".8s" fill="freeze"/>':''}</g>`;
}
function ball(s,b,active,id){
 const now=field(s,'ball_place'),was=field(b,'ball_place'),p=now.known?BALL[now.value]:null,old=was.known?BALL[was.value]:null;
 if(!p)return '';
 const motion=active.some(x=>['north_serve','east_reflect','south_catch_on_transfer_rail','south_measure_and_roll_out','west_reflect','north_guide_into_receiver'].includes(x.call.id));
 const move=motion&&old?`<animateTransform attributeName="transform" type="translate" values="${old.join(' ')};${p.join(' ')}" dur="1s" fill="freeze"/>`:'';
 const intact=field(s,'ball_intact'),crack=intact.known&&intact.value===false,fill=intact.known?'url(#'+id+'-ball)':'#c2cbc5';
 return `<g data-object="ball" data-motion="ball-transfer" transform="translate(${p[0]} ${p[1]})" filter="url(#${id}-shadow)">${move}<circle r="12" fill="${fill}" stroke="#865e2b" stroke-width="2.4" stroke-dasharray="${intact.known?'none':'3 2'}"/><path d="M-7 -4Q1 -1 5 8M-5 5Q2 2 7 -4" fill="none" stroke="#fff0ad" stroke-width="2" opacity="${intact.known?'.9':'.3'}"/>${crack?'<path d="M-1 -8L-4 -1L1 1L-2 8" fill="none" stroke="#8c3d34" stroke-width="2.5"/>':''}${!intact.known?'<text x="0" y="4" text-anchor="middle" font-size="10" font-weight="700" fill="#52645e">?</text>':''}<ellipse cx="-4" cy="-7" rx="3" ry="2" fill="#fff" opacity=".7"/></g>`;
}
function readout(value,labels){if(!value.known||value.value==='unmeasured')return '?';return labels[value.value]||'?';}
function ringAndCup(s,b,active,id){
 const shutter=field(s,'receiver_open'),oldShutter=field(b,'receiver_open'),open=shutter.known&&shutter.value===true,shutterY=open?-25:0;
 const brake=field(s,'roll_brake_choice'),brakeReady=brake.known&&!['awaiting_readout','awaiting_choice'].includes(brake.value),aligned=field(s,'roll_alignment_ok');
 const pawlOrder=field(s,'pawl_order_choice'),pawlEngaged=field(s,'pawl_engaged'),bearing=field(s,'bearing_tight'),joint=field(s,'pawl_joint_intact'),frame=field(s,'frame_intact');
 const route=field(s,'frame_correction_route'),secured=field(s,'receiver_cup_secured'),frameReading=field(s,'west_frame_offset_reading');
 const axis=field(s,'north_roll_axis_reading'),phase=field(s,'east_pawl_phase_reading');
 const brakeColor=aligned.known?(aligned.value?'#44866c':'#b25f47'):'#70857f';
 const inboard=route.known&&['inboard_pending','inboard_ready'].includes(route.value),outboard=route.known&&['outboard_pending','outboard_shimmed','outboard_ready'].includes(route.value);
 const pin=route.known&&route.value==='inboard_ready',shim=route.known&&['outboard_shimmed','outboard_ready'].includes(route.value),latch=route.known&&route.value==='outboard_ready';
 const broken=frame.known&&frame.value===false,brokenJoint=joint.known&&joint.value===false;
 const shutterMotion=oldShutter.known&&shutter.known&&oldShutter.value!==shutter.value?`<animateTransform attributeName="transform" type="translate" values="0 ${oldShutter.value===true?-25:0};0 ${shutterY}" dur=".8s" fill="freeze"/>`:'';
 const pawl=active.some(x=>x.call.id==='south_engage_pawl'),bolt=active.some(x=>x.call.id==='west_tighten_bearing'),routeAct=active.some(x=>x.call.id==='north_choose_frame_route');
 const ratchetAct=active.some(x=>x.call.id==='south_tension_receiver_ratchet');
 return `<g data-object="receiver-assembly" data-motion="receiver-frame" filter="url(#${id}-shadow)">
 <path d="M421 237H627V252H421Z" fill="url(#${id}-metal)" stroke="#526966" stroke-width="3"/><path d="M431 232V70Q431 59 444 59H603Q616 59 616 72V232" fill="none" stroke="${broken?'#ae5748':frame.known?'#526966':'#87978f'}" stroke-width="10" stroke-linecap="round"/><path d="M440 228V76H607V227" fill="none" stroke="#d8e2d9" stroke-width="3"/><path d="M434 71H613M433 228H614" stroke="#9eafa6" stroke-width="3"/>
 ${broken?'<path d="M430 105L438 116L430 126M611 174L602 184L612 194" fill="none" stroke="#ad4f42" stroke-width="3"/>':''}
 <circle cx="524" cy="142" r="67" fill="#cad5cf" stroke="#4c6561" stroke-width="5"/><circle cx="524" cy="142" r="57" fill="url(#${id}-glass)" stroke="#758b85" stroke-width="3"/><circle cx="524" cy="142" r="48" fill="#edf4ed" stroke="#b6c6bd" stroke-width="2"/>
 <circle cx="524" cy="142" r="45" fill="none" stroke="#849a91" stroke-width="2" stroke-dasharray="5 5"/><path d="M489 111Q493 90 524 90Q555 90 559 111L551 158Q548 181 524 190Q500 181 497 158Z" fill="#dfe9e1" fill-opacity=".76" stroke="#607773" stroke-width="3"/><path d="M499 151Q524 165 549 151" fill="none" stroke="#a4b9b1" stroke-width="3"/>
 <g data-object="receiver-shutter" data-motion="shutter" transform="translate(0 ${shutterY})">${shutterMotion}<path d="M476 119V165" stroke="#5a706c" stroke-width="12" stroke-linecap="round"/><path d="M472 121V161" stroke="#d8e3dc" stroke-width="4" stroke-linecap="round"/><circle cx="476" cy="119" r="5" fill="#b5c5bd" stroke="#526965" stroke-width="2"/></g>
 <g data-object="roll-brake" data-motion="roll-brake" transform="translate(${brakeReady?0:-9} 0)"><path d="M472 134H493L498 142L493 150H472Z" fill="${brakeReady?brakeColor:'#aab9b1'}" stroke="#526966" stroke-width="3"/><path d="M478 138H490M478 146H490" stroke="#eef3e9" stroke-width="2"/>${active.some(x=>x.call.id==='east_install_roll_brake')?'<animateTransform attributeName="transform" type="translate" values="-10 0;0 0" dur=".7s" fill="freeze"/>':''}</g>
 <g data-object="roll-axis-readout" data-motion="roll-axis"><circle cx="524" cy="99" r="13" fill="#f6f3e6" stroke="#637975" stroke-width="2.5"/><path d="M524 105V93" stroke="#71847c" stroke-width="2"/><text x="524" y="104" text-anchor="middle" font-size="14" font-weight="700" fill="#334d49">${esc(readout(axis,{clockwise:'↻',counterclockwise:'↺',axial:'↕'}))}</text>${active.some(x=>x.call.id==='north_read_roll_strobe')?'<circle cx="524" cy="99" r="18" fill="none" stroke="#377fab" stroke-width="2"><animate attributeName="r" values="13;19;13" dur=".7s" fill="freeze"/></circle>':''}</g>
 <g data-object="bearing" data-motion="bearing-tightening"><circle cx="583" cy="142" r="19" fill="url(#${id}-metal)" stroke="#526965" stroke-width="3"/><circle cx="583" cy="142" r="10" fill="#edf2e9" stroke="#6e827d" stroke-width="2"/><path d="M577 142H589M583 136V148" stroke="${bearing.known&&bearing.value?'#5c776f':'#9baaa3'}" stroke-width="3" stroke-linecap="round"/>${bolt?'<animateTransform attributeName="transform" type="rotate" values="0 583 142;180 583 142" dur=".8s" fill="freeze"/>':''}</g>
 <g data-object="pawl" data-motion="pawl-engage"><path d="M507 197L521 178L535 199Z" fill="${pawlEngaged.known&&pawlEngaged.value?COLORS.South:'#aebdb4'}" stroke="#506863" stroke-width="3"/><path d="M521 198V211" stroke="#526b66" stroke-width="5" stroke-linecap="round"/><circle cx="521" cy="212" r="5" fill="#d7e2d8" stroke="#526b66" stroke-width="2"/>${pawl?'<animateTransform attributeName="transform" type="rotate" values="-12 521 212;0 521 212" dur=".7s" fill="freeze"/>':''}${brokenJoint?'<path d="M514 191L520 196L516 202L524 208" fill="none" stroke="#b65042" stroke-width="3"/>':''}</g>
 <g data-object="pawl-phase-readout" data-motion="pawl-phase"><rect x="536" y="198" width="31" height="23" rx="5" fill="#f7f4e7" stroke="#6b817b" stroke-width="2"/><text x="551.5" y="214" text-anchor="middle" font-size="12" font-weight="700" fill="#334c47">${esc(readout(phase,{early:'РАНЬШЕ',late:'ПОЗЖЕ'}))}</text>${active.some(x=>x.call.id==='east_read_pawl_phase')?'<path d="M533 195L566 224" stroke="#b06135" stroke-width="2" opacity=".8"/>':''}</g>
 <g data-object="pawl-order" data-motion="pawl-order"><path d="M496 224H532" stroke="#536d67" stroke-width="4"/><circle cx="${!pawlOrder.known?514:pawlOrder.value==='late'?527:501}" cy="224" r="6" fill="${pawlOrder.known&&['early','late'].includes(pawlOrder.value)?COLORS.South:'#cbd5ca'}" stroke="#506762" stroke-width="2"/></g>
 <g data-object="frame-route" data-motion="frame-correction"><circle cx="602" cy="81" r="13" fill="#f7f4e8" stroke="#758981" stroke-width="2"/><path d="M595 81H609M602 74V88" stroke="#889a90" stroke-width="2"/><text x="602" y="85" text-anchor="middle" font-size="12" font-weight="700" fill="#334d48">${esc(readout(frameReading,{inboard:'ВНУТРЬ',outboard:'НАРУЖУ'}))}</text>
 ${inboard?`<path d="M524 77V96" stroke="#377fab" stroke-width="${pin?8:4}" stroke-linecap="round"/><circle cx="524" cy="77" r="${pin?6:4}" fill="${pin?COLORS.North:'#d5dfd6'}" stroke="#49615c" stroke-width="2"/>`:''}
 ${outboard?`<path d="M606 181L616 188L611 201L601 194Z" fill="${shim?'#83b1c8':'#d7e1d8'}" stroke="#377fab" stroke-width="2.5"/>`:''}${latch?'<path d="M605 207H620V218H605Z" fill="#d89d6f" stroke="#b06135" stroke-width="2.5"/>':''}
 ${routeAct?'<circle cx="602" cy="81" r="19" fill="none" stroke="#377fab" stroke-width="2"><animate attributeName="r" values="13;20;13" dur=".8s" fill="freeze"/></circle>':''}</g>
 <g data-object="pawl-joint" data-motion="pawl-joint"><path d="M511 217L493 228" stroke="${brokenJoint?'#b45d49':joint.known?'#6a8179':'#98a69f'}" stroke-width="4" stroke-linecap="round"/><circle cx="493" cy="228" r="5" fill="#dde5d9" stroke="#596f69" stroke-width="2"/></g>
 <g data-object="receiver-ratchet" data-motion="cup-ratchet"><path d="M548 191L565 211L594 216" fill="none" stroke="${secured.known&&secured.value?COLORS.South:'#a4b1a9'}" stroke-width="5" stroke-linecap="round"/><path d="M579 214L587 205L594 217L602 208" fill="none" stroke="#647b73" stroke-width="3"/><path d="M596 216L608 224" stroke="#526a64" stroke-width="4" stroke-linecap="round"/><circle cx="608" cy="224" r="6" fill="#d5dfd5" stroke="#506760" stroke-width="2"/>${ratchetAct?'<animateTransform attributeName="transform" type="rotate" values="0 596 216;24 596 216" dur=".7s" fill="freeze"/>':''}</g>
 <g data-object="cup-strap" data-motion="cup-securing"><path d="M492 177Q481 196 493 211" fill="none" stroke="${secured.known&&secured.value?COLORS.South:'#a9b7af'}" stroke-width="4"/><path d="M490 198L482 201L487 207" fill="none" stroke="#536d67" stroke-width="2.5"/></g>
 ${open?'<path d="M467 117L454 107M466 163L453 172" stroke="#087f8c" stroke-width="3" stroke-linecap="round"/>':''}
 <path d="M438 247H612" stroke="#4c6260" stroke-width="3"/><circle cx="444" cy="247" r="4" fill="#e5eee5"/><circle cx="606" cy="247" r="4" fill="#e5eee5"/>
 </g>`;
}
function scene(snap,active,before,id){
 const all=calls(active),phys=all.filter(x=>x.call.id!=='send_message');
 let out=background(id)+track();
 out+=rackAndLauncher(snap,before,phys,id);
 const east=phys.find(x=>x.call.id==='east_reflect');
 const west=phys.find(x=>x.call.id==='west_reflect');
 out+=reflector(169,91,'East',field(snap,'east_spring'),east);
 out+=trapAndRail(snap,before,phys);
 out+=westWall(snap,phys,id);
 out+=reflector(319,183,'West',field(snap,'west_spring'),west);
 out+=ringAndCup(snap,before,phys,id);
 out+=ball(snap,before,phys,id);
 return out;
}
function renderE057(snap,active={},before=snap,options={}){
 const animate=options.animate===true&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const id=`e057-${++serial}`;
 let out=scene(snap||{},active||{},before||snap||{},id)
  .replaceAll('url(#SHADOW)',`url(#${id}-shadow)`)
  .replaceAll('url(#MATERIAL)',`url(#${id}-metal)`);
 const events=calls(active),first=events.find(x=>x.call.id!=='send_message')||events[0],actor=first?.actor,call=first?.call;
 const svg=`<svg class="catalogue-scene" data-environment="E057" data-renderer="object-e057"${actor?` data-active-actor="${esc(actor)}" data-active-action="${esc(call.id)}"`:''} viewBox="0 -38 640 338" role="img" aria-label="E057 (мяч и приёмник): предметная сцена" style="display:block;width:100%;height:auto;background:#e9efea;border-radius:12px" font-family="Arial,sans-serif">${defs(id)}${caption(snap,active)}${out}</svg>`;
 return animate?svg:svg.replace(/<animate(?:Transform)?\b[^>]*\/>/g,'');
}
const originalRender=base.render,originalDescribe=base.describe,originalHas=base.has;
function targetDescription(actor,call){
 if(call?.id==='wait')return {kind:'wait',label:'Ожидает'};
 if(call?.id==='send_message')return {kind:'send',label:'Отправляет сообщение'};
 const spec=ACTIONS[call?.id];if(!spec||spec[0]!==actor)return {kind:'unmapped',label:'Действие без привязки'};
 const params=PARAMS[call.id]||{},args=call.args||{};
 if(Object.keys(args).some(k=>!own(params,k))||Object.entries(params).some(([k,vals])=>!vals.includes(args[k])))return {kind:'unmapped',label:'Действие без привязки'};
 return {kind:'physical',label:actionLabel('E057',call),target:{selector:'.catalogue-scene',x:spec[2][0],y:spec[2][1],name:spec[1]}};
}
function wrappedRender(id,...args){if(id!=='E057')return originalRender(id,...args);return renderE057(...args);}
function wrappedDescribe(id,actor,call,context={}){if(id!=='E057')return originalDescribe(id,actor,call,context);return targetDescription(actor,call);}
function actionLabel(id,call){if(id!=='E057')return base.actionLabel(id,call);let text=ACTION_LABEL[call?.id];const a=call?.args||{};if(!text)return undefined;if(call.id==='east_reflect'&&a.arc)text+=a.arc==='left'?' · левая дуга':' · правая дуга';if(call.id==='west_reflect'&&a.lean)text+=a.lean==='shallow'?' · пологий рельс':' · крутой рельс';if(call.id==='east_install_roll_brake'&&a.brake)text+=` · ${a.brake}`;if(call.id==='south_choose_pawl_order'&&a.order)text+=` · ${a.order}`;if(call.id==='north_choose_frame_route'&&a.route)text+=` · ${a.route}`;return text;}
window.CatalogueScenes=Object.freeze({...base,has:id=>id==='E057'||Boolean(originalHas?.(id)),render:wrappedRender,describe:wrappedDescribe,roleName:(id,actor)=>id==='E057'?(ROLE[actor]||undefined):base.roleName(id,actor),actionLabel});
const existing=window.ObjectStoryScenes||{};
window.ObjectStoryScenes=Object.freeze({...existing,has:id=>id==='E057'||Boolean(existing.has?.(id)),render(id,...args){return id==='E057'?renderE057(...args):existing.render?.(id,...args);}});
})();
