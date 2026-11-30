/* Read-only communication visualization. Events come from delivered histories. */
(()=>{
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let current=null,mailMotion=true;
const palette=['#3266c9','#087f8c','#a96620','#8556a8','#ae4b6e','#52744a'];
const measure=document.createElement('canvas').getContext('2d');measure.font='15px Arial';
function person(x,y,color,label,board=false,sending=false,actor="",row=null,wrap=18,roleWidth=120){
 const fits=s=>measure.measureText(s).width<=roleWidth;
 const words=label.split(' ').flatMap(word=>{const parts=[];while(!fits(word)){let cut=word.length-1;while(cut>1&&!fits(word.slice(0,cut)+'‑'))cut--;parts.push(word.slice(0,cut)+'‑');word=word.slice(cut);}if(word)parts.push(word);return parts;});
 const lines=[''];for(const word of words){const n=lines.length-1;if(lines[n]&&!fits(lines[n]+' '+word))lines.push(word);else lines[n]+=(lines[n]?' ':'')+word;}
 if(lines.length>2){lines.length=2;while(!fits(lines[1]+'…'))lines[1]=lines[1].slice(0,-1);lines[1]+='…';}
 const shape=board?`<rect x="${x-22}" y="${y-27}" width="44" height="57" rx="4"/><path d="M${x-13} ${y-12}h26m-26 12h26m-26 12h18"/>`:`<circle cx="${x}" cy="${y-32}" r="13"/><path d="M${x} ${y-19}v10"/><rect x="${x-12}" y="${y-10}" width="24" height="35" rx="10"/><path d="M${x-11} ${y-2}l-17 18m39-18 17 ${sending?-7:18}M${x-6} ${y+25}l-8 23m20-23 8 23"/>`;
 return `<g class="team-person" data-person="${esc(label)}" data-actor="${esc(actor)}" ${row?.kind==='physical'&&row.target?`data-action-actor="${esc(actor)}" role="button" tabindex="0" aria-label="${esc(label+': '+row.label)}"`: ''} stroke="${color}" stroke-width="3.3" fill="#fff" stroke-linecap="round" stroke-linejoin="round">${shape}</g>${lines.map((s,i)=>`<text x="${x}" y="${y+70+i*18}" text-anchor="middle" fill="${color}" font-size="15" font-family="Arial,sans-serif">${esc(s)}</text>`).join('')}${actionCaption(row,actor,x,color,wrap,y)}`;
}
function actionCaption(row,actor,x,color,wrap,y){
 if(!row?.label)return '';
 const visible=row.kind==='send'?'Сообщает':row.kind==='wait'?'Ждёт':row.label;
 const words=visible.split(' ').flatMap(word=>{const parts=[];while(word.length>wrap){parts.push(word.slice(0,wrap-1)+'‑');word=word.slice(wrap-1);}if(word)parts.push(word);return parts;}),lines=[''];for(const w of words){const n=lines.length-1;if(lines[n].length+w.length+1>wrap&&lines[n])lines.push(w);else lines[n]+=(lines[n]?' ':'')+w;}
 const shown=lines.slice(0,2);if(lines.length>2)shown[1]+='…';
 return `<g class="person-action" ${row.kind==='physical'&&row.target?`data-action-actor="${esc(actor)}" role="button" tabindex="0" aria-label="${esc(row.label)}"`:''}><title>${esc(row.label)}</title>${shown.map((line,i)=>`<text x="${x}" y="${y+112+i*14}" fill="${color}" font-size="12" text-anchor="middle" font-family="Arial,sans-serif">${esc(line)}</text>`).join('')}</g>`;
}
function capabilityEdges(channels,options,ids){
 const allowed=(channels||[]).filter(channel=>options.full||(options.selected&&channel.members?.includes(options.selected))),order=new Map(ids.map((id,i)=>[id,i])),edges=new Map();
 for(const channel of allowed){
  const members=[...new Set((channel.members||[]).filter(id=>order.has(id)))],kind=channel.kind||(members.length>2?'shared':'pair');
  for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++){
   const pair=order.get(members[i])<order.get(members[j])?[members[i],members[j]]:[members[j],members[i]],key=pair.map(id=>order.get(id)).join(':');
   if(!edges.has(key))edges.set(key,{pair,kinds:new Set()});edges.get(key).kinds.add(kind);
  }
 }
 return [...edges.values()];
}
function diagram(events,options,animate){
 const ids=[...new Set([...options.actors,...(options.channels||[]).flatMap(c=>c.members||[]),...events.flatMap(e=>[e.sender,...e.recipients])])];
 const mobile=window.innerWidth<600,width=mobile?360:600,height=mobile?420:480,cx=width/2,cy=height*.39,rx=mobile?115:220,ry=height*.25;
 const coordinates=new Map(ids.map((id,i)=>{const angle=ids.length===1?-Math.PI/2:-Math.PI/2+2*Math.PI*i/ids.length;return [id,ids.length===1?[cx,cy]:[cx+rx*Math.cos(angle),cy+ry*Math.sin(angle)]];}));
 const x=id=>coordinates.get(id)[0],y=id=>coordinates.get(id)[1];
 const color=id=>options.color?.(id)||palette[options.actors.indexOf(id)%palette.length]||'#627286';
 const name=id=>options.name?.(id)||id;
 const links=capabilityEdges(options.channels,options,ids);
 const boundary=(id,toward)=>{const [px,py]=coordinates.get(id),[tx,ty]=coordinates.get(toward),dx=tx-px,dy=ty-py,rx=id.startsWith('board:')?22:26,ry=id.startsWith('board:')?30:48,norm=Math.hypot(dx/rx,dy/ry)||1;return [px+dx/norm,py+dy/norm];};
 const route=(a,b)=>{const first=ids.indexOf(a)<ids.indexOf(b)?a:b,last=first===a?b:a,mx=(x(a)+x(b))/2,my=(y(a)+y(b))/2,dx=mx-cx,dy=my-cy,distance=Math.hypot(dx,dy),fallback=Math.hypot(x(last)-x(first),y(last)-y(first))||1,ux=distance>1?dx/distance:-(y(last)-y(first))/fallback,uy=distance>1?dy/distance:(x(last)-x(first))/fallback,bend=Math.min(mobile?35:60,Math.hypot(x(a)-x(b),y(a)-y(b))*.22),start=boundary(a,b),end=boundary(b,a);return {start,end,path:`M ${start[0]} ${start[1]} Q ${mx+ux*bend} ${my+uy*bend} ${end[0]} ${end[1]}`};};
 const capabilityPaths=links.map(({pair,kinds})=>`<path class="comm-capability-edge" data-pair="${esc(pair.join(' ↔ '))}" data-channel-kind="${esc([...kinds].join(' '))}" d="${route(...pair).path}" fill="none" stroke="#b9c7d5" stroke-width="1.5"/>`).join('');
 let messagePaths='',envelopes='';
 events.forEach(event=>event.recipients.forEach(r=>{
  const {end,path}=route(event.sender,r);
  messagePaths+=`<path class="comm-route" data-sender="${esc(event.sender)}" data-recipient="${esc(r)}" d="${path}" fill="none" stroke="${color(event.sender)}" opacity=".65" stroke-width="2" stroke-dasharray="5 5"/>`;
  envelopes+=`<g class="comm-envelope ${animate?'comm-moving':''}" data-sender="${esc(event.sender)}" data-recipient="${esc(r)}" transform="translate(${end[0]} ${end[1]})" style="--route:path('${path}')"><rect x="-14" y="-10" width="28" height="20" rx="3" fill="#fff" stroke="${color(event.sender)}" stroke-width="2.3"/><path d="m-13-9 13 10 13-10" fill="none" stroke="${color(event.sender)}" stroke-width="1.8"/></g>`;
 }));
 const people=ids.map(id=>{const [px,py]=coordinates.get(id),nearest=ids.filter(other=>other!==id).reduce((min,other)=>Math.min(min,Math.hypot(px-x(other),py-y(other))),120),roleWidth=Math.min(126,Math.max(62,nearest*.82)),wrap=Math.max(7,Math.floor(roleWidth/6.5));return person(px,py,color(id),name(id),id.startsWith('board:'),animate&&events.some(e=>e.sender===id),id,(options.actionRows||[]).find(r=>r.actor===id),wrap,roleWidth);}).join('');
 return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Команда, доступные связи и фактические передачи сообщений">${capabilityPaths}${messagePaths}${people}${envelopes}</svg>`;
}
function summary(text){try{if(text.startsWith('NETCERT1:')){const d=JSON.parse(text.slice(9));return `Сообщает известные связи для ${Object.keys(d.adjacency||{}).length} вершин.`;}const d=JSON.parse(text);if(typeof d.flow==='boolean'&&Object.hasOwn(d,'block'))return `Пробный поток ${d.flow?'проходит':'не проходит'}. Блок ${d.block}.`;}catch{}return '';}
function preview(text){return text.length>210?text.slice(0,210)+'…':text;}
function communicationKey(options){
 const kinds=new Set((options.channels||[]).map(c=>c.kind||(c.members?.length>2?'shared':'pair'))),labels=[];
 if(kinds.has('shared'))labels.push('Сплошные линии показывают участников общего канала.');
 if(kinds.has('pair'))labels.push('Сплошная линия показывает доступный парный чат.');
 if(kinds.has('board'))labels.push(options.full?'Сплошные линии соединяют участников одной приватной доски.':'Сплошные линии ведут от вас к доступным анонимным доскам.');
 if(!labels.length)labels.push('Известных связей в этом виде нет.');
 labels.push('Пунктир с конвертом — фактическое сообщение.');if(options.topologyIncomplete)labels.push('Остальные связи неизвестны.');
 return labels.join(' ');
}
function render(events,options){
 const latest=events.length?Math.max(...events.map(e=>e.tick)):null,batch=events.filter(e=>e.tick===latest),name=options.name|| (x=>x);
 current={events:batch,options,selected:0};
 return `<section class="communication-scene${mailMotion?'':' mail-paused'}"><div class="section-head"><h3>Команда</h3><small>${latest===null?'До первой передачи':'Повтор передачи · такт '+latest}</small>${batch.length?`<button class="mail-motion" data-mail-motion aria-pressed="${!mailMotion}">${mailMotion?'Пауза писем':'Продолжить письма'}</button>`:''}</div><div class="comm-diagram">${diagram(batch,options,true)}</div><p class="action-key">${esc(communicationKey(options))}</p>${(options.actionRows||[]).some(r=>r.kind==='physical'&&r.target)?'<p class="action-key">Цвет предмета совпадает с цветом исполнителя.</p>':''}${batch.length?`<div class="comm-events">${batch.map((e,i)=>`<article class="comm-event"><button type="button" class="comm-select ${i===0?'active':''}" data-comm="${i}" aria-pressed="${i===0}">${esc(name(e.sender))} → ${esc(e.recipients.map(name).join(', '))}<span>${esc(e.channel)}</span></button>${summary(e.text)?`<p class="comm-summary">${esc(summary(e.text))}</p>`:''}<p class="comm-preview">${esc(preview(e.text))}</p><details><summary>Полный текст и доставка</summary><p>${esc(e.text)}</p><p>${esc(options.timing||'Доставлено после указанного такта; доступно перед следующим выбором. Движение повторяет этот переход.')}</p></details></article>`).join('')}</div>`:`<p class="empty">${esc(options.empty||'Пока сообщений нет. Люди показаны на своих местах; передача появится после отправки.')}</p>`}</section>`;
}
function fromChats(chats,channels,selected=null,full=false){
 const events=[];
 for(const c of channels){if(!full&&!c.members.includes(selected))continue;
  for(const h of chats[c.id]||[])for(const m of h.messages)events.push({tick:h.tick,sender:m.sender||'Анонимный участник',recipients:c.members.filter(a=>a!==m.sender),channel:c.members.length>2?'Общий чат':c.members.join(' ↔ '),text:m.content});
 }
 return events;
}
document.addEventListener('click',e=>{const motion=e.target.closest('[data-mail-motion]');if(motion){mailMotion=!mailMotion;document.querySelector('.communication-scene')?.classList.toggle('mail-paused',!mailMotion);motion.textContent=mailMotion?'Пауза писем':'Продолжить письма';motion.setAttribute('aria-pressed',String(!mailMotion));return;}const b=e.target.closest('[data-comm]');if(!b||!current)return;const n=Number(b.dataset.comm);if(n===current.selected)return;current.selected=n;document.querySelectorAll('[data-comm]').forEach((x,i)=>{x.classList.toggle('active',i===n);x.setAttribute('aria-pressed',String(i===n));});});
window.addEventListener('resize',()=>{const d=document.querySelector('.comm-diagram');if(d&&current){d.innerHTML=diagram(current.events,current.options,true);window.ActionOverlay?.mount(current.options);}});
window.CommunicationScene={render,fromChats,mountActions(){if(current)window.ActionOverlay?.mount(current.options);}};
})();
