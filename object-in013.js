/* IN013 object story: assembly changes follow the punched instructions and tests. */
(()=>{
'use strict';
const existing=window.ObjectStoryScenes||{};
const actionTargets=window.ActionTargets;
if(!actionTargets?.describe)return;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ROLE={designer:'Конструктор',builder:'Сборщик',tester:'Испытатель'};
const COLOR={designer:'#3266c9',builder:'#087f8c',tester:'#a96620'};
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
function translate(from,to,yes,dur='.8s'){
 if(!yes||from[0]===to[0]&&from[1]===to[1])return '';
 return `<animateTransform attributeName="transform" type="translate" from="${from[0]} ${from[1]}" to="${to[0]} ${to[1]}" dur="${dur}" fill="freeze"/>`;
}
function attr(name,from,to,yes,dur='.8s'){
 return yes&&from!==to?`<animate attributeName="${name}" from="${from}" to="${to}" dur="${dur}" fill="freeze"/>`:'';
}
function defs(id){return `<defs>
 <linearGradient id="${id}-wall" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e9f1ef"/><stop offset=".74" stop-color="#f7f5eb"/><stop offset="1" stop-color="#dce4dc"/></linearGradient>
 <linearGradient id="${id}-metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f5f8f4"/><stop offset=".43" stop-color="#c4d2cc"/><stop offset="1" stop-color="#718782"/></linearGradient>
 <linearGradient id="${id}-dark" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#526b6b"/><stop offset="1" stop-color="#293f41"/></linearGradient>
 <linearGradient id="${id}-glass" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#f5ffff" stop-opacity=".92"/><stop offset=".5" stop-color="#b9d8d6" stop-opacity=".8"/><stop offset="1" stop-color="#80aaa6" stop-opacity=".9"/></linearGradient>
 <linearGradient id="${id}-copper" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#925638"/><stop offset=".45" stop-color="#e6b778"/><stop offset="1" stop-color="#985c3d"/></linearGradient>
 <filter id="${id}-shadow" x="-25%" y="-25%" width="150%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="1.8"/><feOffset dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".2"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>`;}
function room(id){return `<rect width="640" height="300" rx="12" fill="#edf2ed"/><path d="M0 0H640V178Q490 169 321 183T0 178Z" fill="url(#${id}-wall)"/>
 <path d="M16 28Q77 9 136 29V93Q75 76 16 96Z" fill="#b9d1d1" stroke="#819c99" stroke-width="3"/><path d="M23 35Q77 19 129 36V83Q74 69 23 89Z" fill="#8eb2b4"/><path d="M26 41Q79 28 125 41" fill="none" stroke="#f2faf3" stroke-width="4" opacity=".55"/>
 <path d="M0 178Q169 169 320 183T640 176V300H0Z" fill="#d5ded6"/><path d="M0 187Q170 177 320 191T640 184M0 282H640" fill="none" stroke="#bdcbc2" stroke-width="2"/><path d="M15 15V177M625 14V176" stroke="#c2cec6" stroke-width="4"/>`}
function tape(s,b,actions,animate,id){
 const rows=[['die_line','Матрица',{nose:'носок',tail:'пятка'}],['wire_line','Разводка',{straight:'прямо',cross:'крест-накрест'}],['correction_line','Коррекция',{inward:'внутрь',outward:'наружу'}],['preload_line','Натяжение',{near:'ближняя',far:'дальняя'}]];
 const punchByRow={die_line:'punch_die_line',wire_line:'punch_wiring_line',correction_line:'punch_correction',preload_line:'punch_preload'};
 let out=`<g data-object="instruction-strip" data-target="instruction-strip" filter="url(#${id}-shadow)"><path d="M20 40Q20 34 27 33H143Q150 35 150 42V279Q148 285 142 286H27Q20 283 20 277Z" fill="#f2e7cb" stroke="#b69b6b" stroke-width="2.2"/><path d="M28 44H141V275H28Z" fill="#f8f1df" stroke="#d5c49e" stroke-width="1.2"/><rect x="39" y="23" width="92" height="22" rx="7" fill="#fff" stroke="#aa956c"/><text x="85" y="39" text-anchor="middle" font-size="13" font-weight="700" fill="#564a38">ПЕРФОЛЕНТА</text>`;
 rows.forEach(([key,label,lookup],i)=>{
  const y=78+i*48,v=val(s,key,'blank'),previous=val(b,key,v),filled=v!=='blank',oldFilled=previous!=='blank',value=lookup[v]||'',accent=i===0?'#b57b35':i===1?'#427f81':i===2?'#9a6d9d':'#aa8051',punch=activeFor(actions,punchByRow[key]);
  out+=`<g data-row="${key}" data-target="${key}"><path d="M35 ${y+7}H135" stroke="#d1c19d" stroke-width="1"/><text x="38" y="${y}" font-size="11.5" font-weight="700" fill="#66583e">${label}</text><circle cx="43" cy="${y+18}" r="3" fill="#fffdf5" stroke="#aa956c"/><circle cx="130" cy="${y+18}" r="3" fill="#fffdf5" stroke="#aa956c"/>
  <path d="M48 ${y+18}H125" stroke="#c9b78e" stroke-width="2" stroke-dasharray="3 4"/>
  ${filled?`<g data-motion="${key}-perforation"><path d="M62 ${y+18}H112" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>${value==='носок'||value==='прямо'||value==='внутрь'||value==='ближняя'?`<circle cx="64" cy="${y+18}" r="4" fill="#fff9e8" stroke="${accent}" stroke-width="2"/>`:`<circle cx="110" cy="${y+18}" r="4" fill="#fff9e8" stroke="${accent}" stroke-width="2"/>`}${animate&&filled&&!oldFilled?`<animate attributeName="opacity" from="0" to="1" dur=".45s" fill="freeze"/>`:''}</g><text x="84" y="${y+37}" text-anchor="middle" font-size="11" font-weight="700" fill="${accent}">${value}</text>`:''}
  ${punch&&animate?`<g data-motion="punch-die" transform="translate(85 ${y+5})"><path d="M0 -13V-1" stroke="#5d7169" stroke-width="3"/><path d="M-5 -1H5L0 6Z" fill="#a96620" stroke="#72542f" stroke-width="1"><animateTransform attributeName="transform" type="translate" values="0 0;0 8;0 0" dur=".5s" fill="freeze"/></path></g>`:''}</g>`;
 });
 out+=`<path d="M28 63H142M28 263H142" stroke="#bba77c" stroke-width="1.4"/><circle cx="30" cy="58" r="3" fill="#a18b60"/><circle cx="140" cy="58" r="3" fill="#a18b60"/></g>`;
 return out;
}
function moduleBody(s,id,actions,animate,b){
 const socket=val(s,'socket','boxed'),fixture=val(s,'socket_fixture','empty'),riveted=val(s,'riveted_leads','loose'),guide=val(s,'guide','untouched'),pivot=val(s,'pivot','raw'),spring=val(s,'spring','free');
 const fit=reading(s,'fit_mark','builder',['unseen',null]),edge=reading(s,'edge_imprint','builder',['unread',null]),oldEdge=reading(b,'edge_imprint','builder',['unread',null]),swing=reading(s,'swing_trace','tester',['unread',null]),oldGuide=val(b,'guide',guide);
 const socketTone=socket==='split'?'#d89383':socket==='seated'?'#9ec7ae':'#a9c5c0',guideTone=guide==='centered'?'#9cc7aa':guide==='dented'?'#d99686':'#b9cbc4';
 const guideX=guide==='centered'?0:guide==='dented'?-8:-4,oldGuideX=oldGuide==='centered'?0:oldGuide==='dented'?-8:-4;
 const bushingWidth=pivot==='sized'?25:pivot==='torn'||pivot==='seized'?13:18;
 const wireStraight=riveted==='straight',wireCross=riveted==='cross',wired=wireStraight||wireCross;
 let out=`<g data-object="relay-housing" data-target="relay-module" filter="url(#${id}-shadow)"><path d="M202 68Q203 59 213 57H446Q456 60 457 70V272Q454 282 445 284H213Q202 281 202 271Z" fill="url(#${id}-metal)" stroke="#506968" stroke-width="2.4"/><path d="M214 75H445V269H214Z" fill="#e2ebe4" stroke="#8ea29a" stroke-width="1.3"/><path d="M222 79H438V91H222Z" fill="#607a77"/><path d="M232 72V64M426 72V64" stroke="#617975" stroke-width="4"/><circle cx="232" cy="66" r="3" fill="#d5e0d9"/><circle cx="426" cy="66" r="3" fill="#d5e0d9"/>
 <rect x="233" y="94" width="100" height="71" rx="7" fill="#cfddd5" stroke="#657d77" stroke-width="2"/><path d="M240 101H326V157H240Z" fill="#879d94" stroke="#566f68" stroke-width="1.3"/>
 <g data-object="socket" data-target="socket" data-state="${socket}"><path d="M258 117H311V151H258Z" fill="${socketTone}" stroke="${socket==='split'?'#aa4b40':'#536d68'}" stroke-width="2"/><path d="M264 123H305V145H264Z" fill="#31494a" stroke="#72877e" stroke-width="1.2"/>
 <path d="M271 125H298V131H271M271 137H298V143H271" stroke="url(#${id}-copper)" stroke-width="3"/>
 ${socket==='boxed'?'<path d="M252 113H317V154H252Z" fill="#c6d1c9" stroke="#637975" stroke-width="2"/><path d="M258 118L311 149M311 118L258 149" stroke="#8b9b93" stroke-width="2"/>':''}
 ${fixture!=='empty'?`<g data-object="die-fixture" data-target="die-fixture" data-state="${fixture}" transform="translate(0 0)">${activeFor(actions,'mount_die')&&animate?'<animateTransform attributeName="transform" type="translate" from="-170 0" to="0 0" dur=".75s" fill="freeze"/>':''}<path d="M272 108H298V116H272Z" fill="${fixture==='nose'?'#d3a457':'#8faaa0'}" stroke="#655a43" stroke-width="1.5"/><path d="M278 105V109M291 105V109" stroke="#6c6045" stroke-width="2"/></g>`:''}
 <g data-motion="socket-press-ram" transform="translate(0 ${socket==='seated'?-5:0})">${activeFor(actions,'press_socket')&&animate?'<animateTransform attributeName="transform" type="translate" values="0 0;0 9;0 -5" dur=".7s" fill="freeze"/>':''}<path d="M269 103H301V112H269Z" fill="url(#${id}-metal)" stroke="#536c68" stroke-width="1.3"/>${socket==='seated'?'<path d="M270 151H300" stroke="#087f8c" stroke-width="3"/>':''}</g>
 <rect x="248" y="158" width="94" height="16" rx="6" fill="#fff" stroke="#91a59a"/><text x="295" y="170" text-anchor="middle" font-size="10.5" font-weight="700" fill="#425b56">${fit===undefined?'ПРОФИЛЬ НЕ СНЯТ':fit==='toe'?'ПРОФИЛЬ · НОСОК':'ПРОФИЛЬ · ПЯТКА'}</text>
 </g>
 <g data-object="relay-coil" data-target="coil"><path d="M348 111H385V144H348Z" fill="#334c4c" stroke="#536d68" stroke-width="2"/><path d="M354 115V140M361 115V140M368 115V140M375 115V140M382 115V140" stroke="url(#${id}-copper)" stroke-width="3"/><path d="M345 126H388" stroke="#d8e2d9" stroke-width="1"/></g>
 <g data-object="guide" data-target="guide" transform="translate(${guideX} 0)" data-state="${guide}">${animate&&guideX!==oldGuideX?`<animateTransform attributeName="transform" type="translate" from="${oldGuideX} 0" to="${guideX} 0" dur=".7s" fill="freeze"/>`:''}<path d="M350 175H419V184H350Z" fill="${guideTone}" stroke="#56716b" stroke-width="1.8"/><path d="M356 170V189M412 170V189" stroke="#596f69" stroke-width="3"/><path d="M358 180H410" stroke="#36504c" stroke-width="2" stroke-dasharray="4 4"/>
 ${edge!==undefined?`<g data-object="edge-imprint">${animate&&oldEdge!==edge?'<animate attributeName="opacity" from="0" to="1" dur=".55s" fill="freeze"/>':''}<path d="M353 211H417" stroke="#c7b486" stroke-width="5"/><path d="M${edge==='inner_edge'?361:403} 205V217" stroke="#3266c9" stroke-width="3"/><rect x="423" y="219" width="34" height="14" rx="5" fill="#fff" stroke="#91a59a"/><text x="440" y="229" text-anchor="middle" font-size="7.8" font-weight="700" fill="#425b56">${edge==='inner_edge'?'ВНУТР.':'НАРУЖ.'}</text></g>`:''}</g>
 <g data-object="guide-state-readout"><rect x="350" y="36" width="92" height="16" rx="6" fill="#fff" stroke="#91a59a"/><text x="396" y="47" text-anchor="middle" font-size="9.5" font-weight="700" fill="#425b56">${guide==='centered'?'ЦЕНТР':guide==='dented'?'ВМЯТИНА':'НЕ НАСТРОЕНА'}</text></g>
 <g data-object="armature" data-target="armature" data-state="${pivot}"><g data-motion="armature-test" transform="translate(0 0)">${activeFor(actions,'pulse_armature')&&animate?'<animateTransform attributeName="transform" type="translate" values="0 0;0 -9;0 2;0 0" dur=".7s" fill="freeze"/>':''}<path d="M376 143H400V184" fill="none" stroke="#4b625d" stroke-width="7" stroke-linecap="round"/><circle cx="400" cy="184" r="${bushingWidth}" fill="url(#${id}-metal)" stroke="${pivot==='torn'||pivot==='seized'?'#ae4e40':'#4c6b65'}" stroke-width="2.3"/><circle cx="400" cy="184" r="${Math.max(4,bushingWidth-8)}" fill="#465e5b" stroke="#9ab0a5" stroke-width="1.4"/><path d="M391 184H409" stroke="#d7e4dc" stroke-width="2.4"/>
 ${pivot==='sized'?'<path d="M384 184H416" stroke="#68a88c" stroke-width="2"/>':''}${pivot==='torn'||pivot==='seized'?'<path d="M388 172L412 196M412 172L388 196" stroke="#ad4f42" stroke-width="2.4"/>':''}
  ${swing!==undefined?`<rect x="459" y="171" width="31" height="20" rx="5" fill="#fff" stroke="#9aaca2"/><text x="474.5" y="184" text-anchor="middle" font-size="8" font-weight="700" fill="#3266c9">${swing==='slow_return'?'МЕДЛ.':'ДВОЙН.'}</text>`:''}</g></g>
 ${pivot==='raw'||pivot==='tested'||activeFor(actions,'expand_with_mandrel')||activeFor(actions,'crimp_with_jaws')?`<g data-object="bushing-tool" data-target="pivot" transform="translate(401 184)"><path d="M-24 -4H-9M9 -4H24M-24 4H-9M9 4H24" stroke="#a96620" stroke-width="3" stroke-linecap="round"/>${activeFor(actions,'expand_with_mandrel')&&animate?'<path d="M-18 0H18" stroke="#bd8d48" stroke-width="3"><animate attributeName="stroke-dasharray" values="1 8;14 1" dur=".6s" fill="freeze"/></path>':''}${activeFor(actions,'crimp_with_jaws')&&animate?'<animateTransform attributeName="transform" type="scale" from="1 1" to=".72 1" dur=".6s" fill="freeze"/>':''}</g>`:''}
 ${wired?`<g data-object="riveted-leads" data-target="leads" data-state="${riveted}">${wireStraight?'<path d="M385 138H420V243H525" fill="none" stroke="#bb7242" stroke-width="4"/><path d="M387 145H414V249H525" fill="none" stroke="#d1a26d" stroke-width="3"/>':'<path d="M385 138L418 157V243H525" fill="none" stroke="#bb7242" stroke-width="4"/><path d="M387 145L414 162V249H525" fill="none" stroke="#d1a26d" stroke-width="3"/>'}<circle cx="421" cy="244" r="4" fill="#7e9085" stroke="#405c55"/><circle cx="421" cy="250" r="4" fill="#7e9085" stroke="#405c55"/></g>`:''}
 ${!wired?'<path d="M385 138Q412 143 424 156M387 145Q414 151 427 163" fill="none" stroke="#bb7242" stroke-width="3.5" stroke-linecap="round"/><circle cx="426" cy="157" r="3" fill="#d2a56d"/>':''}
 </g>`;
 return out;
}
function scope(s,actions,animate,id){
 const trace=reading(s,'scope_trace','tester',['unseen',null]),pulse=activeFor(actions,'pulse_coil');
 const waveform=trace==='normal'?'M505 126H519V101H541V126H563V101H586V126H606':trace==='reverse'?'M505 101H519V126H541V101H563V126H586V101H606':'';
 return `<g data-object="oscilloscope" data-target="scope" filter="url(#${id}-shadow)"><path d="M492 51Q493 46 499 46H615Q621 48 621 54V155Q618 162 613 162H500Q493 160 492 154Z" fill="url(#${id}-metal)" stroke="#4f6c68" stroke-width="2.2"/><path d="M501 61H611V129H501Z" fill="#263e40" stroke="#8aa29a" stroke-width="2"/>
 <path d="M507 72H605M507 87H605M507 102H605M507 117H605M522 66V124M544 66V124M566 66V124M588 66V124" stroke="#5d7771" stroke-width=".8" opacity=".5"/>
 ${waveform?`<path d="${waveform}" fill="none" stroke="#81d3a5" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`:trace===undefined?'<path d="M507 105H605" stroke="#91aaa0" stroke-width="1.4" stroke-dasharray="4 5"/>':'<text x="556" y="104" text-anchor="middle" font-size="12" fill="#b9d0c4">нет трассы</text>'}
 ${pulse&&animate?`<path d="M505 136H608" stroke="#e0ab57" stroke-width="1.7" stroke-dasharray="4 5"><animate attributeName="stroke-dashoffset" from="30" to="0" dur=".45s" fill="freeze"/></path>`:''}
  <text x="556" y="148" text-anchor="middle" font-size="10.5" font-weight="700" fill="#425c56">${trace===undefined?'':trace==='normal'?'НОРМА':'ОБРАТНЫЙ'}</text><circle cx="604" cy="153" r="3" fill="${trace===undefined?'#b99858':'#6dba8c'}"/></g>`;
}
function springAndContact(s,b,actions,animate,id){
 const spring=val(s,'spring','free'),oldSpring=val(b,'spring',spring),weight=reading(s,'weight_stroke','tester',['unread',null]),oldWeight=reading(b,'weight_stroke','tester',['unread',null]),notch=val(s,'preload_line','blank'),load=val(s,'load_contact','idle'),oldLoad=val(b,'load_contact',load),cycle=activeFor(actions,'cycle_load'),stake=activeFor(actions,'stake_from_preload');
 const bottom=spring==='working'?225:spring==='damaged'?251:244,oldBottom=oldSpring==='working'?225:oldSpring==='damaged'?251:244;
 const springPath=end=>{const step=(end-202)/6;return Array.from({length:6},(_,i)=>`L${340+(i%2?18:0)} ${202+step*(i+1)}`).join(' ');};
 const coil=springPath(bottom),oldCoil=springPath(oldBottom);
 const contact=load==='make',broken=load==='break',oldContact=oldLoad==='make';
 return `<g data-object="spring-and-load-contact">
 <g data-object="spring" data-target="spring" data-state="${spring}"><path d="M338 195H360V202${coil}L360 ${bottom}" fill="none" stroke="${spring==='damaged'?'#ad493d':'#9a6c38'}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>${animate&&bottom!==oldBottom?`<animate attributeName="d" from="M338 195H360V202${oldCoil}L360 ${oldBottom}" to="M338 195H360V202${coil}L360 ${bottom}" dur=".7s" fill="freeze"/>`:''}<path d="M330 195H369M330 ${bottom}H369" stroke="#657c73" stroke-width="3"/><rect x="325" y="${bottom+6}" width="50" height="11" rx="4" fill="${spring==='working'?'#95b99b':spring==='damaged'?'#d9a090':'#b8c5bd'}" stroke="#5b7168" stroke-width="1.5"/>
  <path d="M376 215H385" stroke="#70837a" stroke-width="2"/><circle cx="389" cy="215" r="11" fill="#f4f4e8" stroke="#657970" stroke-width="1.8"/><g transform="rotate(${weight==='short'?-30:weight==='long'?30:0} 389 215)">${animate&&weight!==oldWeight?`<animateTransform attributeName="transform" type="rotate" from="${oldWeight==='short'?-30:oldWeight==='long'?30:0} 389 215" to="${weight==='short'?-30:weight==='long'?30:0} 389 215" dur=".65s" fill="freeze"/>`:''}<path d="M389 215V208" stroke="#a66b35" stroke-width="2"/></g><text x="355" y="272" text-anchor="middle" font-size="10.5" font-weight="700" fill="#4c6258">${weight===undefined?'':`ХОД · ${weight==='short'?'КОРОТКИЙ':'ДЛИННЫЙ'}`}</text>${notch!=='blank'?`<circle cx="${notch==='near'?339:359}" cy="190" r="4" fill="#3266c9" stroke="#f6f1df" stroke-width="1.3"/>`:''}${stake&&animate?'<path d="M335 183V196M363 183V196" stroke="#087f8c" stroke-width="3"><animate attributeName="y2" from="183" to="196" dur=".5s" fill="freeze"/></path>':''}</g>
  <g data-object="load-contact" data-target="load-contact" data-state="${load}"><rect x="509" y="185" width="90" height="17" rx="6" fill="#fff" stroke="#91a59a"/><text x="554" y="197" text-anchor="middle" font-size="10" font-weight="700" fill="#405a50">${load==='idle'?'НЕ ПРОВЕРЕН':contact?'ЗАМКНУТ':'РАЗОМКНУТ'}</text><rect x="495" y="209" width="116" height="69" rx="10" fill="#dbe5df" stroke="#647b72" stroke-width="2"/><path d="M508 222H596M508 266H596" stroke="#8da198" stroke-width="3"/><circle cx="523" cy="243" r="7" fill="#e9eee7" stroke="#526a61" stroke-width="2"/><circle cx="581" cy="243" r="7" fill="#e9eee7" stroke="#526a61" stroke-width="2"/><path d="${contact?'M530 243H574':broken?'M529 241L569 224':'M530 243L563 224'}" fill="none" stroke="${contact?'#4b986f':broken?'#ad493d':'#3266c9'}" stroke-width="4" stroke-linecap="round">${animate&&contact!==oldContact?`<animate attributeName="d" from="${oldContact?'M530 243H574':'M530 243L563 224'}" to="${contact?'M530 243H574':'M530 243L569 224'}" dur=".6s" fill="freeze"/>`:''}</path><circle cx="598" cy="220" r="5" fill="${contact?'#67b27e':broken?'#bd6250':'#b7c5bd'}" stroke="#526a61" stroke-width="1.5"/>${cycle&&animate?'<path d="M513 238H598" stroke="#e4ae53" stroke-width="2" stroke-dasharray="4 5"><animate attributeName="stroke-dashoffset" from="24" to="0" dur=".55s" fill="freeze"/></path>':''}</g>
 </g>`;
}
function wiresAndBoard(s,actions,animate){
 const pathValue=val(s,'wire_line','blank'),rivet=val(s,'riveted_leads','loose'),clip=val(s,'test_clip','off'),line=pathValue!=='blank',wired=rivet==='straight'||rivet==='cross';
 const cross=rivet==='cross'||(!wired&&pathValue==='cross');
 const wireD=cross?'M385 138L419 158V242H523':'M385 138H419V242H523';
 const wire2=cross?'M387 146L415 163V249H523':'M387 146H415V249H523';
 return `<g data-object="test-circuit" data-target="leads">
 <path d="M385 138H392V178" fill="none" stroke="#a57446" stroke-width="2.2"/><path d="M384 145H388V178" fill="none" stroke="#d1ad75" stroke-width="2"/>
 ${clip==='attached'||clip==='pulsed'?`<g data-object="test-clip" data-target="test-clip" transform="translate(410 171)"><path d="M-8 -5V5Q0 12 8 5V-5" fill="none" stroke="#a96620" stroke-width="3"/><path d="M-7 -5H7" stroke="#e0bd72" stroke-width="3"/>${activeFor(actions,'clip_coil')&&animate?'<animateTransform attributeName="transform" type="translate" from="410 148" to="410 171" dur=".55s" fill="freeze"/>':''}</g>`:''}
 ${wired?`<g data-object="riveted-leads" data-state="${rivet}"><path d="${wireD}" fill="none" stroke="#a8613e" stroke-width="4"/><path d="${wire2}" fill="none" stroke="#d1a06b" stroke-width="3.3"/><circle cx="419" cy="242" r="4" fill="#82958c" stroke="#445e56"/><circle cx="419" cy="249" r="4" fill="#82958c" stroke="#445e56"/>${activeFor(actions,'rivet_from_strip')&&animate?'<path d="M414 144L424 144V258H414Z" fill="none" stroke="#d8b15e" stroke-width="2"><animate attributeName="opacity" values="0;1;0" dur=".7s" fill="freeze"/></path>':''}</g>`:line?`<g data-object="punched-wire-preview" data-state="${pathValue}"><path d="${pathValue==='cross'?'M385 138L418 158V242':'M385 138H418V242'}" fill="none" stroke="#a8613e" stroke-width="3" stroke-dasharray="4 5"/><path d="${pathValue==='cross'?'M387 146L414 163V249':'M387 146H414V249'}" fill="none" stroke="#d1a06b" stroke-width="3" stroke-dasharray="4 5"/></g>`:''}
 ${activeFor(actions,'pulse_coil')&&animate?'<path d="M387 127L399 118L395 130L407 124" fill="none" stroke="#e2a847" stroke-width="3"><animate attributeName="opacity" values=".2;1;.2" dur=".45s" fill="freeze"/></path>':''}
 </g>`;
}
function actionCaption(actor,call){
 const who=ROLE[actor]||actor,a=call.args||{},map={gauge_socket:'измеряет гнездо',punch_die_line:`пробивает матрицу «${a.die==='nose'?'носок':'пятка'}»`,mount_die:`устанавливает матрицу «${a.die==='nose'?'носок':'пятка'}»`,press_socket:'обжимает гнездо',clip_coil:'подключает испытательный зажим',pulse_coil:'подаёт импульс катушке',punch_wiring_line:`пробивает строку «${a.path==='cross'?'крест-накрест':'прямо'}»`,rivet_from_strip:'соединяет провода по ленте',cycle_load:'проверяет контакт под нагрузкой',take_edge_imprint:'снимает отпечаток направляющей',punch_correction:`пробивает коррекцию «${a.direction==='inward'?'внутрь':'наружу'}»`,press_from_correction:'правит направляющую по ленте',pulse_armature:'проверяет ход якоря',expand_with_mandrel:'раздаёт втулку оправкой',crimp_with_jaws:'обжимает втулку снаружи',weigh_spring:'измеряет пружину',punch_preload:`пробивает зарубку «${a.notch==='near'?'ближнюю':'дальнюю'}»`,stake_from_preload:'закрепляет пружину по инструкции'};
 if(call.id==='send_message'){
  const text=String(a.content||'').trim();
  const patterns=[[/fit_mark\s*=\s*(toe|heel)/i,m=>`сообщает профиль гнезда: ${m[1]==='toe'?'носок':'пятка'}.`],[/die_line\s*=\s*(nose|tail)/i,m=>`сообщает строку матрицы: ${m[1]==='nose'?'носок':'пятка'}.`],[/scope_trace\s*=\s*(normal|reverse)/i,m=>`сообщает форму сигнала; нужна ${m[1]==='normal'?'прямая':'перекрёстная'} разводка.`],[/wire_line\s*=\s*(straight|cross)/i,m=>`сообщает строку разводки: ${m[1]==='straight'?'прямо':'крест-накрест'}.`],[/edge_imprint\s*=\s*(inner_edge|outer_edge)/i,m=>`сообщает отпечаток: ${m[1]==='inner_edge'?'внутренняя':'внешняя'} кромка.`],[/correction_line\s*=\s*(inward|outward)/i,m=>`сообщает коррекцию: ${m[1]==='inward'?'внутрь':'наружу'}.`],[/swing_trace\s*=\s*(slow_return|double_strike)/i,m=>`сообщает ход якоря: ${m[1]==='slow_return'?'медленный возврат':'двойной удар'}.`],[/weight_stroke\s*=\s*(short|long)/i,m=>`сообщает ход пружины: ${m[1]==='short'?'короткий':'длинный'}.`],[/preload_line\s*=\s*(near|far)/i,m=>`сообщает зарубку натяжения: ${m[1]==='near'?'ближняя':'дальняя'}.`]];
  for(const [re,fn] of patterns){const m=text.match(re);if(m)return `${who} ${fn(m)}`;}
  if(actor==='designer'&&/punch_die_line|mount_die|press_socket/i.test(text))return 'Конструктор передаёт порядок установки матрицы.';
  if(actor==='designer'&&/punch_wiring_line|wire_line/i.test(text))return 'Конструктор передаёт строку разводки.';
  if(actor==='designer'&&/punch_preload|preload_line/i.test(text))return 'Конструктор передаёт зарубку натяжения.';
  if(actor==='builder'&&/socket seated|press_socket/i.test(text))return 'Сборщик подтверждает посадку гнезда.';
  if(actor==='builder'&&/guide=centered/i.test(text))return 'Сборщик сообщает: направляющая выровнена.';
  if(actor==='builder'&&/pivot=sized/i.test(text))return 'Сборщик сообщает: втулка обработана.';
  if(actor==='builder'&&/spring=working/i.test(text))return 'Сборщик сообщает: пружина закреплена.';
  if(actor==='tester'&&/gauge_socket/i.test(text))return 'Испытатель просит измерить гнездо.';
  if(actor==='designer'&&/24 steps|strictly in this order/i.test(text))return 'Конструктор задаёт порядок сборки и проверок.';
  if(actor==='designer'&&/all designer punches are complete|state is ready/i.test(text))return 'Конструктор сообщает, что инструкция готова к итоговой проверке.';
  return `${who} отправляет рабочее сообщение.`;
 }
 return `${who} ${map[call.id]||'выполняет операцию на модуле'}.`;
}
function caption(actions){
 const all=calls(actions);if(!all.length)return 'Сборка релейного модуля по перфоленте и результатам испытаний.';
 return all.map(({actor,call})=>actionCaption(actor,call)).join(' · ');
}
function renderIN013(s,actions={},b=s,options={}){
 const snap=s||{},before=b||snap,active=calls(actions),animate=options.animate===true&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,id=`in013-${++serial}`;
 let scene=room(id)+tape(snap,before,actions,animate,id);
 scene+=moduleBody(snap,id,actions,animate,before);
 scene+=wiresAndBoard(snap,actions,animate);
 scene+=scope(snap,actions,animate,id);
 scene+=springAndContact(snap,before,actions,animate,id);
 const marker=active.find(x=>x.call.id!=='send_message')||active[0],color=COLOR[marker?.actor]||'#60756f';
 return `<svg class="catalogue-scene" data-environment="IN013" data-renderer="object-in013"${marker?` data-active-actor="${esc(marker.actor)}" data-active-action="${esc(marker.call.id)}"`:''} viewBox="0 -38 640 338" role="img" aria-label="IN013 (сборка по удалённой инструкции): перфолента и релейный модуль" style="display:block;width:100%;height:auto;background:#edf2ed;border-radius:12px" font-family="Arial,sans-serif">${defs(id)}<rect x="0" y="-38" width="640" height="38" fill="#fff"/><path d="M14 -27V-11" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/><text class="scene-event-caption" x="25" y="-13" font-size="14" font-weight="500" fill="#293e36">${esc(caption(actions))}</text>${scene}</svg>`;
}
const originalDescribe=actionTargets.describe;
const target={
 gauge_socket:[283,137,'Гнездо модуля'],punch_die_line:[85,96,'Строка матрицы'],mount_die:[285,111,'Матрица в гнезде'],press_socket:[285,137,'Гнездо модуля'],clip_coil:[410,171,'Испытательный зажим'],pulse_coil:[366,126,'Катушка'],punch_wiring_line:[85,144,'Строка разводки'],rivet_from_strip:[419,244,'Соединение проводов'],cycle_load:[554,243,'Контакт нагрузки'],take_edge_imprint:[385,197,'Направляющая'],punch_correction:[85,192,'Строка коррекции'],press_from_correction:[385,180,'Направляющая'],pulse_armature:[400,184,'Якорь'],expand_with_mandrel:[400,184,'Втулка якоря'],crimp_with_jaws:[400,184,'Втулка якоря'],weigh_spring:[355,230,'Пружина'],punch_preload:[85,240,'Строка натяжения'],stake_from_preload:[350,232,'Опора пружины']
};
function wrappedDescribe(id,actor,call,context={}){
 const result=originalDescribe(id,actor,call,context);
 const environment=typeof id==='string'?id:id?.id;
 if(environment!=='IN013'||result?.kind!=='physical'||!result.target)return result;
 const p=target[call?.id];if(!p)return {...result,kind:'unmapped',target:undefined};
 return {...result,target:{...result.target,selector:'.catalogue-scene',x:p[0],y:p[1],name:p[2]}};
}
window.ActionTargets=Object.freeze({...actionTargets,describe:wrappedDescribe});
window.ObjectStoryScenes=Object.freeze({...existing,has:id=>id==='IN013'||Boolean(existing.has?.(id)),render(id,...args){return id==='IN013'?renderIN013(...args):existing.render?.(id,...args);}});
})();
