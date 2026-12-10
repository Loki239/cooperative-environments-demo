(() => {
  'use strict';
  const $ = s => document.querySelector(s), NS = 'http://www.w3.org/2000/svg';
  const state = {data:null,family:null,graph:null,node:null,tab:'description',open:false,key:null,source:null,request:0};
  const short = m => ({'gpt-6-luna':'Luna','gpt-6.2-sol':'Sol','gpt-6.2-astra':'Astra'}[m] || m);
  const text = (tag, cls, value) => {const e=document.createElement(tag);e.className=cls||'';if(value!==undefined)e.textContent=value;return e;};
  const button = (label, cls, fn) => {const b=text('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
  const svgEl = (tag,attrs={}) => {const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
  const sourceFor = id => state.data.sources.find(s=>s.id===id);
  let camera;
  function url(f,g,n=null,tab='description',source=null) {
    const p=new URLSearchParams({pipeline:f,version:g});if(n)p.set('stage',n);if(tab!=='description')p.set('tab',tab);if(source)p.set('source',source);return '#'+p;
  }
  function navigate(hash,open=false) {state.open=open;history.pushState(null,'',location.pathname+location.search+hash);render();}
  function route() {
    const p=new URLSearchParams(location.hash.slice(1));state.family=state.data.families.find(f=>f.id===p.get('pipeline'));
    if(!state.family)return;
    state.graph=state.family.variants.find(v=>v.id===p.get('version'))||state.family.variants[0];
    state.node=state.graph.nodes.find(n=>n.id===p.get('stage'))||state.graph.nodes[0];
    state.tab=['description','prompt','runs','flow'].includes(p.get('tab'))?p.get('tab'):'description';state.source=p.get('source');
  }
  function catalog() {
    const host=$('#family-list');host.replaceChildren();$('#family-select').replaceChildren();
    state.data.families.forEach((f,i)=>{
      const row=text('article','family-row'), head=text('div');row.append(text('span','family-number',String(i+1).padStart(2,'0')));
      head.append(text('h2','',f.title),text('p','',f.subtitle));row.append(head);const links=text('div','variant-links');
      for(const g of f.variants){const a=text('a','variant-link');a.href=url(f.id,g.id);a.append(text('strong','',g.label),text('span','',g.metric));a.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();navigate(a.hash);});links.append(a);}
      row.append(links);host.append(row);const o=text('option','',f.title);o.value=f.id;$('#family-select').append(o);
    });
  }
  function render() {
    route();const active=Boolean(state.family);$('#catalog').hidden=active;$('#explorer').hidden=!active;document.body.classList.toggle('history-process',active);
    if(!active){state.key=null;document.title='История пайплайнов — Среды для общения агентов';return;}
    const f=state.family,g=state.graph;document.title=f.title+' / '+g.label+' — История пайплайнов';
    $('#family-select').value=f.id;$('#pipeline-title').textContent=f.title;$('#date').textContent=g.date+' 2026 · сохранённый срез';$('#pipeline-summary').textContent=g.summary;
    $('#metric').textContent=g.metric;$('#budget').textContent=g.budget;
    $('#variants').replaceChildren(...f.variants.map(v=>{const b=button(v.label,'mode-button',()=>navigate(url(f.id,v.id),false));b.setAttribute('aria-pressed',String(v.id===g.id));return b;}));
    const key=f.id+'/'+g.id,changed=key!==state.key;state.key=key;
    if(changed)drawGraph();else selectGraph();
    $('#details-panel').hidden=!state.open;$('.history-layout').classList.toggle('has-inspector',state.open);$('#open-details').setAttribute('aria-expanded',String(state.open));
    if(state.open)renderDetails();
    requestAnimationFrame(()=>camera.refresh({fit:changed}));
  }
  function drawGraph() {
    const g=state.graph, layout=SkillCanvas.layoutNodes(g.nodes.map((n,i)=>({...n,row:i,col:n.id==='repair'?1:0}))), host=$('#nodes');host.replaceChildren();
    const width=layout.columns*218+(layout.columns-1)*84+160,height=layout.rows*112+(layout.rows-1)*80+160;
    $('#world').style.width=width+'px';$('#world').style.height=height+'px';
    const boxes=[];
    for(const n of g.nodes){const pos=layout.positions.get(n.id),x=80+pos.col*302,y=80+pos.row*192;
      const b=button('','stage-button',()=>{navigate(url(state.family.id,g.id,n.id),true);$('#details-panel').focus({preventScroll:true});});b.dataset.stageId=n.id;
      Object.assign(b.style,{left:x+'px',top:y+'px'});b.style.setProperty('--context-color',n.color);b.style.setProperty('--context-fill',n.model?n.color+'12':'#f2f4f3');
      b.classList.toggle('repeated',n.id==='repair');b.classList.toggle('unreached',Boolean(n.unreached));
      b.append(text('span','stage-meta',n.model?`${n.context} · ${short(n.model)} · max`:'Код / артефакт'),text('strong','stage-title',n.title),text('span','stage-summary',n.summary||'Входы и переходы — по клику'));
      b.setAttribute('aria-label',`${n.title}. ${n.model?n.context+' '+n.model+' новый контекст':'Без модельного вызова'}. ${n.summary}`);
      b.addEventListener('mouseenter',()=>highlight(n.id));b.addEventListener('mouseleave',()=>highlight(state.open?state.node.id:null));b.addEventListener('focus',()=>highlight(n.id));
      host.append(b);boxes.push({id:n.id,left:x,top:y,width:218,height:112});
    }
    const svg=$('#edges');svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${width} ${height}`);const defs=svgEl('defs');
    for(const [kind,color] of [['normal','#365e4d'],['repair','#704297'],['conditional','#87591c']]){const m=svgEl('marker',{id:'arrow-'+kind,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:6,markerHeight:6,orient:'auto'});m.append(svgEl('path',{d:'M 0 0 L 10 5 L 0 10 z',fill:color}));defs.append(m);}svg.append(defs);
    const edges=g.edges.map(e=>({...e,from:e.fromId,to:e.toId})),previous=[];
    const routes=SkillCanvas.routeEdges(boxes,edges);
    for(const r of routes){const group=svgEl('g',{'class':'edge-connection'});group.dataset.from=r.edge.from;group.dataset.to=r.edge.to;const d=SkillCanvas.pathWithBridges(r.points,previous);group.append(svgEl('path',{d,class:'edge-halo'}));const path=svgEl('path',{d,class:'process-edge '+r.edge.kind,'marker-end':`url(#arrow-${r.edge.kind})`});const title=svgEl('title');title.textContent=r.edge.label;path.append(title);group.append(path);svg.append(group);previous.push(r);}
    selectGraph();
  }
  function selectGraph(){for(const b of document.querySelectorAll('[data-stage-id]'))b.setAttribute('aria-current',String(state.open&&b.dataset.stageId===state.node.id));highlight(state.open?state.node.id:null);}
  function highlight(id){for(const e of document.querySelectorAll('.edge-connection')){const on=id&&(e.dataset.from===id||e.dataset.to===id);e.classList.toggle('highlighted',Boolean(on));e.classList.toggle('dimmed',Boolean(id&&!on));}}
  function list(host,title,values){if(!values?.length)return;host.append(text('h3','',title));const ul=text('ul');for(const v of values)ul.append(text('li','',v));host.append(ul);}
  function renderDetails(){
    const n=state.node,g=state.graph,host=$('#detail-content');state.request++;host.replaceChildren();
    $('#detail-title').textContent=n.title;$('#detail-summary').textContent=n.summary;$('#detail-role').textContent=n.model?`${n.context} · ${n.model} · max`:'Код или сохранённый артефакт · без модельного вызова';
    for(const b of document.querySelectorAll('[data-tab]')){b.setAttribute('aria-selected',String(b.dataset.tab===state.tab));b.tabIndex=b.dataset.tab===state.tab?0:-1;}
    if(state.tab==='description'){
      if(n.model){const c=text('section','detail-context');c.style.setProperty('--context-color',n.color);c.append(text('strong','',n.id==='repair'?'R1, R2… — каждый раз новый контекст':n.context+' — отдельный свежий контекст'),text('p','',n.contextNote));host.append(c);}
      if(n.unreached)host.append(text('p','result-note','Этот шаг предусмотрен протоколом, но обе цепочки пилота до него не дошли.'));
      list(host,'Как работает шаг',n.details);
      host.append(text('h3','','Лимит этой версии'),text('p','',g.budget));
      host.append(text('h3','','Реальный пример серии'),text('p','',g.example));
      host.append(button('Показать результаты и источники','source-action',()=>navigate(url(state.family.id,g.id,n.id,'runs'),true)));
    }else if(state.tab==='prompt'){
      if(!n.model){host.append(text('p','result-note','Это код или артефакт. Здесь нет вызова LLM и нет модельного промпта.'));}
      else if(n.prompt){const s=sourceFor(n.prompt);host.append(text('p','result-note','Сохранённый запрос — пример из указанной серии. Он не означает, что весь исторический протокол сейчас установлен или запущен.'));sourceViewer(host,s);}
      else{host.append(text('p','result-note','Точный запрос этого шага не включён в публичную подборку. Описание выше — реконструкция процедуры по отчёту, а не выдуманный промпт.'));sourceButtons(host,g.sources);}
    }else if(state.tab==='runs'){
      host.append(text('h3','',g.metric),text('p','',g.example));list(host,'Что произошло',g.causes);
      host.append(text('p','result-note','Даты и статусы относятся к сохранённым артефактам. Новых генераций для этой страницы не было. CPU, модельный аудит и завершение цепочки — отдельные результаты.'));
      sourceButtons(host,g.sources);
    }else{
      const rows=g.edges.filter(e=>e.fromId===n.id||e.toId===n.id);
      for(const e of rows){const a=g.nodes.find(v=>v.id===e.fromId),b=g.nodes.find(v=>v.id===e.toId);const item=text('section','transition-card '+e.kind);item.append(text('strong','',a.title+' → '+b.title),text('p','',e.label||'Передача результата следующему шагу'));const other=e.fromId===n.id?b:a;item.append(button('Открыть: '+other.title,'source-action',()=>navigate(url(state.family.id,g.id,other.id,'flow'),true)));host.append(item);}
    }
  }
  function sourceButtons(host,ids){const group=text('div','evidence-list');host.append(group);const viewer=text('section');host.append(viewer);const selected=ids.includes(state.source)?state.source:null;
    for(const id of ids){const s=sourceFor(id);const b=button(s.label,'evidence-button',()=>{state.source=id;history.replaceState(null,'',url(state.family.id,state.graph.id,state.node.id,state.tab,id));viewer.replaceChildren();for(const t of group.children)t.setAttribute('aria-pressed',String(t===b));sourceViewer(viewer,s);});b.setAttribute('aria-pressed',String(id===selected));group.append(b);}
    if(selected)sourceViewer(viewer,sourceFor(selected));
  }
  async function sourceViewer(host,s){
    const request=++state.request;const meta=text('div','evidence-meta');meta.append(text('strong','',s.label),text('p','',s.extraction),text('p','',s.redaction),text('p','','Источник: '+s.origin),text('p','','SHA-256 источника: '+s.originalSha256),text('p','','SHA-256 копии: '+s.displayedSha256));host.append(meta);
    const actions=text('div','source-actions'),a=text('a','','Открыть файл');a.href=s.path;a.target='_blank';a.rel='noopener';const download=text('a','','Скачать');download.href=s.path;download.download=s.path.split('/').pop();actions.append(a,download);host.append(actions);
    const pre=text('pre','evidence-text','Загружаю сохранённый текст…');host.append(pre);
    try{const r=await fetch(s.path);if(!r.ok)throw Error('HTTP '+r.status);const value=await r.text();if(request!==state.request||!host.isConnected)return;pre.textContent=value;actions.append(button('Скопировать','source-action',async()=>{try{await navigator.clipboard.writeText(value);$('#status').textContent='Текст скопирован.';}catch{$('#status').textContent='Копирование недоступно; откройте или скачайте файл.';}}));}catch(e){if(request===state.request)pre.textContent='Не удалось загрузить источник: '+e.message;}
  }
  $('#back').addEventListener('click',()=>navigate(''));
  $('#family-select').addEventListener('change',e=>{const f=state.data.families.find(f=>f.id===e.target.value);navigate(url(f.id,f.variants[0].id));});
  $('#open-details').addEventListener('click',()=>{state.open=!state.open;render();});$('#close-details').addEventListener('click',()=>{state.open=false;render();$('#open-details').focus();});
  $('#show-results').addEventListener('click',()=>navigate(url(state.family.id,state.graph.id,state.node.id,'runs'),true));
  for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>navigate(url(state.family.id,state.graph.id,state.node.id,b.dataset.tab),true));
  $('#tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const bs=[...document.querySelectorAll('[data-tab]')];let i=bs.indexOf(document.activeElement);i=e.key==='Home'?0:e.key==='End'?bs.length-1:(i+(e.key==='ArrowRight'?1:-1)+bs.length)%bs.length;bs[i].click();bs[i].focus();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&state.open){state.open=false;render();$('#open-details').focus();}});
  window.addEventListener('popstate',()=>{state.open=new URLSearchParams(location.hash.slice(1)).has('stage');render();});
  window.addEventListener('hashchange',()=>{state.open=new URLSearchParams(location.hash.slice(1)).has('stage');render();});
  async function init(){try{const r=await fetch('data/pipelines.json');if(!r.ok)throw Error('HTTP '+r.status);state.data=await r.json();catalog();camera=new SkillCanvas.Camera($('#viewport'),$('#world'),$('#toolbar'));state.open=new URLSearchParams(location.hash.slice(1)).has('stage');render();}catch(e){$('#status').textContent='Не удалось загрузить схемы: '+e.message;}}
  init();
})();
