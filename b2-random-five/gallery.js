"use strict";
const text=(tag,value,parent)=>{const node=document.createElement(tag);node.textContent=value;parent.append(node);return node;};
fetch("results.json").then(response=>{if(!response.ok)throw Error("Results unavailable");return response.json();}).then(data=>{
 document.querySelector("#summary").textContent=data.summary_ru;
 const number=value=>Number(value).toLocaleString("ru-RU");
 document.querySelector("#costs").textContent="Эксперимент: "+number(data.experiment_usage.total_tokens)+" токенов, "+data.experiment_usage.responses+" ответов. Подготовка кода, проверки и управление отдельно: не менее "+number(data.management_lower_bound.total_tokens)+" токенов, из них "+number(data.management_lower_bound.cached_input_tokens)+" — кэшированный вход. Кэш уже входит в сумму; reasoning уже входит в output. Это токены, не денежная стоимость. Срез: "+data.accounting_at_msk+".";
 for(const row of data.cards){
  const tr=document.createElement("tr");
  for(const value of [row.id+" ("+row.title_ru+")",row.status_ru,row.repairs+" / 5",row.reason_ru,number(row.tokens)])text("td",value,tr);
  document.querySelector("#results").append(tr);
  if(!row.accepted||!row.gif)continue;
  const section=document.createElement("section");section.id=row.id;
  text("h2",row.id+" ("+row.title_ru+")",section);text("p",row.description_ru,section);
  const img=document.createElement("img");img.alt=row.id+" ("+row.title_ru+"): записанное CPU-прохождение";
  img.src=row.poster||row.gif;img.loading="lazy";section.append(img);
  if(row.poster){const button=text("button","Показать GIF",section);button.addEventListener("click",()=>{const show=button.textContent==="Показать GIF";img.src=show?row.gif:row.poster;button.textContent=show?"Остановить GIF":"Показать GIF";});}
  const link=text("a","Скачать GIF",section);link.href=row.gif;link.download="";
  text("p",row.scope_ru,section).className="note";document.querySelector("#accepted").append(section);
 }
}).catch(()=>{document.querySelector("#summary").textContent="Не удалось загрузить результаты. Повторите открытие страницы.";});
