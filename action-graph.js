/* The overview is a union of source-grounded orders, never a selected hidden start. */
(()=>{
'use strict';
let labels=true,zoom=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const palette=['#3266c9','#087f8c','#a96620','#8556a8','#ae4b6e','#52744a'];
const measure=document.createElement('canvas').getContext('2d');
function wrap(s,size){
 measure.font=`600 ${size}px Arial`;
 const fits=t=>measure.measureText(t).width<=178,words=String(s).split(/\s+/).flatMap(word=>{const parts=[];while(!fits(word)){let cut=word.length-1;while(cut>1&&!fits(word.slice(0,cut)+'‑'))cut--;parts.push(word.slice(0,cut)+'‑');word=word.slice(cut);}return [...parts,word];});
 const lines=[];let line='';for(const word of words){if(line&&!fits(line+' '+word)){lines.push(line);line='';}line+=(line?' ':'')+word;}if(line)lines.push(line);return lines;
}
function caption(name){let size=17,lines=wrap(name,size);while(lines.length>3&&size>14)lines=wrap(name,--size);if(lines.length>4){lines=lines.slice(0,4);while(measure.measureText(lines[3]+'…').width>178)lines[3]=lines[3].slice(0,-1);lines[3]+='…';}return {lines,size};}
function layout(graph){
 const nodes=graph.nodes,rank=new Map(nodes.map(n=>[n.id,Number.isFinite(n.rank)?n.rank:0]));
 if(!nodes.every(n=>Number.isFinite(n.rank))){
  const degree=new Map(nodes.map(n=>[n.id,0])),out=new Map(nodes.map(n=>[n.id,[]]));
  for(const e of graph.edges){if(e.source!==e.target){degree.set(e.target,degree.get(e.target)+1);out.get(e.source).push(e.target);}}
  const queue=nodes.filter(n=>!degree.get(n.id)).map(n=>n.id);
  for(let i=0;i<queue.length;i++)for(const b of out.get(queue[i])){rank.set(b,Math.max(rank.get(b),rank.get(queue[i])+1));degree.set(b,degree.get(b)-1);if(!degree.get(b))queue.push(b);}
 }
 const rows=new Map();for(const n of nodes){const r=rank.get(n.id);if(!rows.has(r))rows.set(r,[]);rows.get(r).push(n);}
 const positions=new Map(),bands=[];let y=65;
 for(const [r,items] of [...rows].sort((a,b)=>a[0]-b[0])){
  const top=y-48;
  for(let start=0;start<items.length;start+=3){const row=items.slice(start,start+3),gap=230;row.forEach((n,j)=>positions.set(n.id,{x:360+(j-(row.length-1)/2)*gap,y}));y+=124;}
  bands.push({rank:r,top,bottom:y-76});
 }
 return {positions,bands,width:720,height:Math.max(180,y-48)};
}
function svg(graph,options,data){
 const {positions,bands,width,height}=layout(graph),color=a=>options.color?.(a)||palette[data.world.actors.indexOf(a)%palette.length]||'#607286';
 const marker='graph-arrow-'+data.id.replace(/[^\w-]/g,'');
 let body=`<defs><marker id="${marker}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1L9 5L1 9" fill="none" stroke="context-stroke" stroke-width="1.7"/></marker></defs>`;
 for(const group of graph.groups||[]){const bs=bands.filter(b=>group.ranks.includes(b.rank));if(bs.length)body+=`<rect class="graph-phase" x="8" y="${bs[0].top-13}" width="704" height="${bs.at(-1).bottom-bs[0].top+67}" rx="12"/><text class="graph-label phase-label" x="22" y="${bs[0].top+3}">${esc(group.label)}</text>`;}
 graph.edges.forEach((edge,i)=>{
  const a=positions.get(edge.source),b=positions.get(edge.target);if(!a||!b)return;
  let d,lx,ly;const repeat=edge.kind==='repeat',reverse=b.y<=a.y;
  if(edge.source===edge.target){d=`M${a.x+101} ${a.y-15}C${a.x+139} ${a.y-72} ${a.x+139} ${a.y+72} ${a.x+101} ${a.y+15}`;lx=a.x;ly=a.y+56;}
  else if(reverse||b.y-a.y>124){const lane=a.x<=360?10+(i%3)*6:710-(i%3)*6,ay=a.y+38,by=b.y-38,exit=ay+12+(i%3)*4,entry=by-12-(i%3)*4;d=`M${a.x} ${ay}V${exit}H${lane}V${entry}H${b.x}V${by}`;}
  else {const ay=a.y+38,by=b.y-38;d=`M${a.x} ${ay}C${a.x} ${(ay+by)/2} ${b.x} ${(ay+by)/2} ${b.x} ${by}`;lx=(a.x+b.x)/2;ly=(ay+by)/2-5;}
  const cls=repeat?'repeat':edge.conditional?'conditional':'order';
  body+=`<path class="graph-edge ${cls}" data-from="${esc(edge.source)}" data-to="${esc(edge.target)}" d="${d}" marker-end="url(#${marker})"><title>${esc(edge.label||(edge.conditional?'Порядок в части стартов':'Строгий порядок'))}</title></path>`;
  if(edge.label&&edge.source===edge.target)body+=`<text class="graph-label edge-label" x="${lx}" y="${ly}" text-anchor="middle">${esc(edge.label)}</text>`;
 });
 for(const n of graph.nodes){
  const {x,y}=positions.get(n.id),c=color(n.actor),raw=n.label||options.actionName?.({id:n.action,args:{}})||n.action.replaceAll('_',' '),name=raw+(n.occurrence>1?' · повтор '+n.occurrence:'');
  const {lines,size}=caption(name),leading=size+3,first=5-(lines.length-1)*leading/2;
  body+=`<g class="graph-node ${n.optional?'optional':'required'}" data-node="${esc(n.id)}" transform="translate(${x} ${y})" style="--actor-color:${c}"><title>${esc(name)}</title><rect x="-101" y="-38" width="202" height="76" rx="11" fill="${n.optional?'white':c+'14'}" stroke="${c}"/>${lines.map((l,i)=>`<text class="graph-label action-label" style="font-size:${size}px" x="0" y="${first+i*leading}" text-anchor="middle">${esc(l)}</text>`).join('')}${n.reveals?.length?'<path class="reading-mark" d="M73 -38Q82 -45 91 -38Q82 -31 73 -38Z M82 -41v6"><title>Действие может обновить частное показание</title></path>':''}</g>`;
 }
 return `<svg class="action-graph-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Граф действий среды">${body}</svg>`;
}
function render(data,options={}){
 const graph=window.ACTION_GRAPH_DATA?.[data.id];if(!graph)return '';
 const roles=data.world.actors.map((a,i)=>`<span class="graph-role"><i style="background:${options.color?.(a)||palette[i%palette.length]}"></i>${esc(options.roleName?.(a)||a)}</span>`).join('');
 const readings=graph.nodes.filter(n=>n.reveals?.length).map(n=>`<li><strong>${esc(n.label||options.actionName?.({id:n.action,args:{}})||n.action)}</strong>: ${n.reveals.map(r=>`${esc(options.fieldName?.(r.field)||r.field)} — ${esc(r.observers.map(a=>options.roleName?.(a)||a).join(', '))}`).join('; ')}</li>`);
 const exact=graph.type==='exact-order-union';
 return `<section class="action-graph${labels?'':' no-labels'}${zoom?' zoomed':''}" aria-label="Граф действий"><div class="graph-heading"><div><h2>Граф действий</h2><p>${graph.nodes.length} карточек · ${exact?'условные ветви успешных путей':'повторения и фазы'}</p></div><div class="graph-controls"><label><input id="graph-labels" type="checkbox" ${labels?'checked':''}>Подписи действий</label><button class="button secondary" id="graph-zoom" aria-pressed="${zoom}">${zoom?'Вписать граф':'Увеличить граф'}</button></div></div><div class="graph-roles" aria-label="Цвета исполнителей">${roles}</div><div class="graph-scroll" tabindex="0" aria-label="Область графа, доступна прокрутка">${svg(graph,options,data)}</div><p class="graph-key">${exact?'Заливка — действие во всех успешных путях; контур — условное. Сплошная стрелка — порядок на всех стартах, штриховая — в части стартов.':'Пунктир — условие или смена фазы; золотой — возможность повторения. Условие можно прочитать, наведя на стрелку.'} ${readings.length?'Знак глаза — действие может обновить частное показание.':''}</p><details class="graph-details"><summary>Как читать граф и что проверено</summary><p>${esc(graph.scope)}</p><p>${esc(graph.detail||'')}</p>${readings.length?`<details><summary>Какие действия могут обновить частную информацию</summary><ul>${[...new Set(readings)].join('')}</ul><p>Здесь перечислены доступные по правилам показания, без значений выбранного старта. Изменение показания не означает его доставку другим участникам.</p></details>`:''}${graph.omittedActions?.length?`<p>В успешные пути выбранных стартов не вошли: ${graph.omittedActions.map(a=>esc(options.actionName?.({id:a,args:{}})||a)).join(', ')}.</p>`:''}<p class="muted">Источник: ${esc(graph.source||'правила среды')}.</p></details></section>`;
}
function setLabels(value){labels=Boolean(value);document.querySelector('.action-graph')?.classList.toggle('no-labels',!labels);}
document.addEventListener('change',e=>{if(e.target.id==='graph-labels')setLabels(e.target.checked);});
document.addEventListener('click',e=>{if(e.target.closest('#graph-zoom')){zoom=!zoom;const panel=document.querySelector('.action-graph'),button=document.querySelector('#graph-zoom');panel?.classList.toggle('zoomed',zoom);if(button){button.textContent=zoom?'Вписать граф':'Увеличить граф';button.setAttribute('aria-pressed',String(zoom));}}});
window.ActionGraph={render,setLabels};
})();
