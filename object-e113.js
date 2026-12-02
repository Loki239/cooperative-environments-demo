/* E113 object story: render only the supplied public state and visible readings. */
(()=>{
'use strict';
const base=window.CatalogueScenes;
if(!base?.describe)return;
const C={ink:'#314b43',muted:'#70847a',line:'#bac9c0',paper:'#f4f7f3',blue:'#397da5',teal:'#168477',orange:'#c67a38',purple:'#8067a6',bad:'#b65347',road:'#65796f'};
const ROLE={dispatcher:'Диспетчер',driverB:'Водитель B',driverC:'Водитель C',technician:'Техник'};
const ROLE_COLOR={dispatcher:C.purple,driverB:C.blue,driverC:C.teal,technician:C.orange};
const ROLE_ACTION={drive_depot_hub:'выводит B к узлу',dock_at_hub:'ставит B на узле',reassign_and_reserve_lift:'переназначает срочный груз',refuel_reserve_car:'заправляет C',release_urgent_cargo:'открывает кузов B',exchange_and_inspect:'меняет грузы и осматривает вентиль',deliver_reserve_load:'везёт груз C к получателю',mount_spare:'меняет колесо B',deliver_repaired_load:'везёт груз B к получателю',preload_lifting_beam:'поднимает балку',lift_lug:'поднимает выбранную проушину',expose_lock_window:'открывает окно фиксатора',drive_crosspin:'ставит поперечный штифт',press_wedge:'устанавливает клин',lower_onto_lock:'опускает груз на фиксатор',ratchet_once:'подтягивает ленту',crimp_seal:'обжимает пломбу'};
const TARGETS={
 drive_depot_hub:[173,91],dock_at_hub:[292,91],reassign_and_reserve_lift:[200,216],refuel_reserve_car:[249,243],
 release_urgent_cargo:[300,101],exchange_and_inspect:[300,145],deliver_reserve_load:[497,150],mount_spare:[72,251],
 deliver_repaired_load:[497,150],preload_lifting_beam:[475,208],lift_lug:[555,206],expose_lock_window:[511,248],
 drive_crosspin:[511,253],press_wedge:[511,253],lower_onto_lock:[487,245],ratchet_once:[568,252],crimp_seal:[599,253]
};
const TARGET_NAMES={
 drive_depot_hub:'Машина B',dock_at_hub:'Машина B',reassign_and_reserve_lift:'План доставки и подъёмник',refuel_reserve_car:'Топливная тележка',
 release_urgent_cargo:'Кузов B',exchange_and_inspect:'Грузы у узла обмена',deliver_reserve_load:'Машина C',mount_spare:'Колесо B',
 deliver_repaired_load:'Машина B',preload_lifting_beam:'Подъёмная балка',lift_lug:'Проушина балки',expose_lock_window:'Окно фиксатора',
 drive_crosspin:'Поперечный штифт',press_wedge:'Клин',lower_onto_lock:'Груз и фиксатор',ratchet_once:'Стяжная лента',crimp_seal:'Пломба'
};
const SPECS={
 drive_depot_hub:['driverB',{}],dock_at_hub:['driverB',{}],reassign_and_reserve_lift:['dispatcher',{lift_side:['left','right']}],
 refuel_reserve_car:['technician',{}],release_urgent_cargo:['driverB',{}],exchange_and_inspect:['driverC',{}],
 deliver_reserve_load:['driverC',{destination:['clinic','lab']}],mount_spare:['technician',{socket:['hex','spline']}],
 deliver_repaired_load:['driverB',{destination:['clinic','lab']}],preload_lifting_beam:['technician',{}],
 lift_lug:['dispatcher',{lug:['nose','tail']}],expose_lock_window:['driverB',{}],drive_crosspin:['technician',{}],
 press_wedge:['technician',{}],lower_onto_lock:['dispatcher',{}],ratchet_once:['driverB',{}],crimp_seal:['driverB',{}]
};
const ARG_LABEL={lift_side:{left:'слева',right:'справа'},socket:{hex:'шестигранник',spline:'шлицы'},destination:{clinic:'клиника',lab:'лаборатория'},lug:{nose:'передняя проушина',tail:'задняя проушина'}};
const OWNER={wheel_alarm:'driverB',stem_inspection:'driverC',fuel_b:'driverB',fuel_c:'driverC',fuel_cart:'technician',load_dial:'technician',window_view:'driverB',tension_dial:'dispatcher'};
const MEASUREMENT_VALUES={wheel_alarm:['left','right'],stem_inspection:['hex','spline'],load_dial:['nose','tail'],window_view:['bore','groove'],tension_dial:['taut','loose']};
let serial=0;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const esc=x=>String(x??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
const rect=(x,y,w,h,fill,stroke=C.ink,r=5,extra='')=>'<rect x=\"'+x+'\" y=\"'+y+'\" width=\"'+w+'\" height=\"'+h+'\" rx=\"'+r+'\" fill=\"'+fill+'\" stroke=\"'+stroke+'\" stroke-width=\"2\" '+extra+'/>';
const path=(d,stroke=C.ink,w=3,fill='none',extra='')=>'<path d=\"'+d+'\" fill=\"'+fill+'\" stroke=\"'+stroke+'\" stroke-width=\"'+w+'\" stroke-linecap=\"round\" stroke-linejoin=\"round\" '+extra+'/>';
const circle=(x,y,r,fill,stroke=C.ink,w=2,extra='')=>'<circle cx=\"'+x+'\" cy=\"'+y+'\" r=\"'+r+'\" fill=\"'+fill+'\" stroke=\"'+stroke+'\" stroke-width=\"'+w+'\" '+extra+'/>';
const text=(x,y,t,size=13,color=C.ink,anchor='middle',weight=500)=>'<text x=\"'+x+'\" y=\"'+y+'\" font-size=\"'+size+'\" fill=\"'+color+'\" text-anchor=\"'+anchor+'\" font-weight=\"'+weight+'\">'+esc(t)+'</text>';
function field(snap,key){
 const reading=value=>MEASUREMENT_VALUES[key]&&!MEASUREMENT_VALUES[key].includes(value)?{known:false,value:undefined}:{known:true,value};
 if(own(snap?.public,key))return reading(snap.public[key]);
 const owner=OWNER[key];
 if(owner&&own(snap?.private?.[owner],key))return reading(snap.private[owner][key]);
 for(const p of Object.values(snap?.private||{}))if(own(p,key))return reading(p[key]);
 return {known:false,value:undefined};
}
function calls(actions){return Object.entries(actions||{}).filter(([,c])=>c&&c.id&&c.id!=='wait').map(([actor,call])=>({actor,call}));}
function xy(pub,car){
 const places=car==='B'?{depot:[103,92],hub_bound:[193,92],hub:[294,92],clinic:[495,92],lab:[495,158]}:{hub:[294,158],clinic:[495,112],lab:[495,186]};
 const value=pub?.[car==='B'?'vehicle_b':'vehicle_c'];
 return places[value]||places[car==='B'?'depot':'hub'];
}
function animateTranslate(a,b,duration='0.8s'){
 if(!a||!b||a[0]===b[0]&&a[1]===b[1])return '';
 return '<animateTransform attributeName=\"transform\" type=\"translate\" from=\"'+a[0]+' '+a[1]+'\" to=\"'+b[0]+' '+b[1]+'\" dur=\"'+duration+'\" fill=\"freeze\"/>';
}
function defs(id){return '<defs>'+
 '<linearGradient id=\"'+id+'-metal\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#f5f7f0\"/><stop offset=\".48\" stop-color=\"#b9cbc2\"/><stop offset=\"1\" stop-color=\"#7c9389\"/></linearGradient>'+
 '<linearGradient id=\"'+id+'-glass\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#f5fcf8\" stop-opacity=\".96\"/><stop offset=\"1\" stop-color=\"#b3d2cb\" stop-opacity=\".78\"/></linearGradient>'+
 '<linearGradient id=\"'+id+'-cargo\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#fff5d8\"/><stop offset=\"1\" stop-color=\"#e4c793\"/></linearGradient>'+
 '<filter id=\"'+id+'-shadow\" x=\"-20%\" y=\"-30%\" width=\"140%\" height=\"160%\"><feGaussianBlur in=\"SourceAlpha\" stdDeviation=\"1.7\"/><feOffset dy=\"2\"/><feComponentTransfer><feFuncA type=\"linear\" slope=\".2\"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in=\"SourceGraphic\"/></feMerge></filter></defs>';}
function background(){
 let s='<rect width=\"640\" height=\"300\" rx=\"12\" fill=\"#eef2ec\"/>';
 s+='<path d=\"M0 181H640V300H0Z\" fill=\"#d5ded5\"/><path d=\"M0 188H640M0 282H640\" stroke=\"#c2cec4\" stroke-width=\"2\"/>';
 s+='<path d=\"M42 92H523M257 158H523\" stroke=\"#6e8278\" stroke-width=\"22\" stroke-linecap=\"round\"/><path d=\"M42 92H523M257 158H523\" stroke=\"#f3f4e9\" stroke-width=\"2\" stroke-dasharray=\"7 11\"/>';
 s+='<path d=\"M294 92C363 92 390 121 427 158M294 158C365 158 389 124 427 92\" fill=\"none\" stroke=\"#84968b\" stroke-width=\"9\" stroke-linecap=\"round\" opacity=\".8\"/>';
 s+=rect(15,27,64,43,'#e8eee8','#8ca096',4)+path('M12 30L47 10L82 30','#7e9388',3)+rect(29,45,17,25,'#d7e3da','#7e9388',2)+text(47,24,'ДЕПО',11,'#52695f','middle',700);
 s+=rect(271,40,47,38,'#e7ece5','#87988e',4)+path('M267 41L294 23L322 41','#7b8d84',3)+rect(283,55,22,23,'#d5e0d6','#81938a',2)+text(294,34,'УЗЕЛ',10,'#52695f','middle',700);
 s+=rect(548,28,77,52,'#edf2ec','#8ca096',5)+path('M544 31L586 10L629 31','#8ca096',3)+rect(579,49,15,31,'#d9e7df','#789084',2)+path('M571 45H601M586 32V59',C.teal,3)+text(586,25,'КЛИНИКА',10,'#4e7265','middle',700);
 s+=rect(548,126,77,52,'#edf0e9','#8ca096',5)+path('M544 129L586 108L629 129','#8ca096',3)+rect(579,147,15,31,'#d9e1d8','#789084',2)+path('M568 138V150M578 138V150M588 138V150M598 138V150','#758a80',2)+text(586,123,'ЛАБ',10,'#5d6d66','middle',700);
 s+=rect(17,195,606,91,'#edf2ed','#bdcbc1',10,'opacity=\".94\"')+path('M335 200V281','#c5d1c8',2);
 s+=text(76,210,'КОЛЕСО B',10,'#64796f','middle',700)+text(248,210,'ЗАПРАВКА C',10,'#64796f','middle',700)+text(478,210,'КРЕПЛЕНИЕ ГРУЗА',10,'#64796f','middle',700);
 return s;
}
function truck(car,pub,before,animate){
 const next=xy(pub,car),old=xy(before,car),color=car==='B'?C.blue:C.teal,fill=car==='B'?'#dce8f0':'#dcece7';
 let s='<g data-object=\"truck-'+car.toLowerCase()+'\" data-target=\"truck-'+car.toLowerCase()+'\" data-place=\"'+esc(pub?.[car==='B'?'vehicle_b':'vehicle_c']||'unknown')+'\" transform=\"translate('+next[0]+' '+next[1]+')\">';
 if(animate)s+=animateTranslate(old,next);
 s+=rect(-34,-14,43,26,fill,color,4)+path('M9 -14H22L33 -1V12H9Z',color,2,car==='B'?'#d2e1ed':'#d4e8e1');
 s+=path('M14 -10H21L28 -2H14Z','#78979a',1.5,'#eff7f3')+path('M-29 -8H6M-29 1H5',color,1.5)+circle(-22,14,7,'#465b55','#edf1e8',2)+circle(21,14,7,'#465b55','#edf1e8',2);
 s+=text(-1,5,car,15,color,'middle',700);
 const bed=pub?.bed||'locked',oldBed=before?.bed||bed;
 if(car==='B'&&bed==='released')s+=path('M-34 -13L-42 -23',color,3);
 if(car==='B'&&bed==='locked'&&oldBed==='released')s+=path('M-34 -13L-34 -3',color,3);
 return s+'</g>';
}
function cargoXY(pub,id){
 let carrier=(pub?.bed==='swapped')===(id===1)?'C':'B';
 const pos=xy(pub,carrier);
 return [pos[0]-14,pos[1]-16,carrier];
}
function cargo(pub,before,id,animate){
 const p=cargoXY(pub,id),old=cargoXY(before,id),warm=id===1,fill=warm?'#efd2a4':'#d8d1e8',edge=warm?'#a36d26':'#75628e';
 const lifting=pub?.bed==='released'&&id===1?6:0,oldLift=before?.bed==='released'&&id===1?6:0;
 const x=p[0],y=p[1]-lifting,ox=old[0],oy=old[1]-oldLift;
 let s='<g data-object=\"cargo-'+(warm?'urgent':'routine')+'\" data-target=\"cargo-'+(warm?'urgent':'routine')+'\" data-carrier=\"'+p[2]+'\" transform=\"translate('+x+' '+y+')\">';
 if(animate&&(x!==ox||y!==oy))s+=animateTranslate([ox,oy],[x,y],'0.9s');
 s+=rect(-11,-9,22,17,fill,edge,2)+path('M-11 -9L-4 -14H18V3L11 8M11 -9L18 -14',edge,1.5,fill)+text(1,4,id,10,edge,'middle',700);
 return s+'</g>';
}
function wheel(snap,before,animate,id,actions){
 const tyre=field(snap,'tyre'),old=field(before,'tyre'),stem=field(snap,'stem_inspection'),oldStem=field(before,'stem_inspection'),flat=tyre.value==='flat',bad=tyre.value==='stripped',ry=flat?11:19,oldRy=old.value==='flat'?11:19,action=actions.find(x=>x.call.id==='mount_spare'),inspection=actions.some(x=>x.call.id==='exchange_and_inspect');
 let s='<g data-object=\"repair-wheel\" data-target=\"repair-wheel\" filter=\"url(#'+id+'-shadow)\">';
 s+='<ellipse cx=\"72\" cy=\"251\" rx=\"27\" ry=\"'+ry+'\" fill=\"'+(bad?'#dabeb8':'#536a62')+'\" stroke=\"'+(bad?C.bad:'#30483f')+'\" stroke-width=\"3\">';
 if(animate&&ry!==oldRy)s+='<animate attributeName=\"ry\" from=\"'+oldRy+'\" to=\"'+ry+'\" dur=\".8s\" fill=\"freeze\"/>';
 s+='</ellipse>'+circle(72,251,8,'#d9e2d9','#334b43',2)+path('M56 251H88','#899a90',2,'none','stroke-dasharray=\"3 4\"');
 s+='<g data-object=\"valve-profile\" data-target=\"valve-profile\"><g transform=\"translate(110 246)\"><g transform=\"rotate(0)\">';
 if(stem.known&&stem.value==='hex')s+='<path d=\"M0 -8L7 -4V4L0 8L-7 4V-4Z\" fill=\"#d5e0d8\" stroke=\"#526a60\" stroke-width=\"2\"/>';
 else if(stem.known&&stem.value==='spline')s+='<circle r=\"8\" fill=\"#d5e0d8\" stroke=\"#526a60\" stroke-width=\"2\"/><path d=\"M0 -7V7M-7 0H7M-5 -5L5 5M5 -5L-5 5\" stroke=\"#526a60\" stroke-width=\"1.5\"/>';
 else s+=circle(0,0,7,'#e2e8e1','#899a90',1.5);
 if(animate&&stem.known&&!oldStem.known)s+='<animateTransform attributeName=\"transform\" type=\"rotate\" from=\"-20 0 0\" to=\"0 0 0\" dur=\".7s\" fill=\"freeze\"/>';
 if(inspection)s+=circle(0,0,13,'none',C.teal,1.5);
 s+='</g></g></g>'+text(110,280,stem.known?(stem.value==='hex'?'Шестигранник':'Шлицы'):'Профиль клапана',8,stem.known?C.teal:C.muted);
 if(action){s+='<g data-object=\"wheel-wrench\" transform=\"translate(104 235)\"><animateTransform attributeName=\"transform\" type=\"rotate\" from=\"-25 0 0\" to=\"10 0 0\" dur=\".8s\" fill=\"freeze\"/>'+path('M-4 0H19M15 -4L20 0L15 4',C.orange,4);if(action.call.args?.socket==='hex')s+='<path d=\"M18 -3L21 0L18 3L15 0Z\" fill=\"#f0c37f\" stroke=\"#9b6b32\" stroke-width=\"1.3\"/>';else if(action.call.args?.socket==='spline')s+=circle(18,0,3,'#f0c37f','#9b6b32',1.3);s+='</g>';}
 return s+'</g>';
}
function fuel(snap,before,animate,id,actions){
 const amount=field(snap,'fuel_c'),old=field(before,'fuel_c'),cart=field(snap,'fuel_cart'),act=actions.some(x=>x.call.id==='refuel_reserve_car');
 let s=rect(198,223,52,43,'url(#'+id+'-metal)','#60776d',8,'data-object=\"fuel-cart\" data-target=\"fuel-cart\"')+rect(206,229,36,28,'#edf3ea','#819188',4);
 s+='<path d=\"M251 230Q278 222 280 245L270 250\" fill=\"none\" stroke=\"#596e65\" stroke-width=\"4\"/><path d=\"M271 248L279 254\" stroke=\"#596e65\" stroke-width=\"3\"/>';
 s+=rect(212,234,24,17,'#f8f8ed','#9aaa9f',3);
 const n=amount.known&&Number.isFinite(amount.value)?Math.max(0,Math.min(6,amount.value)):0,oldN=old.known&&Number.isFinite(old.value)?Math.max(0,Math.min(6,old.value)):0;
 s+='<rect x=\"214\" y=\"'+(251-n*2.5)+'\" width=\"22\" height=\"'+(n*2.5)+'\" rx=\"2\" fill=\"#6bb8ad\" opacity=\".8\">';
 if(animate&&amount.known&&old.known&&amount.value!==old.value)s+='<animate attributeName=\"height\" from=\"'+(oldN*2.5)+'\" to=\"'+(n*2.5)+'\" dur=\".8s\" fill=\"freeze\"/><animate attributeName=\"y\" from=\"'+(251-oldN*2.5)+'\" to=\"'+(251-n*2.5)+'\" dur=\".8s\" fill=\"freeze\"/>';
 s+='</rect>';
 s+=text(224,277,amount.known?'Топливо C · '+amount.value+'/6':'Топливо C · личное показание',10,C.muted);
 if(cart.known&&cart.value==='spent')s+=circle(244,224,4,'#e6b778','#946d3f',1);
 if(act)s+='<path d=\"M263 230Q281 238 270 250\" fill=\"none\" stroke=\"'+C.orange+'\" stroke-width=\"2\" stroke-dasharray=\"3 3\"><animate attributeName=\"stroke-dashoffset\" from=\"12\" to=\"0\" dur=\".8s\"/></path>';
 return s;
}
function reservation(snap,actions){
 const order=field(snap,'work_order'),active=actions.some(x=>x.call.id==='reassign_and_reserve_lift');
 let s=rect(125,220,68,49,'#f6f6ed','#9eaaa0',5,'data-object=\"lift-reservation\" data-target=\"lift-reservation\"')+text(159,232,'ПОДЪЁМНИК',8,C.muted,'middle',700);
 s+=circle(146,247,6,order.known&&order.value==='left'?C.purple:'#e2e8e0','#87968d',1.5)+circle(173,247,6,order.known&&order.value==='right'?C.purple:'#e2e8e0','#87968d',1.5)+text(146,263,'Л',8,C.muted)+text(173,263,'П',8,C.muted);
 if(order.known&&order.value==='inaccessible')s+=path('M137 238L179 256M179 238L137 256',C.bad,2.5);
 if(active)s+=path('M146 239V231M173 239V231',C.purple,2);
 return s;
}
function rig(snap,before,animate,id,actions){
 const r=field(snap,'rig_state'),o=field(before,'rig_state'),state=r.value||'parked',old=o.value||state;
 const yOf={parked:224,preloaded:210,level:205,window_open:205,seated:205,loaded:221,tightened:221,sealed:221,overturned:213,fractured:213,torn:221,sealed_slack:221};
 const angOf={preloaded:4,overturned:15,fractured:8,torn:7,sealed_slack:4};
 const y=yOf[state]??224,oy=yOf[old]??y,angle=angOf[state]||0,oldAngle=angOf[old]||0;
 const view=field(snap,'window_view'),windowOpen=['window_open','seated','loaded','tightened','sealed','fractured','torn','sealed_slack'].includes(state);
 const dial=field(snap,'load_dial'),oldDial=field(before,'load_dial'),tension=field(snap,'tension_dial'),oldTension=field(before,'tension_dial');
 const seated=['seated','loaded','tightened','sealed','torn','sealed_slack'].includes(state),tight=['tightened','sealed'].includes(state);
 const active=actions.find(x=>['preload_lifting_beam','lift_lug','expose_lock_window','drive_crosspin','press_wedge','lower_onto_lock','ratchet_once','crimp_seal'].includes(x.call.id));
 const lug=active?.call.args?.lug==='tail'?1:0;
 let s='<g data-object=\"cargo-rig\" data-target=\"cargo-rig\">'+path('M352 276H620M370 275V238M603 275V238',C.muted,5)+circle(371,278,6,'#566b63','#324b42',2)+circle(602,278,6,'#566b63','#324b42',2);
 s+='<g transform=\"translate(0 '+y+')\">';
 if(animate&&y!==oy)s+='<animateTransform attributeName=\"transform\" type=\"translate\" from=\"0 '+oy+'\" to=\"0 '+y+'\" dur=\".8s\" fill=\"freeze\"/>';
 s+='<g transform=\"rotate('+angle+' 484 0)\">';
 if(animate&&angle!==oldAngle)s+='<animateTransform attributeName=\"transform\" type=\"rotate\" from=\"'+oldAngle+' 484 0\" to=\"'+angle+' 484 0\" dur=\".8s\" fill=\"freeze\"/>';
 s+=rect(365,-5,238,11,'url(#'+id+'-metal)',C.ink,3)+path('M385 6V21M582 6V21',C.ink,4)+circle(385,0,5,'#e4ece4',C.ink,2)+circle(582,0,5,'#e4ece4',C.ink,2);
 const hookX=active?.call.id==='lift_lug'?(lug?582:385):(dial.known&&dial.value==='tail'?582:dial.known&&dial.value==='nose'?385:484);
 const oldHookX=oldDial.known?(oldDial.value==='tail'?582:385):484;
 s+='<g data-object=\"lifting-hook\" data-target=\"lifting-hook\" transform=\"translate('+hookX+' 0)\">';
 if(animate&&hookX!==oldHookX)s+=animateTranslate([oldHookX,0],[hookX,0]);
 s+=path('M0 5V34Q0 43 9 37',C.orange,3)+'</g>';
 s+='</g></g>';
 s+=rect(435,245,95,24,'url(#'+id+'-cargo)','#9b7745',3,'data-object=\"secured-load\" data-target=\"secured-load\"')+path('M435 245L447 238H542V261L530 269M530 245L542 238', '#9b7745',1.5,'#f1dfbf')+text(482,261,'ГРУЗ B',10,'#795a37','middle',700);
 const opened=windowOpen&&view.known,lockValue=view.value,oldTight=['tightened','sealed'].includes(old);
 s+='<g data-object=\"lock-window\" data-target=\"lock-window\">'+rect(493,238,35,20,windowOpen?'#eff4eb':'#becac0',seated?C.teal:'#64796f',4);
 if(!windowOpen)s+=rect(498,241,25,14,'#87988e','#66786e',2);
 else if(opened&&lockValue==='bore')s+=circle(510.5,248,5,'#f8fbf6',C.blue,2);
 else if(opened&&lockValue==='groove')s+=rect(498,245,25,6,'#f8fbf6',C.blue,2);
 else s+=path('M500 248H521','#8b9b91',2,'none','stroke-dasharray=\"3 3\"');
 if(seated)s+=path('M493 248H528',C.orange,4);
 s+='</g>';
 const loose=tension.known&&tension.value==='loose'&&!tight,knownTension=tension.known&&['loose','taut'].includes(tension.value);
 const strapD=loose?'M548 237Q570 272 594 237':'M548 237L594 237',oldLoose=oldTension.known&&oldTension.value==='loose'&&!oldTight,oldStrapD=oldLoose?'M548 237Q570 272 594 237':'M548 237L594 237';
 s+='<g data-object=\"strap\" data-target=\"strap\">'+path(strapD,knownTension||tight?C.orange:'#9aaba1',4,'none',!knownTension&&!tight?'stroke-dasharray=\"4 4\"':'');
 if(animate&&oldStrapD!==strapD&&(tension.known||tight||oldTight))s+='<animate attributeName=\"d\" from=\"'+oldStrapD+'\" to=\"'+strapD+'\" dur=\".8s\" fill=\"freeze\"/>';
 if(state==='sealed')s+=rect(565,235,16,15,'#8da79b','#486358',2)+path('M569 238V247M575 238V247','#eef4e9',1.5);
 if(state==='sealed_slack'||state==='torn')s+=path('M566 234L579 251M579 234L566 251',C.bad,2.5);
 s+='</g>';
 s+='<g data-object=\"load-dial\" data-target=\"load-dial\">'+circle(360,239,12,'#f7f5e9','#63766d',2);
 if(dial.known){const da=dial.value==='tail'?32:-32,oldAngle=oldDial.known&&oldDial.value==='tail'?32:oldDial.known?-32:-20;s+='<g transform=\"rotate('+da+' 360 239)\">';if(animate)s+='<animateTransform attributeName=\"transform\" type=\"rotate\" from=\"'+oldAngle+' 360 239\" to=\"'+da+' 360 239\" dur=\".8s\" fill=\"freeze\"/>';s+=path('M360 239V229',C.orange,2)+circle(360,239,2,C.ink,C.ink,1)+'</g>'+text(360,270,dial.value==='tail'?'ХВОСТ':'НОС',8,C.muted);}
 s+='</g>';
 if(active?.call.id==='ratchet_once')s+='<g data-object=\"ratchet-handle\"><animateTransform attributeName=\"transform\" type=\"rotate\" from=\"-18 590 252\" to=\"18 590 252\" dur=\".75s\" fill=\"freeze\"/>'+path('M584 251L598 248L601 256',C.blue,3)+'</g>';
 return s+'</g>';
}
function caption(actions){
 const all=calls(actions),physical=all.filter(x=>x.call.id!=='send_message');
 if(!physical.length){if(all.length){const actors=[...new Set(all.map(x=>ROLE[x.actor]||x.actor))];return actors.join(' и ')+' передают сообщение';}return 'Два груза, узел обмена, ремонт B и крепление';}
 const parts=physical.slice(0,2).map(({actor,call})=>{
  let line=(ROLE[actor]||actor)+': '+(ROLE_ACTION[call.id]||'выполняет действие');
  const a=call.args||{};
  if(call.id==='deliver_reserve_load'||call.id==='deliver_repaired_load')line+=' · '+(a.destination==='clinic'?'клиника':a.destination==='lab'?'лаборатория':'получатель');
  if(call.id==='lift_lug'&&a.lug)line+=' · '+(a.lug==='nose'?'передняя':'задняя');
  if(call.id==='mount_spare'&&a.socket)line+=' · '+(a.socket==='hex'?'шестигранная':'шлицевая')+' головка';
  return line;
 });
 return parts.join(' · ');
}
function renderE113(snap,actions={},before=snap,options={}){
 const s=snap||{},b=before||s,p=s.public||{},old=b.public||p,ev=calls(actions),allow=options.animate===true&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,id='e113-object-'+(++serial);
 let out=background();
 out+=truck('B',p,old,allow)+truck('C',p,old,allow)+cargo(p,old,1,allow)+cargo(p,old,2,allow);
 out+=reservation(s,ev)+wheel(s,b,allow,id,ev)+fuel(s,b,allow,id,ev)+rig(s,b,allow,id,ev);
 const marker=ev.find(x=>x.call.id!=='send_message')||ev[0];
 const svg='<svg class=\"catalogue-scene\" data-environment=\"E113\" data-renderer=\"object-e113\"'+(marker?' data-active-actor=\"'+esc(marker.actor)+'\" data-active-action=\"'+esc(marker.call.id)+'\"':'')+' viewBox=\"0 -38 640 338\" role=\"img\" aria-label=\"E113 (перегрузка груза и ремонт машины): обмен, ремонт и крепление груза\" style=\"display:block;width:100%;height:auto;background:#eef2ec;border-radius:12px\" font-family=\"Arial,sans-serif\">'+defs(id)+'<rect x=\"0\" y=\"-38\" width=\"640\" height=\"38\" fill=\"#fff\"/><path d=\"M14 -27V-11\" stroke=\"'+(ROLE_COLOR[marker?.actor]||C.teal)+'\" stroke-width=\"3.2\" stroke-linecap=\"round\"/><text class=\"scene-event-caption\" x=\"25\" y=\"-13\" font-size=\"14\" font-weight=\"500\" fill=\"#293e36\">'+esc(caption(actions))+'</text>'+out+'</svg>';
 return svg;
}
const actionTargets=window.ActionTargets;
function wrappedTargetDescription(id,actor,call,context={}){
 if(id!=='E113'||call?.id==='wait'||call?.id==='send_message')return actionTargets.describe(id,actor,call,context);
 const spec=SPECS[call?.id],args=call?.args||{},params=spec?.[1]||{};
 if(!spec)return actionTargets.describe(id,actor,call,context);
 if(spec[0]!==actor||Object.keys(args).length!==Object.keys(params).length||Object.keys(args).some(k=>!own(params,k)||!params[k].includes(args[k])))return {kind:'unmapped',label:'Действие без привязки'};
 let p=TARGETS[call.id];
 if(!p)return {kind:'unmapped',label:'Действие без привязки'};
 if(['drive_depot_hub','dock_at_hub','deliver_reserve_load','deliver_repaired_load'].includes(call?.id))p=xy(context.public||{},actor==='driverC'?'C':'B');
 if(call?.id==='reassign_and_reserve_lift')p=[159,247];
 return {kind:'physical',label:actionLabel(id,call),target:{selector:'.catalogue-scene',x:p[0],y:p[1],name:TARGET_NAMES[call.id]}};
}
function roleName(id,actor){return id==='E113'?(ROLE[actor]||undefined):base.roleName(id,actor);}
function actionLabel(id,call){
 if(id!=='E113')return base.actionLabel(id,call);
 let label=ROLE_ACTION[call?.id];if(!label)return undefined;
 const args=call.args||{},extra=Object.entries(args).map(([k,v])=>ARG_LABEL[k]?.[v]||'').filter(Boolean);
 return label+(extra.length?' · '+extra.join(', '):'');
}
if(actionTargets?.describe)window.ActionTargets=Object.freeze({...actionTargets,describe:wrappedTargetDescription});
window.CatalogueScenes=Object.freeze({...base,roleName,actionLabel});
const existing=window.ObjectStoryScenes||{};
window.ObjectStoryScenes=Object.freeze({...existing,has:id=>id==='E113'||Boolean(existing.has?.(id)),render(id,...args){return id==='E113'?renderE113(...args):existing.render?.(id,...args);}});
})();
