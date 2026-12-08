(() => {
  'use strict';
  const EXPORT = new URLSearchParams(location.search).get('export') === '1';
  document.documentElement.classList.toggle('export', EXPORT);

  const INTRO_MS = 3000, STEP_MS = 2700, FINAL_MS = 2800, REVEAL = .7;
  const COLORS = ['#087f8c', '#b06135', '#7253a4', '#4e886b'];
  const BG = '#f6f8f3', INK = '#263d36', MUTED = '#698077', WHITE = '#fffefa';
  const SHORT = {
    E049: {A:'A · alpha',B:'B · beta',C:'C · порог',D:'D · тикет'},
    E107: {users:'Клиент',orders:'Заказ',products:'Каталог',wallet:'Оплата'},
    E119: {preparer:'Подготовка',publisher:'Публикация'}
  };
  const TITLES = {
    E049:'Файлы и приоритет тикета',
    E107:'Обмен товара',
    E119:'Поиск файла, сумма и публикация'
  };
  const METHODS = {
    read_file_a:'A читает alpha',
    read_file_b:'B читает beta v2',
    read_priority_policy:'C читает порог',
    prepare_ticket:'D готовит тикет: beta v2',
    set_priority:'D выбирает приоритет',
    read_profile:'Клиент проверяет профиль',
    read_order:'Заказ сверяет оплату и позицию',
    read_catalog:'Каталог считает котировку',
    charge_wallet:'Оплата списывает доплату',
    apply_exchange:'Заказ меняет товар',
    final_response:'Клиент завершает обмен',
    search_files:'Подготовка ищет файл',
    read_file:'Подготовка читает файл',
    calculate_sum:'Подготовка считает сумму',
    move_file:'Подготовка архивирует файл',
    post_tweet:'Публикация отправляет сумму'
  };

  let record = null, duration = 0, timeline = [], playing = false, raf = 0;
  let time = 0, clockStart = 0, timeStart = 0;
  const stage = document.getElementById('stage');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const color = actor => COLORS[Math.max(0, actorIds().indexOf(actor)) % COLORS.length];
  const actorIds = () => (record?.actors || []).map(x => typeof x === 'string' ? x : x.id);
  const role = actor => SHORT[record?.family]?.[actor] || actor || '?';
  const obs = (snapshot, actor) => snapshot?.observations?.[actor]?.state || {};
  const get = (snapshot, actor, field) => Object.prototype.hasOwnProperty.call(obs(snapshot,actor),field) ? obs(snapshot,actor)[field] : undefined;
  const show = value => value === undefined || value === null || value === '' ? '?' : typeof value === 'boolean' ? (value ? 'да' : 'нет') : String(value);
  const numeric = value => value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value));
  const shortItem = value => value === 'item_a' ? 'товар A' : value === 'item_b' ? 'товар B' : value === 'original' ? 'исходный товар' : value === 'none' || value === undefined ? '?' : String(value);
  const rect = (x,y,w,h,fill,stroke='none',sw=1,r=12,attrs='') => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" '+attrs+'/>';
  const circle = (x,y,r,fill,stroke='none',sw=1,attrs='') => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" '+attrs+'/>';
  const path = (d,stroke=INK,sw=3,fill='none',attrs='') => '<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round" '+attrs+'/>';
  const tx = (x,y,value,size=22,fill=INK,anchor='middle',weight=500,attrs='') => '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+fill+'" text-anchor="'+anchor+'" font-weight="'+weight+'" '+attrs+'>'+esc(value)+'</text>';
  const itemName = item => item === 'item_a' ? 'A' : item === 'item_b' ? 'B' : '?';
  const actionId = call => call?.action?.id || '';
  const calls = step => (step?.calls || []).filter(call => actionId(call) && actionId(call) !== 'wait');
  const callOf = (step,id) => (step?.calls || []).find(call => actionId(call) === id);
  const messages = step => (step?.deliveries || []).flatMap(delivery => (delivery.messages || []).map(message => ({
    sender:message.sender, recipients:(delivery.members || []).filter(id => id !== message.sender),
    content:String(message.content ?? message.text ?? '?'), channel:delivery.channel, tick:delivery.tick
  })));

  function validate(data) {
    if (!data || data.format !== 'mikhail-replay-v1') throw new Error('Поддерживается формат mikhail-replay-v1.');
    if (!['E049','E107','E119'].includes(data.family)) throw new Error('Поддерживаются только E049, E107 и E119.');
    const match = /^((?:E049|E107|E119)_V[123])$/.exec(data.case_id || '');
    if (!match || data.case_id.split('_')[0] !== data.family || data.variant !== data.case_id.split('_')[1]) throw new Error('case_id, family и variant должны соответствовать друг другу.');
    if (!Array.isArray(data.actors) || !Array.isArray(data.steps) || !data.steps.length || !data.initial) throw new Error('В записи должны быть actors, initial и steps.');
    const needed = ['state','observations','chats'];
    for (const [label,snapshot] of [['initial',data.initial], ...data.steps.flatMap((step,i)=>[['steps['+i+'].before',step.before],['steps['+i+'].after',step.after]])]) {
      if (!snapshot || needed.some(key => !snapshot[key] || typeof snapshot[key] !== 'object')) throw new Error(label+' должен содержать state, observations и chats.');
    }
    for (const [i,step] of data.steps.entries()) {
      if (!Array.isArray(step.calls) || !Array.isArray(step.deliveries) || !Number.isFinite(Number(step.tick))) throw new Error('steps['+i+'] должен содержать tick, calls и deliveries.');
    }
    return data;
  }

  function buildTimeline(data) {
    return data.steps.map((step,index) => ({
      tick:Number(step.tick),
      startMs:INTRO_MS+index*STEP_MS,
      endMs:INTRO_MS+(index+1)*STEP_MS
    }));
  }

  function commonMessage(snapshot,actor) {
    for (const channel of record.contract?.channels || []) {
      if (!(channel.members || []).includes(actor)) continue;
      for (const batch of snapshot?.chats?.[channel.id] || []) {
        for (const message of batch.messages || []) {
          if (message.sender === 'preparer' && numeric(message.content)) return Number(message.content);
        }
      }
    }
    return undefined;
  }

  function decodeMessage(raw) {
    try {
      const obj = JSON.parse(raw);
      if (obj.tag === 'request') return 'запрос: товар '+itemName(obj.item);
      if (obj.tag === 'quote') return 'котировка '+itemName(obj.item)+' · доплата '+show(obj.amount);
      if (obj.tag === 'done') return 'обмен завершён';
    } catch { /* Non-JSON payloads are preserved below. */ }
    return String(raw);
  }

  function introLines() {
    if (record.family === 'E049') return [
      'Подготовить тикет и взять новую beta.',
      'Если alpha + beta ≥ порога — высокий приоритет,',
      'иначе — низкий.'
    ];
    if (record.family === 'E107') return [
      'Обменять товар на запрошенный.',
      'За старый товар уже уплачено 1.',
      'Доплатить разницу и использовать чек.'
    ];
    return [
      'Найти файл и сложить два числа.',
      'Архивировать файл и передать сумму.',
      'Второй участник публикует результат.'
    ];
  }

  function finalLines(snapshot) {
    if (record.family === 'E049') {
      const a=get(snapshot,'A','alpha_count'), b=get(snapshot,'B','beta_count'), threshold=get(snapshot,'C','threshold');
      const priority=get(snapshot,'D','priority');
      const sum=numeric(a)&&numeric(b)?Number(a)+Number(b):undefined;
      const compare=numeric(sum)&&numeric(threshold)?(sum>=Number(threshold)?'≥':'<'):'?';
      const result=priority==='high'?'Высокий':priority==='low'?'Низкий':'?';
      return ['Итог: '+show(a)+' + '+show(b)+' = '+show(sum)+' '+compare+' '+show(threshold)+'.',
        result+' приоритет.'];
    }
    if (record.family === 'E107') {
      const item=get(snapshot,'orders','ordered_item');
      const price=get(snapshot,'products','quoted_price');
      const old=get(snapshot,'orders','original_paid_amount');
      const extra=get(snapshot,'products','required_amount');
      const balance=get(snapshot,'wallet','wallet_balance');
      const paid=get(snapshot,'orders','order_paid_amount');
      return ['Товар '+itemName(item)+' · цена '+show(price)+' = '+show(old)+' уже уплачено + '+show(extra)+' доплата.',
        'Оплачено '+show(paid)+' · остаток '+show(balance)+'.'];
    }
    const a=get(snapshot,'preparer','read_first'), b=get(snapshot,'preparer','read_second');
    const sum=get(snapshot,'publisher','posted_sum');
    const archived=get(snapshot,'preparer','archived')===true;
    return ['Итог: '+show(a)+' + '+show(b)+' = '+show(sum)+'. Файл '+(archived?'в архиве':'?')+'.',
      'Опубликовано: '+show(sum)+'.'];
  }

  function callLine(call,snapshot,progress) {
    const id=actionId(call), family=record.family;
    if (family==='E049') {
      if (id==='read_file_a') return 'A читает alpha = '+show(get(snapshot,'A','alpha_count'))+' (значение было известно).';
      if (id==='read_priority_policy') return 'C читает порог = '+show(get(snapshot,'C','threshold'))+' (значение было известно).';
      if (id==='prepare_ticket') return 'D готовит тикет; B получает beta v2.';
      if (id==='read_file_b') return 'B читает новую beta = '+show(get(snapshot,'B','beta_count'));
      if (id==='set_priority') return progress>=REVEAL?'D ставит приоритет: '+(get(snapshot,'D','priority')==='high'?'высокий':'низкий'):'D выбирает приоритет по правилу.';
    }
    if (family==='E107') {
      const item=call?.action?.args?.item || get(snapshot,'users','requested_item');
      if (id==='read_profile') return 'Клиент проверяет профиль; запрос виден с начала.';
      if (id==='read_order') return 'Заказ сверяет товар и первоначальную оплату 1.';
      if (id==='read_catalog') return progress>=REVEAL?'Каталог: цена '+show(get(snapshot,'products','quoted_price'))+', доплата '+show(get(snapshot,'products','required_amount')):'Каталог считает цену и доплату.';
      if (id==='charge_wallet') return progress>=REVEAL?'Списано '+show(call?.action?.args?.amount)+' · баланс '+show(get(snapshot,'wallet','wallet_balance')):'Оплата списывает доплату '+show(call?.action?.args?.amount)+'.';
      if (id==='apply_exchange') return progress>=REVEAL?'Заказ обменён на товар '+itemName(get(snapshot,'orders','ordered_item')):'Заказ меняет исходный товар на товар '+itemName(item)+'.';
      if (id==='final_response') return 'Клиент подтверждает завершение обмена.';
    }
    if (family==='E119') {
      if (id==='search_files') {
        const found=get(snapshot,'preparer','found_path');
        const folder=found==='inbox'?'Входящие':found==='drafts'?'Черновики':found==='archive'?'Архив':'?';
        return progress>=REVEAL?'Файл найден: '+folder:'Подготовка ищет файл по папкам.';
      }
      if (id==='read_file') return progress>=REVEAL?'Подготовка прочитала '+show(get(snapshot,'preparer','read_first'))+' + '+show(get(snapshot,'preparer','read_second')):'Подготовка открывает найденный файл.';
      if (id==='calculate_sum') return progress>=REVEAL?'Подготовка рассчитала сумму '+show(get(snapshot,'preparer','prepared_sum')):'Подготовка считает сумму.';
      if (id==='move_file') return progress>=REVEAL?'Файл перемещён в архив.':'Подготовка переносит файл в архив.';
      if (id==='post_tweet') return progress>=REVEAL?'Опубликовано: '+show(get(snapshot,'publisher','posted_sum')):'Публикация отправляет полученную сумму.';
    }
    return METHODS[id] || 'Выполняет действие.';
  }

  function eventInfo(step,snapshot,progress,isIntro,isFinal) {
    if (isIntro) return {head:'ЦЕЛЬ КОМАНДЫ', lines:introLines(), actor:null};
    if (isFinal) return {head:record.outcome.success===true?'РЕЗУЛЬТАТ · УСПЕХ':'РЕЗУЛЬТАТ', lines:finalLines(snapshot), actor:null};
    const delivered=messages(step);
    const active=calls(step);
    if (delivered.length) {
      const lines=delivered.map(msg => {
        if (record.family==='E049') {
          const field=msg.sender==='A'?'alpha':msg.sender==='C'?'порог':msg.sender==='B'?'beta':'значение';
          return msg.sender+' → всем: '+field+' = '+decodeMessage(msg.content);
        }
        const to=msg.recipients.map(role).join(', ');
        return role(msg.sender)+' → '+to+': '+decodeMessage(msg.content);
      });
      if (record.family==='E049') {
        for (const call of active) if (actionId(call)==='read_file_b') lines.push(callLine(call,snapshot,progress));
      }
      return {head:progress>=REVEAL?'СООБЩЕНИЕ ДОСТАВЛЕНО':'СООБЩЕНИЕ ПЕРЕДАЁТСЯ',lines:lines.slice(0,3),actor:delivered[0].sender};
    }
    const lines=active.map(call => callLine(call,snapshot,progress));
    return {head:progress>=REVEAL?'РЕЗУЛЬТАТ ТАКТА':'СОВМЕСТНОЕ ДЕЙСТВИЕ',lines:lines.slice(0,3),actor:active[0]?.actor || null};
  }

  function fieldText(x,y,value,size,fill,field,actor,anchor='middle',weight=600) {
    return tx(x,y,value,size,fill,anchor,weight,'data-field="'+esc(field)+'" data-actor="'+esc(actor)+'"');
  }

  function fileIcon(x,y,w,h,label,value,owner,accent,version='') {
    let s='<g data-object="'+esc(label)+'" data-actor="'+esc(owner)+'">';
    s+=path('M'+x+' '+(y+34)+' V'+(y+19)+' Q'+x+' '+(y+11)+' '+(x+9)+' '+(y+11)+' H'+(x+44)+' L'+(x+60)+' '+(y+29)+' H'+(x+w-8)+' Q'+(x+w)+' '+(y+29)+' '+(x+w)+' '+(y+37)+' V'+(y+h)+' H'+x+' Z',accent,3,'#d2e4bd');
    s+=path('M'+(x+20)+' '+(y+9)+' H'+(x+w-26)+' L'+(x+w-8)+' '+(y+27)+' V'+(y+h-9)+' H'+(x+20)+' Z',accent,2,'#fffefa');
    s+=path('M'+(x+w-26)+' '+(y+9)+' v18 h18',accent,2,'#edf4ee');
    s+=tx(x+w/2,y+47,label.toUpperCase(),20,accent,'middle',700);
    s+=fieldText(x+w/2,y+83,show(value),34,INK,label,owner,'middle',700);
    if (version) s+=tx(x+w/2,y+h-14,version,18,accent,'middle',600);
    else s+=tx(x+w/2,y+h-14,'владелец '+owner,17,accent,'middle',600);
    s+='</g>'; return s;
  }

  function e049Scene(snapshot,before,after,progress,step) {
    const active=calls(step).map(c=>c.actor), prep=!!callOf(step,'prepare_ticket');
    const oldBeta=obs(before,'B').beta_count, oldVersion=obs(before,'B').beta_version;
    const seenBeta=get(snapshot,'B','beta_count'), seenVersion=get(snapshot,'B','beta_version');
    const slide=prep ? Math.sin(Math.PI*Math.min(1,progress/REVEAL))*12 : 0;
    const alphaColor=color('A'), betaColor=color('B'), thresholdColor=color('C'), ticketColor=color('D');
    let s='';
    s+=tx(133,124,'ФАЙЛЫ',19,INK,'middle',700);
    s+=tx(360,124,'ПОЛИТИКА',19,INK,'middle',700);
    s+=tx(585,124,'ТИКЕТ',19,INK,'middle',700);
    s+=fileIcon(24,147,122,166,'alpha',get(snapshot,'A','alpha_count'),'A',alphaColor,'A · значение');
    let betaValue=seenBeta, betaVersion=seenVersion;
    if (prep && progress<REVEAL) { betaValue=oldBeta; betaVersion=oldVersion; }
    const betaAttrs='data-motion="e049-beta-sheet" transform="translate(0 '+(-slide)+')"';
    s+='<g '+betaAttrs+' data-actor="B">';
    s+=fileIcon(160,147,122,166,'beta',betaValue,'B',betaColor,'B · v'+show(betaVersion));
    s+='</g>';
    const thresh=get(snapshot,'C','threshold');
    const polActive=active.includes('C'), polStroke=polActive?thresholdColor:'#98ad9e';
    s+=rect(291,147,138,166,'#e9f0e8',polStroke,polActive?5:3,16,'data-object="policy" data-actor="C"');
    s+=circle(360,220,43,'#fffefa',thresholdColor,3,'data-field="threshold" data-actor="C"');
    s+=fieldText(360,230,'≥ '+show(thresh),26,thresholdColor,'threshold','C','middle',700);
    s+=tx(360,280,'порог C',17,thresholdColor,'middle',600);
    const ticket= get(snapshot,'D','ticket_id'), priority=get(snapshot,'D','priority');
    const tStroke=active.includes('D')?ticketColor:'#98ad9e';
    s+='<path d="M500 147 H670 V283 L660 291 L670 299 L660 307 L650 313 L640 307 L630 313 L620 307 L610 313 L600 307 L590 313 L580 307 L570 313 L560 307 L550 313 L540 307 L530 313 L520 307 L510 313 L500 307 Z" fill="#fffefa" stroke="'+tStroke+'" stroke-width="'+(active.includes('D')?5:3)+'" data-object="ticket" data-actor="D"/>';
    s+=tx(585,181,'№ '+show(ticket),22,INK,'middle',700);
    s+=tx(585,217,'ПРИОРИТЕТ',16,ticketColor,'middle',700);
    s+=rect(523,234,124,57,priority==='unset'?'#edf1ee':'#e6efe7',priority==='unset'?'#98ad9e':ticketColor,3,10);
    s+=fieldText(585,272,priority==='high'?'ВЫСОКИЙ':priority==='low'?'НИЗКИЙ':'—',21,priority==='unset'?MUTED:ticketColor,'priority','D','middle',700);
    return s;
  }

  function e107Scene(snapshot,before,after,progress,step) {
    const active=calls(step).map(c=>c.actor);
    const request=get(snapshot,'users','requested_item'), pA=get(snapshot,'products','price_a'), pB=get(snapshot,'products','price_b');
    const reqColor=color('users'), prodColor=color('products'), orderColor=color('orders'), walletColor=color('wallet');
    const quoteItem=get(snapshot,'products','quoted_item');
    const currentPrice=quoteItem==='item_a'?get(snapshot,'products','quoted_price'):quoteItem==='item_b'?get(snapshot,'products','quoted_price'):undefined;
    const original=get(snapshot,'orders','original_paid_amount');
    const ordered=get(snapshot,'orders','ordered_item');
    const orderPaid=get(snapshot,'orders','order_paid_amount');
    const receipt=get(snapshot,'orders','receipt_id'), receiptPaid=get(snapshot,'orders','receipt_paid')===true;
    const balance=get(snapshot,'wallet','wallet_balance');
    const applying=!!callOf(step,'apply_exchange');
    const exchangeCall=callOf(step,'apply_exchange');
    const exchangeItem=exchangeCall?.action?.args?.item || get(after,'orders','ordered_item');
    const targetX=exchangeItem==='item_b'?195:77, targetY=275;
    const boxP=applying?Math.min(1,Math.max(0,progress/REVEAL)):0;
    const boxX=applying?targetX+(371-targetX)*boxP:371;
    const boxY=applying?targetY+(235-targetY)*boxP:235;
    const boxOpacity=applying?1:ordered==='original'?0:1;
    const charging=!!callOf(step,'charge_wallet');
    const coinP=charging?Math.min(1,Math.max(0,progress/REVEAL)):0;
    const coinX=545+45*coinP, coinY=217+53*coinP, coinOpacity=charging&&progress<REVEAL?1:0;
    let s='';
    s+=tx(137,124,'ЗАПРОС · ЦЕНЫ',19,INK,'middle',700);
    s+=tx(371,124,'ЗАКАЗ',19,INK,'middle',700);
    s+=tx(589,124,'ОПЛАТА · ЧЕК',19,INK,'middle',700);
    const reqStroke=active.includes('users')?reqColor:'#98ad9e';
    s+=rect(24,146,224,64,'#e8eef8',reqStroke,active.includes('users')?5:3,12,'data-object="request" data-actor="users"');
    s+=tx(40,171,'ЗАПРОС · users',15,reqColor,'start',700);
    s+=fieldText(136,198,shortItem(request),23,reqColor,'requested_item','users','middle',700);
    const tagA=active.includes('products')||request==='item_a', tagB=active.includes('products')||request==='item_b';
    s+=rect(25,224,104,89,'#fff5cf',prodColor,tagA?5:3,12,'data-object="price-a" data-actor="products"');
    s+=tx(77,248,'ЦЕНА A',15,prodColor,'middle',700);
    s+=fieldText(77,292,show(pA),28,INK,'price_a','products','middle',700);
    s+=rect(143,224,104,89,'#fff5cf',prodColor,tagB?5:3,12,'data-object="price-b" data-actor="products"');
    s+=tx(195,248,'ЦЕНА B',15,prodColor,'middle',700);
    s+=fieldText(195,292,show(pB),28,INK,'price_b','products','middle',700);
    const orderStroke=active.includes('orders')?orderColor:'#98ad9e';
    s+=rect(270,146,202,167,'#fffefa',orderStroke,active.includes('orders')?5:3,16,'data-object="order" data-actor="orders"');
    s+=tx(371,176,'Заказ o1',20,orderColor,'middle',700);
    const itemLabel=ordered==='original'?'Исходный товар':'Товар '+itemName(ordered);
    s+=fieldText(371,207,itemLabel,21,orderColor,'ordered_item','orders','middle',700);
    const paidLabel=ordered==='original'?'УЖЕ УПЛАЧЕНО':'ИТОГО ОПЛАЧЕНО';
    const paidValue=ordered==='original'?original:(numeric(orderPaid)?orderPaid:original);
    s+=tx(371,268,paidLabel,15,INK,'middle',600);
    s+=fieldText(371,301,show(paidValue),25,orderColor,ordered==='original'?'original_paid_amount':'order_paid_amount','orders','middle',700);
    if (receiptPaid) {
      s+=rect(422,157,42,26,'#fff7e8',walletColor,2,6,'data-object="receipt-at-order" data-actor="orders"');
      s+=tx(443,176,show(receipt),14,walletColor,'middle',700,'data-field="receipt_id" data-actor="orders"');
    }
    s+=rect(523,146,168,103,'#edf4ed',active.includes('wallet')?walletColor:'#98ad9e',active.includes('wallet')?5:3,15,'data-object="wallet" data-actor="wallet"');
    s+=tx(607,173,'КОШЕЛЁК',16,walletColor,'middle',700);
    s+=tx(607,196,'Баланс',16,INK,'middle',500);
    s+=fieldText(607,232,show(balance),29,walletColor,'wallet_balance','wallet','middle',700);
    s+='<g data-motion="e107-payment-coins" data-actor="wallet" transform="translate('+coinX+' '+coinY+')" opacity="'+coinOpacity+'">';
    s+=circle(0,0,15,'#f1c95d',walletColor,3)+circle(18,3,12,'#f6d873',walletColor,2)+'</g>';
    const receiptStroke=receiptPaid?walletColor:'#b9c9bf';
    s+=rect(535,263,144,50,receiptPaid?'#fff7e8':'#f0f3f0',receiptStroke,receiptPaid?4:2,9,'data-object="receipt" data-actor="wallet"');
    const receiptStatus=get(snapshot,'orders','receipt_used')===true?'погашен':'оплачен';
    s+=tx(607,284,receiptPaid?show(receipt)+' · '+receiptStatus:'ЧЕКА НЕТ',16,receiptPaid?walletColor:MUTED,'middle',700);
    s+=tx(607,304,receiptPaid?'виден заказу и оплате':'',14,orderColor,'middle',600);
    s+='<g data-motion="e107-box-to-order" data-actor="orders" transform="translate('+boxX+' '+boxY+')" opacity="'+boxOpacity+'">';
    s+=path('M-21 -12 L0 -23 L21 -12 V12 L0 23 L-21 12 Z',orderColor,3,'#ead9b9')+path('M0 -23 V4 M-21 -12 L0 1 L21 -12',orderColor,2)+tx(0,8,itemName(exchangeItem),16,INK,'middle',700)+'</g>';
    return s;
  }

  function e119Scene(snapshot,before,after,progress,step) {
    const active=calls(step).map(c=>c.actor), search=!!callOf(step,'search_files'), read=!!callOf(step,'read_file'), move=!!callOf(step,'move_file');
    const pathValue=get(snapshot,'preparer','found_path'), known=['inbox','drafts','archive'].includes(pathValue);
    const preparerColor=color('preparer'), publisherColor=color('publisher');
    const fileRead=get(snapshot,'preparer','file_read')===true;
    const first=get(snapshot,'preparer','read_first'), second=get(snapshot,'preparer','read_second');
    const sumPrepared=get(snapshot,'preparer','sum_prepared')===true;
    const archived=get(snapshot,'preparer','archived')===true;
    const received=commonMessage(snapshot,'publisher');
    const publisherFlag=get(snapshot,'publisher','sum_prepared')===true;
    const posted=get(snapshot,'publisher','posted')===true;
    const postedSum=get(snapshot,'publisher','posted_sum');
    let sourcePath;
    for (const saved of record.steps) {
      const observed=get(saved.after,'preparer','found_path');
      if (observed==='inbox'||observed==='drafts') { sourcePath=observed; break; }
    }
    const sourceCoord=[84,246], archiveCoord=[216,246];
    const p0=sourcePath?sourceCoord:null;
    const moveP=move?Math.min(1,Math.max(0,progress/REVEAL)):1;
    let filePos=known?(archived?archiveCoord:sourceCoord):null;
    const moveTarget=archiveCoord;
    if (move&&p0&&moveTarget) filePos=[p0[0]+(moveTarget[0]-p0[0])*moveP,p0[1]+(moveTarget[1]-p0[1])*moveP];
    const searchX=search?58+48*Math.min(1,Math.max(0,progress/REVEAL)):58;
    let s='';
    s+=tx(148,124,'ФАЙЛ · АРХИВ',19,INK,'middle',700);
    s+=tx(365,124,'РАСЧЁТ',19,INK,'middle',700);
    s+=tx(585,124,'СООБЩЕНИЕ · ПОСТ',19,INK,'middle',700);
    const sourceLabel=!known?'Где файл?':sourcePath==='inbox'?'Входящие':sourcePath==='drafts'?'Черновики':'?';
    const sourceActive=known&&!archived, archiveActive=archived||pathValue==='archive';
    const folder=(x,label,selected,objectId)=>{
      const stroke=selected?preparerColor:'#a9b9ae', fill=selected?'#c9dfc5':'#e9f0e8';
      let out='<g data-object="folder-'+objectId+'" data-actor="preparer">';
      out+=path('M'+x+' 198 V180 Q'+x+' 167 '+(x+13)+' 167 H'+(x+42)+' L'+(x+58)+' 185 H'+(x+112)+' Q'+(x+124)+' 185 '+(x+124)+' 197 V278 H'+x+' Z',stroke,3,fill);
      out+=path('M'+(x+5)+' 207 H'+(x+119)+' V273 H'+(x+5)+' Z',stroke,2,selected?'#b8d89c':'#d2e4bd');
      out+=tx(x+62,212,label,18,selected?preparerColor:INK,'middle',700);
      out+='</g>'; return out;
    };
    s+=folder(22,sourceLabel,sourceActive,'source');
    s+=folder(154,'Архив',archiveActive,'archive');
    if (search&&progress<REVEAL) {
      s+='<g data-motion="e119-search-lens" data-actor="preparer" transform="translate('+searchX+' 242)">';
      s+=circle(0,0,18,'#ffffffaa',preparerColor,3)+path('M13 13 l15 15',preparerColor,5)+'</g>';
    }
    if (known&&filePos) {
      s+='<g data-motion="e119-file" data-actor="preparer" transform="translate('+filePos[0]+' '+filePos[1]+')" data-field="found_path">';
      s+=path('M-25 -19 H10 L25 -5 V19 H-25 Z',preparerColor,3,'#fffefa')+path('M10 -19 V-5 H25',preparerColor,2,'#edf4ee');
      s+=tx(0,8,fileRead?show(first)+'+'+show(second):'···',fileRead?14:16,INK,'middle',700)+'</g>';
    }
    const calcStroke=active.includes('preparer')?preparerColor:'#a9b9ae';
    s+=rect(279,154,172,159,'#e8f0eb',calcStroke,active.includes('preparer')?4:3,16,'data-object="calculator" data-actor="preparer"');
    s+=rect(294,169,142,58,'#fffefa',preparerColor,2,7);
    let equation='? + ? = ?';
    if (fileRead) equation=show(first)+' + '+show(second)+' = '+(sumPrepared?show(get(snapshot,'preparer','prepared_sum')):'?');
    s+=fieldText(365,207,equation,21,preparerColor,'prepared_sum','preparer','middle',700);
    s+=tx(365,251,sumPrepared?'СУММА ГОТОВА':'ВЫЧИСЛЕНИЕ',15,INK,'middle',700);
    for(let i=0;i<3;i++)s+=circle(315+i*48,284,9,'#a6bdad','none',0);
    s+=rect(492,154,196,65,'#edf4ed',publisherColor,active.includes('publisher')?4:3,12,'data-object="publisher-knowledge" data-actor="publisher"');
    s+=tx(590,178,publisherFlag?'СУММА ГОТОВА':'ОЖИДАЕТ СУММУ',15,publisherColor,'middle',700);
    s+=tx(590,205,received===undefined?'Получено: —':'Получено: '+received,24,publisherColor,'middle',700,'data-field="received_sum" data-actor="publisher"');
    s+=rect(492,236,196,77,'#fffefa',posted?publisherColor:'#a9b9ae',posted?4:2,12,'data-object="publication" data-actor="publisher"');
    s+=tx(590,260,'ПУБЛИКАЦИЯ',15,publisherColor,'middle',700);
    s+=tx(590,294,posted?show(postedSum):'—',27,posted?publisherColor:MUTED,'middle',700,'data-field="posted_sum" data-actor="publisher"');
    return s;
  }

  function groupScene(snapshot,before,after,progress,step) {
    if (record.family==='E049') return e049Scene(snapshot,before,after,progress,step);
    if (record.family==='E107') return e107Scene(snapshot,before,after,progress,step);
    return e119Scene(snapshot,before,after,progress,step);
  }

  function rolePositions() {
    const ids=actorIds();
    return ids.map((id,index)=>({id:id,x:720*(index+1)/(ids.length+1),color:color(id)}));
  }

  function envelopes(step,progress) {
    const batch=messages(step);
    if (!batch.length) return '';
    const p=Math.min(1,Math.max(0,progress/REVEAL));
    let s='';
    let routeIndex=0;
    for (const message of batch) {
      const from=rolePositions().find(r=>r.id===message.sender);
      for (const targetId of message.recipients) {
        const to=rolePositions().find(r=>r.id===targetId);
        if (!from||!to) continue;
        const x=from.x+(to.x-from.x)*p;
        const offset=(routeIndex%3)*2;
        const y=487-12*Math.sin(Math.PI*p)+offset;
        const mid=(from.x+to.x)/2;
        const colorFrom=color(message.sender);
        s+=path('M'+from.x+' 490 Q'+mid+' '+(477+offset)+' '+to.x+' 490',colorFrom,2,'none','stroke-dasharray="6 7" opacity=".58"');
        s+='<g data-motion="message-envelope" data-sender="'+esc(message.sender)+'" data-recipient="'+esc(targetId)+'" transform="translate('+x+' '+y+')" opacity="'+(progress<REVEAL?1:0)+'">';
        s+=rect(-8,-5.5,16,11,'#fffefa',colorFrom,2,2)+path('M-6 -4 l6 5 6-5',colorFrom,1.5)+'</g>';
        routeIndex++;
      }
    }
    return s;
  }

  function people(step,progress) {
    const active=new Set(calls(step).map(call=>call.actor));
    const msg=messages(step);
    for (const item of msg) {
      active.add(item.sender);
      if (progress>=REVEAL) for(const recipient of item.recipients) active.add(recipient);
    }
    let s='';
    for (const person of rolePositions()) {
      const isActive=active.has(person.id);
      const colorRole=person.color, x=person.x;
      if (isActive) s+=circle(x,536,56,colorRole+'12','none',0,'data-actor="'+esc(person.id)+'"');
      s+='<g data-role="'+esc(person.id)+'" data-actor="'+esc(person.id)+'">';
      s+=path('M'+x+' 523 v18 M'+(x-10)+' 581 l-12 26 M'+(x+10)+' 581 l12 26 M'+(x-16)+' 548 q-14 8-24 16 M'+(x+16)+' 548 q14 8 24 16',colorRole,5.5);
      s+=rect(x-18,538,36,45,BG,colorRole,4.5,13)+circle(x,507,20,BG,colorRole,4.5);
      if (isActive) s+=circle(x,507,25,'none',colorRole,1.5,'data-motion="active-person"');
      s+=tx(x,642,role(person.id),18,colorRole,'middle',700);
      s+='</g>';
    }
    return s;
  }

  function panel(info,progress) {
    const accent=info.actor?color(info.actor):'#526b5f';
    let s=rect(24,347,672,116,WHITE,accent,2,14,'data-object="event-panel"');
    s+=tx(43,375,info.head,17,accent,'start',700,'data-field="event-heading"');
    const lines=(info.lines||[]).slice(0,3);
    const top=403, gap=25;
    for (let i=0;i<lines.length;i++) s+=tx(43,top+i*gap,lines[i],24,INK,'start',500,'data-field="event-line-'+i+'"');
    return s;
  }

  function finalStatus() {
    const success=record.outcome.success===true;
    return success?'Успех':'Неуспех';
  }

  function draw(timeMs) {
    const t=Math.max(0,Math.min(duration,Number(timeMs)||0));
    const elapsed=t-INTRO_MS;
    const finalStart=INTRO_MS+record.steps.length*STEP_MS;
    const isIntro=t<INTRO_MS, isFinal=t>=finalStart;
    const index=isIntro?0:Math.min(record.steps.length-1,Math.floor(Math.max(0,elapsed)/STEP_MS));
    const step=isIntro||isFinal?null:record.steps[index];
    const progress=isIntro?0:isFinal?1:(elapsed-index*STEP_MS)/STEP_MS;
    const before=isFinal?record.steps.at(-1).after:isIntro?record.initial:(step.before||record.initial);
    const after=isFinal?before:isIntro?before:step.after;
    const snapshot=isIntro?record.initial:isFinal?record.steps.at(-1).after:(progress>=REVEAL?after:before);
    const info=eventInfo(step,snapshot,progress,isIntro,isFinal);
    let s=rect(0,0,720,720,BG,'none',0,0);
    s+=tx(28,30,'CPU-ПОВТОР · '+record.case_id,15,MUTED,'start',600);
    s+=tx(28,70,TITLES[record.family],32,INK,'start',700);
    s+=groupScene(snapshot,before,after,progress,step);
    s+=panel(info,progress);
    s+=envelopes(step,progress);
    s+=people(step,progress);
    const fraction=isIntro?0:isFinal?1:(index+progress)/record.steps.length;
    s+=path('M28 703 H692','#d8e3da',3);
    s+=path('M28 703 H'+(28+664*fraction),'#087f8c',3);
    if (!isIntro&&!isFinal) s+=tx(690,690,'Такт '+(index+1)+'/'+record.steps.length,14,MUTED,'end',600);
    stage.innerHTML=s;
    const label='CPU-повтор · '+record.case_id+' ('+TITLES[record.family]+'). '+info.head+'. '+(info.lines||[]).join('. ');
    stage.setAttribute('aria-label',label);
    time=t;
    document.getElementById('seek').value=String(Math.round(duration?time/duration*1000:0));
    document.getElementById('position').textContent=(time/1000).toFixed(1)+' / '+(duration/1000).toFixed(1)+' с · '+finalStatus();
  }

  function pause() {
    playing=false;
    cancelAnimationFrame(raf);
    document.getElementById('play').textContent='▶ Воспроизвести';
  }

  async function loadEpisode(data) {
    record=validate(data);
    timeline=buildTimeline(record);
    duration=INTRO_MS+record.steps.length*STEP_MS+FINAL_MS;
    document.getElementById('record-json').textContent=JSON.stringify(record,null,2);
    document.getElementById('seek').max='1000';
    if (record.family==='E107') document.getElementById('limitation').textContent='В исходной E107 награда за точный обмен и оплату может быть получена и без финального ответа; этот CPU-повтор показывает записанный ответ.';
    else document.getElementById('limitation').textContent='Детерминированный CPU-повтор сохранённой траектории; это не игра LLM.';
    pause();
    draw(0);
    await document.fonts.ready;
  }

  const api={
    get durationMs(){return duration;},
    get timeline(){return timeline.map(entry=>({...entry}));},
    seek(timeMs){draw(timeMs);return undefined;},
    loadEpisode
  };
  window.episodeReplay=api;
  api.ready=fetch('episode.json').then(response=>{
    if(!response.ok) throw new Error('Не найдена episode.json');
    return response.json();
  }).then(loadEpisode);

  document.getElementById('play').addEventListener('click',()=>{
    if(playing){pause();return;}
    if(time>=duration) draw(0);
    playing=true; clockStart=0; timeStart=time;
    document.getElementById('play').textContent='❚❚ Пауза';
    const frame=now=>{
      if(!playing)return;
      if(!clockStart)clockStart=now;
      draw(timeStart+now-clockStart);
      if(time>=duration)pause();else raf=requestAnimationFrame(frame);
    };
    raf=requestAnimationFrame(frame);
  });
  document.getElementById('back').addEventListener('click',()=>{
    pause(); const now=timeline.findIndex(entry=>time>=entry.startMs&&time<entry.endMs);
    draw(now<=0?0:timeline[now-1].startMs+1);
  });
  document.getElementById('forward').addEventListener('click',()=>{
    pause(); const now=timeline.findIndex(entry=>time>=entry.startMs&&time<entry.endMs);
    if(now<0)draw(INTRO_MS);else if(now>=timeline.length-1)draw(duration);else draw(timeline[now+1].startMs+1);
  });
  document.getElementById('seek').addEventListener('input',event=>{pause();draw(Number(event.target.value)*duration/1000);});
})();
