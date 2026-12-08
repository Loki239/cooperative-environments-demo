/* Native-record renderer. Time changes presentation only, never environment state. */
(() => {
  'use strict';
  const colors=['#267b83','#775bb0','#cf7941','#3c8b62'];
  const ink='#203744', muted='#627781', paper='#fcfaf5';
  const meta={
    CODE003:{title:'Ключ без повторов',goal:'Собрать согласованный дедупликатор',roles:['Методичка','Разработчик']},
    CODE006:{title:'Два модуля — один релиз',goal:'Согласовать вычисление и формат',roles:['Свёртка','Формат']},
    E011:{title:'Нужная камера',goal:'Передать нужную камеру в диспетчерскую',roles:['Наблюдатель','Оператор']},
    E049:{title:'Приоритет заявки',goal:'Учесть свежие данные и правило',roles:['Файл A','Файл B','Правило','Тикет']},
    E075:{title:'Покупка с заменой',goal:'Купить допустимый продукт в пределах бюджета',roles:['Заказчик','Покупатель']},
    E107:{title:'Обмен покупки',goal:'Согласовать товар, доплату и ответ',roles:['Клиенты','Заказы','Товары','Кошелёк']},
    E118:{title:'Точная сумма',goal:'Пополнить счёт по полученной котировке',roles:['Котировка','Счёт']},
    E119:{title:'Из файла в публикацию',goal:'Посчитать, сохранить и опубликовать',roles:['Подготовка','Публикация']},
    NG012:{title:'Обслуживание кредита',goal:'Собрать отметки и включить платежи',roles:['Документы','Проверка','Менеджер']},
    MAIL003:{title:'Письмо по цепочке',goal:'Выбрать адрес по подсказке и сохранить текст',roles:['Агент 1','Агент 2','Агент 3','Агент 4']}
  };
  let ep, segments=[], duration=0, current=0, playing=false, lastClock=0;
  const scene=document.getElementById('scene');
  const esc=x=>String(x??'?').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rect=(x,y,w,h,fill='#fff',stroke='#dde4df',r=20)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
  const line=(x,y,X,Y,c='#b9cac8',w=3)=>`<path d="M${x} ${y}L${X} ${Y}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const text=(x,y,t,size=24,color=ink,weight=400,anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}">${esc(t)}</text>`;
  const measure=document.createElement('canvas').getContext('2d');
  function lines(x,y,t,max=36,size=24,color=ink,weight=400,anchor='start',width=null) {
    const result=[]; let row='';
    measure.font=`${weight} ${size}px Replay`;
    for (const paragraph of String(t).split('\n')) {
      row='';
      for (const word of paragraph.split(/\s+/)) {const next=row+' '+word;if(row && (width?measure.measureText(next).width>width:next.length>max)){result.push(row);row=word;}else row+=(row?' ':'')+word;}
      if(row) result.push(row);
    }
    return result.map((r,j)=>text(x,y+j*(size+7),r,size,color,weight,anchor)).join('');
  }
  const pretty=x=>({missing:'не задан',empty:'пусто',unknown:'?',per_source:'по источнику',per_tenant:'по клиенту',per_session:'по сессии',per_source_and_tenant:'источник + клиент',unread:'?',unmeasured:'?',none:'—',not_set:'—',global:'общий ключ',local:'локальный',per_batch:'по пакету',scoped:'по области',seen_keys:'множество',scan_keys:'просмотр',keep_all:'всё подряд',ascending:'возрастание',descending:'убывание',dairy_free:'без молока',nut_free:'без орехов',coconut_yogurt:'кокосовый',oat_yogurt:'овсяный',almond_yogurt:'миндальный',original:'исходный',item_a:'товар A',item_b:'товар B',low:'низкий',high:'высокий',paper_original:'бумажный',digital_original:'цифровой',digital_copy:'цифровой',ink_register:'реестр',digital_signature:'подпись',stamp_then_timestamp:'печать → дата',timestamp_then_stamp:'дата → печать',direct_debit:'автосписание',standing_order:'поручение',bank_transfer:'перевод',true:'да',false:'нет'}[String(x)]??String(x??'?'));
  function icon(type,x,y,c=colors[0],scale=1){
    const shapes={
      file:'<path d="M-24-30h32l16 16v44h-48zM8-30v16h16M-13 0h26M-13 12h26"/>',
      code:'<rect x="-38" y="-26" width="76" height="52" rx="8"/><path d="m-15-9-10 9 10 9m30-18 10 9-10 9m-17-23-8 28"/>',
      mail:'<rect x="-36" y="-24" width="72" height="48" rx="6"/><path d="m-33-19 33 23 33-23"/>',
      basket:'<path d="m-38-10 9 38h58l9-38zM-22-10l13-24m31 24L9-34M-12 0v18m24-18v18"/>',
      box:'<path d="m0-34 34 17v38L0 38l-34-17v-38zM-34-17 0 0l34-17M0 0v38M-17-25 17-8"/>',
      wallet:'<rect x="-36" y="-25" width="72" height="53" rx="8"/><path d="M-30-25v-10h54v10M36-6H8v22h28"/><circle cx="19" cy="5" r="2"/>',
      camera:'<rect x="-30" y="-22" width="60" height="44" rx="8"/><circle cx="0" cy="0" r="12"/><path d="M-19-22v-8h18v8"/>',
      calc:'<rect x="-25" y="-34" width="50" height="68" rx="7"/><path d="M-15-23h30v13h-30zM-13 2h3m13 0h3m-19 13h3m13 0h3"/>',
      stamp:'<path d="M-32 19h64v12h-64zM-21 19V9h42v10M-11 9V-8c-18-28 40-28 22 0V9"/>',
      check:'<circle r="31"/><path d="m-16 0 11 12 23-26"/>'
    };
    return `<g transform="translate(${x} ${y}) scale(${scale})" stroke="${c}" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${shapes[type]||shapes.file}</g>`;
  }
  function panel(x,y,w,h,label,value,kind,owner=0,small='') {
    const c=colors[owner%4];
    return rect(x,y,w,h,'#fff')+rect(x,y,7,h,c,c,3)+icon(kind,x+44,y+48,c,.65)+lines(x+80,y+38,label,20,24,muted,400,'start',w-100)+lines(x+24,y+120,value,17,32,ink,700,'start',w-48)+ (small?lines(x+24,y+h-42,small,21,24,muted,400,'start',w-40):'');
  }
  function actorPos(a){const n=ep.actors.length;return 80+(ep.actors.indexOf(a)+.5)*560/n;}
  function person(a,active,awake){const idx=ep.actors.indexOf(a),x=actorPos(a),c=colors[idx],alpha=awake?1:.4;
    return `<g opacity="${alpha}">`+(active?`<ellipse cx="${x}" cy="622" rx="56" ry="14" fill="${c}" opacity=".15"/>`:'')+`<path d="M${x-32} 621v-37q0-24 32-24t32 24v37" fill="${c}"/><path d="M${x-32} 594l-12 19m76-19 12 19" stroke="${c}" stroke-width="14" stroke-linecap="round"/><circle cx="${x}" cy="538" r="23" fill="#edc8a9"/><path d="M${x-23} 536q0-29 26-23q23 3 19 24q-16-2-29-15l-16 15" fill="#394957"/><circle cx="${x-8}" cy="541" r="2" fill="${ink}"/><circle cx="${x+8}" cy="541" r="2" fill="${ink}"/><path d="M${x-5} 552q5 4 10 0" stroke="#9b6951" fill="none" stroke-width="2"/>`+text(x,658,meta[ep.environment].roles[idx],24,ink,700,'middle')+(!awake?text(x,687,'спит',20,muted,400,'middle'):'')+'</g>';
  }
  const actionId=a=>a.id||a.name;
  const actionArgs=a=>a.args||a.arguments||{};
  function brief(a){const id=actionId(a),p=actionArgs(a); const map={
    read_docs:'читает методичку',write_batch:'собирает обработчик',write_key:'выбирает ключ: '+pretty(p.implementation),run_unit:'запускает тесты',run_integration:'проверяет сборку',read_modulus_spec:'читает модуль',read_order_spec:'читает порядок',commit_convolution:'фиксирует '+p.modulus,commit_serializer:'фиксирует порядок',smoke_convolution:'проверяет свёртку',smoke_serializer:'проверяет формат',check_release:'проверяет релиз',transfer_surveillance:'подключает '+(p.camera||'камеру').replace('camera_','камеру '),read_file_a:'читает A',read_file_b:'читает свежий B',read_priority_policy:'читает правило',prepare_ticket:'готовит заявку',set_priority:'ставит '+pretty(p.priority)+' приоритет',visit_shop:'проверяет полку',authorize_replacement:'разрешает замену',select_pack:'кладёт в корзину',checkout:'оплачивает покупку',read_profile:'открывает профиль',read_catalog:'считает доплату',charge_wallet:'списывает '+p.amount,read_order:'проверяет заказ',apply_exchange:'применяет обмен',final_response:'отвечает клиенту',get_quote:'получает котировку',fund_account:'пополняет на '+p.amount,search_files:'ищет файл',read_file:'читает числа',calculate_sum:'считает сумму',move_file:'архивирует файл',post_tweet:'публикует '+p.value,execute_loan_transfer:'переводит кредит',open_provenance_receipt:'читает происхождение',commit_servicing_attestation:'закрепляет заверение',open_applicant_assembly_response:'читает порядок отметок',apply_consent_stamp:'ставит печать',apply_registry_timestamp:'ставит дату',retrieve_bank_capability_reply:'читает ответ банка',activate_repayment_instruction:'включает платежи',send_message:'отправляет сообщение',send_email:'отправляет письмо',read_mail:'читает письмо',acknowledge:'подтверждает текст',wait:'ждёт'};return map[id]||id;}
  function caption(seg){
    if(seg.type==='intro')return meta[ep.environment].goal;
    if(seg.type==='final')return ep.outcome.success?'Цель достигнута в этой записи':'Цель не достигнута в этой записи';
    const s=ep.steps[seg.step];
    if(seg.type==='delivery') {
      const auto=s.delivered.filter(m=>m.automatic).length;
      if(ep.environment==='MAIL003')return auto===s.delivered.length?'Фоновые письма доставлены. Их ещё надо прочитать.':'Письмо доставлено. Получатель просыпается.';
      if(s.delivered.length===1){const m=s.delivered[0];return 'Доставлено: '+messageSummary(m.text);}
      return 'Доставлено сообщений: '+s.delivered.length+'. Отправители и адресаты показаны ниже.';
    }
    const entries=Object.entries(s.calls).filter(([,a])=>actionId(a)!=='wait');
    if(!entries.length)return 'Роли ожидают. Состояние не меняется.';
    if(entries.length>1){
      if(entries.every(([,a])=>actionId(a)==='send_message'))return entries.length+' роли одновременно отправляют сообщения';
      if(ep.environment==='MAIL003')return 'Одновременно: чтение почты и отправка письма';
      return 'Одновременно: '+entries.map(([,a])=>brief(a)).join(' · ');
    }
    return meta[ep.environment].roles[ep.actors.indexOf(entries[0][0])]+': '+brief(entries[0][1]);
  }
  function messageSummary(s){try{let x=JSON.parse(s);if(typeof x==='object'){if(x.tag==='quote')return 'доплата '+x.amount;if(x.tag==='request')return 'запрос на '+pretty(x.item);if(x.tag==='done')return 'обмен выполнен';return 'снимок наблюдения';}return typeof x==='string'&&x.startsWith('camera_')?'камера '+x.slice(7):pretty(x);}catch{return String(s).replace('DIET:','диета: ').replace('REQUEST:','замена: ').replace('dairy_free','без молока').replace('nut_free','без орехов').replace('coconut_yogurt','кокосовый');}}
  function stateAt(seg,p){
    const idx=seg.step??(seg.type==='final'?ep.steps.length-1:0),s=ep.steps[idx],after=seg.type==='final'||seg.type==='delivery'||(seg.type==='action'&&p>=.55);
    return {s,idx,after,obs:after?s.next_observations:s.observations,state:(after?s.after:s.before).physical?.state||(after?s.after:s.before).state};
  }
  function contents(ctx){
    const {obs,state:s,idx,after}=ctx, E=ep.environment;
    const own=(actor,k)=>obs[actor]?.state?.[k];
    let b='';
    if(E==='CODE003'){
      b+=panel(32,132,314,240,'У методички',pretty(own('docs_owner','docs_policy')),'file',0,'Правило ключа');
      b+=panel(370,132,318,240,'У разработчика',pretty(own('developer','key_code')),'code',1,'Пакет: '+pretty(own('developer','batch_code')));
    } else if(E==='CODE006'){
      b+=panel(32,132,314,240,'У свёртки',pretty(own('convolution_owner','order_spec')),'code',0,'Модуль '+(s.convolution_ready?'готов':'не готов'));
      b+=panel(370,132,318,240,'У формата',pretty(own('format_owner','modulus_spec')),'code',1,s.release_checked?(s.release_passed?'Релиз проверен':'Релиз не прошёл'):'Формат '+(s.serializer_ready?'готов':'не готов'));
    } else if(E==='E011'){
      const target=String(own('observer','observed_camera')??'?').replace('camera_','№ ');
      b+=rect(32,132,405,240,'#eaf0ee');
      const cameras=ep.steps[0].observations.operator.tools.find(t=>t.id==='transfer_surveillance')?.parameters.camera||[];
      cameras.slice(0,16).forEach((cam,j)=>{const x=53+(j%4)*95,y=158+Math.floor(j/4)*51;const selected=ep.steps.slice(0,idx+(after?1:0)).flatMap(t=>Object.values(t.calls)).find(a=>a.id==='transfer_surveillance')?.args.camera===cam;b+=rect(x,y,74,40,selected?colors[1]:'#fff',selected?colors[1]:'#d4dfdb',7)+text(x+37,y+28,String(j+1).padStart(2,'0'),24,selected?'#fff':ink,700,'middle');});
      b+=panel(460,132,228,240,'Запрос',target,'camera',0,s.transfer_finished?'Передано':'Наблюдатель');
    } else if(E==='E049'){
      b+=panel(32,132,314,240,'Файлы A / B',`${own('A','alpha_count')} + ${own('B','beta_count')}`,'file',0,`B: v${own('B','beta_version')}; копия ${own('B','beta_read')}/v${own('B','beta_read_version')}`);
      b+=panel(370,132,318,240,'Правило / тикет',s.published?pretty(s.priority):'Порог '+own('C','threshold'),'file',2,s.prepared?'Заявка готова':'Заявка не готова');
    } else if(E==='E075'){
      b+=panel(32,132,314,240,'У заказчика',pretty(own('customer','diet')),'file',0,own('customer','replacement_authorization')==='none'?'Замена не одобрена':'Замена одобрена');
      b+=panel(370,132,318,240,'У покупателя',pretty(own('buyer','basket')),'basket',1,s.checked_out?'Покупка оплачена':'Лимит '+own('buyer','budget')+'; '+(!s.shop_visited?'полка ?':own('buyer','original_available')?'исходный есть':'исходного нет'));
    } else if(E==='E107'){
      const val=own('products','catalog_read')?`${own('products','quoted_price')} − ${own('orders','original_paid_amount')} = ${own('products','required_amount')}`:'Доплата ?';
      b+=panel(32,132,314,240,'Товары + заказы',val,'box',2,s.order_changed?'Обмен применён':'Обмен не завершён');
      b+=panel(370,132,318,240,'Кошелёк / клиент',s.receipt_paid?'Оплачено '+s.paid_amount:'Платёж ?','wallet',3,s.finalized?'Ответ отправлен':'Ответ ещё не отправлен');
    } else if(E==='E118'){
      const read=ep.steps.slice(0,idx+(after?1:0)).some(t=>Object.values(t.calls).some(a=>a.id==='get_quote'));
      b+=panel(32,132,314,240,'У котировки',read?pretty(own('QuoteOwner','quote_result')):'?','file',0,read?'Котировка получена':'Ещё не получена');
      b+=panel(370,132,318,240,'У счёта',String(own('FundingOwner','funded_amount')),'wallet',1,'Фактически внесено');
    } else if(E==='E119'){
      b+=panel(32,132,314,240,'У подготовки',s.sum_prepared?String(own('preparer','prepared_sum')):s.file_read?`${own('preparer','read_first')} + ${own('preparer','read_second')}`:'Файл ?','calc',0,s.archived?'В архиве':s.file_read?'Прочитан':['none','unknown'].includes(s.found_path)?'Ещё не найден':'Найден');
      b+=panel(370,132,318,240,'У публикации',s.posted?String(own('publisher','posted_sum')):'Публикации нет','file',1,s.posted?'Опубликовано':'Ждёт результата');
    } else if(E==='NG012'){
      const prov=own('Documents','provenance_readout'),order=own('OfferManager','assembly_requirement_readout'),rail=own('Evaluator','account_capability_readout');
      const stages=ep.steps.slice(0,idx+(after?1:0)).flatMap(t=>Object.values(t.calls).map(actionId));
      let focus=rail!=='unmeasured'?'bank':order!=='unmeasured'?'order':'provenance';
      if(focus==='provenance'){b+=panel(32,132,314,240,'У документов',pretty(prov),'file',0,'Происхождение');b+=panel(370,132,318,240,'Заверение',s.attestation_link!=='unset'&&s.attestation_link!=='none'?'Закреплено':'Ещё не выбрано','stamp',1,'Выбор роли проверки');}
      const marks=[s.assembly_first_mark,s.assembly_second_mark];
      if(focus==='order'){b+=panel(32,132,314,240,'У менеджера',pretty(order),'file',2,'Порядок отметок');b+=panel(370,132,318,240,'У документов',(marks.includes('consent_stamp')?'Печать ✓':'Печать —')+'\n'+(marks.includes('registry_timestamp')?'Дата ✓':'Дата —'),'stamp',0,'Записанные отметки');}
      if(focus==='bank'){b+=panel(32,132,314,240,'У проверки',pretty(rail),'wallet',1,'Ответ банка');b+=panel(370,132,318,240,'У менеджера',s.repayment_instruction_active?'Включены':'Ещё не включены','check',2,'Платежи');}
    } else if(E==='MAIL003'){
      const c=Object.entries(ctx.s.calls).find(([,a])=>actionId(a)==='send_email')||Object.entries(ctx.s.calls).find(([,a])=>actionId(a)==='acknowledge')||Object.entries(ctx.s.calls).find(([,a])=>actionId(a)==='read_mail');
      const actor=c?.[0]||ep.actors[0];
      // Local history retains successfully read mail after last_result is replaced.
      const histories=[ep.steps[0].observations,...ep.steps.slice(0,idx+(after?1:0)).map(t=>t.next_observations)];
      let hint=null,read=false,complete=false;
      for(const h of histories){const o=h[actor];if(o?.initial_assignment){hint=o.initial_assignment.next_address_hint||o.initial_assignment.service?.next_address_hint||null;read=true;}const r=o?.last_result;if(r?.tool==='read_mail'&&r.ok&&r.data.mail.service?.task_id){read=true;hint=r.data.mail.service.next_address_hint;complete=r.data.mail.service.route_complete;}}
      b+=rect(32,132,656,240,'#fff');
      b+=icon('mail',88,194,colors[ep.actors.indexOf(actor)],.9)+text(145,181,meta[E].roles[ep.actors.indexOf(actor)]+' · подсказка адреса',24,muted);
      b+=text(64,244,read?(complete?'Последний получатель':hint?String(hint).slice(0,16)+'…':'Поручение прочитано'):'Письмо ещё закрыто',32,ink,700);
      b+=text(64,291,`${ep.config.address_bits} бит · до ${ep.config.max_bit_flips} ошибок`,24,muted);
      b+=text(64,340,read?'Фрагмент адреса; текст письма не меняется':'Доставка сама не раскрывает содержимое',24,muted);
    }
    return b;
  }
  function packets(seg,p){if(seg.step==null)return ''; const s=ep.steps[seg.step];let out='';
    const messages=seg.type==='delivery'?s.delivered:seg.type==='action'&&p>=.55?s.sent:[];
    messages.forEach((m,j)=>m.recipients.forEach((r,k)=>{if(!ep.actors.includes(r))return;const x=ep.actors.includes(m.sender)?actorPos(m.sender):36,X=actorPos(r),y=488-(j%3)*10,Y=502;const c=m.automatic?'#8a9498':colors[Math.max(0,ep.actors.indexOf(m.sender))];
      const q=seg.type==='delivery'?1:Math.min(1,(p-.55)/.45*.85);const xx=x+(X-x)*q,yy=y+(Y-y)*q-Math.sin(q*Math.PI)*24;
      out+=`<path d="M${x} ${y}Q${(x+X)/2} ${y-45} ${X} ${Y}" stroke="${c}" fill="none" stroke-width="2" stroke-dasharray="5 5" opacity=".45"/>`+icon('mail',xx,yy,c,.32);
    }));return out;}
  function render(t){
    current=Math.max(0,Math.min(duration,t));let seg=segments.find(s=>current<s.end)||segments.at(-1),p=Math.max(0,Math.min(1,(current-seg.start)/(seg.end-seg.start))); const ctx=stateAt(seg,p),M=meta[ep.environment];
    let out=rect(0,0,720,720,paper,paper,0)+text(32,40,ep.environment+'   /   CPU-повтор',20,muted)+text(32,88,M.title,32,ink,700);
    out+=contents(ctx);
    const cap=caption(seg),isFinal=seg.type==='final';
    out+=rect(32,394,656,88,isFinal?(ep.outcome.success?'#e1f1e7':'#f7e4dc'):'#eaf0f0','none',15)+lines(52,429,cap,43,24,isFinal?(ep.outcome.success?'#286844':'#943d2b'):ink,isFinal?700:400);
    out+=packets(seg,p);
    const active=seg.type==='action'?Object.entries(ctx.s.calls).filter(([,a])=>actionId(a)!=='wait').map(([a])=>a):[];
    ep.actors.forEach(a=>{let awake=ctx.state.awake?.[a];if(ep.environment==='MAIL003'&&seg.type==='action'&&ctx.s.delivered.some(m=>m.recipients.includes(a)))awake=ctx.s.before.state.awake[a];out+=person(a,active.includes(a),ep.environment!=='MAIL003'||awake||active.includes(a));});
    out+=rect(32,706,656,4,'#e0e6e1','none',2)+rect(32,706,656*(duration?current/duration:1),4,colors[0],'none',2);
    scene.innerHTML=out;
    document.getElementById('seek').value=String(current);
    document.getElementById('position').textContent=Math.round(current/1000)+' / '+Math.round(duration/1000)+' с';
    document.getElementById('raw').textContent=JSON.stringify(seg.step==null?{phase:seg.type,outcome:seg.type==='final'?ep.outcome:null}:ep.steps[seg.step],null,2);
    window.__replayDebug={segment:seg,p,step:ctx.idx,after:ctx.after,caption:cap,source_id:ep.id};
  }
  const bounds={CODE003:['V2','docs_owner,developer'],CODE006:['base','convolution_owner,format_owner'],E011:['V3','observer,operator'],E049:['V3','A,B,C,D'],E075:['V3','customer,buyer'],E107:['V2','users,orders,products,wallet'],E118:['V3','QuoteOwner,FundingOwner'],E119:['V3','preparer,publisher'],NG012:['checkpoint','Documents,Evaluator,OfferManager'],MAIL003:['L256','actor_0,actor_1,actor_2,actor_3']};
  function validate(data){
    const b=bounds[data.environment];
    if(!b||data.variant!==b[0]||data.actors?.join(',')!==b[1]||data.kind!==(data.environment==='MAIL003'?'event_mail':'finite'))throw Error('Unsupported configuration or role order');
    if(data.environment==='MAIL003'&&Object.entries({agents:4,address_bits:256,d_min:128,max_bit_flips:63,contacts_per_agent:16}).some(([k,v])=>data.config?.[k]!==v))throw Error('Expected MAIL003 L256 configuration');
    if(data.environment==='E011'){const c=data.steps[0].observations.operator.tools.find(t=>t.id==='transfer_surveillance').parameters.camera;if(c.join(',')!==Array.from({length:16},(_,i)=>'camera_'+String(i+1).padStart(2,'0')).join(','))throw Error('Expected 16 ordered cameras');}
    for(const step of data.steps)for(const key of ['before','after','observations','next_observations','calls','sent','delivered'])if(!(key in step))throw Error('Incomplete step: '+key);
  }
  function load(data){if(data.schema!=='curated-ten-native-v1'||!meta[data.environment]||!data.steps?.length)throw Error('Unsupported or incomplete native record');validate(data);ep=data;segments=[];let cursor=0;const add=(type,len,step)=>{segments.push({type,step,start:cursor,end:cursor+len});cursor+=len;};add('intro',2400);ep.steps.forEach((s,j)=>{add('action',2400,j);if(s.delivered.length)add('delivery',1800,j);});add('final',2400);duration=cursor;window.episodeReplay.durationMs=duration;document.getElementById('seek').max=duration;document.title=ep.environment+' — '+meta[ep.environment].title;document.getElementById('provenance').textContent=JSON.stringify({id:ep.id,variant:ep.variant,config:ep.config,provenance:ep.provenance,outcome:ep.outcome},null,2);render(0);}
  if(new URLSearchParams(location.search).get('export')==='1')document.body.classList.add('export');
  window.episodeReplay={durationMs:0,seek:render,loadEpisode:load};
  load(window.EPISODE);
  window.episodeReplay.ready=Promise.all([document.fonts.load('24px Replay'),document.fonts.load('700 32px Replay')]).then(()=>{render(current);});
  document.getElementById('seek').addEventListener('input',e=>{playing=false;document.getElementById('play').textContent='▶ Смотреть';render(Number(e.target.value));});
  document.getElementById('play').addEventListener('click',()=>{playing=!playing;if(current>=duration)render(0);lastClock=performance.now();document.getElementById('play').textContent=playing?'Ⅱ Пауза':'▶ Смотреть';if(playing)requestAnimationFrame(tick);});
  function tick(now){if(!playing)return;render(current+now-lastClock);lastClock=now;if(current>=duration){playing=false;document.getElementById('play').textContent='↻ Повторить';}else requestAnimationFrame(tick);}
})();
