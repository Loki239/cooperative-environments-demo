'use strict';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const fold=s=>String(s).toLowerCase().replace(/ё/g,'е');
const cmp=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
const labels={origin:{main:'Основной',light:'Лёгкий',pub:'Публикации Миши'},comm:{text:'Нужен чат',signal:'Сигналы',plan:'Не нужна',unknown:'Неясно',unreachable:'Недостижим'},initial:{yes:'Да',no:'Нет',na:'Без чата',unknown:'Неясно'},block:{yes:'Есть',no:'Нет',unknown:'Неясно'}};
const cols=[['id','Карточка'],['used','Брали'],['origin','Источник<br>и версия'],['pre','Предобработка'],['score','Среда<br>из 7'],['on','<small>CPU</small>С доставкой'],['off','<small>CPU</small>Без доставки'],['comm','Связь для<br>максимума'],['initial','Хватит связи<br>в начале?'],['block','Блокирующие ошибки'],['grade','Итог<br>из 4']];
const allGrades=[0,1,2,3,4],key='coop-card-review.1.';
const filterNames={pre:'Предобработка',score:'Оценка среды',comm:'Связь для максимума',initial:'Начального обмена хватит?',block:'Блокирующие ошибки',grade:'Моя оценка'};
const seriesAliases=[
  ['next20_20261224',['next20_20261224'],'20 новых сред · 9e7fc109'],
  ['comm5_20261223',['comm5_20261223'],'Общение · 5 задач'],
  ['regression38_20261224',['regression38_20261224'],'Регрессия · 38 карточек · 3c257af7'],
  ['new20_20261224',['new20_20261224'],'20 новых сред · 3c257af7'],
  ['hand5_20261224',['hand5_20261224'],'Короткие идеи · 5 задач'],
  ['nc',['nc_regen_5f3e_20261222'],'Повтор NC · 5f3e9a1b'],
  ['nxnd51',['misha20b_latest_20261222','nd_latest_20261222'],'51 задача · повтор NX и ND'],
  ['nd20',['misha20_20261222'],'20 задач · исходные ND']
];
let db=[],byId=new Map(),storageOK=true,scores=new Map(),visible=[],tab='all',sort='',sign=1;
let generators={},pending=null,openedFrom=null,selected='',activeVersion=0;
const $sel=k=>$('f-'+k);
const options=items=>items.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('');
const hasVersions=c=>c.versions.length>0;
const generating=v=>['Идёт генерация','На генерации'].includes(v?.progress);
const ready=v=>!!v&&v.selected!==false&&v.block==='no'&&!v.progress&&v.score!=null&&v.comm!=='unreachable';
const accepted=v=>ready(v)&&(v.published||v.atAndrey);
const isPendingTransfer=v=>!!v&&v.pendingTransfer===true&&v.block==='no'&&v.comm==='text'&&!v.progress&&v.atAndrey!==true;
const statusOf=v=>!v?'Не брали':generating(v)?'На генерации':v.progress?'На проверке':ready(v)?'Готова':v.selected===false?'Не отобрана':'Завершена';
const title=(c,v)=>v?.title||c.title;
const prepItems=c=>Array.isArray(c.prep)?c.prep.filter(Boolean):c.prep?[c.prep]:[];
const prep=(c,v)=>v?.pre||(!v?prepItems(c)[0]?.score:'')||'';
const scoreText=v=>v?.score==null?'':String(v.score).includes('/')?String(v.score):String(v.score)+'/7';
const trainingText=v=>typeof v?.trainingText==='string'?v.trainingText:'';
const dash='<span class="off">—</span>';
const dashText='—';
function label(dict,value){return value==null||value===''?dashText:(dict[value]||dashText)}
function releaseOf(v){return v?.generator?generators[v.generator]:null}
function buildLabel(g){
  if(!g)return '';
  const hash=g.commit?.slice(0,8);
  return g.short+(hash&&!g.short.includes(hash)?' · '+hash:'');
}
function buildText(v){const g=releaseOf(v);return g?buildLabel(g):''}
// A light series is a run profile. The same build also powered other series.
const lightSeries=['zk','lq','px','vf','yr','qj'].map(id=>'light40_20261227_'+id);
const lightRun=v=>v?.generator==='concurrent-9e7fc109'&&lightSeries.includes(v.series);
function source(v){
  if(!v)return '';
  const origin=lightRun(v)?'Лёгкая серия '+v.series.split('_').at(-1).toUpperCase():labels.origin[v.kind];
  return [origin||'',v.published&&v.kind!=='pub'?'Опубликована':'',v.atAndrey?'У Андрея':''].filter(Boolean).join(' · ');
}
function seriesValues(owner){return owner==='light40'?lightSeries:seriesAliases.find(x=>x[0]===owner)?.[1]||[owner]}
function versionMatchesOwner(c,v,owner){
  if(!owner)return true;
  if(owner==='us')return v.kind!=='pub';
  if(owner==='pub')return v.published||v.kind==='pub';
  if(owner==='both')return c.versions.some(x=>x.published||x.kind==='pub')&&c.versions.some(x=>x.kind!=='pub')&&v.kind!=='pub';
  if(owner==='andrey')return v.atAndrey===true;
  if(owner.startsWith('kind:'))return v.kind===owner.slice(5);
  if(owner.startsWith('gen:'))return v.generator===owner.slice(4);
  return seriesValues(owner).includes(v.series);
}
function version(c){
  const o=$('owner').value,vs=c.versions;
  if(!o)return vs[0];
  if(o==='us')return vs.find(v=>v.kind!=='pub');
  if(o==='pub')return vs.find(v=>v.published||v.kind==='pub');
  if(o==='both')return vs.some(v=>v.published||v.kind==='pub')&&vs.some(v=>v.kind!=='pub')?vs.find(v=>v.kind!=='pub'):undefined;
  if(o==='andrey')return vs.find(v=>v.atAndrey);
  if(o.startsWith('kind:'))return vs.find(v=>v.kind===o.slice(5));
  if(o.startsWith('gen:'))return vs.find(v=>v.generator===o.slice(4));
  const series=seriesValues(o);
  return vs.find(v=>series.includes(v.series));
}
function filterOptions(){
  const seriesSet=new Set(db.flatMap(c=>c.versions.map(v=>v.series).filter(Boolean)));
  const handled=new Set();
  const seriesItems=lightSeries.some(id=>seriesSet.has(id))?[['light40','Лёгкие серии · 9e7fc109']]:[];
  for(const [alias,values,labelText] of seriesAliases){
    const present=values.filter(x=>seriesSet.has(x));
    if(present.length){seriesItems.push([alias,labelText]);present.forEach(x=>handled.add(x))}
  }
  for(const series of [...seriesSet].sort(cmp.compare))if(!handled.has(series))seriesItems.push([series,series]);
  if(seriesItems.length)$('owner').insertAdjacentHTML('beforeend','<optgroup label="Серии">'+options(seriesItems)+'</optgroup>');
  const kinds=[['us','Наши запуски'],['pub','Публикации Миши'],['both','Наши и Миши'],['andrey','У Андрея'],['kind:main','Основные сборки'],['kind:light','Лёгкая сборка · v1.0.0']];
  $('owner').insertAdjacentHTML('beforeend','<optgroup label="Источники">'+options(kinds)+'</optgroup>');
  const builds=Object.entries(generators).map(([id,g])=>['gen:'+id,buildLabel(g)]);
  if(builds.length)$('owner').insertAdjacentHTML('beforeend','<optgroup label="Сборки">'+options(builds)+'</optgroup>');
}
function setupFilters(){
  const preValues=[...new Set(db.flatMap(c=>[...prepItems(c).map(p=>p.score),...c.versions.map(v=>v.pre)]).filter(x=>x!=null&&x!==''))].sort((a,b)=>cmp.compare(String(a),String(b)));
  const defs={pre:preValues.map(x=>[x,x]),score:Array.from({length:8},(_,k)=>[7-k,(7-k)+'/7']),grade:[['filled','Оценены'],...allGrades.map(n=>[n,n+'/4'])]};
  const fields={comm:labels.comm,initial:labels.initial,block:labels.block};
  $('filters').innerHTML=Object.entries(filterNames).map(([k,name])=>{
    const items=defs[k]||Object.entries(fields[k]);
    return `<label>${name}<select id="f-${k}">${options([['','Все'],...items,['blank',k==='grade'?'Без оценки':'Нет данных']])}</select></label>`;
  }).join('');
}
function value(c,v,k){
  if(k==='grade')return scores.get(c.id)??'';
  if(k==='used')return +hasVersions(c);
  if(k==='origin')return [source(v),buildText(v)].filter(Boolean).join(' ');
  if(k==='on'||k==='off')return numeric(v?.cpu?.[k]);
  if(k==='pre')return prep(c,v);
  if(k==='score')return v?.score??'';
  if(k==='id')return c.id;
  return v?.[k]??'';
}
function numeric(x){
  if(x==null||x==='')return '';
  if(typeof x==='number')return x;
  const m=String(x).match(/[≤≥<>]?\s*(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+(?:[.,]\d+)?))?/);
  if(!m)return '';
  return Number(m[1].replace(',','.'))/(m[2]?Number(m[2].replace(',','.')):1);
}
function grade(c){
  const x=scores.get(c.id)??'';
  return `<select class="grade ${x!==''?'filled':''}" data-score="${esc(c.id)}" aria-label="Итог из 4 для ${esc(c.id)} (${esc(c.title)})"><option value="">—</option>${allGrades.map(n=>`<option value="${n}"${n===x?' selected':''}>${n}</option>`).join('')}</select>`;
}
const openAttrs=(id,versionIndex)=>`data-open="${esc(id)}" data-open-version="${versionIndex}"`;
function cpuCell(c,v,mode,versionIndex){
  const x=v?.cpu?.[mode];
  return `<td class="cpu">${v?`<button ${openAttrs(c.id,versionIndex)} aria-label="Сравнить версии: CPU ${mode==='on'?'с доставкой':'без доставки'}">${esc(x??'')||dash}</button>`:dash}</td>`;
}
function row(c,v,index,versionIndex){
  const id=esc(c.id),p=prep(c,v),origin=source(v),build=buildText(v);
  const use=v?`<span class="yes">Да<span class="originline">${esc(statusOf(v))}</span></span>`
    :`<span class="no">Нет${p?'<span class="originline">Оценена карточка</span>':''}</span>`;
  const transferLabel=isPendingTransfer(v)?'<span class="pending-label">К передаче</span>':'';
  const titleCell=`<span class="cid">${id}</span> (${esc(title(c,v))})`;
  const titleMarkup=hasVersions(c)?`<button ${openAttrs(c.id,versionIndex)} title="Сравнить версии">${titleCell}</button>`:titleCell;
  const verCount=c.versions.length;
  const originHtml=v?`<span class="originline">${esc(origin||'—')}</span>${build?`<span class="originline buildline">${esc(build)}</span>`:''}${verCount>1?`<span class="originline" data-version-label>Версия ${versionIndex+1} из ${verCount}</span>`:''}`:dash;
  const comm=label(labels.comm,v?.comm),initial=label(labels.initial,v?.initial),block=label(labels.block,v?.block);
  const explanation=v?.blockerText||v?.minorText||'';
  const full=explanation?block+'. '+explanation:'Подробности проверки';
  const blocker=v?`<button class="desc" ${openAttrs(c.id,versionIndex)} aria-haspopup="dialog" title="${esc(full)}"><span class="excerpt"><span class="${v.block==='yes'?'issue':v.block==='no'?'ok':'muted'}">${esc(block)}</span>${explanation?' · '+esc(explanation):''}</span></button>`:dash;
  const training=trainingText(v);
  const trainingCell=training?`<button class="training-note-trigger" ${openAttrs(c.id,versionIndex)} aria-haspopup="dialog" aria-label="Комментарий к приёму для ${id}: ${esc(training)}" title="Показать комментарий к приёму">Комментарий</button>`:dash;
  const classes=[isPendingTransfer(v)?'pending':'',accepted(v)?'ready':''].filter(Boolean).join(' ');
  return `<tr data-id="${id}" data-version="${versionIndex}"${classes?` class="${classes}"`:''}><td>${index+1}</td><th scope="row">${titleMarkup}</th><td>${use}${transferLabel}${training?`<div class="training-comment">${trainingCell}</div>`:''}</td><td>${originHtml}</td>
    <td>${p!==''?esc(p):dash}</td><td>${v&&v.score!=null?`<span class="scorebox">${esc(scoreText(v))}</span>`:dash}</td>
    ${cpuCell(c,v,'on',versionIndex)}${cpuCell(c,v,'off',versionIndex)}
    <td>${v?`<span class="chip ${esc(v.comm||'unknown')}">${esc(comm)}</span>`:dash}</td>
    <td>${v?`<span class="${v.initial==='unknown'?'muted':''}">${esc(initial)}</span>`:dash}</td>
    <td>${blocker}</td>
    <td>${grade(c)}</td></tr>`;
}
function setupTotals(data){
  const n=data.counts;
  const valid=n&&[n.catalog,n.extra].every(x=>Number.isSafeInteger(x)&&x>=0)&&n.catalog+n.extra===db.length;
  const subtitle=$('subtitle');
  if(valid)subtitle.append(' · '+n.catalog+' из каталога + '+n.extra+' дополнительных');
  const box=document.createElement('span');
  box.className='storage';box.style.display='inline-flex';
  box.innerHTML='<button data-show="totals" aria-haspopup="dialog" style="text-decoration:underline;text-underline-offset:3px">Как сходятся числа</button>';
  subtitle.append(' ',box);
  const dlg=document.createElement('dialog');
  dlg.id='totals';dlg.setAttribute('aria-labelledby','totals-title');
  dlg.innerHTML=$('detail').querySelector('.close').outerHTML+'<div id="totals-content"></div>';
  document.body.append(dlg);
}
function showTotals(cards,queue){
  // Partition the selected versions. History is still available in the transfer tab.
  const key=v=>!v?'no':generating(v)?'generating':v.progress?'reviewing':accepted(v)?'accepted':
    isPendingTransfer(v)?'yellow':v.block==='yes'?'block':v.block!=='no'?'unknown':'other';
  const labels=[['generating','На генерации'],['reviewing','На проверке'],['accepted','Принятые'],
    ['yellow','К передаче'],['block','Есть блокер'],['unknown','Неясно, есть ли блокер'],['other','Без блокеров, вне очереди и приёмки']];
  const count=fn=>cards.filter(fn).length;
  const total=cards.length,used=count(x=>!!x.v),unused=total-used;
  const notes=count(x=>x.v?.minorText),unstarted=count(x=>!x.v&&prepItems(x.c).length);
  const stat=(title,n)=>`<div style="display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid var(--line)"><span>${title}</span><b>${n}</b></div>`;
  const body=labels.map(([k,t])=>stat(t,count(x=>key(x.v)===k))).join('');
  const acceptedNotes=count(x=>x.v?.minorText&&accepted(x.v));
  const pendingNotes=count(x=>x.v?.minorText&&isPendingTransfer(x.v));
  const light=db.filter(c=>c.versions.some(lightRun)).length;
  const lightSummary=light?`<p>В лёгких сериях от 27 декабря — ${light} отдельных карточек.</p>`:'';
  const versions=db.reduce((n,c)=>n+c.versions.length,0);
  const extra=queue.length===count(x=>key(x.v)==='yellow')?'':` Вкладка «К передаче» учитывает и историю. В ней версий — ${queue.length}.`;
  $('totals-content').innerHTML=`<h2 id="totals-title">Как сходятся числа</h2>
    <p>Во всей таблице <b>${db.length}</b> разных ID. Повторные запуски хранятся в той же строке. Всего записей о версиях — ${versions}.</p>${lightSummary}
    <div class="line"><strong>С учётом поиска и фильтров</strong></div>
    ${stat('Все карточки',total)}${stat('Не брали',unused)}${stat('Брали',used)}
    <p class="small">Брали, если есть запуск или публикация. Среди карточек без запуска у ${unstarted} есть оценка предобработки.</p>
    <div class="line"><strong>Статусы в группе «Брали» · ${used}</strong></div>
    ${body}
    <p class="small">Здесь у каждой карточки один статус по выбранной версии.${extra}</p>
    <p><b>Замечания — ${notes}.</b> Эти карточки уже посчитаны выше. Принятых — ${acceptedNotes}, к передаче — ${pendingNotes}, с другими статусами — ${notes-acceptedNotes-pendingNotes}.</p>`;
}
function refreshFooter(){
  $('count').textContent=tab==='yellow'?`Версий — ${visible.length} · карточек — ${new Set(visible.map(x=>x.c.id)).size}`:'Показано '+visible.length+' из '+db.length;
  if(tab==='no')$('count').textContent='Без запуска или публикации — '+visible.length+' · с предобработкой — '+visible.filter(({c})=>prepItems(c).length).length;
  $('saved').textContent=storageOK?'Оценено в браузере — '+scores.size:'Оценки только до перезагрузки';
  $('saved').classList.toggle('issue',!storageOK);
  $('storeInfo').textContent=(storageOK?'Оценено — ':'Оценки только до перезагрузки — ')+scores.size;
}
function sortNumber(x){if(typeof x==='number')return x;return numeric(x)}
function paint(keep=false){
  const terms=fold($('q').value.trim()).split(/\s+/).filter(Boolean),owner=$('owner').value;
  const activeFilters=Object.keys(filterNames).filter(k=>$sel(k).value);
  const collect=allPendingVersions=>{
    const rows=[];
    for(const c of db){
      const current=version(c);
      const candidates=allPendingVersions
        ?c.versions.map((v,versionIndex)=>({v,versionIndex})).filter(({v})=>isPendingTransfer(v)&&versionMatchesOwner(c,v,owner))
        :(owner&&!current?[]:[{v:current,versionIndex:Math.max(0,c.versions.indexOf(current))}]);
      for(const {v,versionIndex} of candidates){
        if(terms.length){
          const search=fold([c.id,c.title,title(c,v),v?.label,v?.series,statusOf(v),source(v),buildText(v),prep(c,v),scoreText(v),label(labels.comm,v?.comm),label(labels.initial,v?.initial),label(labels.block,v?.block),v?.blockerText,v?.minorText,trainingText(v),isPendingTransfer(v)?'К передаче':''].join(' '));
          if(!terms.every(q=>search.includes(q)))continue;
        }
        if(!activeFilters.every(k=>{
          const x=String(value(c,v,k)),f=$sel(k).value;
          return f==='blank'?x==='':f==='filled'?x!=='':x===f;
        }))continue;
        rows.push({c,v,versionIndex});
      }
    }
    return rows;
  };
  const cardGroup=collect(false),yellowGroup=collect(true),group=tab==='yellow'?yellowGroup:cardGroup;
  const tests=[['all','Все',()=>true],['accepted','Принятые',x=>accepted(x.v)],['yes','Брали',x=>!!x.v],['no','Не брали',x=>!x.v],['generating','На генерации',x=>generating(x.v)],['reviewing','На проверке',x=>!!x.v?.progress&&!generating(x.v)],['block','Блокеры',x=>x.v?.block==='yes'],['minor','Замечания',x=>!!x.v?.minorText],['yellow','К передаче',x=>isPendingTransfer(x.v)]];
  if($('totals'))showTotals(cardGroup,yellowGroup);
  $('tabs').innerHTML=tests.map(([k,t,f])=>`<button data-tab="${k}" aria-pressed="${tab===k}">${t}<span class="tabnum">${(k==='yellow'?yellowGroup:cardGroup).filter(f).length}</span></button>`).join('');
  visible=group.filter(tests.find(x=>x[0]===tab)[2]);
  if(sort)visible.sort((a,b)=>{
    let x=value(a.c,a.v,sort),y=value(b.c,b.v,sort);
    if(x===''||x==null||y===''||y==null)return (x===''||x==null)-(y===''||y==null);
    if(['on','off','score','used','grade'].includes(sort))return sign*(sortNumber(x)-sortNumber(y));
    if(sort==='pre'){
      const f=n=>{const z=numeric(n);return z===''?-1:z};
      return sign*(f(x)-f(y)||cmp.compare(String(x),String(y)));
    }
    if(sort==='block')return sign*(['yes','unknown','no'].indexOf(x)-['yes','unknown','no'].indexOf(y));
    return sign*cmp.compare(String(x),String(y));
  });
  document.querySelectorAll('#headers button[data-sort]').forEach(b=>{
    const active=b.dataset.sort===sort;
    b.parentNode.setAttribute('aria-sort',active?(sign>0?'ascending':'descending'):'none');
    b.querySelector('.arrow').textContent=active?(sign>0?'↑':'↓'):'↕';
  });
  $('rows').innerHTML=visible.map(({c,v,versionIndex},i)=>row(c,v,i,versionIndex)).join('');
  $('download').disabled=!visible.length;$('empty').hidden=!!visible.length;
  $('clear').hidden=!(terms.length||activeFilters.length||owner||tab!=='all'||sort);
  $('nf').textContent=activeFilters.length?String(activeFilters.length):'';
  refreshFooter();
  if(!keep)$('grid').scrollTop=0;
}
function updateFilterUrl(){
  const url=new URL(location.href),owner=$('owner').value;
  if(owner)url.searchParams.set('series',owner);
  else url.searchParams.delete('series');
  if(tab==='accepted')url.searchParams.set('green','1');else url.searchParams.delete('green');
  if(tab==='block')url.searchParams.set('block','1');else url.searchParams.delete('block');
  if(tab==='minor')url.searchParams.set('minor','1');else url.searchParams.delete('minor');
  if(tab==='yellow')url.searchParams.set('yellow','1');else url.searchParams.delete('yellow');
  if(tab==='no'||tab==='yes')url.searchParams.set('used',tab==='yes'?'1':'0');else url.searchParams.delete('used');
  if(tab==='generating'||tab==='reviewing')url.searchParams.set('stage',tab);else url.searchParams.delete('stage');
  history.replaceState(null,'',url);
}
function reset(){
  tab='all';sort='';sign=1;$('q').value='';$('owner').value='';
  for(const k of Object.keys(filterNames))$sel(k).value='';
  updateFilterUrl();paint();$('grid').scrollLeft=0;
}
function versionLabel(v,i){return v.label||'Версия '+(i+1)}
function comparisonRows(c){
  return [
    ['Источник',v=>source(v)||dashText],
    ['Генератор и сборка',v=>buildText(v)||dashText],
    ['Предобработка',v=>prep(c,v)||dashText],
    ['Среда',v=>v.score==null?dashText:scoreText(v)],
    ['CPU с доставкой',v=>v.cpu?.on??dashText],
    ['CPU без доставки',v=>v.cpu?.off??dashText],
    ['Связь для максимума',v=>label(labels.comm,v.comm)],
    ['Хватит связи в начале?',v=>label(labels.initial,v.initial)],
    ['Блокеры',v=>label(labels.block,v.block)],
    ['Статус',v=>statusOf(v)]
  ];
}
function showCard(id,index){
  const c=byId.get(id);if(!c||!hasVersions(c))return;
  if(index==null)index=c.versions.indexOf(version(c));
  selected=id;activeVersion=Math.min(Math.max(Number(index)||0,0),c.versions.length-1);
  const versions=c.versions,rows=comparisonRows(c),currentVersion=versions[activeVersion];
  const explanation=currentVersion.blockerText||(currentVersion.block==='no'?'В доступных проверках блокирующих ошибок не найдено.':currentVersion.block==='yes'?'Описание ошибки на проверке.':'Нет отдельного заключения об ошибках.');
  const note=currentVersion.minorText;
  const blocker=`<section class="blocker"><h3>Блокирующие ошибки · ${esc(label(labels.block,currentVersion.block).toLowerCase())}</h3>${note?`<p class="minor"><strong>Замечание</strong> · ${esc(note)}</p>`:`<p>${esc(explanation)}</p>`}</section>`;
  const transferSection=isPendingTransfer(currentVersion)?'<section class="pending-note"><h3>К передаче</h3><p>Эта версия пока не передана Андрею. Для максимума нужен чат.</p></section>':'';
  const training=trainingText(currentVersion);
  const trainingSection=training?`<section class="training-note"><h3>Принята для обучения</h3><p>${esc(training)}</p></section>`:'';
  let html=`<h2 id="heading">${esc(id)} (${esc(title(c,versions[activeVersion]))})</h2><div class="line"><label>Моя оценка / 4 ${grade(c)}</label></div>${blocker}${transferSection}${trainingSection}<p class="small">CPU показывает, на скольких стартах программа достигла максимальной награды с доставкой сообщений и без неё.</p><div class="comparison-scroll"><table class="comparison"><thead><tr><th scope="col">Сведения</th>${versions.map((v,i)=>`<th scope="col" class="${i===activeVersion?'active-version':''}"><button class="version-select" data-v="${i}" aria-pressed="${i===activeVersion}" aria-label="Выбрать ${esc(versionLabel(v,i))}">${esc(versionLabel(v,i))}<span class="version-title">${esc(title(c,v))}</span>${isPendingTransfer(v)?'<span class="pending-tag">К передаче</span>':''}</button></th>`).join('')}</tr></thead><tbody>${rows.map(([name,get])=>`<tr><th scope="row">${esc(name)}</th>${versions.map((v,i)=>`<td class="${i===activeVersion?'active-version':''}">${esc(get(v))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  $('context').innerHTML=html;
  if(!$('detail').open){openedFrom=document.activeElement;$('detail').showModal()}
  const panel=$('context').querySelector('.comparison-scroll');
  const current=panel.querySelector('[aria-pressed=true]').closest('th');
  panel.scrollLeft=current.getBoundingClientRect().left-panel.querySelector('th').getBoundingClientRect().right;
  $('detail').scrollTop=0;
  history.replaceState(null,'','#'+encodeURIComponent(id)+(activeVersion>0?'~'+activeVersion:''));
}
function readRatings(){
  try{const updated=new Map();for(const c of db){const x=localStorage.getItem(key+c.id);if(x!==null&&/^[0-4]$/.test(x))updated.set(c.id,+x)}scores=updated}
  catch{storageOK=false}
}
function setScore(id,v){
  if(!byId.has(id)||!(v===''||/^[0-4]$/.test(v)))return;
  if(v==='')scores.delete(id);else scores.set(id,+v);
  try{if(v==='')localStorage.removeItem(key+id);else localStorage.setItem(key+id,v)}catch{storageOK=false}
}
function saveAs(filename,data,type){
  const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function download(){
  const data=[['ID','Карточка','Брали','Источник','Версия','Сборка','Предобработка','Среда из 7','CPU с доставкой','CPU без доставки','Связь для максимума','Хватит связи в начале','Блокеры','Замечания','Итог из 4','К передаче','Комментарий к приёму']];
  for(const {c,v} of visible)data.push([c.id,title(c,v),v?'Да':'Нет',source(v),v?.label,buildText(v),prep(c,v),v?scoreText(v):'',v?.cpu?.on,v?.cpu?.off,label(labels.comm,v?.comm),label(labels.initial,v?.initial),v?.blockerText||label(labels.block,v?.block),v?.minorText,scores.get(c.id),isPendingTransfer(v)?'Да':'',trainingText(v)]);
  const cell=x=>'"'+String(x??'').replace(/^(\s*[=@+\-])/,"'$1").replaceAll('"','""')+'"';
  saveAs('Карточки.csv','\uFEFF'+data.map(r=>r.map(cell).join(';')).join('\r\n')+'\r\n','text/csv;charset=utf-8');
}
async function loadFile(){
  const f=$('file').files[0];if(!f)return;
  pending=null;$('confirm').hidden=true;$('message').textContent='';
  try{
    if(f.size>1000000)throw Error();
    const obj=JSON.parse(await f.text());
    if(obj.format!=='card-ratings-v1'||!obj.ratings||Array.isArray(obj.ratings)||typeof obj.ratings!=='object')throw Error();
    const entries=Object.entries(obj.ratings);
    if(!entries.length||!entries.every(([id,n])=>byId.has(id)&&allGrades.includes(n)))throw Error();
    pending=entries;const changed=entries.filter(([id,n])=>scores.has(id)&&scores.get(id)!==n).length;
    $('summary').textContent='Оценок в копии — '+entries.length+'. Будет заменено — '+changed+'. Остальные оценки сохранятся.';$('confirm').hidden=false;
  }catch{$('message').textContent='Не удалось прочитать копию оценок. Сохранённые оценки не изменены.'}
  $('file').value='';
}
function openHash(){
  if(!location.hash){if($('detail').open)$('detail').close();return}
  let hash;try{hash=decodeURIComponent(location.hash.slice(1))}catch{return}
  const [id,v]=hash.split('~'),c=byId.get(id);
  if(c&&hasVersions(c))showCard(id,v?Number(v):0);
}
function cleanData(data){
  if(!data||!Array.isArray(data.rows))throw Error();
  db=data.rows.filter(c=>c&&typeof c.id==='string'&&c.id).map(c=>({
    id:c.id,title:String(c.title??c.id),
    prep:Array.isArray(c.prep)?c.prep.filter(Boolean).map(p=>({date:p.date,score:p.score,label:p.label})):c.prep&&typeof c.prep==='object'?{date:c.prep.date,score:c.prep.score,label:c.prep.label}:null,
    versions:Array.isArray(c.versions)?c.versions.map(v=>({
      title:v.title,kind:v.kind,score:v.score,block:v.block,comm:v.comm,initial:v.initial,label:v.label,published:v.published===true,
      minorText:v.block==='no'&&!v.progress&&typeof v.minorText==='string'?v.minorText.trim():'',
      trainingText:accepted(v)&&v.atAndrey===true&&v.block==='no'&&typeof v.trainingText==='string'?v.trainingText.trim():'',
      blockerText:v.block==='yes'&&typeof v.blockerText==='string'?v.blockerText.trim():'',
      cpu:{on:v.cpu?.on,off:v.cpu?.off},series:v.series,pre:v.pre,generator:v.generator,selected:v.selected,progress:v.progress,atAndrey:v.atAndrey===true,pendingTransfer:v.pendingTransfer===true
    })):[]
  }));
  const safeGenerators={};
  for(const [id,g] of Object.entries(data.generators||{}))safeGenerators[id]={name:g?.name,short:g?.short,commit:String(g?.commit??'').slice(0,8),tag:g?.tag};
  generators=safeGenerators;byId=new Map(db.map(c=>[c.id,c]));
}
async function init(){
  const response=await fetch('data.json',{cache:'no-cache'});if(!response.ok)throw Error();
  const data=await response.json();cleanData(data);
  $('subtitle').textContent=(data.asOf?'Срез на '+String(data.asOf)+' · ':'')+db.length+' карточек';
  $('headers').innerHTML='<th scope="col">№</th>'+cols.map(([k,t])=>`<th scope="col"><button data-sort="${k}"><span>${t}</span><span class="arrow" aria-hidden="true"></span></button></th>`).join('');
  setupTotals(data);filterOptions();
  const params=new URLSearchParams(location.search);if(params.get('yellow')==='1')tab='yellow';else if(params.get('green')==='1')tab='accepted';else if(params.get('block')==='1')tab='block';else if(params.get('minor')==='1')tab='minor';
  else if(params.get('used')==='0')tab='no';
  else if(params.get('used')==='1')tab='yes';
  else if(['generating','reviewing'].includes(params.get('stage')))tab=params.get('stage');
  const selectedSeries=params.get('series');if(selectedSeries&&[...$('owner').options].some(o=>o.value===selectedSeries))$('owner').value=selectedSeries;
  readRatings();setupFilters();paint();openHash();
  $('q').addEventListener('input',()=>paint());
  $('owner').onchange=()=>{if(tab==='no'&&$('owner').value)tab='all';updateFilterUrl();paint()};
  $('filters').onchange=()=>paint();
  $('toggle').onclick=()=>{$('filters').hidden=!$('filters').hidden;$('toggle').setAttribute('aria-expanded',String(!$('filters').hidden))};
  $('clear').onclick=$('reset').onclick=reset;$('download').onclick=download;
  $('load').onclick=()=>$('file').click();$('file').onchange=loadFile;
  $('backup').onclick=()=>saveAs('Мои оценки.json',JSON.stringify({format:'card-ratings-v1',ratings:Object.fromEntries(scores)},null,2),'application/json');
  $('apply').onclick=()=>{if(!pending)return;for(const [id,n] of pending)setScore(id,String(n));$('confirm').hidden=true;pending=null;paint(true);$('message').textContent='Оценки загружены.'};
  document.addEventListener('change',e=>{
    if(!e.target.matches('[data-score]'))return;
    const id=e.target.dataset.score,top=$('grid').scrollTop,left=$('grid').scrollLeft,detailOpen=$('detail').open;setScore(id,e.target.value);
    if(sort==='grade'||$sel('grade').value){paint(true);$('grid').scrollTop=top;$('grid').scrollLeft=left;if(!detailOpen)$('rows').querySelector('[data-score="'+CSS.escape(id)+'"]')?.focus({preventScroll:true})}else refreshFooter();
    document.querySelectorAll('[data-score]').forEach(select=>{if(select.dataset.score===id){select.value=scores.has(id)?String(scores.get(id)):'';select.classList.toggle('filled',select.value!=='')}});
  });
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;const d=b.dataset;
    if(d.show){if(d.show==='totals')$('totals').scrollTop=0;if(d.show==='manage'){$('message').textContent='';$('confirm').hidden=true;pending=null;$('backup').disabled=!scores.size}$ (d.show).showModal()}
    if('close' in d)b.closest('dialog').close();
    if(d.tab){tab=d.tab;updateFilterUrl();paint();$('tabs').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})}
    if(d.sort){sign=sort===d.sort?-sign:['score','pre','grade','used','on','off'].includes(d.sort)?-1:1;sort=d.sort;paint()}
    if(d.open)showCard(d.open,d.openVersion==null?undefined:Number(d.openVersion));
    if(d.v!=null)showCard(selected,Number(d.v));
  });
  $('detail').onclose=()=>{history.replaceState(null,'',location.pathname+location.search);if(openedFrom?.isConnected)openedFrom.focus({preventScroll:true})};
  document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}));
  window.addEventListener('hashchange',openHash);
  window.addEventListener('storage',e=>{if(!storageOK||e.key&&!e.key.startsWith(key))return;readRatings();paint(true);if($('detail').open)showCard(selected,activeVersion)});
}
init().catch(()=>{$('failure').hidden=false;$('subtitle').textContent='Данные недоступны';$('grid').hidden=true});
