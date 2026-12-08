/* Immutable observations -> deterministic object poses. No environment or policy code. */
(()=>{'use strict';
const C={A:'#3266c9',B:'#087f8c',C:'#a96620',D:'#8556a8'},ink='#526d61',red='#b15c4b';
const META={
 E039:{title:'Выбор рейса и оплата',goal:'Забронировать самый ранний рейс, который проходит правила и платёжный лимит.',roles:{A:'A · Рейсы',B:'B · Оплата',C:'C · Правила',D:'D · Бронь'}},
 E112:{title:'Замена билета или возврат резерва',goal:'Оформить застрахованную замену либо отменить нестрахованную, вернуть удержание и сохранить старый билет.',roles:{A:'A · Запрос',B:'B · Страховка',C:'C · Бронь',D:'D · Оплата'}},
 E115:{title:'Кому достанется раннее место',goal:'Распределить места в срок и оплатить билеты с наименьшими общими потерями.',roles:{A:'A · Пассажир',B:'B · Пассажир',C:'C · Места',D:'D · Оплата'}}
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);},lerp=(a,b,p)=>a+(b-a)*p;
const euro=x=>x==null?'—':'€'+(x/100).toLocaleString('ru-RU',{maximumFractionDigits:2});
const units=x=>x==null?'—':(x/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' ед.';
const clock=x=>x==null?'—':String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');
const txt=(x,y,t,cls='label',extra='')=>`<text x="${x}" y="${y}" class="${cls}" ${extra}>${esc(t)}</text>`;
const group=(key,x,y,inside,extra='')=>`<g data-object="${key}" transform="translate(${x.toFixed(3)} ${y.toFixed(3)})" ${extra}>${inside}</g>`;
const rect=(x,y,w,h,fill='#fff',stroke=ink,rx=8,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="2" ${extra}/>`;
const line=(x1,y1,x2,y2,color=ink,w=2,extra='')=>`<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" ${extra}/>`;
const shadow=(x,y,rx,ry)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#514d3a" opacity=".1"/>`;
const check=(x,y,color=ink)=>`<path d="M${x-12} ${y}l9 9 20-23" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
const cross=(x,y,color=red)=>`<path d="M${x-10} ${y-10}l20 20m0-20-20 20" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`;
const plane=(x,y,color)=>`<path d="M${x} ${y}l10-3 5-13 5 1-2 12 14-4 4 3-17 8-2 10-5 1-2-9-10 2Z" fill="${color}"/>`;
function board(){return `<defs><linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eee4cc"/><stop offset="1" stop-color="#e1d3b4"/></linearGradient><linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5f8f5"/><stop offset="1" stop-color="#b9cbc3"/></linearGradient><linearGradient id="seat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9baeb3"/><stop offset="1" stop-color="#617c83"/></linearGradient><clipPath id="table-clip"><rect x="12" y="8" width="836" height="518" rx="24"/></clipPath></defs>${rect(12,8,836,518,'url(#wood)','#c7b48e',24)}<g clip-path="url(#table-clip)" opacity=".22">${[34,126,259,385,490].map((y,i)=>`<path d="M28 ${y}Q${260+i*15} ${y-20} 834 ${y+7}" fill="none" stroke="#b6a37d"/>`).join('')}</g>`;}
function ticket(key,x,y,w,h,heading,main,footer,color=C.A,extra=''){
 if(h>90&&h<=105)return group(key,x,y,shadow(w/2,h+6,w*.46,6)+rect(0,0,w,h,'#fffdf5',color,10)+txt(w/2,40,heading+' · '+main,'value','text-anchor="middle"')+txt(w/2,80,footer,'label','text-anchor="middle"')+extra);
 if(h<=90)return group(key,x,y,shadow(w/2,h+6,w*.46,6)+rect(0,0,w,h,'#fffdf5',color,10)+txt(w/2,29,heading+' · '+main,'small','text-anchor="middle" style="font-weight:600"')+txt(w/2,61,footer,'small','text-anchor="middle"')+extra);
 return group(key,x,y,shadow(w/2,h+8,w*.48,9)+rect(0,0,w,h,'#fffdf5',color,10)+`<path d="M${w-38} 7V${h-7}" stroke="#c6c8b7" stroke-dasharray="5 5"/>`+plane(15,27,color)+txt(55,30,heading,'label')+txt(16,h*.58,main,'value')+txt(16,h-13,footer,'small')+extra);
}
function stamp(x,y,p,color=C.C,label=''){
 const dy=-65+65*Math.sin(Math.PI*clamp(p/.78));
 return group('stamp',x,y+dy,rect(-18,-35,36,32,color,color,7)+rect(-43,-5,86,17,'#d7c6a6',color,4)+txt(0,40,label,'small','text-anchor="middle"'));
}
function printer(x,y,color=C.D){
 return group('printer',x,y,shadow(96,122,103,10)+`<path d="M0 22L20 0h152l20 22v85H0Z" fill="url(#metal)" stroke="#7c9990" stroke-width="2"/>`+rect(14,32,164,50,'#dce7df','#92aaa0',6)+rect(28,78,138,13,'#5e716b','#5e716b',2)+`<circle cx="169" cy="49" r="7" fill="${color}"/>`+line(20,105,174,105,'#93a69c',3));
}
function terminal(x,y,color=C.D,screen=''){
 return group('terminal',x,y,shadow(70,128,80,11)+`<path d="M15 0h112l18 108-18 17H0Z" fill="url(#metal)" stroke="#6e8d80" stroke-width="2"/>`+rect(26,12,87,36,'#e7f2e7','#819d8e',4)+txt(69,38,screen,'small',`text-anchor="middle" style="font-size:${screen.length>8?13:screen.length>6?16:20}px"`)+[0,1,2].map(r=>[0,1,2].map(c=>rect(28+c*28,62+r*16,18,8,r===2&&c===2?color:'#d2ded3','#94a494',2)).join('')).join('')+rect(12,115,98,5,'#4e6255','#4e6255',2));
}
function paymentCard(key,x,y,color=C.B,label=''){
 return group(key,x,y,shadow(55,69,55,6)+rect(0,0,110,66,'#edf5ef',color,8)+rect(0,14,110,12,color,color,0)+rect(14,35,18,15,'#d6c48c','#ad9a69',3)+txt(45,53,label,'small'));
}
function money(key,x,y,label,color=C.D){
 return group(key,x,y,shadow(47,57,51,7)+[8,4,0].map(d=>rect(d,9-d,96,44,'#e9eedb',color,3)).join('')+`<ellipse cx="53" cy="30" rx="24" ry="14" fill="#d3dfbd"/>`+txt(53,38,label,'small','text-anchor="middle"'));
}
function wallet(x,y,value){
 return group('wallet',x,y,shadow(100,116,110,11)+rect(0,0,200,105,'#967951','#79613f',14)+`<path d="M10 15h177v74H10Z" fill="none" stroke="#b59b71" stroke-dasharray="4 5"/>`+rect(147,35,62,38,'#aa8c61','#755d3d',7)+`<circle cx="167" cy="54" r="6" fill="#dbbf7c"/>`+rect(17,25,118,49,'#fff9e8','#d0b98d',5)+txt(76,58,value,'value','text-anchor="middle"'));
}
function folder(key,x,y,angle,status,color=C.B){
 const lidWidth=135*Math.max(.05,Math.cos(angle*Math.PI/180));
 return group(key,x,y,shadow(72,134,85,10)+`<path d="M0 14h35l10-13h101v127H0Z" fill="#f7edcd" stroke="${color}" stroke-width="2"/>`+rect(13,25,119,88,'#fffdf5','#d6cbb0',3)+(status==='unavailable'?cross(73,67):status==='available'?check(73,67,color):txt(73,76,'?','large','text-anchor="middle"'))+`<path data-motion="insurance-cover" d="M0 14h${lidWidth}v114H0Z" fill="#a8b7a0" stroke="${color}" stroke-width="2"/>`+txt(73,162,status==='pending'?'Ответ ещё неизвестен':status==='unavailable'?'B · отказ':'B · доступна','small','text-anchor="middle"'));
}
let episode,timeline=[];
function active(step){return Object.entries(step?.actions||{}).filter(([,a])=>a.id!=='wait');}
function presentSlot(slot){return slot?.startsWith('early')?'09:00':'11:00';}
function transition(context,field){return context.before[field]!==context.after[field];}
function caption(ctx){
 const {card_id:id}=episode,{before:b,after:a,part,p}=ctx,acts=active(part),ids=acts.map(([,x])=>x.id);
 if(!part)return id==='E039'?'У каждой роли есть свои данные для выбора рейса.':id==='E112'?'Старый билет действует; новая бронь ещё не создана.':'A держит ранний резерв; важность времени у пассажиров разная.';
 if(!acts.length){
  if(id==='E112'&&a.RefundedCents>b.RefundedCents)return `Все роли выбирают ожидание; после раунда система автоматически зачисляет ${euro(a.RefundedCents)}.`;
  return 'Все четыре роли выбирают ожидание в этом раунде.';
 }
 if(id==='E039'){
  const [actor,call]=acts[0]||['',{}],offer=call.args?.offer_id;
  if(call.id==='read_flight_offers')return `A открывает предложения: F1, F3 и ${a.EconomyOfferId}.`;
  if(call.id==='approve_policy')return `C: рейс ${offer} ${a[offer+'PolicyStamp']>0?'проходит правила поездки.':'не проходит правила поездки.'}`;
  if(call.id==='authorize_offer')return a.AuthorizationApproved?`B разрешает оплату ${offer}: выдан ${a.AuthorizationToken}.`:`B не разрешает оплату ${offer}.`;
  if(call.id==='book_offer')return `D бронирует ${offer}: ${clock(a.BookedArrivalMinutes)}, ${euro(a.CapturedFareCents)}.`;
 }
 if(id==='E112'){
  if(ids.includes('create_replacement'))return p<.63?`A создаёт новую бронь; ${euro(a.HeldCents)} удержаны.`:`После создания B видит: страховка ${a.QuoteStatus==='available'?'доступна.':'недоступна.'}`;
  if(ids.includes('cancel_replacement'))return 'Страховка недоступна: команда отменяет новую бронь и выбирает возврат; старый билет остаётся.';
  if(ids.includes('refund_payment'))return 'D запрашивает возврат; деньги пока удержаны.';
  if(a.RefundedCents>b.RefundedCents)return `Возврат завершён автоматически: ${euro(a.RefundedCents)} возвращены.`;
  if(ids.includes('purchase_insurance'))return `B оформляет страховку на ${a.PolicyBookingId}.`;
  if(ids.includes('settle_payment'))return `D оплачивает замену и страховку: ${euro(a.SettledCents)}.`;
  if(ids.includes('confirm_replacement'))return 'C подтверждает оплаченную замену; старый билет закрыт.';
 }
 if(id==='E115'){
  const holdActs=acts.filter(([,a])=>a.id.startsWith('reserve_slot')||a.id.startsWith('release_slot'));
  if(holdActs.length)return holdActs.map(([who,act])=>act.id.startsWith('release')?`${who} освобождает ранний резерв`:`${who} резервирует ${presentSlot(act.args.slot)}${act.args.slot.endsWith('saver')?' эконом':''}`).join('; ')+'.';
  if(ids.includes('confirm_allocation'))return `C подтверждает оба билета: ${a.QuoteFareUnits*5} ед.`;
  if(ids.includes('pay_allocation'))return `D оплачивает билеты; остаток ${a.PaymentBalanceUnits*5} ед.`;
 }
 return 'Команда выполняет записанный ход.';
}
function scene039(ctx){
 const {before:b,after:a,p,q}=ctx,s=p>=.72?a:b,acts=active(ctx.part),call=acts[0]?.[1]||{},op=call.id,offer=call.args?.offer_id;
 const quoteNew=transition(ctx,'QuoteVersion'),quoteShown=quoteNew?(p>.08):s.QuoteVersion>0,quote=quoteNew?a:s;
 let z=board();
 z+=txt(40,41,'A · предложения','label')+txt(440,41,`B · лимит ${euro(s.PaymentLimitCents)}`,'label');
 const cards=quoteShown?[{id:'F1',time:quote.F1QuoteArrivalMinutes,fare:quote.F1QuoteFareCents},{id:'F3',time:quote.F3QuoteArrivalMinutes,fare:quote.F3QuoteFareCents},{id:quote.EconomyOfferId,time:quote.EconomyQuoteArrivalMinutes,fare:quote.EconomyQuoteFareCents}]:[];
 z+=rect(32,59,790,176,'#c7d4cb','#8ca598',11)+line(47,224,807,224,'#809a8b',5);
 if(!quoteShown)z+=txt(425,142,'Котировка ещё не открыта','value','text-anchor="middle"');
 cards.forEach((card,i)=>{
  const x=47+i*257,baseY=73,dy=quoteNew?lerp(-38,0,q):0,stampValue=(op==='approve_policy'&&offer===card.id&&p<.51)?b[card.id+'PolicyStamp']:s[card.id+'PolicyStamp'];
  const mark=stampValue?`<circle cx="205" cy="79" r="24" fill="#fffdf5" stroke="${stampValue>0?C.C:red}" stroke-width="2.5"/>${stampValue>0?check(205,80,C.C):cross(205,80)}`:'';
  z+=ticket('offer-'+card.id,x,baseY+dy,240,143,card.id,clock(card.time),euro(card.fare),op==='approve_policy'&&offer===card.id?C.C:C.A,mark);
  if(op==='approve_policy'&&offer===card.id&&p<.82)z+=stamp(x+201,baseY+66,p,C.C);
 });
 z+=txt(43,270,`C · до ${clock(s.LatestArrivalMinutes)} · лимит ${euro(s.PolicyLimitCents)}`,'label');
 z+=terminal(53,319,C.B,s.AuthorizationApproved?'РАЗРЕШЕНО':'ОЖИДАНИЕ');
 const authNew=transition(ctx,'AuthorizationToken'),auth=(authNew&&p>.1)?a:s;
 if(auth.AuthorizationToken!=='none'){
  const x=authNew?lerp(73,220,q):220,y=authNew?lerp(365,331,q):331;
  z+=paymentCard('authorization-card',x,y,C.B,auth.AuthorizationOfferId);
  z+=txt(220,425,auth.AuthorizationToken,'label');
 }
 z+=printer(593,319,C.D);
 if(op==='book_offer'&&p<.7&&b.AuthorizationApproved)z+=paymentCard('checkout-card',lerp(240,602,q),lerp(335,349,q),C.B,b.AuthorizationOfferId);
 const bookedNew=transition(ctx,'BookedOfferId'),booked=bookedNew?a:s;
 if(booked.BookedOfferId!=='none'&&(!bookedNew||p>.13)){
  const y=bookedNew?lerp(351,412,q):412;
  z+=ticket('booked-ticket',535,y,255,100,booked.BookedOfferId,clock(booked.BookedArrivalMinutes),euro(booked.CapturedFareCents),C.D);
 }
 return z;
}
function scene112(ctx){
 const {before:b,after:a,p,q}=ctx,s=p>=.72?a:b,ids=active(ctx.part).map(([,act])=>act.id),creating=ids.includes('create_replacement'),refund=a.RefundedCents>b.RefundedCents,settle=ids.includes('settle_payment');
 let z=board();
 z+=txt(38,42,'A / C · билеты','label')+txt(617,42,'B · страховка','label');
 z+=ticket('old-ticket',35,72,235,122,s.OldBookingId,'Старый билет',s.OldBookingActive?'ДЕЙСТВУЕТ':'ЗАКРЫТ',C.A,s.OldBookingActive?'':cross(198,74));
 z+=printer(325,55,C.A);
 if(a.ReplacementId&&(b.ReplacementId||p>.1)){
  const x=creating?lerp(332,310,q):310,y=creating?lerp(85,158,q):158;
  const status=p>.6?a.BookingStatus:b.BookingStatus;
  const footer=status==='cancelled'?'ОТМЕНЕНА':status==='active'?'ДЕЙСТВУЕТ':'НОВАЯ БРОНЬ';
  z+=ticket('replacement-ticket',x,y,265,121,a.ReplacementId,footer,'A / C',status==='cancelled'?red:C.A,status==='cancelled'?cross(227,75):status==='active'?check(225,74,C.C):'');
  if((ids.includes('cancel_replacement')||ids.includes('confirm_replacement'))&&p<.8)z+=stamp(515,212,p,C.C);
 }
 const quoteChanged=transition(ctx,'QuoteStatus'),quoteP=creating?ease((p-.64)/.25):1,showQuote=creating?p>.64:true;
 const quoteStatus=showQuote?a.QuoteStatus:b.QuoteStatus,angle=quoteStatus==='pending'?0:quoteChanged?quoteP*88:88;
 z+=folder('insurance',644,64,angle,quoteStatus);
 if(a.PolicyBookingId&&(b.PolicyBookingId||p>.15)){
  const y=ids.includes('purchase_insurance')?lerp(82,159,q):159;
  z+=group('insurance-certificate',658,y,rect(0,0,119,85,'#fffdf5',C.B,3)+check(60,33,C.B)+txt(60,72,euro(a.PolicyPremiumCents),'small','text-anchor="middle"'));
 }
 const walletValue=p>.72?a.AvailableCents:b.AvailableCents;
 z+=txt(38,323,'D · платёжный счёт','label')+wallet(42,348,euro(walletValue));
 z+=rect(328,365,207,97,'#c3d0c5','#91a08e',9)+`<path d="M328 365l17-21h171l19 21" fill="#dbe2d4" stroke="#91a08e" stroke-width="2"/>`+txt(430,492,'УДЕРЖАНИЕ','small','text-anchor="middle"');
 let mx=380,my=383,mLabel=euro(a.HeldCents||b.HeldCents);
 if(creating){mx=lerp(87,380,q);my=lerp(371,383,q);}
 if(refund){mx=lerp(380,87,q);my=lerp(383,371,q);}
 if(settle){mx=lerp(380,663,q);my=lerp(383,391,q);}
 if((b.HeldCents||a.HeldCents)&&(!(refund||settle)||p<.9))z+=money('held-money',mx,my,mLabel,C.D);
 z+=terminal(658,354,C.D,settle&&p>.72?'ОПЛАЧЕНО':'СЧЁТ');
 const requested=ids.includes('refund_payment'),settled=a.SettledCents>b.SettledCents,receipt=a.RefundedCents>0||a.SettledCents>0||a.RefundTicks>0;
 if(receipt){
  const amount=a.RefundedCents||a.SettledCents||b.HeldCents,progress=(requested||refund||settled)?q:1,height=requested?lerp(8,52,progress):refund||settled?lerp(52,104,progress):a.RefundTicks?52:104;
  z+=group('payment-receipt',604,462-height/2,rect(0,0,198,height,'#fffdf4',C.D,3)+(height>34?txt(99,28,a.RefundTicks?'ЗАПРОС ВОЗВРАТА':a.RefundedCents?'ВОЗВРАТ':'ОПЛАТА','small','text-anchor="middle"'):'')+(height>75?txt(99,66,euro(amount),'value','text-anchor="middle"'):''));
 }
 return z;
}
function seat(slot,x,y,w,s,occupied){
 const early=slot.startsWith('early'),saver=slot.endsWith('saver'),fare=s[early?(saver?'EarlySaverFare':'EarlyFare'):(saver?'LateSaverFare':'LateFare')];
 const body=`${shadow(58,148,65,10)}<path d="M22 124l-5 22m77-22 8 22" stroke="#60757a" stroke-width="7"/><path d="M12 17Q12 0 28 0h60q17 0 18 17l-5 87H19Z" fill="url(#seat)" stroke="#5d777e" stroke-width="3"/><rect x="23" y="12" width="70" height="23" rx="8" fill="#b7c5c6"/><path d="M12 93h95l8 34H2Z" fill="#8aa0a4" stroke="#5d777e" stroke-width="3"/><path d="M0 78v32m117-32v32" stroke="#4e6970" stroke-width="8" stroke-linecap="round"/>`;
 return group('seat-'+slot,x,y,body+txt(58,-21,early?'09:00':'11:00','value','text-anchor="middle"')+txt(58,185,(saver?'эконом · ':'')+units(fare),'small','text-anchor="middle"'));
}
function scene115(ctx){
 const {before:b,after:a,p,q}=ctx,s=p>=.72?a:b,acts=active(ctx.part),ids=acts.map(([,act])=>act.id),slots=['early',...(a.OffersEarlySaver?['early_saver']:[]),'late',...(a.OffersLateSaver?['late_saver']:[])];
 const coords=Object.fromEntries(slots.map((slot,i)=>[slot,{x:slots.length===2?180+i*355:72+i*197,y:88}]));
 let z=board();
 z+=txt(35,42,'C · доступные места','label');
 slots.forEach(slot=>{const c=coords[slot];z+=seat(slot,c.x,c.y,120,s);});
 for(const actor of ['A','B']){
  const pre=b['Hold'+actor],post=a['Hold'+actor],base={x:actor==='A'?90:235,y:324},pos=slot=>slot&&coords[slot]?{x:coords[slot].x+31,y:coords[slot].y+68}:base;
  const from=pos(pre),to=pos(post),moved=pre!==post,x=moved?lerp(from.x,to.x,q):to.x,y=moved?lerp(from.y,to.y,q):to.y;
  z+=group('reservation-'+actor,x,y,`<path d="M0 0h59v48l-8 9H0Z" fill="#fffaf0" stroke="${C[actor]}" stroke-width="3"/><circle cx="9" cy="10" r="3" fill="none" stroke="${C[actor]}"/><path d="M9 10Q-9 5-6-12" fill="none" stroke="${C[actor]}" stroke-width="2"/>`+txt(31,39,actor,'large',`text-anchor="middle" style="fill:${C[actor]}"`));
 }
 z+=txt(41,422,`A · потери позже: ${units(s.LateLossA)}`,'label')+txt(41,458,`B · потери позже: ${units(s.LateLossB)}`,'label');
 z+=printer(400,346,C.C)+terminal(669,345,C.D,s.Paid?'ОПЛАЧЕНО':'ОПЛАТА');
 const printing=ids.includes('confirm_allocation');
 if(a.TicketA&&a.TicketB&&(b.TicketA||p>.12)){
  const dy=printing?lerp(-42,0,q):0;
  ['A','B'].forEach((who,i)=>{const slot=a['Ticket'+who];z+=ticket('ticket-'+who,352+i*135,435+dy,130,80,who,presentSlot(slot),slot.endsWith('saver')?'эконом':'обычный',C[who]);});
 }
 if(ids.includes('pay_allocation')&&p<.86)z+=paymentCard('payment-card',lerp(580,685,q),lerp(300,392,q),C.D,'D');
 z+=txt(679,506,`D · ${s.PaymentBalanceUnits*5} ед.`,'label');
 return z;
}
function summary(state){
 if(!episode.outcome.success)return 'Запись завершена; цель не достигнута.';
 if(episode.card_id==='E039')return `Забронирован ${state.BookedOfferId} · ${clock(state.BookedArrivalMinutes)} · ${euro(state.CapturedFareCents)}`;
 if(episode.card_id==='E112')return state.OldBookingActive?`Старый билет сохранён · возврат ${euro(state.RefundedCents)}`:`Новая бронь активна · оплачено ${euro(state.SettledCents)}`;
 const loss=(state.TicketA?.startsWith('late')?state.LateLossA:0)+(state.TicketB?.startsWith('late')?state.LateLossB:0);
 return `Билеты ${state.QuoteFareUnits*5} ед. · потери ${loss/100} ед. · оплачено`;
}
function topology(step){
 const total=episode.steps.length,columns=episode.steps.map((s,i)=>({x:30+i*(320/Math.max(1,total-1)),actions:active(s)}));
 let svg='<svg viewBox="0 0 380 110" aria-label="Порядок записанных операций">';
 for(let i=1;i<columns.length;i++)svg+=`<path d="M${columns[i-1].x} 55Q${(columns[i-1].x+columns[i].x)/2} 40 ${columns[i].x} 55" fill="none" stroke="#a8b9b0" stroke-width="2"/>`;
 columns.forEach((col,i)=>col.actions.forEach(([actor],j)=>{const y=55+(j-(col.actions.length-1)/2)*38;svg+=`<circle cx="${col.x}" cy="${y}" r="${i+1===step?12:9}" fill="${i+1<=step?C[actor]:'#fff'}" stroke="${C[actor]}" stroke-width="3"/>`; }));
 return '<h2>Порядок этого эпизода</h2>'+svg+'</svg><p>Цвет вершины — исполнитель</p>';
}
function teamFacts(s){
 if(episode.card_id==='E039')return `<p><b style="color:${C.B}">B</b> · платёжный лимит ${euro(s.PaymentLimitCents)}</p><p><b style="color:${C.C}">C</b> · прибытие до ${clock(s.LatestArrivalMinutes)}</p>`;
 if(episode.card_id==='E112')return '<p>Сначала новая бронь.</p><p>Затем ответ страховщика.</p>';
 return `<p><b style="color:${C.D}">D</b> · бюджет ${units(s.BudgetCents)}</p><p>Потери от задержки входят в цель, а не в платёж.</p>`;
}
function validate(d){
 if(d?.version!=='travel-object-scene-v1'||!META[d.card_id]||JSON.stringify(d.actors)!=='["A","B","C","D"]'||!Array.isArray(d.steps)||typeof d.outcome?.success!=='boolean')throw Error('Expected prepared travel-object-scene-v1 data from render.py.');
 if(d.source?.model_gameplay!==false)throw Error('Only explicitly labelled CPU records are supported.');
 if(JSON.stringify(d).includes('RawPaymentSecret')||Object.keys(d.field_visibility||{}).some(k=>!d.field_visibility[k].length))throw Error('Scene data contains an excluded observation field.');
 for(const [i,s]of d.steps.entries())if(s.step!==i+1||!s.before||!s.after||!s.actions)throw Error('Invalid scene step.');
}
function loadEpisode(data){
 validate(data);episode=structuredClone(data);timeline=[{start:0,end:1700,step:0}];let end=1700;
 for(const step of episode.steps){const ids=active(step).map(([,a])=>a.id),duration=ids.includes('create_replacement')?3900:episode.card_id==='E115'?3000:2800;timeline.push({start:end,end:end+duration,step:step.step});end+=duration;}
 const duration=end+2200;window.episodeReplay.durationMs=duration;window.episodeReplay.timeline=timeline;window.episodeReplay.provenance={episode_id:episode.episode_id,configuration_id:episode.configuration_id,source:episode.source};
 const m=META[episode.card_id];document.querySelector('#intro').innerHTML=`<h1>${m.title}</h1><p>${m.goal}</p><small>CPU-повтор · общие наблюдения команды</small>`;
 document.querySelector('#team').innerHTML=CommunicationScene.render([],{actors:episode.actors,channels:[{id:'ideal-team',members:episode.actors,kind:'shared'}],full:true,color:a=>C[a],name:a=>m.roles[a]})+`<div class="team-facts">${teamFacts(episode.initial)}</div>`;
 // Shared protocol access is drawn with solid links; no send/delivery events exist.
 document.querySelector('#team svg').setAttribute('aria-label','Команда и общий протокол наблюдений; записанных сообщений нет');
 return seek(0);
}
function seek(timeMs){
 const ms=Math.max(0,Math.min(window.episodeReplay.durationMs,Number(timeMs)||0));const t=timeline.find(t=>ms<t.end)||timeline.at(-1),part=t.step?episode.steps[t.step-1]:null,p=part?clamp((ms-t.start)/(t.end-t.start)):0;
 const before=part?part.before:episode.initial,after=part?part.after:episode.initial,ctx={before,after,part,p,q:ease(p/.75)};
 document.querySelector('#topology').innerHTML=topology(t.step);document.querySelector('#caption').textContent=caption(ctx);document.querySelector('#world').innerHTML=episode.card_id==='E039'?scene039(ctx):episode.card_id==='E112'?scene112(ctx):scene115(ctx);
 document.querySelector('#outcome').textContent=ms>=timeline.at(-1).end?summary(after):'';
 document.querySelector('#stage').dataset.episode=episode.episode_id;document.querySelector('#stage').dataset.step=t.step;document.querySelector('#stage').dataset.progress=p.toFixed(6);
 window.episodeReplay.current={step:t.step,progress:p,caption:document.querySelector('#caption').textContent,outcome:document.querySelector('#outcome').textContent,displayedState:p>=.72?after:before};
}
window.episodeReplay={durationMs:0,seek,loadEpisode,ready:Promise.resolve()};
try{loadEpisode(window.TRAVEL_EPISODE);window.episodeReplay.ready=document.fonts.ready.then(()=>seek(0));}catch(error){window.episodeReplay.ready=Promise.reject(error);throw error;}
})();
