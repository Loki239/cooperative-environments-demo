/* NG007 object story: show the supplied state and only readings in its projection. */
(()=>{
'use strict';
const base=window.CatalogueScenes;
if(!base?.describe)return;
const C={ink:'#304b43',muted:'#71867c',line:'#bacbc2',paper:'#f3f7f3',blue:'#367ca2',teal:'#168477',orange:'#c77b3f',purple:'#79689a',bad:'#b65347'};
const ROLE={FlowDiagnostic:'Диагност',FieldPerformer:'Исполнитель',ProtectionChecker:'Контролёр'};
const ROLE_COLOR={FlowDiagnostic:C.blue,FieldPerformer:C.teal,ProtectionChecker:C.orange};
const ROLE_ACTION={
 lock_hot_water_isolation:'изолирует горячий контур',pin_verified_valves:'фиксирует клапаны',run_differential_flow_check:'измеряет перепад потока',
 realign_restriction_bypass:'переключает обход',open_circulation_unlocked_test_port:'открывает пробоотборник',analyze_guarded_cold_sample:'проверяет холодную пробу',
 connect_contents_recovery:'подключает приёмник',empty_through_protected_route:'разгружает резерв',seal_cold_backup:'опломбирует резерв',
 read_head_differential:'измеряет давление в головке',seat_relief_insert:'ставит вкладыш',inspect_retainer_profile:'осматривает крепление',
 extract_split_ring:'снимает разрезное кольцо',brace_spring_carrier:'подпирает держатель',lift_braced_carrier:'снимает держатель',
 gauge_sealing_land:'измеряет штуцер',crimp_fitting_cap:'обжимает крышку'
};
const TARGETS={
 lock_hot_water_isolation:[72,119],pin_verified_valves:[159,117],run_differential_flow_check:[270,58],realign_restriction_bypass:[193,72],
 open_circulation_unlocked_test_port:[360,151],analyze_guarded_cold_sample:[61,257],connect_contents_recovery:[499,148],
 empty_through_protected_route:[466,232],seal_cold_backup:[342,120],read_head_differential:[433,63],seat_relief_insert:[421,134],
 inspect_retainer_profile:[421,134],extract_split_ring:[456,137],brace_spring_carrier:[421,202],lift_braced_carrier:[459,135],
 gauge_sealing_land:[487,135],crimp_fitting_cap:[489,135]
};
const TARGET_NAMES={
 lock_hot_water_isolation:'Горячий контур',pin_verified_valves:'Фиксирующие клапаны',run_differential_flow_check:'Дифференциальный манометр',
 realign_restriction_bypass:'Обходной контур',open_circulation_unlocked_test_port:'Пробоотборник',analyze_guarded_cold_sample:'Холодная проба',
 connect_contents_recovery:'Линия к приёмнику',empty_through_protected_route:'Линия разгрузки',seal_cold_backup:'Резервный сосуд',
 read_head_differential:'Съёмная головка',seat_relief_insert:'Вкладыш головки',inspect_retainer_profile:'Крепление головки',
 extract_split_ring:'Разрезное кольцо',brace_spring_carrier:'Пружинный держатель',lift_braced_carrier:'Съёмная головка',
 gauge_sealing_land:'Штуцер',crimp_fitting_cap:'Герметичная крышка'
};
const SPECS={
 lock_hot_water_isolation:['FieldPerformer',{}],pin_verified_valves:['FieldPerformer',{}],run_differential_flow_check:['FlowDiagnostic',{}],
 realign_restriction_bypass:['FieldPerformer',{branch:['inlet','outlet']}],open_circulation_unlocked_test_port:['FieldPerformer',{}],
 analyze_guarded_cold_sample:['ProtectionChecker',{}],connect_contents_recovery:['FlowDiagnostic',{route:['liquid_receiver','gas_scrubber']}],
 empty_through_protected_route:['ProtectionChecker',{}],seal_cold_backup:['FieldPerformer',{}],read_head_differential:['FlowDiagnostic',{}],
 seat_relief_insert:['FieldPerformer',{cavity:['inner','outer']}],inspect_retainer_profile:['FieldPerformer',{}],
 extract_split_ring:['ProtectionChecker',{}],brace_spring_carrier:['ProtectionChecker',{}],lift_braced_carrier:['ProtectionChecker',{}],
 gauge_sealing_land:['ProtectionChecker',{}],crimp_fitting_cap:['FieldPerformer',{seal:['face','radial']}]
};
const ARG_LABEL={branch:{inlet:'вход',outlet:'выход'},route:{liquid_receiver:'жидкий приёмник',gas_scrubber:'газовый скруббер'},cavity:{inner:'внутренняя полость',outer:'внешняя полость'},seal:{face:'торцевое уплотнение',radial:'радиальное уплотнение'}};
const OWNER={restriction_reading:'FlowDiagnostic',charge_reading:'ProtectionChecker',cavity_reading:'FlowDiagnostic',retainer_reading:'FieldPerformer',land_reading:'ProtectionChecker'};
const MEASUREMENT_VALUES={restriction_reading:['inlet','outlet'],charge_reading:['liquid','gas'],cavity_reading:['inner','outer'],retainer_reading:['split_ring','captive_spring'],land_reading:['face','radial']};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const esc=x=>String(x??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
const rect=(x,y,w,h,fill,stroke=C.ink,r=5,extra='')=>'<rect x=\"'+x+'\" y=\"'+y+'\" width=\"'+w+'\" height=\"'+h+'\" rx=\"'+r+'\" fill=\"'+fill+'\" stroke=\"'+stroke+'\" stroke-width=\"2\" '+extra+'/>';
const path=(d,stroke=C.ink,w=3,fill='none',extra='')=>'<path d=\"'+d+'\" fill=\"'+fill+'\" stroke=\"'+stroke+'\" stroke-width=\"'+w+'\" stroke-linecap=\"round\" stroke-linejoin=\"round\" '+extra+'/>';
const circle=(x,y,r,fill,stroke=C.ink,w=2,extra='')=>'<circle cx=\"'+x+'\" cy=\"'+y+'\" r=\"'+r+'\" fill=\"'+fill+'\" stroke=\"'+stroke+'\" stroke-width=\"'+w+'\" '+extra+'/>';
const text=(x,y,t,size=12,color=C.ink,anchor='middle',weight=500)=>'<text x=\"'+x+'\" y=\"'+y+'\" font-size=\"'+size+'\" fill=\"'+color+'\" text-anchor=\"'+anchor+'\" font-weight=\"'+weight+'\">'+esc(t)+'</text>';
function field(snap,key){
 const reading=value=>MEASUREMENT_VALUES[key]&&!MEASUREMENT_VALUES[key].includes(value)?{known:false,value:undefined}:{known:true,value};
 if(own(snap?.public,key))return reading(snap.public[key]);
 const owner=OWNER[key];
 if(owner&&own(snap?.private?.[owner],key))return reading(snap.private[owner][key]);
 for(const p of Object.values(snap?.private||{}))if(own(p,key))return reading(p[key]);
 return {known:false,value:undefined};
}
function calls(actions){return Object.entries(actions||{}).filter(([,c])=>c&&c.id&&c.id!=='wait').map(([actor,call])=>({actor,call}));}
function defs(id){return '<defs>'+
 '<linearGradient id=\"'+id+'-metal\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#f5f8f2\"/><stop offset=\".48\" stop-color=\"#c0d0ca\"/><stop offset=\"1\" stop-color=\"#849890\"/></linearGradient>'+
 '<linearGradient id=\"'+id+'-glass\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#f9fcf8\" stop-opacity=\".97\"/><stop offset=\"1\" stop-color=\"#bfd9d2\" stop-opacity=\".8\"/></linearGradient>'+
 '<linearGradient id=\"'+id+'-water\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#98d2d3\"/><stop offset=\"1\" stop-color=\"#418fa4\"/></linearGradient>'+
 '<filter id=\"'+id+'-shadow\" x=\"-20%\" y=\"-25%\" width=\"140%\" height=\"160%\"><feGaussianBlur in=\"SourceAlpha\" stdDeviation=\"1.7\"/><feOffset dy=\"2\"/><feComponentTransfer><feFuncA type=\"linear\" slope=\".2\"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in=\"SourceGraphic\"/></feMerge></filter></defs>';}
function background(){
 let s='<rect width=\"640\" height=\"300\" rx=\"12\" fill=\"#edf2ed\"/><path d=\"M0 220H640V300H0Z\" fill=\"#d5ded6\"/><path d=\"M0 224H640M0 284H640\" stroke=\"#c2cec5\" stroke-width=\"2\"/>';
 s+=path('M24 112H209M330 144H390',C.ink,12)+path('M24 112H209M330 144H390','#d9e8e2',3);
 s+=text(46,98,'ПОДАЧА',9,C.muted,'middle',700)+text(275,103,'ХОЛОДНЫЙ РЕЗЕРВ',9,C.muted,'middle',700)+text(431,85,'ПРИЁМНАЯ ГОЛОВКА',9,C.muted,'middle',700);
 s+=rect(22,225,78,58,'#f5f7ef','#a9b8ad',6)+text(61,241,'ПРОБА',9,C.muted,'middle',700);
 s+=rect(520,38,96,76,'#eff5ef','#9fb1a5',9,'data-object=\"liquid-receiver\" data-target=\"liquid-receiver\"')+path('M537 48V40H599V48',C.muted,2)+text(568,53,'ПРИЁМНИК',9,C.muted,'middle',700);
 s+=rect(520,159,96,76,'#eff2ee','#9fb1a5',9,'data-object=\"gas-scrubber\" data-target=\"gas-scrubber\"')+path('M537 169V161H599V169',C.muted,2)+text(568,174,'СКРУББЕР',9,C.muted,'middle',700);
 s+=path('M33 282H191M226 282H347M391 282H507',C.line,2);
 return s;
}
function valve(x,y,closed,oldClosed,pinned,animate,id){
 let s='<g data-object=\"valve\" transform=\"translate('+x+' '+y+')\"><circle r=\"10\" fill=\"url(#'+id+'-metal)\" stroke=\"#4f6b61\" stroke-width=\"2.5\"/><g transform=\"rotate('+(closed?90:0)+' 0 0)\">';
 if(animate&&closed!==oldClosed)s+='<animateTransform attributeName=\"transform\" type=\"rotate\" from=\"'+(oldClosed?90:0)+' 0 0\" to=\"'+(closed?90:0)+' 0 0\" dur=\".65s\" fill=\"freeze\"/>';
 s+=path('M-3 0H3M0 -3V3','#405a50',2)+path('M0 0V-16',C.orange,3)+circle(0,-17,3,'#f1bc72',C.orange,1)+'</g>';
 if(pinned)s+=rect(-2,-4,4,8,'#d9e5db','#536b61',1)+circle(-8,0,2,'#d5e0d6','#536b61',1)+circle(8,0,2,'#d5e0d6','#536b61',1);
 return s+'</g>';
}
function backgroundUnit(snap,before,actions,animate,id){
 const p=snap.public||{},old=before.public||p,locked=p.heat_locked===true,wasLocked=old.heat_locked===true,pinned=p.valves_pinned===true,flow=p.flow_established===true,oldFlow=old.flow_established===true;
 const active=actions.map(x=>x.call.id),heatColor=locked?C.blue:'#cb7745',routeColor=flow?C.teal:'#aab9b1';
 let s='<g data-object=\"cold-recovery-unit\">';
 s+=path('M25 112H205',heatColor,10)+path('M25 112H205',locked?'#8fc5d0':'#edb08b',3);
 s+=valve(72,112,locked,wasLocked,pinned,animate,id)+valve(159,112,pinned,pinned,pinned,animate,id)+valve(190,112,pinned,pinned,pinned,animate,id);
 s+=path('M159 103V65H362V100',routeColor,8)+path('M159 103V65H362V100',flow?C.blue:'#e0e7e1',2,'none',flow?'stroke-dasharray=\"6 9\"':'');
 if(animate&&flow&&!oldFlow&&active.includes('realign_restriction_bypass'))s+='<path d=\"M159 103V65H362V100\" fill=\"none\" stroke=\"'+C.blue+'\" stroke-width=\"2\" stroke-dasharray=\"6 9\"><animate attributeName=\"stroke-dashoffset\" from=\"36\" to=\"0\" dur=\".8s\" fill=\"freeze\"/></path>';
 s+=circle(270,65,21,'#f8f7ed','#62786e',2)+circle(270,65,3,C.ink,C.ink,1);
 const rr=field(snap,'restriction_reading'),oldR=field(before,'restriction_reading');
 if(rr.known){
  const angle=rr.value==='outlet'?32:-32,oldAngle=oldR.known&&oldR.value==='outlet'?32:oldR.known?-32:0;
  s+='<g data-object=\"differential-gauge\" data-target=\"differential-gauge\" transform=\"rotate('+angle+' 270 65)\">';
  if(animate&&(!oldR.known||rr.value!==oldR.value))s+='<animateTransform attributeName=\"transform\" type=\"rotate\" from=\"'+oldAngle+' 270 65\" to=\"'+angle+' 270 65\" dur=\".75s\" fill=\"freeze\"/>';
  s+=path('M270 65V49',C.blue,2)+circle(270,65,3,C.ink,C.ink,1)+'</g>'+text(270,94,rr.value==='inlet'?'ВХОД':'ВЫХОД',8,C.blue,'middle',700);
 }else s+=circle(270,65,3,C.ink,C.ink,1);
 s+=rect(205,104,135,107,'url(#'+id+'-metal)','#536c63',16,'data-object=\"backup-reservoir\" data-target=\"backup-reservoir\" filter=\"url(#'+id+'-shadow)\"');
 s+=rect(222,124,101,67,'url(#'+id+'-glass)','#81978d',12);
 const charge=field(snap,'charge_reading'),oldCharge=field(before,'charge_reading'),empty=p.backup_empty===true,wasEmpty=old.backup_empty===true;
 const liquidVisible=charge.known&&charge.value==='liquid',gasVisible=charge.known&&charge.value==='gas',fillH=empty?0:liquidVisible?43:0,oldFillH=wasEmpty?0:oldCharge.known&&oldCharge.value==='liquid'?43:0;
 if(liquidVisible||oldFillH>0){
  s+='<rect data-object=\"backup-fill\" x=\"227\" y=\"'+(187-fillH)+'\" width=\"91\" height=\"'+fillH+'\" rx=\"7\" fill=\"url(#'+id+'-water)\" opacity=\".85\">';
  if(animate&&oldFillH!==fillH)s+='<animate attributeName=\"height\" from=\"'+oldFillH+'\" to=\"'+fillH+'\" dur=\".8s\" fill=\"freeze\"/><animate attributeName=\"y\" from=\"'+(187-oldFillH)+'\" to=\"'+(187-fillH)+'\" dur=\".8s\" fill=\"freeze\"/>';
  s+='</rect>';
 }else if(gasVisible&&!empty){
  s+='<g data-object=\"backup-gas\"><circle cx=\"246\" cy=\"168\" r=\"4\" fill=\"#f7fffa\"/><circle cx=\"270\" cy=\"153\" r=\"5\" fill=\"#f7fffa\"/><circle cx=\"297\" cy=\"174\" r=\"3\" fill=\"#f7fffa\"/>';
  if(animate&&active.includes('empty_through_protected_route'))s+='<animateTransform attributeName=\"transform\" type=\"translate\" from=\"0 6\" to=\"0 -5\" dur=\".8s\" fill=\"freeze\"/>';
  s+='</g>';
 }
 s+=text(272,205,empty?'РЕЗЕРВ ПУСТ':charge.known?charge.value==='liquid'?'ЖИДКОСТЬ':'ГАЗ':'СОСТАВ НЕ ОТКРЫТ',8,empty?C.teal:charge.known?C.blue:C.muted,'middle',700);
 s+=path('M340 142H390',flow?C.teal:C.muted,9)+path('M340 142H390',flow?'#d8f0ea':'#e2e8e2',2);
 const port=p.test_port_open===true,oldPort=old.test_port_open===true;
 s+=valve(362,166,port,oldPort,false,animate,id)+text(362,186,'ПРОБА',8,C.muted,'middle',700);
 if(p.cold_isolated===true)s+=rect(323,104,19,15,'#dcebe1',C.teal,3,'data-object=\"cold-seal\" data-target=\"cold-seal\"')+path('M328 108V115M334 108V115',C.teal,1.5);
 s+='</g>';
 return s;
}
function receiverFill(snap,before,route,animate,id,actions){
 const empty=snap.public?.backup_empty===true,charge=field(snap,'charge_reading');
 let s='';
 if(empty&&route==='liquid_receiver'&&charge.known&&charge.value==='liquid'){
  const oldEmpty=before.public?.backup_empty===true,h=38,oldH=oldEmpty?38:0;
  s+='<rect data-object=\"liquid-receiver-fill\" x=\"529\" y=\"65\" width=\"78\" height=\"'+h+'\" rx=\"5\" fill=\"url(#'+id+'-water)\" opacity=\".75\">';
  if(animate&&oldH!==h)s+='<animate attributeName=\"height\" from=\"'+oldH+'\" to=\"'+h+'\" dur=\".8s\" fill=\"freeze\"/><animate attributeName=\"y\" from=\"'+(103-oldH)+'\" to=\"65\" dur=\".8s\" fill=\"freeze\"/>';
  s+='</rect>';
 }else if(empty&&route==='gas_scrubber'&&charge.known&&charge.value==='gas'){
  s+='<g data-object=\"gas-receiver-bubbles\"><circle cx=\"543\" cy=\"215\" r=\"5\" fill=\"#f8fcf8\"/><circle cx=\"565\" cy=\"202\" r=\"4\" fill=\"#f8fcf8\"/><circle cx=\"590\" cy=\"216\" r=\"6\" fill=\"#f8fcf8\"/>';
  if(animate)s+='<animateTransform attributeName=\"transform\" type=\"translate\" from=\"0 5\" to=\"0 -4\" dur=\".8s\" fill=\"freeze\"/>';
  s+='</g>';
 }
 return s;
}
function sample(snap,before,animate,actions,id){
 const charge=field(snap,'charge_reading'),old=field(before,'charge_reading'),read=charge.known,open=snap.public?.test_port_open===true;
 let s='<g data-object=\"cold-sample\" data-target=\"cold-sample\">'+rect(31,241,59,39,'url(#'+id+'-glass)','#698078',7)+path('M43 235H78V243H43Z','#698078',2,'#dbe6dd')+circle(61,257,2,C.ink,C.ink,1);
 if(read&&charge.value==='liquid'){
  const oldFill=old.known&&old.value==='liquid';
  s+='<rect x=\"36\" y=\"'+(oldFill?'249':'267')+'\" width=\"49\" height=\"'+(oldFill?26:8)+'\" rx=\"4\" fill=\"#66aeb6\" opacity=\".82\">';
  if(animate&&!oldFill)s+='<animate attributeName=\"height\" from=\"0\" to=\"26\" dur=\".7s\" fill=\"freeze\"/><animate attributeName=\"y\" from=\"275\" to=\"249\" dur=\".7s\" fill=\"freeze\"/>';
  s+='</rect>';
 }else if(read&&charge.value==='gas'){
  s+=circle(47,265,4,'#f7fbf7','#6093a0',1)+circle(61,254,5,'#f7fbf7','#6093a0',1)+circle(75,267,3,'#f7fbf7','#6093a0',1);
 }
 if(open)s+=path('M82 242L91 235',C.teal,2);
 s+=text(61,292,read?charge.value==='liquid'?'ЖИДКОСТЬ':'ГАЗ':'СКЛАД ПРОБЫ',8,read?C.blue:C.muted,'middle',700)+'</g>';
 return s;
}
function head(snap,before,actions,animate,id){
 const p=snap.public||{},old=before.public||p,state=p.head_condition||'attached',oldState=old.head_condition||state;
 const detached=['detached','land_gauged','tight_cap','cap_leaking'].includes(state),wasDetached=['detached','land_gauged','tight_cap','cap_leaking'].includes(oldState);
 const relieved=['window_open','profile_inspected','spring_braced','detached','land_gauged','tight_cap','cap_leaking'].includes(state);
 const bad=p.damaged===true||['pressure_trapped','retainer_jammed','fitting_torn','cap_leaking'].includes(state);
 const cavity=field(snap,'cavity_reading'),oldCavity=field(before,'cavity_reading'),retainer=field(snap,'retainer_reading'),land=field(snap,'land_reading');
 const current=actions.find(x=>['read_head_differential','seat_relief_insert','inspect_retainer_profile','extract_split_ring','brace_spring_carrier','lift_braced_carrier','gauge_sealing_land','crimp_fitting_cap'].includes(x.call.id));
 const call=current?.call||{},args=call.args||{};
 const dx=detached?58:0,dy=detached?-34:0,oldDx=wasDetached?58:0,oldDy=wasDetached?-34:0;
 let s='<g data-object=\"head-assembly\" data-target=\"head-assembly\">';
 s+=path('M339 142H381',bad?C.bad:C.ink,12)+path('M339 142H381',p.cold_isolated?C.blue:C.teal,4);
 s+='<g transform=\"translate('+dx+' '+dy+')\">';
 if(animate&&(dx!==oldDx||dy!==oldDy))s+='<animateTransform attributeName=\"transform\" type=\"translate\" from=\"'+oldDx+' '+oldDy+'\" to=\"'+dx+' '+dy+'\" dur=\".85s\" fill=\"freeze\"/>';
 s+=rect(388,91,87,104,'url(#'+id+'-metal)',bad?C.bad:'#536b63',15,'filter=\"url(#'+id+'-shadow)\"')+path('M397 99H467M397 187H467',C.line,2);
 s+=rect(395,107,73,62,'url(#'+id+'-glass)','#71877d',9)+circle(421,121,13,relieved?'#d9eee8':'#edf2ee',bad?C.bad:C.blue,2)+circle(442,151,13,relieved?'#d9eee8':'#edf2ee',bad?C.bad:C.teal,2);
 s+=circle(421,121,4,cavity.known&&cavity.value==='inner'?C.orange:'#9eaea5','#657a70',1.5)+circle(442,151,4,cavity.known&&cavity.value==='outer'?C.orange:'#9eaea5','#657a70',1.5);
 if(cavity.known){
  const angle=cavity.value==='inner'?-26:26,oldAngle=oldCavity.known&&oldCavity.value==='outer'?26:oldCavity.known?-26:0;
  s+='<path d=\"M413 121H429\" stroke=\"'+C.orange+'\" stroke-width=\"3\" transform=\"rotate('+angle+' 421 121)\">';
  if(animate&&!oldCavity.known)s+='<animateTransform attributeName=\"transform\" type=\"rotate\" from=\"'+oldAngle+' 421 121\" to=\"'+angle+' 421 121\" dur=\".7s\" fill=\"freeze\"/>';
  s+='</path>';
 }
 if(relieved){
  const ix=431,iy=136;
  s+='<g data-object=\"relief-insert\" data-target=\"relief-insert\" transform=\"translate('+ix+' '+iy+')\">';
  if(animate&&current?.call.id==='seat_relief_insert')s+='<animateTransform attributeName=\"transform\" type=\"translate\" from=\"'+ix+' 119\" to=\"'+ix+' '+iy+'\" dur=\".7s\" fill=\"freeze\"/>';
  s+=rect(-7,-3,14,6,'#edc17a','#9c6a37',2)+'</g>';
  if(current?.call.id==='seat_relief_insert'&&args.cavity){const cx=args.cavity==='outer'?442:421,cy=args.cavity==='outer'?151:121;s+=circle(cx,cy,10,'none',C.orange,2);}
 }
 if(state==='spring_braced')s+=path('M394 195H473M399 195V180M468 195V180',C.orange,5,'none','data-object=\"spring-brace\" data-target=\"spring-brace\"');
 const ringPresent=!detached&&!['fitting_torn'].includes(state);
 if(ringPresent&&retainer.known&&retainer.value==='captive_spring'){
  s+=path('M393 137l5 -5 5 10 5 -10 5 10 5 -10 5 10 5 -10 5 10 5 -10 5 5',C.orange,2.4,'none','data-object=\"retainer\" data-target=\"retainer\"');
 }else if(ringPresent){
  s+='<circle data-object=\"retainer\" data-target=\"retainer\" cx=\"431\" cy=\"139\" r=\"43\" fill=\"none\" stroke=\"'+(bad?C.bad:'#899d93')+'\" stroke-width=\"4\" stroke-dasharray=\"'+(retainer.known&&retainer.value==='split_ring'?'112 12':'none')+'\"/>';
 }
 if(detached){s+='<g data-object=\"removed-retainer\" data-target=\"removed-retainer\" transform=\"translate(486 224) rotate(-23)\">';if(retainer.known&&retainer.value==='split_ring')s+='<path d=\"M-15 0A15 15 0 1 1 6 13\" fill=\"none\" stroke=\"'+C.orange+'\" stroke-width=\"4\"/><path d=\"M6 13L12 8\" stroke=\"'+C.orange+'\" stroke-width=\"3\"/>';else s+='<circle r=\"12\" fill=\"none\" stroke=\"#899d93\" stroke-width=\"3\"/>';s+='</g>';}
 s+='</g>';
 const portOpen=detached;
 if(portOpen){
  s+=rect(474,121,30,27,'url(#'+id+'-metal)',bad?C.bad:'#576d64',5,'data-object=\"exposed-fitting\" data-target=\"exposed-fitting\"')+circle(489,134,8,'#edf4ed',bad?C.bad:'#657c71',2);
  if(state==='land_gauged'){
   s+='<g data-object=\"land-gauge\" data-target=\"land-gauge\" transform=\"translate(489 134)\">'+path('M-18 -14V14M18 -14V14M-18 -7H18',C.blue,2)+path('M-18 -14L-9 -9M18 -14L9 -9',C.blue,2)+'</g>';
  }
  if(state==='tight_cap'||state==='cap_leaking'){
   const capColor=state==='tight_cap'?C.teal:C.bad;
   s+='<g data-object=\"fitting-cap\" data-target=\"fitting-cap\" transform=\"translate(489 134)\">';
   if(animate&&current?.call.id==='crimp_fitting_cap')s+='<animateTransform attributeName=\"transform\" type=\"rotate\" from=\"-18 0 0\" to=\"0 0 0\" dur=\".75s\" fill=\"freeze\"/>';
   s+=rect(-14,-10,28,20,'#e3ece6',capColor,4)+path('M-10 -6H10M-10 0H10M-10 6H10',capColor,2)+'</g>';
  }
 }
 if(land.known)s+=rect(449,177,70,19,'#f7f5eb','#b6c4bb',4)+text(484,190,land.value==='radial'?'РАДИАЛЬНО':'ТОРЕЦ',8,C.blue,'middle',700);
 if(cavity.known)s+=circle(433,63,14,'#f7f6ec','#667b71',2)+text(433,67,cavity.value==='inner'?'ВНУТР.':'ВНЕШН.',7,C.blue,'middle',700);
 if(current?.call.id==='crimp_fitting_cap')s+='<g data-object=\"cap-crimper\" transform=\"translate(511 134)\"><animateTransform attributeName=\"transform\" type=\"rotate\" from=\"-15 0 0\" to=\"15 0 0\" dur=\".7s\" fill=\"freeze\"/>'+path('M-5 -14L8 -2L-3 13',C.orange,4)+'</g>';
 return s+'</g>';
}
function hoses(snap,before,actions,animate,id,route){
 const p=snap.public||{},old=before.public||p,connected=p.handling_connected===true,wasConnected=old.handling_connected===true,empty=p.backup_empty===true,flowing=actions.some(x=>x.call.id==='empty_through_protected_route');
 const color=connected?C.blue:'#9baea3',dash=connected?'7 7':'4 7';
 let d='M337 190C365 207 384 231 417 242H507';
 if(route==='liquid_receiver')d+='V108H520';
 else if(route==='gas_scrubber')d+='V224H520';
 else d+='V164';
 let s='<g data-object=\"recovery-hose\" data-target=\"recovery-hose\">'+path(d,color,6,'none','stroke-dasharray=\"'+dash+'\"');
 if(animate&&connected&&!wasConnected)s+='<path d=\"'+d+'\" fill=\"none\" stroke=\"#d7edf0\" stroke-width=\"2\" stroke-dasharray=\"6 9\"><animate attributeName=\"stroke-dashoffset\" from=\"30\" to=\"0\" dur=\".7s\" fill=\"freeze\"/></path>';
 if(animate&&flowing&&empty)s+='<path d=\"'+d+'\" fill=\"none\" stroke=\"#6ab5bf\" stroke-width=\"3\" stroke-dasharray=\"8 12\"><animate attributeName=\"stroke-dashoffset\" from=\"40\" to=\"0\" dur=\".9s\" fill=\"freeze\"/></path>';
 if(route===null&&connected)s+=path('M507 242V108M507 164V224',C.line,3,'none','stroke-dasharray=\"4 6\"');
 s+=circle(337,190,6,'#d8e6dc',C.ink,2)+circle(507,route==='liquid_receiver'?108:route==='gas_scrubber'?224:164,6,'#d8e6dc',C.ink,2)+'</g>';
 return s;
}
function eventText(actions){
 const all=calls(actions),physical=all.filter(x=>x.call.id!=='send_message');
 if(!physical.length){if(all.length){const actors=[...new Set(all.map(x=>ROLE[x.actor]||x.actor))];return actors.join(' и ')+' передают сообщение';}return 'Порядок разгрузки и снятия головки';}
 const parts=physical.slice(0,1).map(({actor,call})=>{
  let line=(ROLE[actor]||actor)+': '+(ROLE_ACTION[call.id]||'выполняет действие');
  const a=call.args||{};
  if(call.id==='realign_restriction_bypass'&&a.branch)line+=' · '+(a.branch==='inlet'?'вход':'выход');
  if(call.id==='connect_contents_recovery'&&a.route)line+=' · '+(a.route==='liquid_receiver'?'жидкий приёмник':'газовый скруббер');
  if(call.id==='seat_relief_insert'&&a.cavity)line+=' · '+(a.cavity==='inner'?'внутренняя полость':'внешняя полость');
  if(call.id==='crimp_fitting_cap'&&a.seal)line+=' · '+(a.seal==='radial'?'радиальное':'торцевое уплотнение');
  return line;
 });
 return parts.join(' · ');
}
function renderNG007(snap,actions={},before=snap,options={}){
 const s=snap||{},b=before||s,ev=calls(actions),allow=options.animate===true&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,id='ng007-object-'+(++serial);
 const activeRoute=ev.find(x=>x.call.id==='connect_contents_recovery')?.call.args?.route;
 const reading=field(s,'charge_reading'),route=activeRoute||(reading.known?(reading.value==='liquid'?'liquid_receiver':'gas_scrubber'):null);
 let out=background()+backgroundUnit(s,b,ev,allow,id)+sample(s,b,allow,ev,id)+receiverFill(s,b,route,allow,id,ev)+hoses(s,b,ev,allow,id,route)+head(s,b,ev,allow,id);
 const marker=ev.find(x=>x.call.id!=='send_message')||ev[0];
 return '<svg class=\"catalogue-scene\" data-environment=\"NG007\" data-renderer=\"object-ng007\"'+(marker?' data-active-actor=\"'+esc(marker.actor)+'\" data-active-action=\"'+esc(marker.call.id)+'\"':'')+' viewBox=\"0 -38 640 338\" role=\"img\" aria-label=\"NG007 (снятие приёмной головки): разгрузка и снятие узла\" style=\"display:block;width:100%;height:auto;background:#edf2ed;border-radius:12px\" font-family=\"Arial,sans-serif\">'+defs(id)+'<rect x=\"0\" y=\"-38\" width=\"640\" height=\"38\" fill=\"#fff\"/><path d=\"M14 -27V-11\" stroke=\"'+(ROLE_COLOR[marker?.actor]||C.teal)+'\" stroke-width=\"3.2\" stroke-linecap=\"round\"/><text class=\"scene-event-caption\" x=\"25\" y=\"-13\" font-size=\"14\" font-weight=\"500\" fill=\"#293e36\">'+esc(eventText(actions))+'</text>'+out+'</svg>';
}
let serial=0;
const actionTargets=window.ActionTargets;
function wrappedTargetDescription(id,actor,call,context={}){
 if(id!=='NG007'||call?.id==='wait'||call?.id==='send_message')return actionTargets.describe(id,actor,call,context);
 const spec=SPECS[call?.id],args=call?.args||{},params=spec?.[1]||{};
 if(!spec)return actionTargets.describe(id,actor,call,context);
 if(spec[0]!==actor||Object.keys(args).length!==Object.keys(params).length||Object.keys(args).some(k=>!own(params,k)||!params[k].includes(args[k])))return {kind:'unmapped',label:'Действие без привязки'};
 const p=TARGETS[call.id];
 if(!p)return {kind:'unmapped',label:'Действие без привязки'};
 return {kind:'physical',label:actionLabel(id,call),target:{selector:'.catalogue-scene',x:p[0],y:p[1],name:TARGET_NAMES[call.id]}};
}
function roleName(id,actor){return id==='NG007'?(ROLE[actor]||undefined):base.roleName(id,actor);}
function actionLabel(id,call){
 if(id!=='NG007')return base.actionLabel(id,call);
 let label=ROLE_ACTION[call?.id];if(!label)return undefined;
 const args=call.args||{},extra=Object.entries(args).map(([k,v])=>ARG_LABEL[k]?.[v]||'').filter(Boolean);
 return label+(extra.length?' · '+extra.join(', '):'');
}
if(actionTargets?.describe)window.ActionTargets=Object.freeze({...actionTargets,describe:wrappedTargetDescription});
window.CatalogueScenes=Object.freeze({...base,roleName,actionLabel});
const existing=window.ObjectStoryScenes||{};
window.ObjectStoryScenes=Object.freeze({...existing,has:id=>id==='NG007'||Boolean(existing.has?.(id)),render(id,...args){return id==='NG007'?renderNG007(...args):existing.render?.(id,...args);}});
})();
