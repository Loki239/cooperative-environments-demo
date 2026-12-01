(()=>{
'use strict';
const base=window.CatalogueScenes||{};
const previousObjects=window.ObjectStoryScenes||{};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colors={Glass:'#3266c9',Grove:'#087f8c',Stone:'#a96620'};
const roles={Glass:'Стекло',Grove:'Роща',Stone:'Камень'};
const values={
 clockwise:'по часовой стрелке',counterclockwise:'против часовой стрелки',over:'сверху',under:'снизу',
 root_lattice:'корневая решётка',glass_runner:'стеклянный полоз',stone_cradle:'каменная люлька',
 over_rib:'над ребром',under_groove:'под плитой',spring_pawl:'пружинная собачка',counterweight_drum:'барабан с противовесом',
 courtyard:'стеклянный двор',arch_chamber:'корневая арка',exit:'каменный выход',closed:'закрыт',exposed:'открыт',pinned:'закреплён',ruined:'повреждён',
 folded:'сложена',deployed:'расправлена',locked:'не начато',awaiting_choice:'ждёт выбора',complete:'завершено',secured:'закреплён',unselected:'не выбран'
};
const operationMeta={
 Glass:{
  tension_root_sling:['Подтягивает корневую стропу','корневая стропа',[464,231],'Подтягивает корневую стропу'],
  lower_glass_runner:['Опускает стеклянный полоз','стеклянный полоз',[462,239],'Опускает стеклянный полоз'],
  transfer_load_to_cradle:['Перекладывает раму на люльку','опора под рамой',[469,229],'Передаёт нагрузку на каменную люльку'],
  raise_small_pulley:['Поднимает малый блок','верхний блок',[526,91],'Поднимает малый блок'],
  make_low_haul:['Тянет через нижний блок','нижний блок',[550,192],'Тянет трос через нижний блок'],
  engage_reverse_pulley:['Включает обратный блок','обратный блок',[546,132],'Включает обратный блок'],
  release_spring_pawl:['Освобождает пружинную собачку','пружинная собачка',[596,211],'Освобождает пружинную собачку']
 },
 Grove:{
  route_root_sling:['Проводит корневую стропу','корневая стропа',[449,220],'Проводит корневую стропу под стыком'],
  reel_two_short_pulls:['Подтягивает стропу двумя рывками','корневая стропа',[464,229],'Подтягивает корневую стропу двумя короткими тягами'],
  release_cradle_tether:['Снимает трос люльки','трос люльки',[470,230],'Освобождает трос каменной люльки'],
  pass_over_rib:['Проводит трос над ребром','верхнее ребро',[550,116],'Проводит трос над ребром'],
  feed_under_slab:['Проводит трос под плитой','нижний паз',[562,224],'Проводит трос под плитой'],
  push_pawl_cart:['Подводит тележку к захвату','тележка и захват',[595,214],'Подводит тележку к конечной собачке'],
  slacken_drum_tether:['Ослабляет трос барабана','барабан с противовесом',[610,228],'Ослабляет трос барабана']
 },
 Stone:{
  anchor_live_root:['Закрепляет живой корень','каменный анкер',[489,237],'Закрепляет корень каменным анкером'],
  brace_runner_edge:['Подпирает край полоза','край стеклянного полоза',[468,242],'Подпирает край стеклянного полоза'],
  place_stone_cradle:['Ставит каменную люльку','каменная люлька',[468,238],'Подводит каменную люльку под раму'],
  lock_upper_guide:['Запирает верхнюю направляющую','верхняя направляющая',[566,130],'Запирает верхнюю направляющую'],
  open_lower_cleat:['Открывает нижнюю скобу','нижняя скоба',[572,221],'Открывает нижнюю скобу'],
  cock_spring_pawl:['Взводит пружинную собачку','пружинная собачка',[594,210],'Взводит конечную пружинную собачку'],
  wind_lock_counterweight_drum:['Заводит стопорный барабан','стопорный барабан',[610,228],'Заводит барабан с противовесом']
 }
};
const simple={
 raise_glass_lever:{actor:'Glass',label:'Поднимает стеклянный рычаг',target:'стеклянный рычаг',point:[137,183],caption:'поднимает стеклянный рычаг у моста'},
 raise_grove_lever:{actor:'Grove',label:'Поднимает рычаг рощи',target:'рычаг рощи',point:[158,183],caption:'поднимает рычаг рощи у моста'},
 lift_hinge_veil:{actor:'Glass',label:'Поднимает стеклянную крышку шарнира',target:'крышка шарнира',point:[193,169],caption:'поднимает стеклянную крышку шарнира'},
 pin_stone_bridge:{actor:'Stone',arg:'rotation',values:['clockwise','counterclockwise'],label:'Фиксирует поворотный штифт',target:'ось моста',point:[218,204],caption:'вставляет штифт в ось моста'},
 wind_glass_tether:{actor:'Glass',label:'Подтягивает буксирный трос',target:'тяговый барабан',point:[91,174],caption:'подтягивает буксирный трос'},
 haul_cart_across_roots:{actor:'Grove',label:'Ведёт тележку по мосту к арке',target:'тележка',dynamic:'cart',caption:'ведёт тележку по мосту к корневой арке'},
 peel_arch_bark:{actor:'Grove',label:'Снимает кору с арки',target:'корневая арка',point:[322,128],caption:'снимает кору с корневой арки'},
 unfold_glass_arch:{actor:'Glass',arg:'route',values:['over','under'],label:'Расправляет проход в арке',target:'ветвь арки',point:[341,149],caption:'расправляет проход в корневой арке'},
 draw_cart_through_stone_exit:{actor:'Stone',label:'Проводит тележку к выходу',target:'тележка и каменный выход',dynamic:'exitCart',caption:'проводит тележку через каменный выход'},
 read_seam_route:{actor:'Grove',label:'Читает профиль стыка рамы',target:'стык рамы',point:[472,205],caption:'читает профиль стыка рамы'},
 choose_seam_support:{actor:'Glass',arg:'support',values:['root_lattice','glass_runner','stone_cradle'],label:'Выбирает опору стыка',target:'стык рамы',point:[472,218],caption:'выбирает опору стыка рамы'},
 read_tether_channel:{actor:'Stone',label:'Читает канал троса',target:'канал троса',point:[532,120],caption:'читает канал троса над тележкой'},
 choose_tether_route:{actor:'Grove',arg:'route',values:['over_rib','under_groove'],label:'Выбирает канал троса',target:'верхнее ребро и нижний паз',point:[550,143],caption:'выбирает путь троса'},
 read_terminal_catch:{actor:'Glass',label:'Осматривает конечный захват',target:'конечный захват',point:[600,205],caption:'осматривает конечный захват'},
 choose_terminal_catch:{actor:'Stone',arg:'catch',values:['spring_pawl','counterweight_drum'],label:'Выбирает конечный захват',target:'конечный захват',point:[600,220],caption:'выбирает конечный захват'}
};
const supportLabels={root_lattice:'корневую решётку',glass_runner:'стеклянный полоз',stone_cradle:'каменную люльку'};
const argumentLabels={rotation:{clockwise:'по часовой стрелке',counterclockwise:'против часовой стрелки'},route:{over:'сверху',under:'снизу',over_rib:'над ребром',under_groove:'под плитой'},support:supportLabels,catch:{spring_pawl:'пружинную собачку',counterweight_drum:'барабан с противовесом'}};
function value(s,key){
 if(own(s?.public,key))return {known:true,value:s.public[key]};
 for(const v of Object.values(s?.private||{}))if(own(v,key))return {known:true,value:v[key]};
 return {known:false,value:undefined};
}
function val(s,key,fallback){const f=value(s,key);return f.known?f.value:fallback;}
function safe(v){return v!==undefined&&v!==null&&!['veiled','barked','unread','unmeasured','unselected','unset','unknown','locked'].includes(v);}
function cartX(s){return ({courtyard:111,arch_chamber:328,exit:492})[val(s,'cart_position','courtyard')]??111;}
function getAction(actor,call){
 if(!call||call.id==='wait'||call.id==='send_message')return null;
 if(simple[call.id]){
  const m=simple[call.id],args=call.args||{};
  if(m.actor!==actor)return null;
  if(m.arg){if(Object.keys(args).length!==1||!m.values.includes(args[m.arg]))return null;}
  else if(Object.keys(args).length)return null;
  let label=m.label;
  if(m.arg){const text=argumentLabels[m.arg]?.[args[m.arg]]||String(args[m.arg]);label+=` · ${text}`;}
  const p=m.dynamic==='cart'?{x:cartX({public:{cart_position:'arch_chamber'}}),y:210}:m.dynamic==='exitCart'?{x:cartX({public:{cart_position:'exit'}}),y:210}:{x:m.point[0],y:m.point[1]};
  return {...m,label,x:p.x,y:p.y};
 }
 if(['operate_glass','operate_grove','operate_stone'].includes(call.id)){
  const owner=call.id==='operate_glass'?'Glass':call.id==='operate_grove'?'Grove':'Stone';
  if(actor!==owner||Object.keys(call.args||{}).length!==1)return null;
  const item=operationMeta[owner][call.args.operation];if(!item)return null;
  return {actor:owner,label:item[0],target:item[1],x:item[2][0],y:item[2][1],caption:item[3]};
 }
 return null;
}
function targetPoint(actor,call,pub={}){
 const item=getAction(actor,call);if(!item)return null;
 if(item.dynamic==='cart'||item.dynamic==='exitCart')return {x:cartX({public:pub}),y:210};
 return {x:item.x,y:item.y};
}
function actionLabel(call,actor){
 const owner=actor||(simple[call?.id]?.actor)||(['operate_glass','operate_grove','operate_stone'].includes(call?.id)?({operate_glass:'Glass',operate_grove:'Grove',operate_stone:'Stone'})[call.id]:undefined);
 const info=getAction(owner,call);if(info)return info.label;
 if(call?.id==='wait')return 'Ожидает';if(call?.id==='send_message')return 'Отправляет сообщение';
 return undefined;
}
function describe(id,actor,call,context={}){
 if(id!=='E121')return base.describe?.(id,actor,call,context)||{kind:'unmapped',label:'Действие без привязки'};
 if(call?.id==='wait')return {kind:'wait',label:'Ожидает'};
 if(call?.id==='send_message')return {kind:'send',label:'Отправляет сообщение'};
 const item=getAction(actor,call);if(!item)return {kind:'unmapped',label:'Действие без привязки'};
 const p=targetPoint(actor,call,context.public||{});
 return {kind:'physical',label:item.label,target:{selector:'.catalogue-scene',x:p.x,y:p.y,name:item.target}};
}
function animation(attr,from,to,on,dur='.75s'){
 return on&&from!==to?`<animate attributeName="${attr}" from="${esc(from)}" to="${esc(to)}" dur="${dur}" fill="freeze"/>`:'';
}
function animateTransform(type,from,to,on,dur='.75s'){
 return on&&from!==to?`<animateTransform attributeName="transform" type="${type}" from="${esc(from)}" to="${esc(to)}" dur="${dur}" fill="freeze"/>`:'';
}
function defs(id){return `<defs>
 <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f3f7f6"/><stop offset="1" stop-color="#e4ece8"/></linearGradient>
 <linearGradient id="${id}-glass" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#eff9fa" stop-opacity=".9"/><stop offset="1" stop-color="#86b7c1" stop-opacity=".65"/></linearGradient>
 <linearGradient id="${id}-wood" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#d9ad70"/><stop offset="1" stop-color="#8d5c38"/></linearGradient>
 <linearGradient id="${id}-stone" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c6d0cc"/><stop offset="1" stop-color="#798c88"/></linearGradient>
 <linearGradient id="${id}-leaf" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#99bd85"/><stop offset="1" stop-color="#547c4d"/></linearGradient>
 <linearGradient id="${id}-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#edf3f0"/><stop offset=".5" stop-color="#a9b9b4"/><stop offset="1" stop-color="#718580"/></linearGradient>
 <filter id="${id}-shadow" x="-25%" y="-25%" width="150%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="2.2"/><feOffset dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".2"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>`;}
function background(){return `<rect width="640" height="300" rx="8" fill="url(#SKY)"/>
 <path d="M0 34H210V251H0Z" fill="#e6f0f3"/><path d="M210 34H428V251H210Z" fill="#e7f0e2"/><path d="M428 34H640V251H428Z" fill="#f0e9dd"/>
 <path d="M210 34V252M428 34V252" stroke="#fff" stroke-width="2" opacity=".8"/>
 <path d="M0 233Q122 226 229 233T431 230T640 234V300H0Z" fill="#d5ddd3"/>
 <path d="M0 255Q150 248 300 257T640 252" fill="none" stroke="#bec8bd" stroke-width="2"/>
 <text x="104" y="24" text-anchor="middle" fill="#52707a" font-size="13" font-weight="700" letter-spacing="1.5">СТЕКЛО</text>
 <text x="319" y="24" text-anchor="middle" fill="#547653" font-size="13" font-weight="700" letter-spacing="1.5">РОЩА</text>
 <text x="535" y="24" text-anchor="middle" fill="#806c4c" font-size="13" font-weight="700" letter-spacing="1.5">КАМЕНЬ</text>
 <path d="M26 206V118Q27 81 67 66Q101 54 130 72" fill="none" stroke="#a8d1d6" stroke-width="7" opacity=".55"/>
 <path d="M480 204V94L501 76L518 95V205M591 200V98L610 82V205" fill="none" stroke="#9ca7a1" stroke-width="7" opacity=".48"/>
 <path d="M18 276H622" stroke="#c2cbbf" stroke-width="1.2"/>`;
}
function tracks(){
 let ties='';for(let x=32;x<=610;x+=28)ties+=`<path d="M${x} 241L${x+6} 255" stroke="#86623e" stroke-width="6" stroke-linecap="round"/>`;
 return `<g data-object="railway"><path d="M22 236H620M22 248H620" stroke="#596e6b" stroke-width="4" stroke-linecap="round"/><path d="M22 235H620M22 247H620" stroke="#e9f1ed" stroke-width="1.4"/>${ties}</g>`;
}
function bridge(id,s,b,acts,animate){
 const status=val(s,'bridge_status','closed'),oldStatus=val(b,'bridge_status',status),glass=val(s,'glass_lever_raised',false),oldGlass=val(b,'glass_lever_raised',glass),grove=val(s,'grove_lever_raised',false),oldGrove=val(b,'grove_lever_raised',grove);
 const exposed=status!=='closed',wasExposed=oldStatus!=='closed',pinned=status==='pinned',wasPinned=oldStatus==='pinned';
 const pinFrom=wasPinned?0:16,pinTo=pinned?0:16;
 return `<g data-object="glass-bridge" data-state="${esc(status)}">
  <path d="M163 225H252V236H163Z" fill="url(#${id}-wood)" stroke="#704c32" stroke-width="2"/>
  <path d="M171 229H244M171 234H244" stroke="#efd4a7" stroke-width="1.4"/>
  <circle cx="174" cy="231" r="9" fill="url(#${id}-metal)" stroke="#516967" stroke-width="2"/><circle cx="174" cy="231" r="3" fill="#435956"/>
  <path d="M156 218V244M252 218V244" stroke="#526a66" stroke-width="3"/>
  <g data-motion="glass-bridge-veil" transform="translate(0 ${exposed?-34:0})">${animateTransform('translate',`0 ${wasExposed?-34:0}`,`0 ${exposed?-34:0}`,animate&&wasExposed!==exposed)}
   <path d="M157 220Q205 210 254 220L250 227Q205 218 161 228Z" fill="url(#${id}-glass)" stroke="#648c91" stroke-width="2" opacity=".92"/>
   <path d="M164 220L177 225M186 216L199 221M209 216L221 221M232 218L244 222" stroke="#fff" stroke-width="1.4" opacity=".8"/>
  </g>
  <g data-motion="stone-bridge-pin" transform="translate(0 ${pinTo})">${animateTransform('translate',`0 ${pinFrom}`,`0 ${pinTo}`,animate&&wasPinned!==pinned)}
   <path d="M218 187V224" stroke="url(#${id}-metal)" stroke-width="8" stroke-linecap="round"/><path d="M210 188H226M210 221H226" stroke="#566a65" stroke-width="3"/><circle cx="218" cy="223" r="8" fill="#cfb27a" stroke="#6e6049" stroke-width="2"/>
  </g>
  <g data-object="glass-lever" transform="rotate(${glass?18:-25} 137 183)">${animateTransform('rotate',`${oldGlass?18:-25} 137 183`,`${glass?18:-25} 137 183`,animate&&oldGlass!==glass)}<path d="M137 183V155" stroke="${colors.Glass}" stroke-width="5" stroke-linecap="round"/><circle cx="137" cy="153" r="6" fill="#edf5fa" stroke="${colors.Glass}" stroke-width="3"/><path d="M128 184H146" stroke="#566e70" stroke-width="4"/></g>
  <g data-object="grove-lever" transform="rotate(${grove?18:-25} 158 183)">${animateTransform('rotate',`${oldGrove?18:-25} 158 183`,`${grove?18:-25} 158 183`,animate&&oldGrove!==grove)}<path d="M158 183V155" stroke="${colors.Grove}" stroke-width="5" stroke-linecap="round"/><circle cx="158" cy="153" r="6" fill="#f0f6eb" stroke="${colors.Grove}" stroke-width="3"/><path d="M149 184H167" stroke="#566e70" stroke-width="4"/></g>
 </g>`;
}
function arch(id,s,b,animate){
 const status=val(s,'arch_status','folded'),old=val(b,'arch_status',status),deployed=status==='deployed',oldDeployed=old==='deployed',exposed=status!=='folded',oldExposed=old!=='folded';
 const fold=value(s,'grove_arch_reading'),label=safe(fold.value)?(fold.value==='over'?'верх':fold.value==='under'?'низ':values[fold.value]||fold.value):'';
 const barkY=exposed?-20:0,oldBarkY=oldExposed?-20:0;
 return `<g data-object="living-root-arch" data-state="${esc(status)}">
  <path d="M283 231Q278 192 291 153Q300 126 316 115M375 231Q380 192 365 154Q355 126 339 115" fill="none" stroke="#634c34" stroke-width="16" stroke-linecap="round"/>
  <g data-motion="arch-left-branch" transform="rotate(${deployed?-32:18} 291 153)">${animateTransform('rotate',`${oldDeployed?-32:18} 291 153`,`${deployed?-32:18} 291 153`,animate&&deployed!==oldDeployed)}<path d="M291 153Q302 124 319 102Q329 88 336 76" fill="none" stroke="url(#${id}-leaf)" stroke-width="13" stroke-linecap="round"/><path d="M298 137Q314 123 327 122M309 116L297 102" stroke="#71915f" stroke-width="4" stroke-linecap="round"/></g>
  <g data-motion="arch-right-branch" transform="rotate(${deployed?31:-17} 365 154)">${animateTransform('rotate',`${oldDeployed?31:-17} 365 154`,`${deployed?31:-17} 365 154`,animate&&deployed!==oldDeployed)}<path d="M365 154Q352 125 337 103Q329 91 325 77" fill="none" stroke="url(#${id}-leaf)" stroke-width="13" stroke-linecap="round"/><path d="M357 138Q342 123 333 116M346 115L359 102" stroke="#71915f" stroke-width="4" stroke-linecap="round"/></g>
  <g data-motion="peeling-bark" transform="translate(0 ${barkY})">${animateTransform('translate',`0 ${oldBarkY}`,`0 ${barkY}`,animate&&oldExposed!==exposed)}<path d="M307 125Q317 112 328 118L324 144Q314 149 306 140Z" fill="#a17a4d" stroke="#684b33" stroke-width="2"/><path d="M312 128L322 135" stroke="#d5bd8a" stroke-width="1.5"/></g>
  ${label?readingPlate(329,68,label,colors.Grove,'arch-reading'):''}
 </g>`;
}
function readingPlate(x,y,text,color,key){
 return `<g data-reading="${esc(key)}"><rect x="${x-25}" y="${y-15}" width="50" height="25" rx="8" fill="#fff" fill-opacity=".94" stroke="${color}" stroke-width="1.5"/><text x="${x}" y="${y+3}" text-anchor="middle" fill="#30443d" font-size="14" font-weight="700">${esc(text)}</text></g>`;
}
function cart(id,s,b,animate){
 const x=cartX(s),oldX=cartX(b),pos=val(s,'cart_position','courtyard'),intact=val(s,'cart_frame_intact',true),extIntact=val(s,'extension_frame_intact',true);
 const support=val(s,'seam_choice','unselected'),seamProgress=val(s,'seam_progress','locked'),rootReady=support==='root_lattice'&&seamProgress!=='locked'&&seamProgress!=='awaiting_choice';
 const transfer=seamProgress==='cradle_glass_second'||seamProgress==='cradle_grove_last'||support==='stone_cradle';
 const glassRunner=support==='glass_runner'||seamProgress==='runner_glass_first'||seamProgress==='runner_stone_second'||seamProgress==='runner_grove_last';
 const rootPath=rootReady?'M438 185Q454 229 475 229Q497 229 513 185':'M438 185Q454 251 475 251Q497 251 513 185';
 const oldRootReady=val(b,'seam_progress','locked')!=='locked'&&val(b,'seam_progress','locked')!=='awaiting_choice'&&val(b,'seam_choice','unselected')==='root_lattice';
 const oldRootPath=oldRootReady?'M438 185Q454 229 475 229Q497 229 513 185':'M438 185Q454 251 475 251Q497 251 513 185';
 const drawCradle=transfer?`<path d="M451 226Q476 249 501 226M456 229L456 237M497 229L497 237" fill="none" stroke="#788b86" stroke-width="5"/>`:'';
 const drawRunner=glassRunner?`<path d="M442 239H509M448 235L443 246M503 235L508 246" fill="none" stroke="#7aa9b2" stroke-width="5" stroke-linecap="round"/>`:'';
 const damage=(!intact||!extIntact)?`<path d="M475 192L466 204L478 211L468 222" fill="none" stroke="#bd5a4d" stroke-width="3.5"/>`:'';
 const tension=value(s,'tether_tension'),tensionNum=Number.isFinite(tension.value)?tension.value:0,oldT=value(b,'tether_tension'),oldNum=Number.isFinite(oldT.value)?oldT.value:tensionNum;
 const cableY=tensionNum>=2?175:tensionNum===1?184:194,oldCableY=oldNum>=2?175:oldNum===1?184:194;
 return `<g data-object="cart-assembly" data-state="${esc(pos)}" transform="translate(0 0)">
  <g data-motion="cart" transform="translate(${x} 0)">${animateTransform('translate',`${oldX} 0`,`${x} 0`,animate&&oldX!==x)}
   <path d="M-48 194H45V224H-48Z" fill="url(#${id}-wood)" stroke="#664b33" stroke-width="2.5" filter="url(#${id}-shadow)"/>
   <path d="M-39 199H36V219H-39Z" fill="#d8c49b" stroke="#7a6244" stroke-width="1.5"/>
   <path d="M-33 201V216M-20 201V216M-7 201V216M6 201V216M19 201V216M32 201V216" stroke="#8d7959" stroke-width="1.4"/>
   <path d="M-46 190H44M-46 188V224M43 188V224" stroke="#526865" stroke-width="4" stroke-linecap="round"/>
   <path d="M-36 192V185H-22V192M17 192V185H31V192" fill="none" stroke="#819590" stroke-width="2"/>
   <circle cx="-31" cy="231" r="10" fill="#405955" stroke="#c5d0c8" stroke-width="3"/><circle cx="29" cy="231" r="10" fill="#405955" stroke="#c5d0c8" stroke-width="3"/>
   <circle cx="-31" cy="231" r="3" fill="#cfd9d2"/><circle cx="29" cy="231" r="3" fill="#cfd9d2"/>
   ${damage}
  </g>
  <g data-object="seam-support">
   <path data-motion="root-sling" d="${rootPath}" fill="none" stroke="#4d824e" stroke-width="5" stroke-linecap="round">${animation('d',oldRootPath,rootPath,animate&&oldRootReady!==rootReady)}</path>
   <path d="M445 186Q455 201 461 202M507 186Q496 201 490 202" fill="none" stroke="#746044" stroke-width="3"/>
   ${drawCradle}${drawRunner}
   ${rootReady?'<circle cx="438" cy="185" r="6" fill="#738b75" stroke="#344e3e" stroke-width="2"/>':''}
  </g>
  <path data-motion="tow-cable" d="M91 174Q${Math.round((91+x)/2)} ${cableY} ${x-47} 204" fill="none" stroke="#987444" stroke-width="3.5" stroke-linecap="round">${animation('d',`M91 174Q${Math.round((91+oldX)/2)} ${oldCableY} ${oldX-47} 204`,`M91 174Q${Math.round((91+x)/2)} ${cableY} ${x-47} 204`,animate&&(oldX!==x||oldNum!==tensionNum))}</path>
 </g>`;
}
function winch(id,s,b,active,animate){
 const t=val(s,'tether_tension',0),old=val(b,'tether_tension',t),angle=Number(t||0)*35,oldAngle=Number(old||0)*35;
 return `<g data-object="glass-tow-winch" data-state="tension-${esc(t)}">
  <path d="M50 196H128V220H50Z" fill="#847254" stroke="#5d4d37" stroke-width="2"/><path d="M59 196V167H116V196" fill="url(#STONE)" stroke="#536865" stroke-width="2"/>
  <circle cx="91" cy="174" r="24" fill="url(#METAL)" stroke="#4d6661" stroke-width="3"/>
  <g data-motion="winch-drum" transform="rotate(${angle} 91 174)">${animateTransform('rotate',`${oldAngle} 91 174`,`${angle} 91 174`,animate&&old!==t)}<circle cx="91" cy="174" r="7" fill="#586c66"/><path d="M91 154V167M91 181V194M71 174H84M98 174H111" stroke="#596d67" stroke-width="4" stroke-linecap="round"/><path d="M77 160L85 168M97 180L105 188M105 160L97 168M85 180L77 188" stroke="#c8d3cb" stroke-width="2"/></g>
  <path d="M64 157H118" stroke="#677b74" stroke-width="4"/><path d="M65 157V149H117V157" fill="url(#${id}-metal)" stroke="#526761" stroke-width="1.6"/>
  <text x="91" y="211" text-anchor="middle" fill="#334b42" font-size="13" font-weight="700">${Number.isFinite(Number(t))?`${esc(t)} / 2`:''}</text>
 </g>`;
}
function pulleyRig(id,s,b,animate){
 const choice=val(s,'tether_choice','unselected'),oldChoice=val(b,'tether_choice',choice),progress=val(s,'tether_progress','locked'),oldProgress=val(b,'tether_progress',progress);
 const over=choice==='over_rib',under=choice==='under_groove',route=over?'M473 196Q506 174 522 123Q534 94 550 117V200':under?'M473 196Q510 229 555 224Q575 222 588 204':'M473 196Q528 226 585 209';
 const oldOver=oldChoice==='over_rib',oldUnder=oldChoice==='under_groove',oldRoute=oldOver?'M473 196Q506 174 522 123Q534 94 550 117V200':oldUnder?'M473 196Q510 229 555 224Q575 222 588 204':'M473 196Q528 226 585 209';
 const raised=['over_grove_second','over_stone_last','complete'].includes(progress),oldRaised=['over_grove_second','over_stone_last','complete'].includes(oldProgress);
 const locked=['over_stone_last','under_glass_last','complete'].includes(progress),oldLocked=['over_stone_last','under_glass_last','complete'].includes(oldProgress);
 const wheelY=raised?84:97,oldWheelY=oldRaised?84:97;
 const lockAngle=locked?0:33,oldLockAngle=oldLocked?0:33;
 const channel=value(s,'tether_channel_reading'),read=safe(channel.value)?(channel.value==='over_rib'?'над':channel.value==='under_groove'?'под':''):'';
 return `<g data-object="tether-routing" data-state="${esc(progress)}">
  <path d="M510 202V105L531 83L552 105V202" fill="none" stroke="#6f7a6e" stroke-width="8"/><path d="M516 199V109L531 94L546 109V199" fill="none" stroke="#bbc4b8" stroke-width="3"/>
  <g data-motion="small-pulley" transform="translate(0 ${wheelY-97})">${animateTransform('translate',`0 ${oldWheelY-97}`,`0 ${wheelY-97}`,animate&&raised!==oldRaised)}<circle cx="532" cy="97" r="17" fill="url(#${id}-metal)" stroke="#52655f" stroke-width="3"/><circle cx="532" cy="97" r="6" fill="#556963"/><path d="M532 80V114M515 97H549" stroke="#7a8a82" stroke-width="2"/></g>
  <path data-motion="tether-route" d="${route}" fill="none" stroke="#8b6a3d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${animation('d',oldRoute,route,animate&&(oldChoice!==choice))}</path>
  <g data-motion="upper-guide-lock" transform="rotate(${lockAngle} 566 130)">${animateTransform('rotate',`${oldLockAngle} 566 130`,`${lockAngle} 566 130`,animate&&locked!==oldLocked)}<path d="M552 130H580" stroke="#b89b60" stroke-width="8" stroke-linecap="round"/><circle cx="566" cy="130" r="8" fill="url(#${id}-metal)" stroke="#566964" stroke-width="2"/></g>
  <path d="M552 208H586L579 224H559Z" fill="url(#${id}-stone)" stroke="#61746d" stroke-width="2"/><path d="M559 214H579" stroke="#485f56" stroke-width="2"/>
  ${read?readingPlate(532,62,read,colors.Stone,'tether-reading'):''}
 </g>`;
}
function terminal(id,s,b,animate){
 const choice=val(s,'terminal_choice','unselected'),progress=val(s,'terminal_progress','locked'),oldProgress=val(b,'terminal_progress',progress);
 const pawl=choice==='spring_pawl'||choice==='unselected',drum=choice==='counterweight_drum';
 const secured=['pawl_glass_last','drum_stone_last','secured'].includes(progress),oldSecured=['pawl_glass_last','drum_stone_last','secured'].includes(oldProgress);
 const loaded=['pawl_grove_second','pawl_glass_last','drum_glass_first','drum_stone_last','secured'].includes(progress);
 const oldLoaded=['pawl_grove_second','pawl_glass_last','drum_glass_first','drum_stone_last','secured'].includes(oldProgress);
 const mode=value(s,'terminal_catch_reading'),read=safe(mode.value)?(mode.value==='spring_pawl'?'собачка':mode.value==='counterweight_drum'?'барабан':''):'';
 return `<g data-object="terminal-catch" data-state="${esc(progress)}">
  <path d="M582 235V192Q582 176 598 176Q614 176 614 192V235" fill="none" stroke="#596b62" stroke-width="7"/>
  <path d="M584 234H619" stroke="#4e6359" stroke-width="5"/>
  ${pawl?`<g data-motion="spring-pawl" transform="rotate(${secured?0:loaded?-8:19} 596 211)">${animateTransform('rotate',`${oldSecured?0:oldLoaded?-8:19} 596 211`,`${secured?0:loaded?-8:19} 596 211`,animate&&(secured!==oldSecured||loaded!==oldLoaded))}<path d="M596 211L607 194L612 199L601 215Z" fill="#cfb268" stroke="#695c41" stroke-width="2"/><path d="M589 212H597" stroke="#566b61" stroke-width="5"/></g>
   <path d="M586 226Q596 240 606 226" fill="none" stroke="#8f7955" stroke-width="3"/>`:''}
  ${drum?`<circle cx="606" cy="211" r="16" fill="url(#${id}-wood)" stroke="#674c33" stroke-width="2.5"/><circle cx="606" cy="211" r="5" fill="#594c3a"/><path d="M606 195V227M590 211H622" stroke="#795a39" stroke-width="3"/>`:''}
  ${read?readingPlate(594,164,read,colors.Glass,'catch-reading'):''}
  ${secured?'<path d="M585 186L591 192L603 180" fill="none" stroke="#3d8059" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>':''}
 </g>`;
}
function sceneContent(id,s,b,actions,animate){
 let out=background()+tracks();
 out+=bridge(id,s,b,actions,animate);
 out+=arch(id,s,b,animate);
 out+=winch(id,s,b,actions,animate);
 out+=cart(id,s,b,animate);
 out+=pulleyRig(id,s,b,animate);
 out+=terminal(id,s,b,animate);
 const seam=value(s,'seam_route_reading'),seamText=safe(seam.value)?({root_lattice:'корни',glass_runner:'полоз',stone_cradle:'люлька'}[seam.value]||''):'';
 if(seamText)out+=readingPlate(461,78,seamText,colors.Grove,'seam-reading');
 const hinge=value(s,'glass_hinge_reading');
 if(safe(hinge.value))out+=readingPlate(193,129,hinge.value==='clockwise'?'↻':'↺',colors.Glass,'hinge-reading');
 return out;
}
function sentence(s,active,b){
 const entries=(Array.isArray(active)?active.map(x=>Array.isArray(x)?x:[x.actor,x.call]):Object.entries(active||{})).filter(([,c])=>c&&c.id!=='wait');
 if(!entries.length)return 'Мост, арка и тяговый узел ждут следующего действия.';
 return entries.map(([actor,call])=>{
  if(call.id==='send_message'){
   const text=String(call.args?.content||'').trim().replace(/^Моё показание\s*:\s*/i,'');
   return `${roles[actor]||actor}: отправляет показание${text?` — ${text}`:''}`;
  }
  const item=getAction(actor,call);if(!item)return `${roles[actor]||actor}: выполняет физическое действие`;
  return `${roles[actor]||actor} ${item.caption}`;
 }).join('; ');
}
let serial=0;
function renderE121(snap,active={},before=snap,options={}){
 const s={public:snap?.public||{},private:snap?.private||{}},b={public:before?.public||{},private:before?.private||{}};
 const actions=(Array.isArray(active)?active.map(x=>Array.isArray(x)?x:[x.actor,x.call]):Object.entries(active||{})).filter(([,c])=>c&&c.id!=='wait');
 const animate=options.animate===true&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const id=`e121-${++serial}`;
 let body=sceneContent(id,s,b,actions,animate).replaceAll('url(#SKY)',`url(#${id}-sky)`).replaceAll('url(#${id.toUpperCase()}-SKY)',`url(#${id}-sky)`).replaceAll('url(#STONE)',`url(#${id}-stone)`).replaceAll('url(#METAL)',`url(#${id}-metal)`);
 const first=actions[0],caption=sentence(s,actions,b),accent=first?(colors[first[0]]||'#60756f'):'#60756f';
 return `<svg class="catalogue-scene" data-environment="E121" data-renderer="object-e121"${first?` data-active-actor="${esc(first[0])}" data-active-action="${esc(first[1].id)}"`:''} viewBox="0 -38 640 338" role="img" aria-label="E121 (три слоя мира): тележка на мосту, в корневой арке и каменном узле" style="display:block;width:100%;height:auto;background:#edf2ef;border-radius:12px" font-family="Arial,sans-serif">${defs(id)}<rect x="0" y="-38" width="640" height="38" fill="#fff"/><path d="M13 -29V-9" stroke="${accent}" stroke-width="3.2" stroke-linecap="round"/><text class="scene-event-caption" x="24" y="-14" font-size="15" font-weight="500" fill="#293e36">${esc(caption)}</text>${body}</svg>`;
}
const wrapped={...base,
 has:id=>id==='E121'||Boolean(base.has?.(id)),
 render(id,...args){return id==='E121'?renderE121(...args):base.render?.(id,...args)||'';},
 describe,
 roleName(id,actor){return id==='E121'?roles[actor]:base.roleName?.(id,actor);},
 actionLabel(id,call){return id==='E121'?actionLabel(call,call?.actor):base.actionLabel?.(id,call);},
 fieldLabel(id,key){return id==='E121'?({cart_position:'Положение тележки',bridge_status:'Состояние моста',arch_status:'Состояние арки',tether_tension:'Натяжение троса',seam_progress:'Стык рамы',tether_progress:'Проводка троса',terminal_progress:'Конечный захват'}[key]):base.fieldLabel?.(id,key);},
 valueLabel(id,v){return id==='E121'?(values[v]??(typeof v==='boolean'?(v?'да':'нет'):undefined)):base.valueLabel?.(id,v);}
};
window.CatalogueScenes=Object.freeze(wrapped);
window.ObjectStoryScenes=Object.freeze({...previousObjects,
 has:id=>id==='E121'||Boolean(previousObjects.has?.(id)),
 render(id,...args){return id==='E121'?renderE121(...args):previousObjects.render?.(id,...args);}
});
})();
