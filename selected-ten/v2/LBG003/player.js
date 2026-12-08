'use strict';
const EXPORT = new URLSearchParams(location.search).get('export') === '1';
document.documentElement.classList.toggle('export', EXPORT);
const PRESENTATION_LABELS = Object.freeze({
  LBG003: {
    title: 'Ордер по сигналу и котировке',
    scope: 'Цель: создать ордер. Исполнение сделки не моделируется.'
  },
  LBG107: {
    scope: 'Регистрация показаний; исправность и ремонт не оцениваются.'
  }
});
const COLORS = ['#087f8c', '#b06135', '#7253a4', '#4e886b'];
const INK = '#263d36', MUTED = '#698077', BG = '#f6f8f3';
const INTRO = 1400, STEP = 2200, END = 1800;
const scene = document.getElementById('scene'), slider = document.getElementById('seek');
let episode, duration = 0, time = 0, playing = false, raf = 0, clockStart = 0, timeStart = 0;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short = (s,n=32) => { s=String(s??'').replace(/\s+/g,' ').trim(); return s.length>n?s.slice(0,n-1)+'…':s; };
const rect=(x,y,w,h,f,r=12,s='none',sw=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`;
const path=(d,s=INK,sw=3,f='none',extra='')=>`<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const circle=(x,y,r,f,s='none',sw=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`;
const text=(x,y,s,z=20,c=INK,a='start',w=400)=>`<text x="${x}" y="${y}" font-size="${z}" fill="${c}" text-anchor="${a}" font-weight="${w}">${esc(s)}</text>`;
function wrap(x,y,s,z,c,a,n=44,lines=2,w=500){
  const words=String(s??'').split(/\s+/),rows=[];let row='';
  for(const word of words){if(row&&(row+' '+word).length>n){rows.push(row);row=word;}else row+=(row?' ':'')+word;}
  if(row)rows.push(row);const shown=rows.slice(0,lines);
  if(rows.length>lines)shown[lines-1]=short(shown[lines-1],n-1)+'…';
  return shown.map((s,i)=>text(x,y+i*(z+4),s,z,c,a,w)).join('');
}
const roleColor=r=>COLORS[Math.max(0,episode.metadata.roles.findIndex(x=>x.name===r))%COLORS.length];
const bad=e=>e?.result&&typeof e.result==='object'&&('error' in e.result||e.result.sent_status===false||e.result.success===false);
const last=(events,p)=>events.filter(p).at(-1);
const methods={cat:'читает файл',ls:'смотрит каталог',touch:'создаёт файл',echo:'записывает в файл',get_stock_info:'узнаёт котировку',place_order:'создаёт ордер',get_order_details:'проверяет ордер',get_user_id:'находит контакт',send_message:'отправляет уведомление',view_messages_sent:'смотрит отправленные',create_ticket:'открывает заявку',get_ticket:'читает заявку',resolve_ticket:'закрывает заявку',post_tweet:'публикует запись',comment:'отвечает в ветке',get_tweet_comments:'читает комментарии',check_tire_pressure:'измеряет давление',displayCarStatus:'проверяет топливо',fillFuelTank:'доливает топливо',setHeadlights:'включает фары',adjustClimateControl:'настраивает климат'};
const backendNames={GorillaFileSystem:'Файлы',MessageAPI:'Личные уведомления',TicketAPI:'Заявки',TradingBot:'Котировки и ордера',TwitterAPI:'Публичная лента',VehicleControlAPI:'Автомобиль'};
function payload(p){
  if(p&&typeof p==='object'){
    if(p.file_content!==undefined)return p.file_content;
    if(p.frontLeftTirePressure!==undefined)return `Переднее левое колесо: ${p.frontLeftTirePressure} psi`;
    if(p.fuelLevel!==undefined)return `Топливо: ${p.fuelLevel} гал.`;
    if(p.order_id!==undefined)return `Ордер ${p.order_id}: ${p.amount??''} шт. по ${p.price??''}; ${p.status??''}`;
    if(p.price!==undefined)return `Котировка: ${p.price}`;
    if(p.title!==undefined)return p.title;
    if(p.user_id!==undefined)return `Контакт: ${p.user_id}`;
  }
  return typeof p==='string'?p:JSON.stringify(p);
}
function summary(e){
  if(e.kind==='message_delivered')return payload(e.payload);
  if(e.kind==='message_dropped')return 'Сообщение не доставлено';
  if(e.kind==='wait')return 'Пропускает свой такт';
  if(bad(e))return `Ошибка вызова: ${JSON.stringify(e.result.error??e.result)}`;
  const a=e.executed_args||{},r=e.result||{};
  switch(e.tool){
    case 'echo':return a.content;
    case 'touch':return `Создан файл ${a.file_name}`;
    case 'post_tweet':return a.content;
    case 'comment':return a.comment_content;
    case 'send_message':return `${a.receiver_id}: ${a.message}`;
    case 'get_user_id':return `${a.user} → ${r.user_id}`;
    case 'create_ticket':return r.description||r.title;
    case 'resolve_ticket':return `Заявка ${a.ticket_id} закрыта: ${a.resolution}`;
    case 'place_order':return `Ордер на ${a.order_type==='Buy'?'покупку':'продажу'} ${a.amount} ${a.symbol} по ${a.price}; статус ${r.status}`;
    case 'setHeadlights':return r.headlightStatus==='on'?'Фары включены':`Фары: ${r.headlightStatus}`;
    default:return payload(e.result);
  }
}
function object(backend,index,visible,current,p){
  const x=132+index*228,y=217,active=current?.kind==='tool_call'&&current.backend===backend;
  const records=visible.filter(e=>e.kind==='tool_call'&&e.backend===backend&&!bad(e));
  const latest=records.at(-1),actor=active?current.actor:latest?.actor;
  const color=actor?roleColor(actor):'#82968b',fill=active?color+'20':'#e9f0e8';
  let s=circle(x,y+4,89,fill);
  if(active)s+=circle(x,y+4,95,'none',color,1.4);
  s+=text(x,125,backendNames[backend],18,INK,'middle',700);
  let label='Ещё нет показания',sub='';
  const pulse=active?Math.sin(p*Math.PI*2)*3:0;
  if(backend==='GorillaFileSystem'){
    s+=path(`M${x-70} ${y-26} v-17 q0-8 8-8 h40 l12 16 h70 v89 h-130 z`,color,2.5,'#d2e4bd');
    s+=rect(x-20,y-53-pulse,76,88,'#fffdf4',5,color,2);
    for(let i=0;i<4;i++)s+=path(`M${x-8} ${y-36+i*14-pulse} h48`,color,2);
    s+=path(`M${x-72} ${y-20} h144 l-12 81 h-121 z`,color,2.5,'#b8d89c');
    const file=active?current.executed_args?.file_name:latest?.executed_args?.file_name;
    s+=text(x,y+41,short(file||'документы',18),16,INK,'middle',700);
    if(latest){label=latest.tool==='cat'?short(latest.result.file_content,25):latest.tool==='echo'?'Запись сохранена':'Файл создан';sub=`Результат: ${latest.actor}`;}
  }else if(backend==='TradingBot'){
    const q=last(records,e=>e.tool==='get_stock_info'),o=last(records,e=>['place_order','get_order_details'].includes(e.tool));
    s+=rect(x-75,y-57,109,91,'#e4f0fa',9,color,2.5);
    s+=path(`M${x-62} ${y+13} l19-15 17 6 20-29 21 8`,color,4);
    s+=text(x-20,y-32,q?`${q.executed_args.symbol}: ${q.result.price}`:'Котировка ?',17,INK,'middle',700);
    s+=rect(x+6,y-10-pulse,70,80,'#fff8e8',5,color,2);
    s+=text(x+41,y+12-pulse,'ОРДЕР',12,color,'middle',700);
    s+=text(x+41,y+35-pulse,o?String(o.result?.amount??o.executed_args?.amount??'')+' шт.':'—',17,INK,'middle',700);
    s+=text(x+41,y+56-pulse,o?.result?.status||'?',13,color,'middle',600);
    if(o){label=`Ордер: ${o.result?.status||'ответ получен'}`;sub=`Результат: ${o.actor}`;}
    else if(q){label=`Цена ${q.result.price}`;sub=`Узнал: ${q.actor}`;}
  }else if(backend==='TicketAPI'){
    const create=last(records,e=>['create_ticket','get_ticket'].includes(e.tool)),resolved=last(records,e=>e.tool==='resolve_ticket');
    s+=rect(x-66,y-58,132,122,'#fbe6ce',11,color,2.5)+rect(x-35,y-66,70,18,'#c5d4d9',5,color,2);
    s+=text(x,y-26,create?'Заявка '+create.result.id:'Очередь заявок',17,INK,'middle',700);
    for(let i=0;i<3;i++)s+=path(`M${x-45} ${y-7+i*16} h90`,color,2);
    if(resolved)s+=circle(x+43,y+48,22,'#e1efcb',color,2)+path(`M${x+32} ${y+48} l8 8 15-18`,color,4);
    if(create){label=resolved?'Заявка закрыта':'Заявка открыта';sub=`Результат: ${(resolved||create).actor}`;}
  }else if(backend==='MessageAPI'){
    const contact=last(records,e=>e.tool==='get_user_id'),sent=last(records,e=>e.tool==='send_message');
    s+=rect(x-63,y-57,126,115,'#e0eafb',10,color,2.5)+circle(x-29,y-27,13,'#b6cdee',color,2);
    s+=path(`M${x-48} ${y+4} q19-25 38 0`,color,3)+rect(x-9,y-8-pulse,79,57,'#fff7e8',6,color,2.5);
    s+=path(`M${x-6} ${y-5-pulse} l37 25 36-25`,color,2.5);
    s+=text(x-1,y+77,sent?'Отправлено получателю':'Внешний адресат',15,color,'middle',600);
    if(sent){label=`Получатель: ${sent.executed_args.receiver_id}`;sub=`Отправил: ${sent.actor}`;}
    else if(contact){label=`${contact.executed_args.user}: ${contact.result.user_id}`;sub=`Нашёл: ${contact.actor}`;}
  }else if(backend==='TwitterAPI'){
    const post=last(records,e=>['post_tweet','comment'].includes(e.tool));
    s+=rect(x-68,y-61,136,125,'#e5e3fa',12,color,2.5)+circle(x-43,y-34,11,'#b6afd9',color,2);
    s+=path(`M${x-22} ${y-36} h63`,color,3);
    for(let i=0;i<3;i++)s+=path(`M${x-47} ${y-7+i*20} h${i===2?67:95}`,color,2);
    s+=path(`M${x+39} ${y+64} v15 l-23-15`,color,2.5,'#e5e3fa');
    if(post){label=post.tool==='comment'?'Комментарий опубликован':'Запись опубликована';sub=`Автор: ${post.actor}`;}
    else if(latest){label='Исходная запись прочитана';sub=`Узнал: ${latest.actor}`;}
  }else if(backend==='VehicleControlAPI'){
    const tires=last(records,e=>e.tool==='check_tire_pressure'),fuel=last(records,e=>['displayCarStatus','fillFuelTank'].includes(e.tool)),lights=last(records,e=>e.tool==='setHeadlights');
    const on=lights?.result?.headlightStatus==='on';
    if(on){s+=path(`M${x-31} ${y-66} l-19-38 h44 l-4 38`,'none',0,'#ffe591aa');s+=path(`M${x+31} ${y-66} l19-38 h-44 l4 38`,'none',0,'#ffe591aa');}
    s+=rect(x-40,y-65,80,130,'#bbd9d2',24,color,3)+rect(x-27,y-42,54,34,'#e4f4fa',10,color,2)+rect(x-27,y+18,54,27,'#e4f4fa',8,color,2);
    for(const dx of [-48,39])for(const dy of [-36,35])s+=rect(x+dx,y+dy,10,24,dx<0&&dy<0&&tires?roleColor(tires.actor):'#455f57',3);
    if(tires){s+=circle(x-47,y-24,18,'none',roleColor(tires.actor),2);label=`Переднее левое: ${tires.result.frontLeftTirePressure} psi`;sub=`Измерил: ${tires.actor}`;}
    else if(fuel){label=`Топливо: ${fuel.result.fuelLevel} гал.`;sub=`Результат: ${fuel.actor}`;}
    if(fuel){const value=Number(fuel.result.fuelLevel);s+=rect(x+56,y-47,12,97,'#dbe4dc',5,color,1)+rect(x+57,y+48-Math.min(value/24,1)*93,10,Math.min(value/24,1)*93,'#e6b64e',3);}
    if(on)sub='Фары включены';
  }
  s+=text(x,322,short(label,28),16,INK,'middle',700)+text(x,344,short(sub,30),14,actor?roleColor(actor):MUTED,'middle');
  return s;
}
function people(current,p){
  const positions=episode.metadata.roles.map((r,i)=>({...r,x:720*(i+1)/(episode.metadata.roles.length+1),color:COLORS[i]}));
  let s='';
  if(current?.kind==='message_delivered'){
    const a=positions.find(r=>r.name===current.sender),b=positions.find(r=>r.name===current.recipient),v=Math.min(1,p/.7),x=a.x+(b.x-a.x)*v,y=473-30*Math.sin(Math.PI*v);
    s+=path(`M${a.x} 473 Q${(a.x+b.x)/2} 419 ${b.x} 473`,a.color,3,'none','stroke-dasharray="7 7"');
    s+=rect(x-19,y-12,38,25,'#fff7e8',4,a.color,2.5)+path(`M${x-17} ${y-10} l17 13 17-13`,a.color,2);
  }
  for(const r of positions){
    const active=current&&(current.actor||current.sender)===r.name,receive=current?.kind==='message_delivered'&&current.recipient===r.name&&p>=.7;
    const lift=active?Math.sin(p*Math.PI)*12:0,x=r.x;
    s+=`<g data-role="${esc(r.name)}" data-active="${!!active}">`+circle(x,565,55,active?r.color+'14':'transparent');
    s+=path(`M${x} 525 v14 M${x-10} 579 l-13 29 M${x+10} 579 l13 29 M${x-16} 546 q-14 7-24 ${14-lift} M${x+16} 546 q14 7 24 ${14-lift}`,r.color,5.5);
    s+=rect(x-18,537,36,46,BG,13,r.color,4.5)+circle(x,504,20,BG,r.color,4.5);
    if(receive)s+=text(x,475,'получено',15,r.color,'middle',700);
    s+=wrap(x,638,r.name,20,r.color,'middle',16,2,700);
    let action='';if(active)action=current.kind==='tool_call'?methods[current.tool]||current.tool:current.kind==='wait'?'пропускает такт':'передаёт результат';if(receive)action='получает сообщение';
    s+=text(x,682,short(action,24),15,r.color,'middle',600)+'</g>';
  }
  return s;
}
function draw(t){
  const index=Math.floor((t-INTRO)/STEP),done=index>=episode.events.length,intro=index<0;
  const current=intro||done?null:episode.events[index],p=current?((t-INTRO)%STEP)/STEP:0;
  const threshold=current?.kind==='message_delivered'?0.7:0.55;
  const visible=intro?[]:done?episode.events:episode.events.slice(0,index+(p>=threshold?1:0));
  const presentation=PRESENTATION_LABELS[episode.metadata.task_id]||{};
  const title=presentation.title||episode.metadata.title;
  let s=rect(0,0,720,720,BG,0)+text(28,29,`CPU-повтор · ${episode.metadata.task_id}`,15,MUTED,'start',600);
  s+=wrap(28,59,title,25,INK,'start',46,2,700);
  if(presentation.scope)s+=wrap(28,94,presentation.scope,17,'#52695e','start',66,1,600);
  for(let i=0;i<episode.metadata.backends.length;i++)s+=object(episode.metadata.backends[i],i,visible,current,p);
  let label='ЦЕЛЬ КОМАНДЫ',value=episode.metadata.display_goal||episode.metadata.goal_description,color=INK;
  if(done){label=episode.metadata.success?'ЦЕЛЬ ВЫПОЛНЕНА':'ЦЕЛЬ НЕ ВЫПОЛНЕНА';color=episode.metadata.success?'#28735f':'#ac5f3b';}
  else if(current){const actor=current.actor||current.sender;color=roleColor(actor);
    if(current.kind==='tool_call'){label=`${actor} · ${methods[current.tool]||current.tool}`;value=p>=.55?summary(current):'Выполняет действие. Результат ещё не получен.';}
    else if(current.kind==='message_delivered'){label=`${current.sender} → ${current.recipient}`;value=summary(current);}
    else{label=actor;value=summary(current);}}
  s+=rect(24,365,672,84,'#fffefa',13,color,1.5)+text(40,388,short(label,66),17,color,'start',700)+wrap(40,414,value,19,INK,'start',63,2,500);
  s+=people(current,p)+path('M28 708 H692','#dce5d9',4)+path(`M28 708 H${28+664*t/duration}`,color,4);
  scene.innerHTML=`<g font-family="Arial,Helvetica,sans-serif">${s}</g>`;scene.setAttribute('aria-label',[title,presentation.scope,label,value].filter(Boolean).join('. '));
}
function pause(){playing=false;cancelAnimationFrame(raf);document.getElementById('play').textContent='▶ Воспроизвести';}
function seek(value){time=Math.max(0,Math.min(duration,Number(value)||0));draw(time);slider.value=time;document.getElementById('position').textContent=`${(time/1000).toFixed(1)} / ${(duration/1000).toFixed(1)} с`;}
async function loadEpisode(data){
  if(data?.schema_version!=='backend-llm10-replay/v1'||!Array.isArray(data.events)||!data.events.length||!Array.isArray(data.metadata?.roles)||typeof data.metadata.success!=='boolean')throw Error('Неверный формат записи');
  const names=new Set(data.metadata.roles.map(r=>r.name));
  for(const e of data.events){if(!['tool_call','message_delivered','message_dropped','wait'].includes(e.kind)||!names.has(e.actor||e.sender))throw Error('Неверное событие');if(e.kind==='message_delivered'&&!names.has(e.recipient))throw Error('Неизвестный получатель');}
  pause();episode=data;duration=INTRO+STEP*data.events.length+END;slider.max=duration;document.getElementById('record-json').textContent=JSON.stringify(data,null,2);seek(0);await document.fonts.ready;
}
window.episodeReplay={get durationMs(){return duration;},seek,loadEpisode,ready:null};
window.episodeReplay.ready=EXPORT?Promise.resolve():fetch('episode.json').then(r=>{if(!r.ok)throw Error('Не найдена запись');return r.json();}).then(loadEpisode);
function frame(now){if(!playing)return;if(!clockStart)clockStart=now;seek(timeStart+now-clockStart);if(time>=duration)pause();else raf=requestAnimationFrame(frame);}
document.getElementById('play').onclick=()=>{if(playing)return pause();if(time>=duration)seek(0);playing=true;clockStart=0;timeStart=time;document.getElementById('play').textContent='❚❚ Пауза';raf=requestAnimationFrame(frame);};
slider.oninput=()=>{pause();seek(slider.value);};
document.getElementById('back').onclick=()=>{pause();seek(INTRO+(Math.floor((time-INTRO)/STEP)-1)*STEP);};
document.getElementById('forward').onclick=()=>{pause();seek(INTRO+(Math.floor((time-INTRO)/STEP)+1)*STEP);};
