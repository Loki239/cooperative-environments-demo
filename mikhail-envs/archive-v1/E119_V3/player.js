(() => {
  'use strict';

  const EXPORT = new URLSearchParams(location.search).has('export');
  if (EXPORT) document.documentElement.classList.add('export-mode');
  const $ = id => document.getElementById(id);
  const palette = ['#3266c9', '#087f8c', '#a96620', '#8556a8', '#ae4b6e', '#52744a'];
  const roles = {
    E049: {A:'A · файл alpha', B:'B · файл beta', C:'C · политика', D:'D · тикет'},
    E107: {users:'users · клиент', orders:'orders · заказ', products:'products · каталог', wallet:'wallet · кошелёк'},
    E119: {preparer:'preparer · файл и расчёт', publisher:'publisher · публикация'}
  };
  const objectives = {
    E049: 'Задача: подготовить тикет и один раз выбрать высокий приоритет, если alpha + beta достигают порога.',
    E107: 'Задача: выбрать запрошенный товар, списать точную доплату, применить чек и ответить клиенту.',
    E119: 'Задача: найти файл, прочитать два числа, вычислить сумму, архивировать файл и опубликовать сумму.'
  };
  const labels = {
    read_file_a:'A читает alpha',
    read_priority_policy:'C читает порог',
    prepare_ticket:'D готовит тикет: beta v2',
    read_file_b:'B читает beta v2',
    set_priority:'D ставит приоритет',
    read_profile:'users читает запрос',
    read_catalog:'products фиксирует цену',
    charge_wallet:'wallet списывает доплату',
    read_order:'orders проверяет заказ и чек',
    apply_exchange:'orders меняет товар',
    final_response:'users отвечает клиенту',
    search_files:'preparer ищет файл',
    read_file:'preparer читает два числа',
    calculate_sum:'preparer считает сумму',
    move_file:'preparer архивирует файл',
    post_tweet:'publisher публикует сумму',
    wait:'Ждёт в этом совместном такте'
  };
  const fieldLabels = {
    alpha_count:'alpha', alpha_version:'версия', beta_count:'beta', beta_version:'версия beta', threshold:'порог',
    ticket_id:'тикет', priority:'приоритет', requested_item:'запрос', user_order_id:'заказ', authorized_method:'оплата',
    ordered_item:'товар в заказе', order_paid_amount:'оплачено', original_paid_amount:'первоначальная оплата',
    order_status:'статус заказа', receipt_id:'чек', receipt_paid:'чек оплачен', receipt_used:'чек использован',
    price_a:'цена A', price_b:'цена B', quoted_item:'котировка', quoted_price:'цена котировки', required_amount:'доплата',
    wallet_balance:'баланс', found_path:'папка файла', read_first:'число 1', read_second:'число 2',
    prepared_sum:'точная сумма', sum_prepared:'сумма готова', archived:'в архиве', posted_sum:'опубликовано', posted:'публикация'
  };
  const obsFields = {
    E049: {A:['alpha_count','alpha_version'], B:['beta_count','beta_version'], C:['threshold'], D:['ticket_id','priority']},
    E107: {
      users:['requested_item','user_order_id','authorized_method','finalized'],
      orders:['order_id','ordered_item','order_paid_amount','receipt_id','receipt_paid','receipt_used','order_status'],
      products:['price_a','price_b','quoted_item','quoted_price','required_amount'],
      wallet:['wallet_balance','receipt_id','receipt_paid','receipt_used']
    },
    E119: {
      preparer:['found_path','read_first','read_second','prepared_sum','sum_prepared','archived'],
      publisher:['sum_prepared','posted_sum','posted']
    }
  };

  let record = null;
  let stepMs = 2200;
  const introMs = 2700;
  const finalMs = 2700;
  // Recorded state and inbox become visible together when envelopes arrive.
  const stateCommitProgress = .68;
  const messageStartProgress = .2;
  let durationMs = 0;
  let timer = null;

  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const actorId = actor => typeof actor === 'string' ? actor : actor?.id;
  const roleName = id => roles[record?.family]?.[id] || id;
  const actorList = () => (record?.actors || []).map(actorId);
  const actorColor = id => palette[Math.max(0, actorList().indexOf(id)) % palette.length];
  const rawState = snapshot => snapshot?.state || {};
  const observation = (snapshot, actor) => snapshot?.observations?.[actor]?.state || {};
  const get = (snapshot, actor, key) => Object.hasOwn(observation(snapshot, actor), key) ? observation(snapshot, actor)[key] : undefined;
  const show = value => value === undefined || value === null ? '?' : typeof value === 'boolean' ? (value ? 'да' : 'нет') : String(value);
  const inRange = (value, a, b) => a + (b - a) * Math.max(0, Math.min(1, value));
  const actionId = call => call?.action?.id || '';
  const calls = step => (step?.calls || []).filter(call => actionId(call) && actionId(call) !== 'wait');
  const flatCalls = step => (step?.calls || []).filter(call => actionId(call));

  function validate(data) {
    if (!data || data.format !== 'mikhail-replay-v1') throw new Error('Поддерживается формат mikhail-replay-v1.');
    if (!['E049','E107','E119'].includes(data.family)) throw new Error('Поддерживаются только E049, E107 и E119.');
    if (!/^E(049|107|119)_V[123]$/.test(data.case_id) || data.case_id.split('_')[0] !== data.family || data.variant !== data.case_id.split('_')[1]) {
      throw new Error('case_id, family и variant должны соответствовать друг другу.');
    }
    if (!Array.isArray(data.actors) || !Array.isArray(data.steps) || !data.steps.length || !data.initial) throw new Error('В записи отсутствуют actors, initial или steps.');
    const required = ['state','observations','chats'];
    for (const [label, snapshot] of [['initial',data.initial], ...data.steps.flatMap((step,i)=>[[`steps[${i}].before`,step.before],[`steps[${i}].after`,step.after]])]) {
      if (!snapshot || required.some(key => !snapshot[key] || typeof snapshot[key] !== 'object')) throw new Error(`${label} должен содержать state, observations и chats.`);
    }
    return data;
  }

  function worldText() {
    const state = record.world?.state || {};
    const bounds = key => {
      const field = state[key] || {};
      return Number.isFinite(field.min) && Number.isFinite(field.max) ? `${field.min}–${field.max}` : '?';
    };
    let ranges = '';
    if (record.family === 'E049') ranges = `Диапазоны: alpha ${bounds('alpha_count')} · beta ${bounds('beta_after_count')} · порог ${bounds('threshold')}`;
    if (record.family === 'E107') ranges = `Цены: A ${bounds('price_a')} · B ${bounds('price_b')}`;
    if (record.family === 'E119') ranges = `Слагаемые: ${bounds('first_amount')} + ${bounds('second_amount')} · горизонт ${record.world.horizon ?? '?'}`;
    return `${record.case_id} · ${record.episode_id} · ${ranges}`;
  }

  function observationDisplay(actor, key, snapshot) {
    const value = get(snapshot, actor, key);
    if (record.family === 'E049' && actor === 'B' && key === 'beta_count') {
      const version = get(snapshot, actor, 'beta_version');
      return `${show(value)} · v${show(version)}`;
    }
    if (record.family === 'E119') {
      if (actor === 'preparer' && key === 'found_path' && value === 'unknown') return '?';
      if (actor === 'preparer' && ['read_first','read_second'].includes(key) && !get(snapshot, actor, 'file_read')) return '?';
      if (actor === 'preparer' && key === 'prepared_sum' && get(snapshot, actor, 'sum_prepared') !== true) return '?';
      if (actor === 'publisher' && key === 'posted_sum' && get(snapshot, actor, 'posted') !== true) return '?';
      if (['prepared_sum','posted_sum','read_first','read_second'].includes(key) && Number(value) === 0) return '?';
    }
    if (record.family === 'E107' && ['receipt_id'].includes(key) && value === 'none') return 'нет';
    if (record.family === 'E107' && ['quoted_item'].includes(key) && value === 'none') return '?';
    return show(value);
  }

  function observationRows(snapshot) {
    return actorList().map(actor => {
      let text = '';
      if (record.family === 'E049') {
        if (actor === 'A') text = `alpha ${observationDisplay(actor,'alpha_count',snapshot)}`;
        if (actor === 'B') text = `beta ${observationDisplay(actor,'beta_count',snapshot)}`;
        if (actor === 'C') text = `порог ${observationDisplay(actor,'threshold',snapshot)}`;
        if (actor === 'D') text = `тикет ${observationDisplay(actor,'ticket_id',snapshot)} · ${observationDisplay(actor,'priority',snapshot)}`;
      }
      if (record.family === 'E107') {
        if (actor === 'users') text = `запрос ${observationDisplay(actor,'requested_item',snapshot)}`;
        if (actor === 'orders') {
          const receipt = observationDisplay(actor,'receipt_id',snapshot);
          text = `заказ ${observationDisplay(actor,'ordered_item',snapshot)} · ${receipt === 'нет' ? 'чека нет' : `чек ${receipt}`}`;
        }
        if (actor === 'products') text = `цены A ${observationDisplay(actor,'price_a',snapshot)} · B ${observationDisplay(actor,'price_b',snapshot)}`;
        if (actor === 'wallet') {
          const receipt = observationDisplay(actor,'receipt_id',snapshot);
          text = `баланс ${observationDisplay(actor,'wallet_balance',snapshot)} · ${receipt === 'нет' ? 'чека нет' : `чек ${receipt}`}`;
        }
      }
      if (record.family === 'E119' && actor === 'preparer') {
        const path = observationDisplay(actor,'found_path',snapshot);
        const fileRead = get(snapshot,actor,'file_read') === true;
        const ready = get(snapshot,actor,'sum_prepared') === true;
        text = `папка ${path} · числа ${fileRead?`${observationDisplay(actor,'read_first',snapshot)} + ${observationDisplay(actor,'read_second',snapshot)}`:'? + ?'} · сумма ${ready?observationDisplay(actor,'prepared_sum',snapshot):'?'}`;
      }
      if (record.family === 'E119' && actor === 'publisher') {
        const posted = get(snapshot,actor,'posted') === true;
        const received = sumFromChats(snapshot,actor);
        const exact = posted ? get(snapshot,actor,'posted_sum') : received?.value;
        const origin = posted ? 'публикация' : received ? `из чата ${roleName(received.sender)}` : 'ожидает сообщения';
        text = `sum_prepared ${observationDisplay(actor,'sum_prepared',snapshot)} · сумма ${exact === undefined ? '?' : `${show(exact)} (${origin})`}`;
      }
      return `<p class="observation-row" style="--actor-color:${actorColor(actor)}"><span class="observation-owner">${esc(roleName(actor))}</span><span class="observation-text">${esc(text)}</span></p>`;
    }).join('');
  }

  function sumFromChats(snapshot, recipient) {
    for (const channel of record.contract.channels || []) {
      if (!channel.members?.includes(recipient)) continue;
      const histories = snapshot?.chats?.[channel.id] || [];
      for (const history of histories) {
        for (const message of history.messages || []) {
          if (message.sender !== 'preparer') continue;
          const value = Number(message.content);
          if (Number.isFinite(value)) return {sender:message.sender,value,tick:history.tick};
        }
      }
    }
    return null;
  }

  function shortAction(call) {
    const id = actionId(call);
    return labels[id] || `${roleName(call.actor)}: ${id.replaceAll('_',' ')}`;
  }

  function messageSummary(deliveries) {
    const all = [];
    for (const delivery of deliveries || []) {
      const others = delivery.members.filter(actor => actor !== undefined);
      for (const message of delivery.messages || []) {
        const recipients = others.filter(actor => actor !== message.sender);
        let content = String(message.content ?? message.text ?? '?');
        try {
          const parsed = JSON.parse(content);
          if (parsed.tag === 'request') content = `запрос: ${parsed.item}`;
          else if (parsed.tag === 'quote') content = `котировка: ${parsed.item}, доплата ${parsed.amount}`;
          else if (parsed.tag === 'done') content = 'заказ выполнен';
        } catch { /* Keep the exact human-readable payload. */ }
        all.push({sender:message.sender, recipients, content, channel:delivery.channel, tick:delivery.tick, members:delivery.members});
      }
    }
    return all;
  }

  function captionFor(step, progress) {
    const delivered = progress >= .2 ? messageSummary(step?.deliveries) : [];
    if (delivered.length) {
      const body = delivered.map(item => {
        const content = item.content
          .replaceAll('item_a', 'товар A')
          .replaceAll('item_b', 'товар B')
          .replace('котировка:', 'котировка')
          .replace('запрос:', 'запрос');
        if (record.family === 'E049') return `${item.sender} ${content}`;
        if (record.family === 'E119') return `${roleName(item.sender)} → ${item.recipients.map(roleName).join(', ')}: ${content}`;
        return `${roleName(item.sender)}: ${content}`;
      }).join(' · ');
      if (record.family === 'E049') return `${callAction(step,'read_file_b') ? 'B читает beta · ' : ''}Общий чат всем: ${body}`;
      return body;
    }
    const current = calls(step);
    if (!current.length) return 'Состояние предметов сохраняется в этом такте.';
    return current.map(shortAction).join(' · ');
  }

  function callsSvg(activeTick) {
    const steps = record.steps;
    const width = 462, left = 20, right = 444, count = Math.max(1, steps.length);
    const x = tick => count === 1 ? (left+right)/2 : left + (right-left) * tick/(count-1);
    const actorRows = new Map(actorList().map((actor,i) => [actor, 29 + i * (104/Math.max(1,actorList().length-1))]));
    const nodes = [];
    steps.forEach((step,index) => {
      const active = activeTick !== null && Number(step.tick) === Number(activeTick);
      const tickX = x(index);
      const actions = flatCalls(step);
      if (actions.length === 0) return;
      actions.forEach((call,callIndex) => {
        const row = actorRows.get(call.actor) ?? 82;
        const y = row + (callIndex-(actions.length-1)/2)*8;
        const name = actionId(call) === 'wait' ? 'wait' : actionId(call).replaceAll('_',' ');
        nodes.push(`<g data-tick="${step.tick}" data-action="${esc(actionId(call))}" data-actor="${esc(call.actor)}"><circle cx="${tickX}" cy="${y}" r="${active?9:6}" fill="${actorColor(call.actor)}" stroke="${active?'#e4a734':'white'}" stroke-width="${active?4:2}"/><title>${esc(roleName(call.actor))}: ${esc(name)}</title></g>`);
      });
      nodes.push(`<text x="${tickX}" y="152" text-anchor="middle" font-size="12" font-weight="${active?700:400}" fill="${active?'#8a5c00':'#53665b'}">${index+1}</text>`);
    });
    return `<svg class="timeline-svg" viewBox="0 0 ${width} 160" role="img" aria-label="Записанные вызовы по совместным тактам"><path d="M${left} 143H${right}" stroke="#d7e1da" stroke-width="2"/>${nodes.join('')}</svg>`;
  }

  function callAction(step, ...ids) {
    return calls(step).some(call => ids.includes(actionId(call)));
  }

  function e049Scene(before, after, progress, step) {
    const reveal = progress >= stateCommitProgress ? after : before;
    const alpha = observationDisplay('A','alpha_count',reveal);
    const threshold = observationDisplay('C','threshold',reveal);
    const beta = observationDisplay('B','beta_count',reveal);
    const betaVersion = get(reveal,'B','beta_version');
    const betaPrepared = betaVersion === 2;
    const priority = get(reveal,'D','priority');
    const preparing = callAction(step,'prepare_ticket');
    const stamping = callAction(step,'set_priority');
    const prepP = preparing ? Math.max(0,Math.min(1,(progress-.12)/.76)) : (betaPrepared?1:0);
    const stampP = stamping ? Math.max(0,Math.min(1,(progress-.14)/.7)) : (priority && priority !== 'unset'?1:0);
    const oldY = betaVersion === 1 ? -330*prepP : -330;
    const newY = 292 - 292*prepP;
    const oldOpacity = betaVersion === 1 ? 1-prepP : 0;
    const newOpacity = betaPrepared ? 1 : prepP;
    const stampY = stamping ? (stampP < .5 ? inRange(stampP/.5,-165,85) : inRange((stampP-.5)/.5,85,-165)) : -165;
    const selected = priority && priority !== 'unset' ? String(priority).toUpperCase() : '?';
    return `<svg class="objects-svg" viewBox="0 0 760 590" role="img" aria-label="Тикет с alpha, beta и карточкой порога">
      <defs><filter id="shadow"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#274234" flood-opacity=".16"/></filter><linearGradient id="paper" x2="0" y2="1"><stop stop-color="#fffef8"/><stop offset="1" stop-color="#f3efd9"/></linearGradient></defs>
      <path d="M22 467H738" stroke="#d9e3dc" stroke-width="3"/>
      <g transform="translate(34 152)" filter="url(#shadow)"><rect width="150" height="254" rx="13" fill="#dce8f8" stroke="#7197d5" stroke-width="3"/><rect x="12" y="14" width="126" height="42" rx="7" fill="#fff"/><text x="75" y="43" text-anchor="middle" font-size="25" font-weight="700" fill="#315ca8">ALPHA</text><path d="M25 86H126M25 108H119M25 130H129" stroke="#8da9d1" stroke-width="4" stroke-linecap="round"/><text x="75" y="198" text-anchor="middle" font-size="20" fill="#304968">A: ${esc(alpha)}</text><text x="75" y="231" text-anchor="middle" font-size="17" fill="#506a8c">версия 1</text><path d="M19 266h112" stroke="#3266c9" stroke-width="7" stroke-linecap="round"/></g>
      <g transform="translate(214 152)" filter="url(#shadow)"><rect width="150" height="254" rx="13" fill="#fff4df" stroke="#d7a24e" stroke-width="3"/><rect x="12" y="14" width="126" height="42" rx="7" fill="#fff"/><text x="75" y="43" text-anchor="middle" font-size="22" font-weight="700" fill="#a16a1f">ПОЛИТИКА</text><path d="M29 91H123M29 114H119M29 137H130" stroke="#c6a674" stroke-width="4" stroke-linecap="round"/><circle cx="75" cy="188" r="37" fill="#fff" stroke="#d7a24e" stroke-width="3"/><text x="75" y="195" text-anchor="middle" font-size="22" font-weight="700" fill="#865516">≥ ${esc(threshold)}</text><text x="75" y="237" text-anchor="middle" font-size="20" fill="#735a3a">C: ${esc(threshold)}</text></g>
      <g data-motion="beta-sheet" transform="translate(0 ${oldY})" opacity="${oldOpacity}" filter="url(#shadow)"><rect x="399" y="152" width="150" height="254" rx="13" fill="#e2f2ef" stroke="#58a89b" stroke-width="3"/><rect x="411" y="166" width="126" height="42" rx="7" fill="#fff"/><text x="474" y="195" text-anchor="middle" font-size="24" font-weight="700" fill="#177668">BETA v1</text><text x="474" y="270" text-anchor="middle" font-size="20" fill="#385f58">B: ${betaVersion === 1 ? esc(beta) : '?'}${betaVersion === 1 ? '' : ' · устарело'}</text><path d="M420 314H528M420 340H528" stroke="#9dbfba" stroke-width="4" stroke-linecap="round"/></g>
      <g data-motion="beta-v2" transform="translate(0 ${newY})" opacity="${newOpacity}" filter="url(#shadow)"><rect x="399" y="152" width="150" height="254" rx="13" fill="#e2f2ef" stroke="#168e7f" stroke-width="3"/><rect x="411" y="166" width="126" height="42" rx="7" fill="#fff"/><text x="474" y="195" text-anchor="middle" font-size="24" font-weight="700" fill="#177668">BETA v2</text><path d="M420 238H528M420 266H516M420 294H528" stroke="#8dbdb5" stroke-width="4" stroke-linecap="round"/><text x="474" y="356" text-anchor="middle" font-size="21" fill="#285b53">B: ${betaPrepared ? esc(beta) : '?'}</text></g>
      <g transform="translate(580 152)" filter="url(#shadow)"><path d="M10 0H142V253L129 267L115 253L101 267L87 253L73 267L59 253L45 267L31 253L17 267L10 253Z" fill="url(#paper)" stroke="#8b8b73" stroke-width="3"/><rect x="25" y="20" width="104" height="40" rx="6" fill="#fff" stroke="#b4b6a7"/><text x="77" y="47" text-anchor="middle" font-size="20" font-weight="700" fill="#526157">ТИКЕТ</text><text x="77" y="105" text-anchor="middle" font-size="22" fill="#4e5e54">№ ${esc(show(get(reveal,'D','ticket_id')))}</text><rect x="35" y="136" width="84" height="68" rx="10" fill="#fff" stroke="#8eaa96" stroke-width="3"/><text x="77" y="179" text-anchor="middle" font-size="25" font-weight="700" fill="#365f45">${esc(selected)}</text><text x="77" y="235" text-anchor="middle" font-size="17" fill="#526157">D: приоритет</text></g>
      <g data-motion="priority-stamp" transform="translate(0 ${stampY}) rotate(${-16+16*stampP} 638 270)"><rect x="600" y="80" width="76" height="63" rx="10" fill="#f0d7dc" stroke="#ae4b6e" stroke-width="4"/><path d="M638 143V263" stroke="#ae4b6e" stroke-width="14" stroke-linecap="round"/><rect x="607" y="246" width="62" height="22" rx="5" fill="#ae4b6e"/></g>
      <text x="110" y="447" text-anchor="middle" font-size="19" font-weight="700" fill="#3266c9">Файл alpha</text><text x="289" y="447" text-anchor="middle" font-size="19" font-weight="700" fill="#a96620">Политика порога</text><text x="474" y="447" text-anchor="middle" font-size="19" font-weight="700" fill="#087f8c">Файл beta</text><text x="657" y="447" text-anchor="middle" font-size="19" font-weight="700" fill="#8556a8">Тикет D</text>
      <text x="34" y="514" font-size="18" fill="#5a6c61">A: alpha и C: порог доступны с начала; B получает beta v2 сразу после подготовки.</text>
      <text x="34" y="546" font-size="17" fill="#728178">Чтения отмечают действие роли, а не момент раскрытия уже доступного значения.</text>
    </svg>`;
  }

  function e107Scene(before, after, progress, step) {
    const reveal = progress >= stateCommitProgress ? after : before;
    const item = get(reveal,'users','requested_item');
    const itemCode = item === 'item_a' ? 'A' : item === 'item_b' ? 'B' : '?';
    const selectedPrice = item === 'item_a' ? get(reveal,'products','price_a') : item === 'item_b' ? get(reveal,'products','price_b') : undefined;
    const quoted = get(reveal,'products','quoted_price');
    const price = selectedPrice ?? (Number(quoted) > 0 ? quoted : undefined);
    const charged = callAction(step,'charge_wallet');
    const exchange = callAction(step,'apply_exchange');
    const chargeCall = calls(step).find(call => actionId(call) === 'charge_wallet');
    const exchangeCall = calls(step).find(call => actionId(call) === 'apply_exchange');
    const amount = chargeCall?.action?.args?.amount;
    const chargeP = charged ? Math.max(0,Math.min(1,(progress-.12)/.72)) : (get(reveal,'wallet','receipt_paid')===true?1:0);
    const oldItem = get(before,'orders','ordered_item');
    const newItem = get(reveal,'orders','ordered_item');
    const exchangeItem = exchangeCall?.action?.args?.item || get(reveal,'orders','planned_item') || item;
    const completedExchange = newItem && newItem !== 'original';
    const exchangeP = exchange ? Math.max(0,Math.min(1,(progress-.12)/.72)) : (completedExchange?1:0);
    const tokenStartX = exchangeItem === 'item_b' ? 442 : 282;
    const tokenX = exchange ? inRange(exchangeP,tokenStartX,456) : completedExchange ? 456 : tokenStartX;
    const tokenY = exchange ? inRange(exchangeP,338,449) : completedExchange ? 449 : 338;
    const tokenOpacity = exchange ? Math.min(1,Math.max(0,(progress-.08)*6)) : completedExchange ? 1 : 0;
    const coinX = charged ? inRange(chargeP,536,640) : 536;
    const coinY = charged ? inRange(chargeP,300,384) : 300;
    const coinOpacity = charged ? Math.max(0,1-Math.max(0,(chargeP-.78)/.22)) : 0;
    const walletValue = get(reveal,'wallet','wallet_balance');
    const receipt = get(reveal,'wallet','receipt_id');
    const used = get(reveal,'orders','receipt_used') === true || get(reveal,'wallet','receipt_used') === true;
    const boxLabel = newItem && newItem !== 'original' ? newItem.replace('item_','товар ') : oldItem === 'original' ? 'исходный товар' : '?';
    const usersColor = actorColor('users'), ordersColor = actorColor('orders'), productsColor = actorColor('products'), walletColor = actorColor('wallet');
    return `<svg class="objects-svg" viewBox="0 0 760 590" role="img" aria-label="Карточка запроса, коробки товара, кошелёк, чек и заказ">
      <defs><filter id="shadow"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#274234" flood-opacity=".16"/></filter><linearGradient id="box" x2="0" y2="1"><stop stop-color="#fffdf5"/><stop offset="1" stop-color="#ead9b9"/></linearGradient></defs>
      <path d="M20 475H740" stroke="#d9e3dc" stroke-width="3"/>
      <g transform="translate(30 155)" filter="url(#shadow)"><rect width="159" height="198" rx="14" fill="#e7edf8" stroke="${usersColor}" stroke-width="5"/><path d="M0 49H159" stroke="${usersColor}" stroke-width="2"/><text x="80" y="34" text-anchor="middle" font-size="21" font-weight="700" fill="${usersColor}">ЗАПРОС users</text><text x="80" y="105" text-anchor="middle" font-size="25" fill="#334b74">${esc(itemCode)}</text><text x="80" y="144" text-anchor="middle" font-size="17" fill="#566d95">${esc(show(item))}</text><text x="80" y="178" text-anchor="middle" font-size="16" fill="#566d95">товар нужен клиенту</text></g>
      <g filter="url(#shadow)"><path d="M218 214L282 178L346 214V334L282 369L218 334Z" fill="url(#box)" stroke="${productsColor}" stroke-width="4"/><path d="M282 178V298L218 334M282 298L346 334M249 196L313 232" fill="none" stroke="#bf9c65" stroke-width="3"/><rect x="253" y="257" width="58" height="38" rx="6" fill="#fff" stroke="${productsColor}" stroke-width="2"/><text x="282" y="283" text-anchor="middle" font-size="20" font-weight="700" fill="#805b2b">A</text></g>
      <g filter="url(#shadow)"><path d="M377 214L442 178L507 214V334L442 369L377 334Z" fill="url(#box)" stroke="${productsColor}" stroke-width="4"/><path d="M442 178V298L377 334M442 298L507 334M410 196L475 232" fill="none" stroke="#bf9c65" stroke-width="3"/><rect x="413" y="257" width="58" height="38" rx="6" fill="#fff" stroke="${productsColor}" stroke-width="2"/><text x="442" y="283" text-anchor="middle" font-size="20" font-weight="700" fill="#805b2b">B</text></g>
      <g filter="url(#shadow)"><rect x="237" y="130" width="116" height="54" rx="10" fill="#fff5cf" stroke="${productsColor}" stroke-width="4"/><text x="295" y="153" text-anchor="middle" font-size="15" font-weight="700" fill="${productsColor}">products · цена A</text><text x="295" y="175" text-anchor="middle" font-size="22" font-weight="700" fill="#604611">${esc(show(get(reveal,'products','price_a')))}</text><rect x="396" y="130" width="116" height="54" rx="10" fill="#fff5cf" stroke="${productsColor}" stroke-width="4"/><text x="454" y="153" text-anchor="middle" font-size="15" font-weight="700" fill="${productsColor}">products · цена B</text><text x="454" y="175" text-anchor="middle" font-size="22" font-weight="700" fill="#604611">${esc(show(get(reveal,'products','price_b')))}</text></g>
      <g transform="translate(564 157)" filter="url(#shadow)"><rect width="165" height="178" rx="17" fill="#ece3f3" stroke="${walletColor}" stroke-width="5"/><rect x="14" y="15" width="137" height="42" rx="9" fill="#fff" stroke="${walletColor}" stroke-width="2"/><text x="82" y="43" text-anchor="middle" font-size="20" font-weight="700" fill="${walletColor}">WALLET</text><text x="82" y="93" text-anchor="middle" font-size="17" fill="#5a4b67">баланс wallet</text><text x="82" y="126" text-anchor="middle" font-size="25" font-weight="700" fill="${walletColor}">${esc(show(walletValue))}</text><path d="M24 148H141" stroke="${walletColor}" stroke-width="4" stroke-linecap="round"/></g>
      <g data-motion="payment-coins" transform="translate(${coinX} ${coinY})" opacity="${coinOpacity}"><circle cx="0" cy="0" r="23" fill="#f1c95d" stroke="${walletColor}" stroke-width="4"/><circle cx="0" cy="0" r="14" fill="none" stroke="#d69b24" stroke-width="2"/><text x="0" y="8" text-anchor="middle" font-size="22" font-weight="700" fill="#835810">−</text><circle cx="30" cy="4" r="18" fill="#f6d873" stroke="${walletColor}" stroke-width="3"/></g>
      <g transform="translate(548 360)" filter="url(#shadow)"><path d="M0 0H178V116L166 128L151 116L136 128L121 116L106 128L91 116L76 128L61 116L46 128L31 116L16 128L0 116Z" fill="#fff" stroke="${ordersColor}" stroke-width="3"/><path d="M0 124H178" stroke="${walletColor}" stroke-width="5"/><text x="89" y="30" text-anchor="middle" font-size="18" font-weight="700" fill="${ordersColor}">ЧЕК wallet / orders</text><path d="M24 48H154M24 65H142" stroke="#9bad9e" stroke-width="3"/><text x="89" y="99" text-anchor="middle" font-size="19" font-weight="700" fill="${used?'#a44747':'#28704e'}">${receipt && receipt!=='none'?`${esc(receipt)} · ${used?'погашен':'оплачен'}`:'чека пока нет'}</text></g>
      <g transform="translate(217 404)" filter="url(#shadow)"><rect width="290" height="98" rx="12" fill="#f8fbf8" stroke="${ordersColor}" stroke-width="5"/><rect x="14" y="13" width="112" height="30" rx="5" fill="#e7f0e9"/><text x="70" y="34" text-anchor="middle" font-size="17" font-weight="700" fill="${ordersColor}">ЗАКАЗ o1</text><text x="153" y="39" font-size="17" fill="#344d3d">${esc(boxLabel)}</text><text x="20" y="75" font-size="18" fill="#5d7064">orders: ${esc(show(get(reveal,'orders','order_status')))}</text><text x="205" y="75" font-size="17" fill="#5d7064">товар</text></g>
      <g data-motion="replacement-box" transform="translate(${tokenX} ${tokenY})" opacity="${tokenOpacity}" filter="url(#shadow)"><path d="M-23 -17L0 -29L23 -17V18L0 30L-23 18Z" fill="url(#box)" stroke="${productsColor}" stroke-width="4"/><path d="M0 -29V7L-23 18M0 7L23 18M-12 -23L12 -11" fill="none" stroke="#bf9c65" stroke-width="2.5"/><text x="0" y="6" text-anchor="middle" font-size="15" font-weight="700" fill="#805b2b">${itemCode}</text></g>
      <path d="M588 364L483 340" stroke="#a96620" stroke-width="4" stroke-dasharray="7 6" opacity=".55"/>
      <text x="26" y="545" font-size="17" fill="#5a6c61">Запрос и цены видны владельцам сразу; чтение не изображено как раскрытие.</text>
      <text x="26" y="571" font-size="17" fill="#5a6c61">После списания чек одновременно доступен wallet и orders; в чат он не отправляется.</text>
      ${amount !== undefined && charged ? `<text x="541" y="530" font-size="18" font-weight="700" fill="#895e14">Списано по вызову: ${esc(amount)}</text>` : ''}
    </svg>`;
  }

  function e119Scene(before, after, progress, step) {
    const reveal = progress >= stateCommitProgress ? after : before;
    const path = get(reveal,'preparer','found_path');
    const knownPath = ['inbox','drafts','archive'].includes(path);
    const archived = get(reveal,'preparer','archived') === true;
    const isRead = get(reveal,'preparer','file_read') === true;
    const ready = get(reveal,'preparer','sum_prepared') === true;
    const posted = get(reveal,'publisher','posted') === true;
    const folderPoint = location => ({inbox:[126,296],drafts:[335,296],archive:[603,296]})[location] || null;
    const search = callAction(step,'search_files');
    const read = callAction(step,'read_file');
    const calculate = callAction(step,'calculate_sum');
    const move = callAction(step,'move_file');
    const post = callAction(step,'post_tweet');
    const searchP = search ? Math.max(0,Math.min(1,(progress-.15)/.62)) : 1;
    const readP = read ? Math.max(0,Math.min(1,(progress-.14)/.72)) : (isRead?1:0);
    const calcP = calculate ? Math.max(0,Math.min(1,(progress-.14)/.72)) : (ready?1:0);
    const moveP = move ? Math.max(0,Math.min(1,(progress-.14)/.72)) : (archived?1:0);
    const postP = post ? Math.max(0,Math.min(1,(progress-.14)/.72)) : (posted?1:0);
    const beforePath = get(before,'preparer','found_path');
    const afterPath = get(after,'preparer','found_path');
    const basePoint = folderPoint(beforePath);
    const currentPoint = folderPoint(path);
    const deskPoint = [212,366];
    let filePoint = null;
    if (search) {
      if (progress >= stateCommitProgress && currentPoint) filePoint = currentPoint;
    } else if (read && basePoint) {
      filePoint = [inRange(readP,basePoint[0],deskPoint[0]),inRange(readP,basePoint[1],deskPoint[1])];
    } else if (move) {
      const source = get(before,'preparer','file_read') ? deskPoint : basePoint;
      if (source) filePoint = [inRange(moveP,source[0],603),inRange(moveP,source[1],296)];
    } else if (archived) {
      filePoint = folderPoint('archive');
    } else if (isRead) {
      filePoint = deskPoint;
    } else if (currentPoint) {
      filePoint = currentPoint;
    }
    const first = isRead ? get(reveal,'preparer','read_first') : undefined;
    const second = isRead ? get(reveal,'preparer','read_second') : undefined;
    const sum = ready ? get(reveal,'preparer','prepared_sum') : undefined;
    const publication = posted ? get(reveal,'publisher','posted_sum') : undefined;
    const sheetVisible = Boolean(filePoint) && (!search || progress >= stateCommitProgress);
    const lensX = search ? 96 + 320*searchP : 0;
    const prepColor = actorColor('preparer'), publishColor = actorColor('publisher');
    const paperScale = read ? inRange(readP,.86,1.08) : isRead ? 1.08 : .86;
    const paperMarkup = sheetVisible ? `<g data-motion="file-card" transform="translate(${filePoint[0]} ${filePoint[1]}) scale(${paperScale})" filter="url(#shadow)"><path d="M-59 -43H38L59 -22V43H-59Z" fill="#fffdf6" stroke="${prepColor}" stroke-width="3"/><path d="M38 -43V-22H59M-42 -12H39" stroke="#9aac9f" stroke-width="3"/>${isRead?`<text x="0" y="7" text-anchor="middle" font-size="18" font-weight="700" fill="${prepColor}">${esc(show(first))} + ${esc(show(second))}</text><text x="0" y="31" text-anchor="middle" font-size="13" fill="${prepColor}">preparer</text>`:'<text x="0" y="23" text-anchor="middle" font-size="17" font-weight="700" fill="#607369">файл</text>'}</g>` : '';
    const lensMarkup = search ? `<g data-motion="search-lens" transform="translate(${lensX} 310)"><circle cx="0" cy="0" r="32" fill="#fff" fill-opacity=".45" stroke="${prepColor}" stroke-width="5"/><path d="M23 23L54 54" stroke="${prepColor}" stroke-width="8" stroke-linecap="round"/><text x="0" y="6" text-anchor="middle" font-size="17" font-weight="700" fill="${prepColor}">?</text></g>` : '';
    return `<svg class="objects-svg" viewBox="0 0 760 590" role="img" aria-label="Inbox, drafts, файл, калькулятор, архив и карточка публикации">
      <defs><filter id="shadow"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#274234" flood-opacity=".16"/></filter><linearGradient id="folder" x2="0" y2="1"><stop stop-color="#f9e9bd"/><stop offset="1" stop-color="#e8cb81"/></linearGradient></defs>
      <path d="M20 466H740" stroke="#d9e3dc" stroke-width="3"/>
      <g transform="translate(35 196)" filter="url(#shadow)"><path d="M0 28Q0 10 18 10H75L97 30H167Q182 30 182 48V214H0Z" fill="url(#folder)" stroke="${prepColor}" stroke-width="4"/><path d="M0 68H182" stroke="${prepColor}" stroke-width="3"/><text x="91" y="109" text-anchor="middle" font-size="24" font-weight="700" fill="${prepColor}">INBOX</text><text x="91" y="146" text-anchor="middle" font-size="17" fill="#796b49">входящая папка</text><path d="M31 176H151" stroke="${prepColor}" stroke-width="4" stroke-linecap="round"/></g>
      <g transform="translate(244 196)" filter="url(#shadow)"><path d="M0 28Q0 10 18 10H75L97 30H167Q182 30 182 48V214H0Z" fill="#dce9fa" stroke="${prepColor}" stroke-width="4"/><path d="M0 68H182" stroke="${prepColor}" stroke-width="3"/><text x="91" y="109" text-anchor="middle" font-size="24" font-weight="700" fill="${prepColor}">DRAFTS</text><text x="91" y="146" text-anchor="middle" font-size="17" fill="#586e90">черновики</text><path d="M31 176H151" stroke="${prepColor}" stroke-width="4" stroke-linecap="round"/></g>
      <g transform="translate(512 196)" filter="url(#shadow)"><path d="M0 28Q0 10 18 10H75L97 30H167Q182 30 182 48V214H0Z" fill="#e1eee0" stroke="${prepColor}" stroke-width="4"/><path d="M0 68H182" stroke="${prepColor}" stroke-width="3"/><text x="91" y="109" text-anchor="middle" font-size="24" font-weight="700" fill="${prepColor}">АРХИВ</text><text x="91" y="146" text-anchor="middle" font-size="17" fill="#627963">перемещённый файл</text><path d="M31 176H151" stroke="${prepColor}" stroke-width="4" stroke-linecap="round"/></g>
      ${paperMarkup}
      ${lensMarkup}
      <g data-motion="sum-calculator" transform="translate(391 346) rotate(${-4+4*calcP} 0 0)" filter="url(#shadow)"><rect x="-61" y="0" width="122" height="152" rx="13" fill="#dbe8df" stroke="${prepColor}" stroke-width="4"/><rect x="-45" y="16" width="90" height="35" rx="5" fill="#fff" stroke="${prepColor}" stroke-width="2"/><text x="0" y="41" text-anchor="middle" font-size="21" font-weight="700" fill="${prepColor}">${ready?esc(show(sum)):'?'}</text><text x="0" y="68" text-anchor="middle" font-size="13" fill="${prepColor}">preparer</text><g fill="#89a892"><circle cx="-31" cy="91" r="10"/><circle cx="0" cy="91" r="10"/><circle cx="31" cy="91" r="10"/><circle cx="-31" cy="126" r="10"/><circle cx="0" cy="126" r="10"/><circle cx="31" cy="126" r="10"/></g></g>
      <g data-motion="published-card" transform="translate(650 ${inRange(postP,365,301)})" filter="url(#shadow)"><rect x="-78" y="-6" width="136" height="122" rx="12" fill="#fff" stroke="${publishColor}" stroke-width="4"/><rect x="-62" y="9" width="106" height="24" rx="5" fill="#e6f1e7" stroke="${publishColor}" stroke-width="1"/><text x="-9" y="27" text-anchor="middle" font-size="16" font-weight="700" fill="${publishColor}">ПУБЛИКАЦИЯ</text><text x="-9" y="75" text-anchor="middle" font-size="28" font-weight="700" fill="${publishColor}">${posted?esc(show(publication)):'?'}</text><text x="-9" y="102" text-anchor="middle" font-size="14" fill="${publishColor}">publisher</text></g>
      <text x="126" y="447" text-anchor="middle" font-size="18" font-weight="700" fill="#a96620">Папки поиска</text><text x="28" y="518" font-size="17" fill="#4d6956">sum_prepared: ${esc(show(get(reveal,'publisher','sum_prepared')))} — общий флаг; поле prepared_sum приватно preparer.</text>
      <text x="28" y="542" font-size="17" fill="#4d6956">Publisher получает точное число сообщением.</text>
      <text x="28" y="570" font-size="16" fill="#66766c">До search_files путь скрыт; числа появляются после read_file.</text>
    </svg>`;
  }

  function scene(before, after, progress, step) {
    if (record.family === 'E049') return e049Scene(before,after,progress,step);
    if (record.family === 'E107') return e107Scene(before,after,progress,step);
    return e119Scene(before,after,progress,step);
  }

  function communicationEvents(step) {
    const events = [];
    for (const delivery of step?.deliveries || []) {
      for (const message of delivery.messages || []) {
        if (typeof message.sender !== 'string') continue;
        events.push({tick:delivery.tick,sender:message.sender,recipients:delivery.members.filter(actor=>actor!==message.sender),channel:delivery.members.length>2?'Общий чат':delivery.members.join(' ↔ '),text:String(message.content??message.text??'?')});
      }
    }
    return events;
  }

  function updateEnvelopes(progress) {
    const root = $('team').querySelector('.comm-diagram svg');
    if (!root) return;
    const routes = [...root.querySelectorAll('.comm-route')];
    for (const envelope of root.querySelectorAll('.comm-envelope')) {
      const route = routes.find(path => path.dataset.sender === envelope.dataset.sender && path.dataset.recipient === envelope.dataset.recipient);
      if (!route) continue;
      const point = route.getPointAtLength(route.getTotalLength()*Math.max(0,Math.min(1,progress)));
      envelope.style.animation = 'none';
      envelope.style.offsetPath = 'none';
      envelope.style.transform = `translate(${point.x}px, ${point.y}px)`;
    }
  }

  function update(timeMs) {
    const clamped = Math.max(0, Math.min(durationMs, Number(timeMs)||0));
    const elapsed = clamped-introMs;
    const isIntro = clamped < introMs;
    const isFinal = elapsed >= record.steps.length*stepMs;
    const index = isIntro ? 0 : Math.min(record.steps.length-1,Math.floor(Math.max(0,elapsed)/stepMs));
    const local = isIntro ? 0 : isFinal ? 1 : (elapsed-index*stepMs)/stepMs;
    const step = isIntro || isFinal ? null : record.steps[index];
    const before = isFinal ? record.steps.at(-1).after : isIntro ? record.initial : (step?.before || record.initial);
    const after = isFinal ? before : (step?.after || before);
    const snapshot = isFinal || isIntro || local >= stateCommitProgress ? after : before;
    const progress = isIntro ? 0 : isFinal ? 1 : local;

    $('env-id').textContent = '';
    $('title').textContent = `${record.family} (${record.title})`;
    $('variant').textContent = record.variant;
    $('objective').textContent = objectives[record.family];
    $('case-meta').textContent = worldText();
    $('caption').textContent = isIntro ? 'Начальное состояние · показания подписаны по владельцам' : captionFor(step, progress);
    $('team').innerHTML = window.CommunicationScene.render(communicationEvents(isFinal ? null : step), {
      actors:actorList(), channels:record.contract.channels||[], full:true,
      name:roleName, color:actorColor, empty:'Сообщений в этом такте нет.'
    });
    updateEnvelopes((progress-messageStartProgress)/(stateCommitProgress-messageStartProgress));
    $('action-timeline').innerHTML = callsSvg(isIntro ? null : isFinal ? record.steps.at(-1).tick : step.tick);
    $('observations').innerHTML = observationRows(snapshot);
    $('objects').innerHTML = scene(before,after,progress,step);
    $('joint-tick').textContent = isIntro ? 'До первого такта' : isFinal ? `Запись завершена · ${record.outcome.ticks} тактов` : `Совместный такт ${Number(step.tick)+1}`;
    const outcome = record.outcome;
    const status = outcome.success === true ? 'Успех' : outcome.success === false ? 'Неуспех' : '?';
    const reward = Object.values(outcome.rewards||{}).map(show).join(' · ');
    const pillClass = outcome.success === false ? 'outcome-pill failed' : 'outcome-pill';
    $('actual-outcome').innerHTML = isFinal ? `<span class="${pillClass}">${status}${reward?` · награда ${esc(reward)}`:''}</span>` : '';
    $('time').textContent = isIntro ? 'до начала' : `${isFinal ? record.steps.length : index+1}/${record.steps.length}`;
    $('seek').value = String(Math.round(clamped/durationMs*1000));
    if (isFinal) $('caption').textContent = `Финальное состояние по записи · ${status}${reward?` · награда ${reward}`:''}`;
  }

  function loadEpisode(data) {
    record = validate(data);
    durationMs = introMs + record.steps.length*stepMs + finalMs;
    $('record-json').textContent = JSON.stringify(record,null,2);
    $('limitation').textContent = record.family === 'E107'
      ? 'Ограничение источника: в этих повторах показан записанный ответ клиенту. В исходных правилах награда за точный обмен и оплату может быть получена и без final_response; это свойство среды, а не вывод GIF.'
      : 'Это CPU-повтор одной сохранённой локальной политики по записанным наблюдениям; он не является игрой LLM и не доказывает пользу или необходимость общения.';
    $('seek').value = '0';
    update(0);
  }

  function fit() {
    if (EXPORT) return;
    const scale = Math.min(1,Math.max(.2,(window.innerWidth-36)/1280));
    $('presentation').style.transform = `scale(${scale})`;
    $('card').style.width = `${1280*scale}px`;
    $('card').style.height = `${900*scale}px`;
  }

  window.episodeReplay = {
    durationMs:0,
    ready:fetch('episode.json').then(response=>{if(!response.ok)throw new Error('episode.json недоступен.');return response.json();}).then(loadEpisode),
    seek(timeMs) { update(timeMs); },
    loadEpisode(data) { loadEpisode(data); this.durationMs=durationMs; }
  };
  const replay = window.episodeReplay;
  Object.defineProperty(replay,'durationMs',{get:()=>durationMs,set:value=>{durationMs=value;},enumerable:true});

  $('seek').addEventListener('input',event=>update(Number(event.target.value)/1000*durationMs));
  $('step-back').addEventListener('click',()=>update(Math.max(0,Math.floor(Number($('seek').value)/1000*durationMs/stepMs-1)*stepMs)));
  $('step-forward').addEventListener('click',()=>update(Math.min(durationMs,(Math.floor(Number($('seek').value)/1000*durationMs/stepMs)+1)*stepMs)));
  $('play').addEventListener('click',()=>{
    if (timer) { clearInterval(timer); timer=null; $('play').textContent='Смотреть'; return; }
    let t = Number($('seek').value)/1000*durationMs;
    $('play').textContent='Пауза';
    timer=setInterval(()=>{t+=50;if(t>=durationMs){t=durationMs;clearInterval(timer);timer=null;$('play').textContent='Смотреть';}update(t);},50);
  });
  window.addEventListener('resize',fit);
  fit();
})();
