/* NG017 object scene. All changing labels and poses come from the supplied snapshots/actions. */
(()=>{
'use strict';
const legacy=window.LegacyActionTargets,env=window.EnvironmentScenes;
if(!legacy?.describe||!env)return;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COLORS={Geologist:env.ROLE_COLOR?.Geologist||'#b06135',Biologist:env.ROLE_COLOR?.Biologist||'#4e886b',ROVOperator:env.ROLE_COLOR?.ROVOperator||'#377fab'};
const shortRole=actor=>({Geologist:'Геолог',Biologist:'Биолог',ROVOperator:'Оператор'}[actor]||env.ROLE?.[actor]||actor);
const callList=active=>Object.entries(active||{}).filter(([,c])=>c&&c.id&&c.id!=='wait');
function field(snap,key){
 if(own(snap?.public,key))return {known:true,value:snap.public[key]};
 for(const state of Object.values(snap?.private||{}))if(own(state,key))return {known:true,value:state[key]};
 return {known:false,value:undefined};
}
function value(snap,key,fallback=undefined){const f=field(snap,key);return f.known?f.value:fallback;}
function available(snap,key){const f=field(snap,key);return f.known&&!['unmeasured','uninspected','blocked','none'].includes(f.value);}
function callsFor(active,id){return callList(active).filter(([,c])=>c.id===id);}
function firstCall(active){return callList(active)[0]?.[1]||null;}
const CAPTIONS={
 descend_to_ledge:'Оператор опускает аппарат к уступу.',map_colony_attachment:'Биолог осматривает колонию.',
 grab_encrusted_primary:'Оператор берёт первую пробу.',place_primary_on_assay_tray:'Оператор кладёт пробу на лоток.',
 assay_primary_interior:'Геолог касается пробы анализатором.',align_alternative_nodule:'Оператор наводит захват на другой класс.',
 grab_aligned_nodule:'Оператор берёт вторую пробу.',stow_and_recover_pair:'Оператор укладывает пару проб в аппарат.',
 inspect_ledge_corridor:'Биолог осматривает проход.',execute_corridor_route:'Оператор проходит выбранным маршрутом.',
 inspect_second_surface:'Оператор проверяет поверхность второй пробы.',select_surface_protocol:'Геолог выбирает способ подготовки пробы.',
 handle_friable_nodule:'Оператор бережно укладывает рыхлую пробу в мягкую люльку.',
 handle_coherent_nodule:'Оператор фиксирует плотную пробу для подъёма.',
 inspect_colony_after_pair_lift:'Оператор осматривает колонию после захвата.',
 select_recovery_plan:'Биолог выбирает способ подъёма.',close_and_raise_vertical:'Оператор закрывает пробу и поднимается вертикально.',
 place_soft_screen:'Оператор раскрывает мягкий экран у колонии.',retreat_laterally_and_raise:'Оператор отходит вбок и поднимается.'
};
function actionCaption(actor,call){
 let line=CAPTIONS[call.id]||`${shortRole(actor)} выполняет действие.`;
 if(call.id==='execute_corridor_route')line={open_lane:'Оператор проходит открытым проходом.',low_overhang:'Оператор проходит под низким навесом.',side_groove:'Оператор проходит боковой канавкой.'}[call.args?.route]||line;
 if(call.id==='select_surface_protocol'&&call.args?.protocol==='friable')line='Геолог выбирает мягкую подготовку пробы.';
 if(call.id==='select_surface_protocol'&&call.args?.protocol==='coherent')line='Геолог выбирает жёсткую фиксацию пробы.';
 if(call.id==='select_recovery_plan'&&call.args?.plan==='vertical')line='Биолог выбирает вертикальный подъём.';
 if(call.id==='select_recovery_plan'&&call.args?.plan==='shielded_lateral')line='Биолог выбирает боковой отход с экраном.';
 return line;
}
function eventText(snap,active){
 const events=callList(active),physical=events.filter(([,c])=>c.id!=='send_message');
 if(physical.length){
  let line=physical.map(([a,c])=>actionCaption(a,c)).join(' · ');
  if(events.some(([,c])=>c.id==='send_message'))line+=' · и сообщение';
  return {line,actor:physical[0][0]};
 }
 const sent=events.filter(([,c])=>c.id==='send_message');
 if(sent.length){const [actor,call]=sent[0],raw=String(call.args?.content||'').replace(/^Моё показание:\s*/,'').replace(/[.!?]+$/,'');return {line:raw.length<=44?`${shortRole(actor)} сообщает: ${raw}`:`${shortRole(actor)} сообщает новое показание.`,actor};}
 return {line:'Аппарат готовится собрать две разные пробы.',actor:'ROVOperator'};
}
function defs(id){return `<defs>
 <linearGradient id="${id}-water" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c6e7ef"/><stop offset=".55" stop-color="#a9d2df"/><stop offset="1" stop-color="#91bfce"/></linearGradient>
 <linearGradient id="${id}-sand" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#d9c49b"/><stop offset=".45" stop-color="#b9a17b"/><stop offset="1" stop-color="#947f63"/></linearGradient>
 <linearGradient id="${id}-rock" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#8d8a76"/><stop offset=".45" stop-color="#686b62"/><stop offset="1" stop-color="#424b49"/></linearGradient>
 <linearGradient id="${id}-hull" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f3d16f"/><stop offset=".5" stop-color="#d9a83b"/><stop offset="1" stop-color="#af7728"/></linearGradient>
 <linearGradient id="${id}-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e7f0ef"/><stop offset=".48" stop-color="#aabfc1"/><stop offset="1" stop-color="#71898d"/></linearGradient>
 <linearGradient id="${id}-foam" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f8f2d8"/><stop offset="1" stop-color="#c9d1b3"/></linearGradient>
 <filter id="${id}-shadow" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="2.3"/><feOffset dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".28"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>`;}
function moveAnim(from,to,on){return on&&from&&to&&(from[0]!==to[0]||from[1]!==to[1])?`<animateTransform attributeName="transform" type="translate" values="${from[0]} ${from[1]};${to[0]} ${to[1]}" dur="1.1s" fill="freeze"/>`:'';}
function pose(snap,active){
 const p=value(snap,'position','aboard'),rec=value(snap,'recovery_step','blocked'),delivered=value(snap,'delivered',false),handling=value(snap,'handling_step','blocked');
 const basketAction=callList(active).find(([,c])=>c.id!=='send_message')?.[1]?.id;
 if(basketAction==='close_and_raise_vertical')return [435,151];
 if(basketAction==='retreat_laterally_and_raise')return [350,151];
 if(basketAction==='stow_and_recover_pair'||delivered)return [486,108];
 if(callsFor(active,'handle_friable_nodule').length||callsFor(active,'handle_coherent_nodule').length)return [345,221];
 if(p==='alternative_aligned'&&['friable_complete','coherent_complete'].includes(handling))return [345,221];
 if(rec==='recovery_complete')return [420,151];
 if(p==='pair_held')return [430,222];
 return [438,235];
}
function terrain(id){return `<rect x="0" y="0" width="640" height="300" fill="url(#${id}-water)"/>
 <path d="M0 242C62 234 95 241 150 232S254 240 307 231S423 238 477 231S572 238 640 228V300H0Z" fill="url(#${id}-sand)"/>
 <path d="M0 263C93 251 122 267 214 256S350 269 440 256S561 266 640 250M0 286C104 276 173 293 268 279S435 293 530 277S596 285 640 274" fill="none" stroke="#816e58" stroke-width="2" opacity=".48"/>
 <path d="M17 225Q60 217 98 228M351 224Q390 216 429 228M510 221Q566 214 618 223" fill="none" stroke="#e8d7b6" stroke-width="2" opacity=".72"/>
 <ellipse cx="306" cy="236" rx="268" ry="13" fill="#45575a" opacity=".16"/>`;
}
function colony(snap,active){
 const damaged=value(snap,'damage',0)>0||value(snap,'colony_undamaged',true)===false;
 const reading=available(snap,'colony_posture_reading')?value(snap,'colony_posture_reading'):null;
 const extended=reading==='extended',survey=callsFor(active,'map_colony_attachment').length||callsFor(active,'inspect_colony_after_pair_lift').length;
 const branches=damaged
  ?'<path d="M-24 0Q-26 -21 -34 -30M-3 -1Q2 -17 -2 -23M18 0Q30 -16 29 -21" fill="none" stroke="#8d765b" stroke-width="5" stroke-linecap="round"/><path d="M-34 -29l-7 -4m39 10l5 -5m25 6l7 -1" stroke="#a58e6b" stroke-width="4" stroke-linecap="round"/>'
  :`<path d="M-24 0Q-26 -${extended?40:28} -34 -${extended?51:37}M-8 0Q-7 -${extended?48:32} -4 -${extended?58:40}M8 0Q6 -${extended?42:27} 18 -${extended?52:35}M23 0Q30 -${extended?35:24} 36 -${extended?44:31}" fill="none" stroke="#417c68" stroke-width="6" stroke-linecap="round"/><path d="M-34 -${extended?51:37}l-8 -7m38 4l-3 -9m25 9l8 -8m10 11l9 -5" stroke="#79a77e" stroke-width="5" stroke-linecap="round"/>`;
 return `<g data-item="colony" transform="translate(128 225)" filter="url(#SHADOW)"><path d="M-55 2Q-44 -14 -24 -11Q-6 -19 11 -10Q35 -17 54 1L45 13H-48Z" fill="url(#ROCK)" stroke="#475450" stroke-width="2"/><ellipse cx="0" cy="-1" rx="37" ry="8" fill="#548a71" opacity=".7"/>${branches}<circle cx="-35" cy="-34" r="3.5" fill="#efb9a1"/><circle cx="-4" cy="-40" r="3.5" fill="#efb9a1"/><circle cx="36" cy="-31" r="3.5" fill="#efb9a1"/>${survey?'<circle cx="0" cy="-20" r="43" fill="none" stroke="#67c6ef" stroke-width="2" stroke-dasharray="3 5" opacity=".85"><animate attributeName="r" values="34;47;34" dur="1s" fill="freeze"/></circle>':''}<g data-item="colony-label"><rect x="-45" y="28" width="90" height="24" rx="8" fill="#fff" fill-opacity=".97" stroke="#4e886b" stroke-width="1"/><text x="0" y="46" text-anchor="middle" font-size="17" font-weight="700" fill="#355f4c">КОЛОНИЯ</text></g></g>`;
}
function noduleShape(mineral,known){
 const accent=known?(mineral==='iron'?'#c8763f':mineral==='silica'?'#8fbdc4':'#897d65'):'#897d65';
 return `<path d="M-25 5Q-31 -5 -20 -15Q-15 -28 -2 -23Q8 -31 17 -19Q31 -18 27 -5Q34 7 20 14Q6 24 -7 18Q-22 21 -25 5Z" fill="url(#ROCK)" stroke="#414b48" stroke-width="2"/><path d="M-17 -5Q-11 -18 -2 -16Q5 -24 13 -13Q20 -11 17 -1Q9 5 -1 3Q-11 8 -17 -5Z" fill="${accent}" opacity="${known?'.72':'.38'}"/><path d="M-11 -11Q-3 -17 4 -14M7 10Q14 5 20 7" fill="none" stroke="#c7b999" stroke-width="2" opacity=".65"/>`;
}
function nodule(x,y,mineral,known,name,from,animate){return `<g data-item="${name}" data-motion="${name}-transfer" transform="translate(${x} ${y})" filter="url(#SHADOW)">${moveAnim(from,[x,y],animate)}${noduleShape(mineral,known)}</g>`;}
function tray(){return `<g data-item="assay-tray" transform="translate(546 222)" filter="url(#SHADOW)"><path d="M-39 1Q-34 -12 0 -12Q34 -12 39 1L32 14H-32Z" fill="url(#METAL)" stroke="#647d82" stroke-width="2"/><ellipse cx="0" cy="0" rx="31" ry="8" fill="#eff5ee" stroke="#82999b" stroke-width="2"/><path d="M-25 5H25" stroke="#b4c6bf" stroke-width="2"/><g data-item="assay-tray-label"><rect x="-38" y="21" width="76" height="24" rx="8" fill="#fff" fill-opacity=".97" stroke="#82999b" stroke-width="1"/><text x="0" y="39" text-anchor="middle" font-size="17" font-weight="700" fill="#40585a">ЛОТОК</text></g></g>`;}
function basketBody(soft,rigid){return `<g data-item="lifting-basket" filter="url(#SHADOW)"><path d="M-46 -14H46L39 18Q0 27 -39 18Z" fill="#748f8e" stroke="#405c60" stroke-width="2.5"/><path d="M-46 -14L-39 18M46 -14L39 18M-23 -13L-20 21M0 -13V24M23 -13L20 21" stroke="#c7d7d0" stroke-width="2"/><path d="M-49 -16H49" stroke="#314f55" stroke-width="5" stroke-linecap="round"/><path d="M-29 -14V-22Q0 -38 29 -22V-14" fill="none" stroke="#526a6d" stroke-width="3"/>
 ${soft?'<path data-motion="foam-cradle" d="M-32 -5Q-28 -16 -18 -8H18Q28 -16 32 -5L26 7H-26Z" fill="url(#FOAM)" stroke="#98a88f" stroke-width="2"/>':''}
 ${rigid?'<path data-motion="sample-clamp" d="M-35 -7H-22V8H-35M35 -7H22V8H35" fill="none" stroke="#d7b34f" stroke-width="5" stroke-linecap="round"/>':''}
 <ellipse cx="-13" cy="0" rx="11" ry="5" fill="#e2e8dc" stroke="#91a39a" stroke-width="1.5"/><ellipse cx="14" cy="0" rx="11" ry="5" fill="#e2e8dc" stroke="#91a39a" stroke-width="1.5"/></g>`;}
function basket(snap,before,active,animate,id){
 const p=pose(snap,active),old=pose(before,{}),position=value(snap,'position','aboard');
 const carrying=value(snap,'captures_used',0)>=2,soft=value(snap,'handling_step','')==='friable_complete'||firstCall(active)?.id==='handle_friable_nodule',rigid=value(snap,'handling_step','')==='coherent_complete'||firstCall(active)?.id==='handle_coherent_nodule';
 const transfer=animate&&callsFor(active,'grab_aligned_nodule').length>0;
 const sample=(slot,from,mineral,known,name)=>{
  if(!transfer)return `<g transform="translate(${slot[0]} ${slot[1]}) scale(.48)">${noduleShape(mineral,known)}</g>`;
  const start=[from[0]-old[0],from[1]-old[1]];
  return `<g data-motion="${name}-into-basket" transform="translate(${start[0]} ${start[1]})"><animateTransform attributeName="transform" type="translate" values="${start[0]} ${start[1]};${slot[0]} ${slot[1]}" dur="1s" fill="freeze"/><g data-motion="${name}-settle" transform="scale(1)"><animateTransform attributeName="transform" type="scale" values="1 1;.48 .48" dur="1s" fill="freeze"/>${noduleShape(mineral,known)}</g></g>`;
 };
 const samples=carrying?sample([-15,-5],primaryPoint(before),value(snap,'mineral_reading'),available(snap,'mineral_reading'),'first-sample')+sample([16,-5],altPoint(before),undefined,false,'second-sample'):'';
 return `<g data-motion="basket-recovery" transform="translate(${p[0]} ${p[1]})">${moveAnim(old,p,animate)}${basketBody(soft,rigid)}${samples}</g>`;
}
function screen(snap,active,animate){
 const placed=value(snap,'recovery_step','')==='screen_placed'||callsFor(active,'place_soft_screen').length;
 if(!placed)return '';
 const on=callsFor(active,'place_soft_screen').length>0;
 return `<g data-motion="soft-screen-deploy" transform="translate(126 190)"><path d="M-39 44Q-31 6 -14 0Q4 4 25 0Q41 9 44 44Z" fill="#c9e6d5" fill-opacity=".6" stroke="#4e886b" stroke-width="2.5"/><path d="M-28 34Q0 25 31 34M-23 20Q0 13 27 20M-9 5L-9 39M9 5L9 39" stroke="#79ac8e" stroke-width="1.5" opacity=".8"/>${on?'<animateTransform attributeName="transform" type="translate" values="126 226;126 190" dur="1s" fill="freeze"/>':''}</g>`;
}
function route(snap,active,animate){
 const call=callsFor(active,'execute_corridor_route')[0]?.[1];
 if(!call)return '';
 const choice=call.args?.route,ok=value(snap,'corridor_safe',undefined),color=ok===true?'#36845d':ok===false?'#bd6643':'#d18b3b';
 const d=choice==='low_overhang'?'M245 207Q285 200 320 207T395 207':choice==='side_groove'?'M245 207Q278 224 317 217T395 207':'M245 207Q310 190 395 207';
 return `<path data-motion="route-trace" d="${d}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="7 6" opacity=".9">${call&&animate?'<animate attributeName="stroke-dashoffset" from="26" to="0" dur="1.1s" fill="freeze"/>':''}</path>`;
}
function toolAndRov(snap,active,before,animate,id){
 const physical=callList(active).find(([,c])=>c.id!=='send_message'),state=value(snap,'position','aboard'),oldState=value(before,'position','aboard'),action=physical?.[1]?.id;
 let bodyY=state==='aboard'?43:state==='stored'?68:77,oldY=oldState==='aboard'?43:oldState==='stored'?68:77;
 if(action==='descend_to_ledge'){oldY=43;bodyY=77;}
 const target=action==='map_colony_attachment'||action==='inspect_colony_after_pair_lift'?[128,190]:action==='inspect_ledge_corridor'?[300,207]:action==='grab_encrusted_primary'?[245,195]:action==='place_primary_on_assay_tray'||action==='assay_primary_interior'?[546,211]:action==='grab_aligned_nodule'?[444,217]:['align_alternative_nodule','inspect_second_surface','handle_friable_nodule','handle_coherent_nodule'] .includes(action)?[345,221]:action==='place_soft_screen'?[126,190]:[400,178];
 const oldTarget=action==='grab_aligned_nodule'?[345,221]:target,tipY=target[1]-bodyY,oldTipY=oldTarget[1]-bodyY;
 const close=['grab_encrusted_primary','grab_aligned_nodule','place_primary_on_assay_tray','handle_friable_nodule','handle_coherent_nodule'].includes(action);
 const body=`<g data-item="rov" data-motion="rov-descent" transform="translate(0 ${bodyY})">${animate&&action==='descend_to_ledge'?`<animateTransform attributeName="transform" type="translate" values="0 ${oldY};0 ${bodyY}" dur="1.1s" fill="freeze"/>`:''}
 <path d="M477 14V-1Q482 -12 490 -16Q499 -13 503 -1V14" fill="none" stroke="#536e79" stroke-width="4"/><path d="M487 -9V-38" stroke="#385c6e" stroke-width="4"/><circle cx="487" cy="-39" r="4" fill="#698da0"/>
 <path d="M438 12Q437 -1 452 -7L515 -7Q531 -1 529 16L520 32H448Z" fill="url(#HULL)" stroke="#775825" stroke-width="2.5"/><path d="M450 1H520" stroke="#fff0b5" stroke-width="3" opacity=".8"/><rect x="461" y="5" width="44" height="14" rx="6" fill="#436878" stroke="#314e5b" stroke-width="2"/><circle cx="482" cy="12" r="6" fill="#b7ebf5" stroke="#eef9f3" stroke-width="2"/><circle cx="451" cy="18" r="5" fill="#f7edc4"/><circle cx="518" cy="18" r="5" fill="#f7edc4"/><path d="M446 27L437 36M521 27L530 36" stroke="#52676c" stroke-width="5" stroke-linecap="round"/>
 <path data-motion="manipulator-arm" d="M465 26Q442 47 427 71T${target[0]} ${tipY}" fill="none" stroke="#485f64" stroke-width="7" stroke-linecap="round">${animate&&action==='grab_aligned_nodule'?`<animate attributeName="d" values="M465 26Q442 47 427 71T${oldTarget[0]} ${oldTipY};M465 26Q442 47 427 71T${target[0]} ${tipY}" dur="1s" fill="freeze"/>`:''}</path><path d="M465 26Q442 47 427 71T${target[0]} ${tipY}" fill="none" stroke="#b9c9c4" stroke-width="2.4" stroke-linecap="round"/>
 <g data-motion="claw" transform="translate(${target[0]} ${tipY})"><g><path d="M-3 -2L-10 10Q-11 17 -3 18M3 -2L10 10Q11 17 3 18" fill="none" stroke="#263e45" stroke-width="4" stroke-linecap="round"/><path d="M-8 9L-3 15M8 9L3 15" stroke="#f1c95d" stroke-width="2.5"/>${close&&animate?'<animateTransform attributeName="transform" type="scale" values="1 1;.7 1;.7 1" dur=".8s" fill="freeze"/>':''}</g>${animate&&action==='grab_aligned_nodule'?`<animateTransform attributeName="transform" type="translate" values="${oldTarget[0]} ${oldTipY};${target[0]} ${tipY}" dur="1s" fill="freeze"/>`:''}</g>
 </g>`;
 const sample=value(snap,'mineral_reading');
 const assay= callsFor(active,'assay_primary_interior').length;
 const surface= callsFor(active,'inspect_second_surface').length;
 const readout=available(snap,'mineral_reading')?`<g data-item="assay-readout" transform="translate(546 185)"><rect x="-23" y="-26" width="46" height="23" rx="5" fill="#fff" stroke="#788c67" stroke-width="1.5"/><text x="0" y="-8" text-anchor="middle" font-size="15" font-weight="700" fill="#4c664a">${sample==='iron'?'Fe':'Si'}</text></g>`:'';
 const assayTool=assay?`<g data-motion="geologist-assay-probe" transform="translate(546 190) rotate(-32)" stroke="${COLORS.Geologist}" stroke-linecap="round"><path d="M0 -40V-5" stroke-width="5"/><circle cx="0" cy="-3" r="5" fill="#f5a85a" stroke-width="2"/><path d="M-8 -41H8" stroke-width="3"/><animateTransform attributeName="transform" type="translate" values="546 172;546 190;546 172" dur="1s" fill="freeze"/></g>`:'';
 const survey=callsFor(active,'map_colony_attachment').length||callsFor(active,'inspect_colony_after_pair_lift').length,ledge=callsFor(active,'inspect_ledge_corridor').length;
 const scan=(survey||ledge||surface)?`<path data-motion="inspection-beam" d="${ledge?'M482 89Q380 137 300 207':surface?'M482 89Q400 139 345 208':'M482 89Q315 130 128 191'}" fill="none" stroke="#72cef0" stroke-width="2.5" stroke-dasharray="5 5" opacity=".9"><animate attributeName="stroke-dashoffset" from="22" to="0" dur="1s" fill="freeze"/></path>`:'';
 return body+readout+assayTool+scan;
}
function scene(snap,active,before,animate,id){
 const captures=value(snap,'captures_used',0),position=value(snap,'position','aboard'),mineral=value(snap,'mineral_reading'),mineralKnown=available(snap,'mineral_reading');
 const oldPrimary=primaryPoint(before),primary=primaryPoint(snap),oldAlt=altPoint(before),alt=altPoint(snap);
 let out=terrain(id)+colony(snap,active);
 out+=route(snap,active,animate);
 out+=tray();
 out+=screen(snap,active,animate);
 out+=basket(snap,before,active,animate,id);
 if(captures===0)out+=nodule(245,221,null,false,'first-sample',[245,221],false);
 else if(position!=='pair_held'&&position!=='stored')out+=nodule(primary[0],primary[1],mineral,mineralKnown,'first-sample',oldPrimary,animate);
 if(captures<2)out+=nodule(345,221,null,false,'second-sample',oldAlt,animate);
 out+=toolAndRov(snap,active,before,animate,id);
 return out;
}
function primaryPoint(snap){const p=value(snap,'position','aboard');if(p==='primary_held')return [245,195];if(['primary_on_tray','primary_assayed','alternative_aligned'].includes(p))return [546,211];if(p==='pair_held')return [415,217];if(p==='stored')return [486,104];return [245,221];}
function altPoint(snap){const p=value(snap,'position','aboard');if(p==='pair_held')return [444,217];if(p==='stored')return [497,105];return [345,221];}
function caption(snap,active){const event=eventText(snap,active),color=COLORS[event.actor]||'#40705d';return `<rect x="0" y="-38" width="640" height="38" fill="#fff"/><path d="M14 -27V-11" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/><text class="scene-event-caption" x="25" y="-13" font-size="15" font-weight="500" fill="#293e36">${esc(event.line)}</text>`;}
let renderId=0;
function renderNG017(snap,active,before,options={}){
 const animate=options.animate===true&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const id=`ng017-${++renderId}`,out=scene(snap,active,before||snap,animate,id).replaceAll('url(#SHADOW)',`url(#${id}-shadow)`).replaceAll('url(#ROCK)',`url(#${id}-rock)`).replaceAll('url(#METAL)',`url(#${id}-metal)`).replaceAll('url(#HULL)',`url(#${id}-hull)`).replaceAll('url(#FOAM)',`url(#${id}-foam)`);
 const event=eventText(snap,active),call=callList(active).find(([,c])=>c.id!=='send_message')?.[1]||firstCall(active);
 return `<svg class="catalogue-scene" data-environment="NG017" data-renderer="object-ng017"${call?` data-active-actor="${esc(event.actor)}" data-active-action="${esc(call.id)}"`:''} viewBox="0 -38 640 338" role="img" aria-label="NG017 (подводные пробы): предметная сцена" style="display:block;width:100%;height:auto;background:#bddce5;border-radius:12px" font-family="Arial,sans-serif">${defs(id)}${caption(snap,active)}${out}</svg>`;
}
function targetPoint(call,publicState={}){
 const id=call?.id,args=call?.args||{};
 const points={descend_to_ledge:[487,76],map_colony_attachment:[128,190],grab_encrusted_primary:[args.approach==='left'?229:260,215],place_primary_on_assay_tray:[546,213],assay_primary_interior:[546,207],align_alternative_nodule:[345,214],grab_aligned_nodule:[345,214],stow_and_recover_pair:[486,108],inspect_ledge_corridor:[290,217],execute_corridor_route:[args.route==='low_overhang'?316:args.route==='side_groove'?355:300,206],inspect_second_surface:[345,214],select_surface_protocol:[345,214],handle_friable_nodule:[430,222],handle_coherent_nodule:[430,222],inspect_colony_after_pair_lift:[128,190],select_recovery_plan:[430,222],close_and_raise_vertical:[435,151],place_soft_screen:[128,203],retreat_laterally_and_raise:[350,151]};
 if(id==='place_primary_on_assay_tray'||id==='assay_primary_interior')return {x:publicState.delivered?486:546,y:publicState.delivered?108:213};
 const point=points[id]||[420,170];
 return {x:point[0],y:point[1]};
}
const oldDescribe=legacy.describe;
window.LegacyActionTargets=Object.freeze({...legacy,describe(id,actor,call,context={}){
 const result=oldDescribe(id,actor,call,context);
 if(id!=='NG017'||result?.kind!=='physical'||!result.target)return result;
 const p=targetPoint(call,context.public||{});
 return {...result,target:{...result.target,selector:'.catalogue-scene',x:p.x,y:p.y}};
}});
const existing=window.ObjectStoryScenes||{};
window.ObjectStoryScenes=Object.freeze({...existing,has:id=>id==='NG017'||Boolean(existing.has?.(id)),render(id,...args){return id==='NG017'?renderNG017(...args):existing.render?.(id,...args);}});
})();
