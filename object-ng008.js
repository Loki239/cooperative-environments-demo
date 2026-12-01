/* NG008 physical scene driven only by the supplied before/after snapshots. */
(()=>{
'use strict';
const base=window.CatalogueScenes,legacy=window.LegacyActionTargets;
if(!base?.render||!legacy?.describe)return;
const C={PowerEngineer:'#3266c9',Logistician:'#087f8c',SiteInspector:'#a96620',ResponseCoordinator:'#8556a8'};
const R={PowerEngineer:'Инженер',Logistician:'Логист',SiteInspector:'Инспектор',ResponseCoordinator:'Координатор'};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const tag=(n,a={},b='')=>'<'+n+Object.entries(a).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>'+b+'</'+n+'>';
const self=(n,a={})=>'<'+n+Object.entries(a).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'/>';
const rect=(x,y,w,h,fill,stroke='#647970',sw=1,rx=0)=>self('rect',{x,y,width:w,height:h,rx,fill,stroke,'stroke-width':sw});
const path=(d,fill='none',stroke='none',sw=1,extra={})=>self('path',{d,fill,stroke,'stroke-width':sw,...extra});
let serial=0;
function field(s,k){if(own(s?.public,k))return {known:true,value:s.public[k]};for(const p of Object.values(s?.private||{}))if(own(p,k))return {known:true,value:p[k]};return {known:false};}
function val(s,k,d){const f=field(s,k);return f.known?f.value:d;}
function known(s,k){const f=field(s,k);return f.known&&!['unmeasured','unread','unset','none','unknown'].includes(f.value);}
function entries(a){return Object.entries(a||{}).filter(([,c])=>c?.id&&c.id!=='wait');}
function find(a,id){return entries(a).find(([,c])=>c.id===id);}
function animMove(p,q,dur='.8s'){return self('animateTransform',{attributeName:'transform',type:'translate',values:p[0]+' '+p[1]+';'+q[0]+' '+q[1],dur,fill:'freeze'});}
function defs(id){return '<defs><linearGradient id="'+id+'-water" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b5e0e5"/><stop offset="1" stop-color="#72b4c3"/></linearGradient><linearGradient id="'+id+'-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f3f6ed"/><stop offset=".55" stop-color="#c5d3cc"/><stop offset="1" stop-color="#819590"/></linearGradient><filter id="'+id+'-shadow" x="-25%" y="-25%" width="150%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="2"/><feOffset dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".22"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';}
function truckX(s){const p=val(s,'phase','warehouse');return ['arrived','secured','evacuated'].includes(p)?(val(s,'trailer_position','arrival')==='final'?274:257):180;}
function eventText(a){
 const ev=entries(a),phys=ev.filter(([,c])=>c.id!=='send_message'),side=x=>x==='north'?'северный':x==='south'?'южный':x==='left'?'левый':'правый';
 if(phys.length){const lines=phys.map(([actor,c])=>{const x=c.args||{},who=R[actor]||actor,n={north_bus:'северную шину',south_bus:'южную шину',split_bus:'раздельную шину'};const words={inspect_flooded_yard:'осматривает затопленный двор',energize_trailer_feeder:'подключает '+(x.cabinet==='east'?'восточный':'западный')+' шкаф питания',load_and_pressurize_trailer:'загружает две партии в холодильный прицеп',inspect_active_relief_outlet:'осматривает выпуск',open_protected_refuge_approach:'открывает '+side(x.approach)+' защищённый подъезд',drive_loaded_trailer_to_refuge:'везёт обе партии к убежищу',connect_permanent_refuge_cooling:'подключает охлаждение убежища',escort_all_personnel_across_threshold:'проводит людей через порог',inspect_refuge_bus_configuration:'проверяет резервный щит',select_backup_bus_topology:'выбирает '+(n[x.topology]||'резервную шину'),verify_backup_bus:'проверяет резервную шину',inspect_coldroom_return_channel:'осматривает обратный канал камеры',place_batches_and_finalize_trailer:'размещает партии, канал — '+side(x.return_zone),inspect_refuge_drain_edge:'осматривает дренажную кромку',isolate_drain_ingress:'закрывает '+side(x.side)+' водоприток'}[c.id]||'выполняет действие';return who+' '+words+'.';});if(ev.some(([,c])=>c.id==='send_message'))lines.push('и отправляет сообщение');return {text:lines.join(' · '),actor:phys[0][0]};}
 const pair=ev.find(([,c])=>c.id==='send_message');if(pair)return {text:(R[pair[0]]||pair[0])+' сообщает: '+String(pair[1].args?.content||'').replace('Моё показание: ',''),actor:pair[0]};
 return {text:'Команда вывозит запасы из затопленного двора.',actor:null};
}
function yard(s,b,a,id,on){
 const y=n=>268-Math.max(0,Math.min(2,n))*15,level=val(s,'water_level',0),old=val(b,'water_level',level),d=n=>'M0 '+y(n)+' Q52 '+(y(n)-7)+' 111 '+y(n)+' T220 '+(y(n)-2)+' V300 H0 Z';
 const water=tag('path',{d:d(level),fill:'url(#'+id+'-water)',opacity:.91},on&&old!==level?self('animate',{attributeName:'d',from:d(old),to:d(level),dur:'1s',fill:'freeze'}):'');
 let out=water+path('M0 228Q42 219 85 228M13 254Q56 245 97 253','none','#e1f4ef',2);
 out+=tag('g',{ 'data-object':'supply-depot',filter:'url(#'+id+'-shadow)'},path('M12 133L54 102L96 133V206H12Z','#d9c9a8','#796b53',2)+path('M5 135L54 96L103 135','#a76b43','#744d38',3)+rect(25,156,27,50,'#65766e','#4c5f58',2));
 const reading=known(s,'feeder_reading')?val(s,'feeder_reading'):null,conn=val(s,'connected_feeder','warehouse'),choice=find(a,'energize_trailer_feeder')?.[1]?.args?.cabinet;
 for(const [side,x] of [['west',112],['east',150]]){const hot=reading===side,powered=conn===side;let c=rect(-15,-35,30,59,'url(#'+id+'-metal)','#596f6d',2,3)+rect(-10,-27,20,11,'#344e52','none',0,2)+self('circle',{cx:0,cy:-21,r:3,fill:powered?'#57a878':hot?'#d1624f':'#9caaa2'})+path('M0 -10V8M-9 5H9','none',choice===side?C.PowerEngineer:'#657c79',3);if(hot)c+=path('M-5 -32L2 -24H-2L5 -14','none','#cc654e',2);out+=tag('g',{'data-object':'feeder-'+side,transform:'translate('+x+' 165)'},c);}
 out+=path('M156 218H423','none','#b3aa91',14,{opacity:.82})+path('M156 218H423','none','#f2ead5',2,{'stroke-dasharray':'10 8'})+path('M185 211V205H205V211','none','#4c8490',3);
 if(find(a,'inspect_flooded_yard'))out+=tag('ellipse',{cx:57,cy:210,rx:35,ry:12,fill:'none',stroke:C.SiteInspector,'stroke-width':2,'stroke-dasharray':'4 4'},(on?self('animate',{attributeName:'rx',values:'24;38',dur:'.8s',fill:'freeze'}):''));
 return out;
}
function trailer(s,b,a,id,on){
 const x=truckX(s),old=truckX(b),door=find(a,'load_and_pressurize_trailer')?'-22':'1',cool=val(s,'cooling',false);
 let c=self('ellipse',{cx:74,cy:207,rx:89,ry:8,fill:'#34494b',opacity:.17});
 c+=path('M8 135Q8 127 17 127H108Q116 128 116 137V194H8Z','#e1e9e3','#607775',2.2,{filter:'url(#'+id+'-shadow)'})+rect(14,137,91,48,'#b9dbe0','#728e8e',1.5,4)+rect(20,143,79,37,'#eaf3ed','none',0);
 c+=path('M8 137V187M5 141L'+door+' 144V184L'+door+' 181Z','#d6e3de','#627b79',2)+rect(67,117,31,12,'#839c9a','#516c6d',1,3)+path('M73 122H92M82 116V106M77 106H87','none','#4c90a8',2)+self('circle',{cx:82,cy:122,r:3,fill:cool?'#51a0c1':'#899792'});
 c+=path('M113 158H139Q149 160 151 172V194H113Z','#d6e0d9','#607775',2)+path('M120 163H138L145 174H120Z','#97b9c3','#657e80',1);
 for(const cx of [27,95,136])c+=self('circle',{cx,cy:197,r:9,fill:'#43565a'})+self('circle',{cx,cy:197,r:4,fill:'#c4d2cc'});
 const body=tag('g',{'data-object':'refrigerated-trailer','data-motion':'trailer-travel',transform:'translate('+x+' 0)'},(on&&x!==old?animMove([old,0],[x,0],'1.2s'):'')+c);
 return body;
}
function crate(x,y,n,p,q,on){
 let c=path('M-12 -9H11L13 8H-13Z',n===1?'#e7d4a9':'#d5e0cb','#647970',1.5)+path('M-12 -3H12M0 -9V8','none','#a88c5d',1.4);
 return tag('g',{'data-object':'supply-batch-'+n,'data-motion':'batch-'+n+'-placement',transform:'translate('+x+' '+y+')'},(on&&(p[0]!==q[0]||p[1]!==q[1])?animMove(p,q):'')+c);
}
function cargo(s,b,on){
 const placed=['placed','damaged'].includes(val(s,'airflow_status','locked')),was=['placed','damaged'].includes(val(b,'airflow_status','locked')),stored=val(s,'batch_location','store')==='store'&&!placed,oldStore=val(b,'batch_location','store')==='store'&&!was;
 const p=placed?[[520,151],[551,151]]:stored?[[139,195],[166,195]]:[[truckX(s)+39,160],[truckX(s)+69,160]],q=was?[[520,151],[551,151]]:oldStore?[[139,195],[166,195]]:[[truckX(b)+39,160],[truckX(b)+69,160]];
 return crate(p[0][0],p[0][1],1,q[0],p[0],on)+crate(p[1][0],p[1][1],2,q[1],p[1],on);
}
function gate(x,y,side,s,b,on){
 const open=val(s,'protected_approach','none')===side,was=val(b,'protected_approach','none')===side,a=open?(side==='north'?-58:58):0,o=was?(side==='north'?-58:58):0;
 const bar=path('M'+x+' '+y+'H'+(x+29),'none',open?C.ResponseCoordinator:'#a94e46',5);
 const anim=on&&o!==a?self('animateTransform',{attributeName:'transform',type:'rotate',from:o+' '+x+' '+y,to:a+' '+x+' '+y,dur:'.8s',fill:'freeze'}):'';
 return tag('g',{'data-object':'approach-gate-'+side},tag('g',{transform:'rotate('+a+' '+x+' '+y+')'},anim+bar));
}
function refuge(s,b,a,id,on){
 const bus=val(s,'bus_selection','none'),status=val(s,'bus_status','locked'),channel=val(s,'return_channel_reading',null),place=val(s,'airflow_placement','unset');
 let out=path('M425 91L520 51L624 91V216H425Z','#cbd7ca','#64796f',2.4)+path('M416 93L520 48L633 93','#879b86','#526e63',3)+rect(434,99,181,110,'#e7eee2','#8a9b88',1);
 out+=rect(443,145,39,64,'#75897c','#53695f',2)+rect(447,150,30,54,'#9db3a3','none',0)+self('circle',{cx:472,cy:178,r:2,fill:'#e4d7a2'});
 out+=rect(490,111,68,76,'#d5e4df','#6b8279',2,3)+rect(496,117,56,64,'#eff5ed','#8ea49a',1)+path('M499 144H549M499 162H549M502 121V179M546 121V179','none','#7d9889',2.5);
 out+=rect(510,86,31,12,'#94aaa1','#607b73',2)+self('circle',{cx:526,cy:91,r:8,fill:'#e6f4f3',stroke:'#4e8d9f','stroke-width':2})+path('M526 84V98M519 91H533','none','#4e8d9f',2)+self('circle',{cx:526,cy:91,r:2.5,fill:val(s,'cooling',false)?'#4c9dba':'#8c9990'});
 let panel=rect(568,116,42,68,'url(#'+id+'-metal)','#596e68',2,4)+rect(574,121,30,57,'#32494b','none',0,2)+path('M589 127V169M579 137H589M589 151H599M579 165H589','none','#78928b',2.5);
 panel+=path('M589 127V137H579','none',bus==='north_bus'?'#74b9d9':'#78928b',3)+path('M589 127V151H599','none',bus==='south_bus'?'#74b9d9':'#78928b',3)+path('M589 127V165H579M589 151H599','none',bus==='split_bus'?'#74b9d9':'#78928b',2)+self('circle',{cx:598,cy:125,r:3.2,fill:status==='commissioned'?'#5cbd81':'#a2b0a7'});
 out+=tag('g',{'data-object':'backup-bus-panel'},panel)+path('M497 127H515','none',channel==='left'||place==='left'?'#4b9fc0':'#91a39a',3)+path('M497 140H544','none',channel==='right'||place==='right'?'#4b9fc0':'#91a39a',3)+path('M421 214H490','none','#8e755f',3)+path('M482 209V217','none',val(s,'crew_location','site')==='threshold'?'#4c936d':'#7b9188',2);
 if(val(s,'connected_feeder','warehouse')==='refuge')out+=path('M589 127Q572 94 548 91','none','#3f7fae',4);
 for(const side of ['north','south']){const y=side==='north'?74:225,closed=val(s,'drain_status','locked')==='isolated'&&val(s,'drain_selection','none')===side,was=val(b,'drain_status','locked')==='isolated'&&val(b,'drain_selection','none')===side,flow=known(s,'drain_ingress_reading')&&val(s,'drain_ingress_reading')===side&&!closed;
  let valve=tag('g',{transform:'rotate('+(closed?90:0)+')'},path('M-8 0H8','none',closed?'#bf6554':'#4b8491',4)+(on&&closed!==was?self('animateTransform',{attributeName:'transform',type:'rotate',from:(was?90:0)+'',to:(closed?90:0)+'',dur:'.7s',fill:'freeze'}):''));out+=tag('g',{'data-object':'drain-'+side,transform:'translate(609 '+y+')'},path('M0 -12V12M-7 0H7','none','#4c7277',5)+valve+(flow?path('M-13 0H-5','none','#55aeca',2):'')+self('circle',{r:3,fill:closed?'#65a875':'#70a6ac'}));}
 if(find(a,'inspect_refuge_drain_edge'))out+=self('ellipse',{cx:609,cy:145,rx:22,ry:64,fill:'none',stroke:C.Logistician,'stroke-width':2,'stroke-dasharray':'4 5'});
 return out;
}
function crew(s,b,on){const p=val(s,'crew_location','site')==='threshold'?[465,174]:[380,194],q=val(b,'crew_location','site')==='threshold'?[465,174]:[380,194];let c='';for(let i=0;i<3;i++){const dx=(i-1)*11;c+=tag('g',{transform:'translate('+dx+' 0)'},self('circle',{cy:-11,r:3.2,fill:'#526b63'})+path('M0 -7V3M-4 -3L0 0L4 -3M0 3L-3 9M0 3L3 9','none','#526b63',2.3,{'stroke-linecap':'round'}));}return tag('g',{'data-object':'evacuation-crew',transform:'translate('+p[0]+' '+p[1]+')'},(on&&p[0]!==q[0]?animMove(q,p):'')+c);}
function target(call){const a=call?.args||{},p={inspect_flooded_yard:[55,194],energize_trailer_feeder:[a.cabinet==='west'?112:150,157],load_and_pressurize_trailer:[220,161],inspect_active_relief_outlet:[196,216],open_protected_refuge_approach:[411,a.approach==='north'?91:218],drive_loaded_trailer_to_refuge:[317,174],connect_permanent_refuge_cooling:[525,91],escort_all_personnel_across_threshold:[464,177],inspect_refuge_bus_configuration:[588,145],select_backup_bus_topology:[589,147],verify_backup_bus:[598,125],inspect_coldroom_return_channel:[523,133],place_batches_and_finalize_trailer:[533,151],inspect_refuge_drain_edge:[609,145],isolate_drain_ingress:[609,a.side==='north'?74:225]}[call?.id];return p?{x:p[0],y:p[1]}:null;}
function render(s,a={},b=s,options={}){
 const on=options.animate===true&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,id='ng008-'+(++serial),ev=eventText(a),e=entries(a),active=e.find(([,c])=>c.id!=='send_message')||e[0],actor=active?.[0],call=active?.[1],color=C[actor]||'#60756f';
 const cap=rect(0,-38,640,38,'#fff','none',0)+path('M13 -29V-9','none',color,3.2,{'stroke-linecap':'round'})+tag('text',{class:'scene-event-caption',x:24,y:-14,'font-size':15,'font-weight':500,fill:'#293e36'},esc(ev.text));
 let body=yard(s,b,a,id,on),conn=val(s,'connected_feeder','warehouse');
 if(conn==='east'||conn==='west'){const x=conn==='east'?150:112,tx=truckX(s)+9;body+=path('M'+x+' 180Q'+(x+19)+' 202 '+tx+' 188','none','#3e82ad',4);}
 const ng=gate(411,91,'north',s,b,on),sg=gate(411,218,'south',s,b,on);
 body+=ng+sg+refuge(s,b,a,id,on)+trailer(s,b,a,id,on)+cargo(s,b,on)+crew(s,b,on);
 return tag('svg',{class:'catalogue-scene','data-environment':'NG008','data-renderer':'object-ng008','data-active-actor':actor||'','data-active-action':call?.id||'',viewBox:'0 -38 640 338',role:'img','aria-label':'NG008 (эвакуация запасов): двор, холодильный прицеп и убежище',style:'display:block;width:100%;height:auto;background:#eaf1ec;border-radius:12px','font-family':'Arial,sans-serif'},defs(id)+cap+body);
}
const oldDescribe=legacy.describe;
window.LegacyActionTargets=Object.freeze({...legacy,describe(id,actor,call,context={}){const r=oldDescribe(id,actor,call,context);if(id!=='NG008'||r?.kind!=='physical'||!r.target)return r;const p=target(call);return p?{...r,target:{...r.target,selector:'.catalogue-scene',x:p.x,y:p.y}}:r;}});
window.CatalogueScenes=Object.freeze({...base,has:id=>id==='NG008'||base.has(id),describe(id,actor,call,context={}){return id==='NG008'?window.LegacyActionTargets.describe(id,actor,call,context):base.describe(id,actor,call,context);},roleName:(id,actor)=>id==='NG008'?R[actor]:base.roleName(id,actor)});
const existing=window.ObjectStoryScenes||{};
window.ObjectStoryScenes=Object.freeze({...existing,has:id=>id==='NG008'||Boolean(existing.has?.(id)),render(id,...args){return id==='NG008'?render(...args):existing.render?.(id,...args);}});
})();
