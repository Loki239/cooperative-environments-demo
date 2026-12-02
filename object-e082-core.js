/* E082-core object story: station life-support equipment, driven by visible state. */
(()=>{
'use strict';
const existing=window.ObjectStoryScenes||{};
const actionTargets=window.ActionTargets;
if(!actionTargets?.describe)return;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ROLE={Power:'Энергетик',Water:'Оператор воды',Stores:'Снабжение',Air:'Оператор воздуха'};
const COLOR={Power:'#3266c9',Water:'#087f8c',Stores:'#a96620',Air:'#8556a8'};
let serial=0;
function field(s,key,owner){
 if(own(s?.public,key))return {known:true,value:s.public[key]};
 if(owner&&own(s?.private?.[owner],key))return {known:true,value:s.private[owner][key]};
 return {known:false,value:undefined};
}
function val(s,key,fallback=undefined){const f=field(s,key);return f.known?f.value:fallback;}
function reading(s,key,owner,sentinels=[]){const f=field(s,key,owner);return f.known&&!sentinels.includes(f.value)?f.value:undefined;}
function calls(actions){return Object.entries(actions||{}).filter(([,c])=>c&&c.id&&c.id!=='wait').map(([actor,call])=>({actor,call}));}
function activeFor(actions,id){return calls(actions).find(x=>x.call.id===id);}
function motion(name,from,to,yes,dur='0.8s'){
 return yes&&from!==to?`<animate attributeName="${name}" from="${from}" to="${to}" dur="${dur}" fill="freeze"/>`:'';
}
function move(from,to,yes,dur='0.8s'){
 if(!yes||from[0]===to[0]&&from[1]===to[1])return '';
 return `<animateTransform attributeName="transform" type="translate" from="${from[0]} ${from[1]}" to="${to[0]} ${to[1]}" dur="${dur}" fill="freeze"/>`;
}
function defs(id){return `<defs>
 <linearGradient id="${id}-wall" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#eaf3f1"/><stop offset=".72" stop-color="#f7f5eb"/><stop offset="1" stop-color="#e0e5dc"/></linearGradient>
 <linearGradient id="${id}-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f4f8f5"/><stop offset=".42" stop-color="#c0ceca"/><stop offset="1" stop-color="#738a89"/></linearGradient>
 <linearGradient id="${id}-dark" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#526b70"/><stop offset="1" stop-color="#263d44"/></linearGradient>
 <linearGradient id="${id}-glass" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#f7ffff" stop-opacity=".9"/><stop offset=".5" stop-color="#b9d9d9" stop-opacity=".75"/><stop offset="1" stop-color="#80aeb3" stop-opacity=".88"/></linearGradient>
 <linearGradient id="${id}-water" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b6e2e5"/><stop offset="1" stop-color="#4f9fac"/></linearGradient>
 <linearGradient id="${id}-copper" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#8f5537"/><stop offset=".45" stop-color="#e5b678"/><stop offset="1" stop-color="#9b5b39"/></linearGradient>
 <filter id="${id}-shadow" x="-25%" y="-25%" width="150%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="2"/><feOffset dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".2"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 <clipPath id="${id}-coolant-clip"><rect x="50" y="214" width="48" height="61" rx="17"/></clipPath>
 <clipPath id="${id}-o2-clip"><rect x="501" y="80" width="39" height="90" rx="18"/></clipPath>
 <clipPath id="${id}-water-clip"><rect x="570" y="80" width="39" height="90" rx="18"/></clipPath>
 </defs>`;}
function room(id){return `<rect x="0" y="0" width="640" height="300" rx="12" fill="#edf2ee"/>
 <path d="M0 0H640V184Q485 171 324 185T0 181Z" fill="url(#WALL)"/>
 <path d="M18 29Q92 6 155 28V102Q90 83 18 105Z" fill="#b8d3d5" stroke="#718f91" stroke-width="3"/><path d="M26 36Q88 18 147 36V91Q89 76 26 94Z" fill="#86b4bd"/><path d="M29 43Q86 26 142 42" fill="none" stroke="#eef9f4" stroke-width="5" opacity=".55"/>
 <path d="M0 184Q168 172 327 187T640 178V300H0Z" fill="#d5ddd6"/><path d="M0 190Q180 178 324 193T640 185M0 280H640" fill="none" stroke="#b9c7bf" stroke-width="2"/>
 <path d="M17 16V179M623 15V177" stroke="#c2cec7" stroke-width="4"/><circle cx="17" cy="158" r="3" fill="#879991"/><circle cx="623" cy="157" r="3" fill="#879991"/>`.replaceAll('url(#WALL)',`url(#${id}-wall)`)}
function pipe(d,{color='#67827e',lit=false,dashed=false}={}){return `<path d="${d}" fill="none" stroke="#526a69" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${lit?color:'#abc8c4'}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"${dashed?' stroke-dasharray="7 7"':''}/>`;}
function generator(s,b,actions,animate,id){
 const charge=val(s,'charge',null),old=val(b,'charge',charge),n=Number.isFinite(charge)?Math.max(0,Math.min(3,charge)):null,on=activeFor(actions,'discharge_generator');
 let bars='';for(let i=0;i<3;i++){const y=117+i*12,lit=n!==null&&i<n,was=Number.isFinite(old)&&i<old;bars+=`<rect x="48" y="${y}" width="46" height="7" rx="2" fill="${lit?'#75c39a':'#314c50'}" stroke="#91aaa2" stroke-width=".8">${animate&&lit!==was?motion('opacity',was?1:0,lit?1:0,true):''}</rect>`;}
 const angle=n===null?-25:-25+(n/3)*50,oldN=Number.isFinite(old)?Math.max(0,Math.min(3,old)):null,oldAngle=oldN===null?-25:-25+(oldN/3)*50;
 return `<g data-object="generator" data-target="generator" data-state="charge-${n===null?'unknown':n}" filter="url(#${id}-shadow)">
 <ellipse cx="71" cy="174" rx="48" ry="6" fill="#34484a" opacity=".15"/><path d="M32 66Q34 57 43 56H102Q111 58 112 67V164Q109 171 100 172H43Q33 170 32 162Z" fill="url(#${id}-metal)" stroke="#536c70" stroke-width="2.3"/>
 <path d="M41 69H102V105H41Z" fill="url(#${id}-dark)" stroke="#344e52" stroke-width="1.5"/>${bars}
 <circle cx="71" cy="140" r="18" fill="#d7e4dc" stroke="#50696a" stroke-width="2"/><circle cx="71" cy="140" r="13" fill="#f6f7ed" stroke="#8d9f99"/>
 <path d="M57 140H85" stroke="#879a92" stroke-width="1.2"/><g transform="rotate(${angle} 71 140)">${animate&&angle!==oldAngle?`<animateTransform attributeName="transform" type="rotate" from="${oldAngle} 71 140" to="${angle} 71 140" dur=".8s" fill="freeze"/>`:''}<path d="M71 140V128" stroke="#b45743" stroke-width="2.4" stroke-linecap="round"/><circle cx="71" cy="140" r="2.4" fill="#364f4f"/></g>
 <rect x="42" y="28" width="58" height="20" rx="7" fill="#fff" stroke="#8b9b93"/><text x="71" y="42" text-anchor="middle" font-size="13" font-weight="700" fill="#3e5855">ПИТАНИЕ</text>
 <path d="M39 163H105M47 174V181M97 174V181" stroke="#536c70" stroke-width="3"/>
 ${on&&animate?`<path d="M108 126L117 119" stroke="#${on?'3266c9':'81928d'}" stroke-width="4" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="-18 108 126" to="18 108 126" dur=".6s" fill="freeze"/></path>`:''}</g>`;
}
function condenser(s,b,actions,animate,id){
 const damage=val(s,'loop_damaged',false),oldDamage=val(b,'loop_damaged',damage),probe=activeFor(actions,'probe_condenser');
 const r=reading(s,'condenser_reading','Water',[0,null]),oldR=reading(b,'condenser_reading','Water',[0,null]);
 const angle=r===undefined?0:r===1?-32:32,oldAngle=oldR===undefined?0:oldR===1?-32:32;
 const working=Number(val(s,'phase',0))>=4&&!damage;
 return `<g data-object="condenser-loop" data-target="condenser" data-state="${damage?'damaged':working?'restored':'unserviced'}" filter="url(#${id}-shadow)">
 <path d="M148 88H274M148 121H274" stroke="#5d7777" stroke-width="9" stroke-linecap="round"/><path d="M148 88H274M148 121H274" stroke="${working?'#75bfc2':'#a9c5c2'}" stroke-width="3" stroke-linecap="round"${working?' stroke-dasharray="7 9"':''}/>
 <path d="M171 62Q171 56 179 56H238Q246 58 246 66V141Q243 149 236 150H180Q171 148 171 141Z" fill="url(#${id}-metal)" stroke="${damage?'#ad493d':'#5b7474'}" stroke-width="2.4"/><path d="M180 70H236V133H180Z" fill="#334d50" stroke="#718785" stroke-width="1.5"/>
 <path d="M185 78H230V86H185M230 95H185V103H230M185 112H230V120H185" fill="none" stroke="url(#${id}-copper)" stroke-width="5" stroke-linejoin="round"/>
 <path d="M185 78H230V86H185M230 95H185V103H230M185 112H230V120H185" fill="none" stroke="#f1d2aa" stroke-width="1" opacity=".8"/>
 <circle cx="209" cy="54" r="15" fill="#e2ece8" stroke="#536d6d" stroke-width="2"/><path d="M199 54A10 10 0 0 1 219 54" fill="none" stroke="#8da19a" stroke-width="1.2"/>
 <g transform="rotate(${angle} 209 54)">${animate&&r!==undefined&&oldR!==r?`<animateTransform attributeName="transform" type="rotate" from="${oldAngle} 209 54" to="${angle} 209 54" dur=".7s" fill="freeze"/>`:''}<path d="M209 54V45" stroke="${r===undefined?'#879893':'#b45243'}" stroke-width="2.3" stroke-linecap="round"/><circle cx="209" cy="54" r="2.2" fill="#3e5855"/></g>
 <rect x="197" y="68" width="24" height="17" rx="5" fill="#fff" stroke="#8ea29b"/><text x="209" y="81" text-anchor="middle" font-size="12" font-weight="700" fill="#435956">${r===undefined?'?':r}</text>
 <path d="M254 88V121M249 88H259M249 121H259" stroke="${working?'#087f8c':'#738a89'}" stroke-width="4" stroke-linecap="round"/><circle cx="254" cy="104" r="5" fill="${damage?'#ad493d':working?'#6fc0aa':'#aabbb5'}" stroke="#526b69" stroke-width="1.5"/>
 <rect x="169" y="154" width="82" height="19" rx="7" fill="#fff" stroke="#9aaea6"/><text x="210" y="168" text-anchor="middle" font-size="12" font-weight="700" fill="#405956">ОБРАТНЫЙ КОНТУР</text>
 ${probe&&animate?`<circle cx="209" cy="54" r="18" fill="none" stroke="#087f8c" stroke-width="2"><animate attributeName="r" values="12;21;12" dur=".7s" fill="freeze"/></circle>`:''}
 ${damage&&!oldDamage?'<path d="M173 58L242 148M242 58L173 148" stroke="#bd5a4a" stroke-width="4" opacity=".7"/>':''}</g>`;
}
function coolant(s,b,actions,animate,id){
 const amount=val(s,'coolant',undefined),old=val(b,'coolant',amount),n=Number.isFinite(amount)?Math.max(0,Math.min(4,amount)):null,was=Number.isFinite(old)?Math.max(0,Math.min(4,old)):n;
 const h=n===null?0:57*n/4,oh=was===null?0:57*was/4,y=275-h,oy=275-oh,measure=activeFor(actions,'meter_repair_coolant'),units=measure?.call.args?.units,doseHeight=Number.isFinite(units)?Math.min(12,units*6):0;
 return `<g data-object="coolant-reserve" data-target="coolant" data-state="${n===null?'unknown':n+'-units'}">
 <ellipse cx="74" cy="279" rx="39" ry="5" fill="#34484a" opacity=".13"/><path d="M52 208Q52 201 60 199H88Q98 202 98 210V272Q95 280 88 281H61Q52 279 51 272Z" fill="url(#${id}-glass)" stroke="#526c6e" stroke-width="2"/>
 <rect x="53" y="${y}" width="44" height="${h}" rx="12" fill="url(#${id}-water)" clip-path="url(#${id}-coolant-clip)" data-motion="coolant-level">${animate&&amount!==old?motion('height',oh,h,true)+motion('y',oy,y,true):''}</rect>
 <path d="M53 219H47M53 234H47M53 249H47M53 264H47" stroke="#667f7d" stroke-width="1.4"/>
 <path d="M61 197V189H88V197M64 189V183H84" fill="none" stroke="#526c6e" stroke-width="3"/>
 <rect x="39" y="284" width="70" height="17" rx="6" fill="#fff" stroke="#9bada5"/><text x="74" y="296" text-anchor="middle" font-size="11.5" font-weight="700" fill="#405956">${n===null?'ХЛАДАГЕНТ':'ХЛАДАГЕНТ · '+n}</text>
 <path d="M99 223H123V210H143" fill="none" stroke="#617b78" stroke-width="5" stroke-linecap="round"/><path d="M99 223H123V210H143" fill="none" stroke="#a8d1d1" stroke-width="1.7"/>
 ${Number.isFinite(units)?`<g data-motion="coolant-dose" transform="translate(130 202)"><path d="M-7 -17H7V12Q0 17 -7 12Z" fill="url(#${id}-glass)" stroke="#526b6e" stroke-width="1.6"/><rect x="-4" y="${12-doseHeight}" width="8" height="${doseHeight}" rx="2" fill="url(#${id}-water)">${animate?`<animate attributeName="height" from="0" to="${doseHeight}" dur=".65s" fill="freeze"/><animate attributeName="y" from="12" to="${12-doseHeight}" dur=".65s" fill="freeze"/>`:''}</rect><text x="0" y="30" text-anchor="middle" font-size="11" font-weight="700" fill="#475f5e">${units}</text></g>`:''}
 </g>`;
}
function sampleAndCartridge(s,b,actions,animate,id){
 const catalyst=reading(s,'catalyst_reading','Air',['unmeasured',null]),old=reading(b,'catalyst_reading','Air',['unmeasured',null]),sample=activeFor(actions,'sample_return_catalyst'),prepare=activeFor(actions,'prepare_air_cartridge'),phase=Number(val(s,'phase',0)),damaged=val(s,'loop_damaged',false),oldPhase=Number(val(b,'phase',phase));
 const present=catalyst!==undefined||phase>=5,prepared=phase>=6;
 const sampleAt=present?[314,102]:[287,137],oldAt=old!==undefined||oldPhase>=5?[314,102]:[287,137];
 let vial=`<g data-object="catalyst-vial" data-target="catalyst-vial" transform="translate(${sampleAt[0]} ${sampleAt[1]})">${sample&&animate?move(oldAt,sampleAt,true):''}<path d="M-7 -22H7V-14L10 -7V17Q0 22 -10 17V-7L-7 -14Z" fill="url(#${id}-glass)" stroke="#536d6d" stroke-width="1.7"/><path d="M-8 2Q0 -1 8 2V16Q0 20 -8 16Z" fill="${catalyst==='A'?'#d7ad68':catalyst==='B'?'#92b9aa':'#b8cac2'}" opacity=".9"/><path d="M-7 -17H7" stroke="#a9874f" stroke-width="3"/><text x="0" y="11" text-anchor="middle" font-size="13" font-weight="700" fill="#3c5555">${catalyst??'?'}</text></g>`;
 let cartridge='';
 if(prepared){
  const letter=damaged?(prepare?.call.args?.recipe||'?'):(catalyst||'?');
  const from=prepare&&animate?[345,65]:[386,65];
  cartridge=`<g data-object="air-cartridge" data-target="air-cartridge" data-state="${damaged?'wrong':'prepared'}" transform="translate(${from[0]} ${from[1]})">${prepare&&animate?move([345,65],[386,65],true,'0.8s'):''}<path d="M-17 -12H13L18 -7V10H-17Z" fill="${damaged?'#ecc9bd':'#d7bd7f'}" stroke="#695c43" stroke-width="1.8"/><path d="M-10 -8V7M-4 -8V7M2 -8V7M8 -8V7" stroke="#7c6846" stroke-width="1.4"/><text x="0" y="5" text-anchor="middle" font-size="12" font-weight="700" fill="#443d32">${letter}</text>${damaged?'<path d="M-13 -10L13 9M13 -10L-13 9" stroke="#aa493e" stroke-width="2"/>':''}</g>`;
 }else cartridge='<g data-target="air-cartridge"><path d="M369 57H403V75H369Z" fill="#344b4d" stroke="#7a9089" stroke-width="2"/><path d="M374 61H398V69H374Z" fill="#1f3539"/></g>';
 return `<g data-object="catalyst-and-filter">${vial}${cartridge}<path d="M365 84H407V91H365Z" fill="#657e79"/><path d="M371 91V99M401 91V99" stroke="#718680" stroke-width="3"/></g>`;
}
function converterAndTanks(s,b,actions,animate,id){
 const oxygen=val(s,'oxygen_tank',undefined),oldO=val(b,'oxygen_tank',oxygen),water=val(s,'drinking_tank',undefined),oldW=val(b,'drinking_tank',water);
 const level=(v,max)=>Number.isFinite(v)?Math.max(0,Math.min(max,v))/max:0;
 const hO=82*level(oxygen,1),hOldO=82*level(oldO,1),hW=82*level(water,1),hOldW=82*level(oldW,1),run=activeFor(actions,'run_oxygen_converter');
 const fill=(x,y,w,h,oldH,key,clip,color)=>`<rect x="${x}" y="${y+90-h}" width="${w}" height="${h}" rx="8" fill="${color}" clip-path="url(#${id}-${clip})" data-motion="${key}-level">${animate&&h!==oldH?motion('height',oldH,h,true)+motion('y',y+90-oldH,y+90-h,true):''}</rect>`;
 return `<g data-object="oxygen-system">
 ${pipe('M269 103H352',{lit:Number(val(s,'phase',0))>=6&&!val(s,'loop_damaged',false),color:'#6baeb0'})}<path d="M271 111H352" stroke="#9cafa9" stroke-width="2" stroke-dasharray="4 6"/>
 <ellipse cx="424" cy="177" rx="49" ry="5" fill="#34484a" opacity=".13"/><path d="M389 72Q390 64 400 62H448Q458 65 459 74V161Q457 170 448 172H400Q390 169 389 161Z" fill="url(#${id}-metal)" stroke="#536c6d" stroke-width="2.2"/><path d="M399 76H449V155H399Z" fill="url(#${id}-dark)" stroke="#314b4e" stroke-width="1.7"/>
 <circle cx="424" cy="111" r="25" fill="url(#${id}-glass)" stroke="#6e8d8a" stroke-width="2"/><g data-motion="converter-rotor" transform="rotate(0 424 111)">${run&&animate?'<animateTransform attributeName="transform" type="rotate" from="0 424 111" to="360 424 111" dur=".9s" fill="freeze"/>':''}<circle cx="424" cy="111" r="4" fill="#4c7472"/><path d="M424 107Q410 94 409 103Q411 111 424 111M428 111Q441 98 439 107Q436 113 424 111M424 115Q438 128 439 119Q436 112 424 111" fill="#6ea6a1" stroke="#4f817e" stroke-width="1.2"/></g>
 <rect x="395" y="137" width="58" height="15" rx="5" fill="#263c40" stroke="#879a94"/><text x="424" y="148" text-anchor="middle" font-size="11" font-weight="700" fill="#e3eeea">КОНВЕРТЕР</text>
 <path d="M459 97H477V84H497M459 133H480V159H567" fill="none" stroke="#5c7775" stroke-width="6" stroke-linejoin="round"/><path d="M459 97H477V84H497M459 133H480V159H567" fill="none" stroke="#afd1ce" stroke-width="2" stroke-linejoin="round"/>
 <g data-object="oxygen-tank" data-target="oxygen-tank" data-state="${oxygen===undefined?'unknown':oxygen?'full':'empty'}"><path d="M505 73Q505 67 512 66H531Q539 68 539 74V169Q537 176 531 177H512Q505 174 505 168Z" fill="url(#${id}-glass)" stroke="#4c7379" stroke-width="2"/>${fill(506,80,37,hO,hOldO,'oxygen','o2-clip','url(#'+id+'-water)')}<path d="M510 68V59H533V68M516 59V54H528V59" fill="url(#${id}-metal)" stroke="#536d6d" stroke-width="1.5"/><text x="522" y="103" text-anchor="middle" font-size="13" font-weight="700" fill="#415b59" paint-order="stroke" stroke="#d7eeee" stroke-width="3">O₂</text>${oxygen?'<rect x="500" y="179" width="47" height="17" rx="6" fill="#fff" stroke="#91a69f"/><text x="523" y="191" text-anchor="middle" font-size="11.5" font-weight="700" fill="#435c59">ГОТОВ</text>':''}</g>
 <g data-object="drinking-tank" data-target="drinking-tank" data-state="${water===undefined?'unknown':water?'full':'empty'}"><path d="M574 73Q574 67 581 66H600Q608 68 608 74V169Q606 176 600 177H581Q574 174 574 168Z" fill="url(#${id}-glass)" stroke="#4c7379" stroke-width="2"/>${fill(575,80,37,hW,hOldW,'drinking','water-clip','url(#'+id+'-water)')}<path d="M579 68V59H602V68M585 59V54H597V59" fill="url(#${id}-metal)" stroke="#536d6d" stroke-width="1.5"/><text x="592" y="103" text-anchor="middle" font-size="12" font-weight="700" fill="#415b59" paint-order="stroke" stroke="#d7eeee" stroke-width="3">H₂O</text>${water?'<rect x="568" y="179" width="48" height="17" rx="6" fill="#fff" stroke="#91a69f"/><text x="592" y="191" text-anchor="middle" font-size="11.5" font-weight="700" fill="#435c59">ГОТОВА</text>':''}</g>
 </g>`;
}
function accumulator(s,b,actions,animate,id){
 const status=val(s,'accumulator_status','idle'),oldStatus=val(b,'accumulator_status',status),stroke=reading(s,'stroke_reading','Water',['unread',null]),oldStroke=reading(b,'stroke_reading','Water',['unread',null]),inject=activeFor(actions,'inject_metered_charge'),measures=inject?.call.args?.measures;
 const good=status==='pressurized',bad=status==='locked_low'||status==='ruptured',ready=status==='meter_ready';
 const y=good?218:bad?242:235,oldY=oldStatus==='pressurized'?218:oldStatus==='locked_low'||oldStatus==='ruptured'?242:235;
 return `<g data-object="accumulator" data-target="accumulator" data-state="${status}">
 <ellipse cx="271" cy="281" rx="47" ry="5" fill="#34484a" opacity=".12"/><path d="M237 215H305Q312 218 312 226V269Q309 277 303 278H239Q232 275 232 268V226Q232 218 237 215Z" fill="url(#${id}-metal)" stroke="${bad?'#ad493d':'#526b6d'}" stroke-width="2.2"/><path d="M241 224H303V267H241Z" fill="#364f52" stroke="#7b918c" stroke-width="1.3"/><path d="M245 232H299" stroke="#7ea6a2" stroke-width="2"/>
 <g data-motion="accumulator-piston" transform="translate(0 ${y-235})">${animate&&y!==oldY?`<animateTransform attributeName="transform" type="translate" from="0 ${oldY-235}" to="0 ${y-235}" dur=".8s" fill="freeze"/>`:''}<path d="M239 235H305" stroke="#b4c8c0" stroke-width="7" stroke-linecap="round"/><path d="M271 233V251" stroke="#e1e9df" stroke-width="3"/></g>
 <circle cx="271" cy="205" r="13" fill="#e6eeea" stroke="#536d6c" stroke-width="2"/><path d="M262 205A9 9 0 0 1 280 205" fill="none" stroke="#849b94" stroke-width="1.2"/><g transform="rotate(${good?35:bad?-35:0} 271 205)"><path d="M271 205V198" stroke="${bad?'#bb5548':good?'#4b986f':'#a36d31'}" stroke-width="2.3" stroke-linecap="round"/><circle cx="271" cy="205" r="2" fill="#425a57"/></g>
 <rect x="233" y="284" width="77" height="17" rx="6" fill="#fff" stroke="#92a69d"/><text x="271" y="296" text-anchor="middle" font-size="11.5" font-weight="700" fill="#405956">${stroke===undefined?'АККУМУЛЯТОР':stroke==='small'?'МАЛЫЙ ХОД':'БОЛЬШОЙ ХОД'}</text>
 ${ready||good?`<g data-motion="metered-dose" transform="translate(307 236)"><path d="M-4 -14H4V8Q0 12 -4 8Z" fill="url(#${id}-glass)" stroke="#526c6e" stroke-width="1.4"/><path d="M-2 2H2V8Q0 10 -2 8Z" fill="url(#${id}-water)"/><text x="0" y="24" text-anchor="middle" font-size="10.5" font-weight="700" fill="#435b59">${measures??(good?(stroke==='large'?2:1):'?')}</text></g>`:''}
 ${inject&&animate?'<path d="M309 235H321" stroke="#087f8c" stroke-width="3"><animate attributeName="stroke-dasharray" values="1 8;8 1" dur=".5s" fill="freeze"/></path>':''}
 </g>`;
}
function regulator(s,b,actions,animate,id){
 const status=val(s,'regulator_status','isolated'),old=val(b,'regulator_status',status),flow=reading(s,'flow_reading','Air',['unread',null]),sample=activeFor(actions,'sample_regulator_response'),drain=activeFor(actions,'pulse_service_drain'),heat=activeFor(actions,'heat_closed_regulator'),reconnect=activeFor(actions,'reconnect_thawed_regulator');
 const inline=status==='in_line',thawed=status==='thawed'||heat,broken=status==='broken';
 const lever=inline?28:status==='service_ready'?0:-28,oldLever=old==='in_line'?28:old==='service_ready'?0:-28;
 return `<g data-object="regulator" data-target="regulator" data-state="${status}">
 <ellipse cx="419" cy="279" rx="42" ry="5" fill="#34484a" opacity=".12"/><path d="M370 239H392M446 239H469" stroke="#526e6b" stroke-width="10" stroke-linecap="round"/><path d="M370 239H392M446 239H469" stroke="${inline?'#70b5a4':'#9dbbb5'}" stroke-width="3" stroke-linecap="round"${inline?' stroke-dasharray="6 7"':''}/>
 <circle cx="420" cy="239" r="28" fill="url(#${id}-metal)" stroke="${broken?'#ad493d':'#536c6d'}" stroke-width="2.2"/><circle cx="420" cy="239" r="19" fill="${broken?'#eed3cb':thawed?'#f4dfb4':inline?'#d7eee3':'#d8e6e2'}" stroke="#7c928b" stroke-width="1.6"/><path d="${inline?'M402 239H438':'M420 221V257'}" stroke="#465e5b" stroke-width="4" stroke-linecap="round"/>
 <g transform="rotate(${lever} 420 239)">${animate&&oldLever!==lever?`<animateTransform attributeName="transform" type="rotate" from="${oldLever} 420 239" to="${lever} 420 239" dur=".7s" fill="freeze"/>`:''}<path d="M420 239V218" stroke="${COLOR.Power}" stroke-width="4" stroke-linecap="round"/><circle cx="420" cy="216" r="4" fill="#d4a756" stroke="#675c40"/></g>
 <rect x="384" y="197" width="72" height="18" rx="6" fill="#fff" stroke="#91a59d"/><text x="420" y="210" text-anchor="middle" font-size="11.5" font-weight="700" fill="#405956">${flow===undefined?'РЕДУКТОР':flow==='ice'?'ЛЁД':'ЖИДКОСТЬ'}</text>
 ${flow==='liquid'||drain?`<path d="M420 267V279Q420 283 426 283" fill="none" stroke="#3989a0" stroke-width="3"/><circle cx="428" cy="284" r="3" fill="#5aaabe"/>${drain&&animate?'<circle cx="428" cy="284" r="5" fill="none" stroke="#48a4b9"><animate attributeName="r" values="2;8" dur=".6s" fill="freeze"/></circle>':''}`:''}
 ${thawed?'<path d="M390 218Q382 211 390 204M448 218Q456 211 448 204M419 208Q412 199 420 192" fill="none" stroke="#d58b39" stroke-width="2" stroke-linecap="round"/>':''}
 ${broken?'<path d="M398 220L442 258M442 220L398 258" stroke="#b95347" stroke-width="3.5"/>':''}
 ${heat&&animate?'<path d="M387 214Q379 205 387 197M452 214Q460 205 452 197" fill="none" stroke="#d18b36" stroke-width="2.5"><animate attributeName="opacity" values=".25;1;.25" dur=".8s" fill="freeze"/></path>':''}
 ${reconnect&&animate?'<path d="M461 238H473" stroke="#087f8c" stroke-width="3"><animate attributeName="stroke-dashoffset" from="18" to="0" dur=".7s" fill="freeze"/></path>':''}
 ${sample&&animate?'<circle cx="420" cy="239" r="34" fill="none" stroke="#8556a8" stroke-width="2"><animate attributeName="r" values="29;39;29" dur=".7s" fill="freeze"/></circle>':''}
 </g>`;
}
function flange(s,b,actions,animate,id){
 const status=val(s,'outlet_status','retracted'),old=val(b,'outlet_status',status),seat=reading(s,'seat_reading','Power',['unread',null]),crimp=activeFor(actions,'crimp_cabin_seal'),inspect=activeFor(actions,'inspect_outlet_window');
 const sealed=status==='sealed',leaking=status==='leaking';
 return `<g data-object="outlet-flange" data-target="outlet-flange" data-state="${status}">
 <path d="M468 239H532" stroke="#526e6b" stroke-width="10" stroke-linecap="round"/><path d="M468 239H532" stroke="${sealed?'#78ad92':'#aec3bd'}" stroke-width="3" stroke-linecap="round"${sealed?' stroke-dasharray="6 7"':''}/>
 <path d="M535 219H551V259H535Z" fill="url(#${id}-metal)" stroke="#4d6767" stroke-width="2"/><ellipse cx="553" cy="239" rx="8" ry="21" fill="#dce7e1" stroke="#536c6d" stroke-width="2"/><ellipse cx="561" cy="239" rx="6" ry="15" fill="${sealed?'#78ad92':leaking?'#df9f87':'#aec1bb'}" stroke="#526a68" stroke-width="1.7"/>
 <path d="M559 231H572M559 247H572" stroke="#657d77" stroke-width="3"/><path d="M571 227H581V251H571" fill="none" stroke="${sealed?'#43876b':leaking?'#ad493d':'#8a9e97'}" stroke-width="4"/>
 ${sealed?`<path d="M565 224V254" stroke="#f1cf80" stroke-width="5"/>`:''}${leaking?'<path d="M583 240Q591 247 586 255" fill="none" stroke="#4995a1" stroke-width="2.5"/>':''}
 <rect x="535" y="197" width="80" height="17" rx="6" fill="#fff" stroke="#91a59d"/><text x="575" y="209" text-anchor="middle" font-size="11.5" font-weight="700" fill="#405956">${seat===undefined?'ФЛАНЕЦ':seat==='flat'?'ПЛОСКАЯ ПОСАДКА':'КАНАВКА'}</text>
 ${inspect&&animate?'<path d="M544 216V260M561 216V260" stroke="#3266c9" stroke-width="1.5" stroke-dasharray="3 4"><animate attributeName="opacity" values=".2;.9;.2" dur=".8s" fill="freeze"/></path>':''}
 ${crimp&&animate?`<g transform="translate(571 239)"><path d="M-15 -13L-5 -3M15 -13L5 -3M-15 13L-5 3M15 13L5 3" stroke="${COLOR.Air}" stroke-width="3" stroke-linecap="round"><animateTransform attributeName="transform" type="scale" values="1 1;.55 .8" dur=".65s" fill="freeze"/></path></g>`:''}
 </g>`;
}
function operationText(actor,call,s,b){
 const who=ROLE[actor]||actor,a=call.args||{};
 const map={
  discharge_generator:`${who} заряжает генератор.`,probe_condenser:`${who} проверяет потребность конденсатора.`,meter_repair_coolant:`${who} отмеряет ${a.units??'?'} ед. хладагента.`,restore_return_loop:`${who} восстанавливает обратный контур.`,sample_return_catalyst:`${who} берёт пробу катализатора.`,prepare_air_cartridge:`${who} готовит картридж «${a.recipe??'?'}».`,run_oxygen_converter:`${who} запускает кислородный конвертер.`,fill_drinking_tank:`${who} наполняет бак питьевой воды.`,read_membrane_stroke:`${who} измеряет ход аккумулятора.`,inject_metered_charge:`${who} закачивает ${a.measures??'?'} меру в аккумулятор.`,sample_regulator_response:`${who} проверяет редуктор.`,pulse_service_drain:`${who} открывает слив редуктора.`,heat_closed_regulator:`${who} прогревает редуктор.`,reconnect_thawed_regulator:`${who} возвращает редуктор в линию.`,inspect_outlet_window:`${who} осматривает выходной фланец.`,crimp_cabin_seal:`${who} обжимает уплотнение фланца.`
 };
 if(call.id==='send_message'){
  const text=String(a.content||'').replace(/^Моё показание\s*:\s*/i,'').trim();
  const patterns=[[/condenser_reading\s*=\s*(\d+)/i,m=>`сообщает: конденсатор — ${m[1]}.`],[/catalyst_reading\s*=\s*([AB])/i,m=>`сообщает семейство катализатора: ${m[1]}.`],[/stroke_reading\s*=\s*(small|large)/i,m=>`сообщает ход мембраны: ${m[1]==='small'?'малый':'большой'}.`],[/flow_reading\s*=\s*(liquid|ice)/i,m=>`сообщает о редукторе: ${m[1]==='ice'?'лёд':'жидкость'}.`],[/seat_reading\s*=\s*(flat|grooved)/i,m=>`сообщает профиль фланца: ${m[1]==='flat'?'плоская посадка':'канавка'}.`]];
  for(const [re,fn] of patterns){const m=text.match(re);if(m)return `${who} ${fn(m)}`;}
  if(/condenser_reading/i.test(text)&&/tell me|report|please send/i.test(text))return `${who} запрашивает показание конденсатора перед дозировкой.`;
  if(/restore_return_loop/i.test(text))return `${who} сообщает следующий шаг восстановления обратного контура.`;
  if(/sample_return_catalyst|prepare_air_cartridge/i.test(text))return `${who} согласует пробу катализатора и выбор картриджа.`;
  if(/run_oxygen_converter|fill_drinking_tank/i.test(text))return `${who} согласует запуск конвертера и наполнение бака воды.`;
  if(/read_membrane_stroke/i.test(text))return `${who} просит измерить ход аккумулятора перед закачкой.`;
  if(/inject_metered_charge/i.test(text))return `${who} передаёт порядок дозирования аккумулятора.`;
  if(/sample_regulator_response/i.test(text))return `${who} просит проверить состояние редуктора.`;
  if(/heat_closed_regulator|reconnect_thawed_regulator/i.test(text))return `${who} передаёт порядок отогрева и подключения редуктора.`;
  if(/crimp_cabin_seal/i.test(text))return `${who} просит выбрать уплотнение по профилю фланца.`;
  const brief=text.length>43?text.slice(0,42).trimEnd()+'…':text;
  return brief?`${who} сообщает: ${brief}`:`${who} отправляет сообщение.`;
 }
 return map[call.id]||`${who} выполняет операцию на станции.`;
}
function caption(actions,s,b){
 const all=calls(actions);if(!all.length)return 'Экипаж восстанавливает контур и системы жизнеобеспечения.';
 const physical=all.filter(x=>x.call.id!=='send_message');
 if(physical.length)return physical.map(({actor,call})=>operationText(actor,call,s,b)).join(' ');
 return all.length===1?`${ROLE[all[0].actor]||all[0].actor} передаёт сообщение команде.`:'Участники обмениваются сообщениями.';
}
function renderE082(s,actions={},b=s,options={}){
 const snap=s||{},before=b||snap,active=calls(actions),animate=options.animate===true&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,id=`e082core-${++serial}`;
 const phase=Number(val(snap,'phase',0)),damaged=val(snap,'loop_damaged',false);
 let scene=room(id);
 scene+=pipe('M112 98H170',{lit:phase>=1&&!damaged,color:'#3266c9'});
 scene+=generator(snap,before,actions,animate,id);
 scene+=condenser(snap,before,actions,animate,id);
 scene+=coolant(snap,before,actions,animate,id);
 scene+=pipe('M255 104H355',{lit:phase>=4&&!damaged,color:'#087f8c',dashed:phase<4});
 scene+=converterAndTanks(snap,before,actions,animate,id);
 scene+=sampleAndCartridge(snap,before,actions,animate,id);
 scene+=pipe('M274 250H387',{lit:val(snap,'accumulator_status')==='pressurized'||val(snap,'regulator_status')==='in_line',color:'#9b7840',dashed:phase<8});
 scene+=accumulator(snap,before,actions,animate,id);
 scene+=regulator(snap,before,actions,animate,id);
 scene+=flange(snap,before,actions,animate,id);
 scene+=`<path d="M24 183H616" stroke="#a9b8b0" stroke-width="2"/><path d="M28 181V188M612 181V188" stroke="#74877e" stroke-width="2"/>`;
 const marker=active.find(x=>x.call.id!=='send_message')||active[0];
 const color=COLOR[marker?.actor]||'#60756f';
 const label=caption(actions,snap,before);
 return `<svg class="catalogue-scene" data-environment="E082-core" data-renderer="object-e082-core"${marker?` data-active-actor="${esc(marker.actor)}" data-active-action="${esc(marker.call.id)}"`:''} viewBox="0 -38 640 338" role="img" aria-label="E082-core (жизнеобеспечение станции): оборудование и контуры" style="display:block;width:100%;height:auto;background:#edf2ee;border-radius:12px" font-family="Arial,sans-serif">${defs(id)}<rect x="0" y="-38" width="640" height="38" fill="#fff"/><path d="M14 -27V-11" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/><text class="scene-event-caption" x="25" y="-13" font-size="14" font-weight="500" fill="#293e36">${esc(label)}</text>${scene}</svg>`;
}
const originalDescribe=actionTargets.describe;
const target={
 discharge_generator:[72,139,'Генератор'],probe_condenser:[209,112,'Конденсатор'],meter_repair_coolant:[74,242,'Запас хладагента'],restore_return_loop:[254,104,'Обратный контур'],sample_return_catalyst:[314,103,'Проба катализатора'],prepare_air_cartridge:[386,65,'Воздушный картридж'],run_oxygen_converter:[424,111,'Кислородный конвертер'],fill_drinking_tank:[592,118,'Бак питьевой воды'],read_membrane_stroke:[271,205,'Аккумулятор'],inject_metered_charge:[271,235,'Аккумулятор'],sample_regulator_response:[420,239,'Редуктор'],pulse_service_drain:[420,239,'Слив редуктора'],heat_closed_regulator:[420,239,'Редуктор'],reconnect_thawed_regulator:[420,239,'Соединение редуктора'],inspect_outlet_window:[553,239,'Выходной фланец'],crimp_cabin_seal:[571,239,'Уплотнение фланца']
};
function wrappedDescribe(id,actor,call,context={}){
 const result=originalDescribe(id,actor,call,context);
 const environment=typeof id==='string'?id:id?.id;
 if(environment!=='E082-core'||result?.kind!=='physical'||!result.target)return result;
 const p=target[call?.id];if(!p)return {...result,kind:'unmapped',target:undefined};
 return {...result,target:{...result.target,selector:'.catalogue-scene',x:p[0],y:p[1],name:p[2]}};
}
window.ActionTargets=Object.freeze({...actionTargets,describe:wrappedDescribe});
window.ObjectStoryScenes=Object.freeze({...existing,has:id=>id==='E082-core'||Boolean(existing.has?.(id)),render(id,...args){return id==='E082-core'?renderE082(...args):existing.render?.(id,...args);}});
})();
