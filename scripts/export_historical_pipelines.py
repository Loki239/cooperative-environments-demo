"""Export selected historical evidence; never runs a generator or changes a run."""
import argparse
import hashlib
import json
from pathlib import Path
import re

parser = argparse.ArgumentParser()
for key in ['research', 'b2', 'hardening', 'recovery', 'deep']:
    parser.add_argument('--' + key + '-root', type=Path, required=True)
args = parser.parse_args()
roots = {key: getattr(args, key + '_root') for key in ['research', 'b2', 'hardening', 'recovery', 'deep']}
site = Path(__file__).resolve().parents[1]
out = site / 'pipeline-history'
(out / 'sources').mkdir(exist_ok=True, parents=True)
sources = []

def sha(raw): return hashlib.sha256(raw).hexdigest()
def export(key, relative, label, kind='report', excerpt=None):
    p = roots[key] / relative
    if not p.is_file(): raise FileNotFoundError(p)
    raw = p.read_bytes()
    content = raw.decode()
    extraction = 'Полный сохранённый отчёт.'
    if kind == 'prompt' and p.suffix == '.json':
        d = json.loads(content)
        if 'messages' in d:
            content = json.dumps({'messages': d['messages']}, ensure_ascii=False, indent=2)
            extraction = 'Точное поле messages сохранённого запроса; транспортная схема и внешние метаданные не включены.'
        else:
            extraction = 'Сохранённый пакет запроса; статус отправки определяется журналом серии, а не наличием файла.'
    elif kind == 'prompt':
        extraction = 'Точный текст сохранённого промпта; данные пакета и транспортная схема опубликованы не полностью.'
    if excerpt is not None:
        content = json.dumps(excerpt, ensure_ascii=False, indent=2)
        extraction = 'Выбраны поля итогового состояния; события, расход и сырые ответы не включены.'
    # Publication copies only: keep private host paths out of the public website.
    for name, root in sorted(roots.items(), key=lambda row: -len(str(row[1]))):
        content = content.replace(str(root), '${' + name.upper() + '_ROOT}')
    content = re.sub(r'/Users/[^\s"\)\]<>]+', '${LOCAL_PATH}', content)
    content = re.sub(r'/(?:var/folders|private/var/folders)/[^\s"\)\]<>]+', '${TEMP_PATH}', content)
    if re.search(r'(?:sk-proj-|ghp_|github_pat_)[A-Za-z0-9_]{15,}', content):
        raise ValueError('Possible credential in publication source: ' + relative)
    sid = f's{len(sources) + 1:03d}'
    path = sid + '.txt'
    (out / 'sources' / path).write_text(content + '\n')
    sources.append(dict(id=sid, label=label, kind=kind, path='sources/' + path,
                        origin=key + '/' + relative, originalSha256=sha(raw),
                        displayedSha256=sha((content + '\n').encode()), extraction=extraction,
                        redaction='Локальные абсолютные пути заменены метками; остальные выбранные тексты сохранены.'))
    return sid

def first(key, pattern, label):
    found = sorted(p for p in roots[key].glob(pattern) if p.is_file() and 'before_english' not in p.name)
    return export(key, str(found[0].relative_to(roots[key])), label, 'prompt') if found else None

def report(key, folder, name='REPORT.en.md'):
    return export(key, 'output/' + folder + '/' + name, 'Отчёт · ' + folder)

common = report('research', 'pipeline_abc_run_20261202/common_audit')
bc = report('research', 'pipeline_bc_summary_20261203')
recovery_report = report('research', 'generate_with_critic_recovery_20261201', 'REPORT.ru.md')
fast_report = report('research', 'generate_with_critic_fast_20261201', 'REPORT.ru.md')
random_report = report('research', 'b2_release_random5_20261203')
fixed_report = report('b2', 'b2_fixed_feedback_random5_20261203')
memory_report = report('b2', 'b2_memory_random5_20261204')
v8_report = report('recovery', 'b2_v8_recovery_20261204/status_snapshots/20261205_011933')
subject_report = report('research', 'pipeline_b4_c4_20261203', 'STATUS_after_recovery.en.md')
sol_report = report('hardening', 'sol_a_vs_staged_strategy8_20261206')
sol_summary_path = 'output/sol_a_vs_staged_strategy8_20261206/summary.json'
s = json.loads((roots['hardening'] / sol_summary_path).read_text())
sol_summary = export('hardening', sol_summary_path, 'Итог Sol A / L · 6 декабря, 17:28 МСК', excerpt={
    'recorded_at_msk': s['recorded_at_msk'], 'states': {k: {a:v[a] for a in ['status','returns_used','generator_answers','repairs_received','error','observed_at_msk'] if a in v} for k,v in s['states'].items()}})
deep_report = report('deep', 'staged_deep_pilot_20261208', 'REPORT.ru.md')
deep_checks = [export('deep', str(next((roots['deep']/'output/staged_deep_pilot_20261208/runs'/card/'checks/generator').rglob('check.json')).relative_to(roots['deep'])), 'Фактическая остановка · ' + card) for card in ['E027','E046']]

LUNA='gpt-6-luna'; ASTRA='gpt-6.2-astra'; SOL='gpt-6.2-sol'
colors=['#335eb6','#a84465','#337b68','#8661a8','#ac682b','#187b92','#757026','#a34736','#5968a5','#734d88','#316a4b','#8e5a36']
def node(id,title,kind='code',model=None,summary='',details=None,prompt=None):
    return dict(id=id,title=title,kind=kind,model=model,summary=summary,details=details or [],prompt=prompt)
def edge(a,b,label='',kind='normal'): return dict(id=a+'--'+b,fromId=a,toId=b,label=label,kind=kind)
def finish(g):
    g['edges']=list({e['id']:e for e in g['edges']}.values())
    i=0
    for n in g['nodes']:
        if n['model']:
            i+=1;n['context']=('R.n' if n['id']=='repair' else 'C'+str(i));n['color']=(colors[i-1] if i<=len(colors) else ['#186b80','#a03584','#4c7b25','#815337','#455f9d','#96671d'][i-len(colors)-1])
            n['contextNote']='Каждый вызов — свежий контекст. Вход — подготовленные артефакты и явно переданный фидбек.'
            if n['id']=='repair':n['contextNote']='Повторяемый шаг: R1, R2, … — разные свежие контексты. История передаётся только в составе запроса; это не продолжение одной сессии.'
        else:n['color']='#6d7a75'
    g['models']=list(dict.fromkeys(n['model'] for n in g['nodes'] if n['model']))
    return g

def staged(id,label,folder,key='research',model=LUNA,review='final',formal=False,critic=False,deep=False):
    g=dict(id=id,label=label,nodes=[],edges=[])
    ns=g['nodes']; es=g['edges']
    ns.append(node('input','Карточка и ограничения',summary='Сохраняются исходник, профиль и лимиты.',details=['Карточка не является исполнимым миром. Требования серии фиксируются до генерации.']))
    prev='input'
    stages=[('base','Базовый мир'),('concept','Идея расширения'),('contract','Типизированный контракт')]
    if not formal:stages.append(('executable','Правила и стратегия' if model==SOL else 'Исполнимые правила'))
    for sid,title in stages:
        prompt=first(key, folder+'/request_'+sid+'.json', title+' · сохранённый запрос')
        if deep: prompt=first(key, folder+'/requests/generator/**/*.json', 'База пилота · сохранённый пакет') if sid=='base' else None
        ns.append(node(sid,title,'model',model,'Новый контекст; предыдущие артефакты передаются явно.', ['Изменение уже принятой предыдущей стадии не является обычным ремонтом текущей.', 'Показан протокол; наличие блока не означает, что конкретный запуск до него дошёл.'],prompt))
        es.append(edge(prev,sid,'Передать и заморозить принятую стадию' if prev!='input' else 'Входы стадии'))
        gate=sid+'-cpu';ns.append(node(gate,'CPU / структура',summary='Проверки текущей стадии; статус сохраняется.',details=['PASS относится только к выполненной проверке.', 'UNKNOWN означает неполную проверку и сам по себе не доказывает дефект.']))
        es.append(edge(sid,gate));es.append(edge(gate,'repair','Подтверждённая ошибка','repair'));prev=gate
        if review=='each' or (deep and sid=='concept'):
            if critic:
                c=sid+'-critic';ns.append(node(c,'Первый критик','model',LUNA,'Ищет содержательные нарушения.',prompt=first(key,folder+'/review_requests/'+sid+'*_critic/prompt.txt','Критик · '+sid)))
                es.append(edge(prev,c));prev=c
            c=sid+'-audit';ns.append(node(c,'Независимый аудит','model',ASTRA,'Проверяет смысл и доказательства.',details=['Замечание модели и подтверждённый воспроизводимый дефект — разные результаты.'],prompt=first(key,folder+'/review_requests/'+sid+'*_audit/prompt.txt','Аудит · '+sid) or first(key,folder+'/review_requests/'+sid+'_r*/prompt.txt','Аудит · '+sid)))
            es.append(edge(prev,c));prev=c
        es.append(edge(prev,'repair','Подтверждённая ошибка','repair'))
    if formal:
        ns.append(node('compile','Компиляция кодом',summary='Контракт → исполняемые правила.',details=['На этом шаге нет отдельного генераторного вызова Luna.']))
        es.append(edge(prev,'compile'));prev='compile'
    ns.append(node('final-cpu','Полный CPU-допуск',summary='Мир, командная политика и контроль без сообщений.',details=['Область проверки задаётся сеткой, горизонтом и профилем серии.']))
    es.append(edge(prev,'final-cpu'));prev='final-cpu'
    if review=='each' and critic:
        ns.append(node('source-review','Финальная сверка источника','model',ASTRA,'Независимая сверка конечного мира с исходной карточкой.'))
        es.append(edge(prev,'source-review'));prev='source-review'
    if review!='each':
        ns.append(node('audit','Итоговый аудит','model',ASTRA,'Исходная карточка и конечный мир.',details=['У этапного Sol L этот аудит постфактум: семантический ремонт не предусмотрен.'] if model==SOL else ['Поздний дефект может требовать изменения замороженной базы или контракта.'],prompt=first(key,folder+'/review_requests/executable_*/prompt.txt','Итоговый аудит · сохранённый промпт')))
        es.append(edge(prev,'audit'));prev='audit'
    ns.append(node('result','Итог и область допуска',summary='CPU, семантика и завершение цепочки раздельно.'))
    es.append(edge(prev,'result','Все обязательные проверки'))
    ns.append(node('repair','Ремонт текущей стадии','model',model,'Только разрешённая область; общий бюджет.',details=['Ремонт не снимает заморозку предыдущих стадий.', 'При неисправимом в этой области дефекте цепочка останавливается; автоматического обхода нет.'],prompt=first(key,folder+'/request_*_r*.json','Реальный запрос ремонта')))
    for sid,_ in stages: es.append(edge('repair',sid,'Только отклонённая стадия','repair'))
    es.append(edge('final-cpu','repair','Подтверждённый дефект','repair'))
    if model!=SOL:es.append(edge(prev,'repair','Исправимо в текущем scope','repair'))
    return g

def bundle(id,label,key,folder,model=LUNA,version='base'):
    g=dict(id=id,label=label,nodes=[],edges=[]);ns=g['nodes'];es=g['edges']
    p=first(key,folder+'/r0/model_request.json','Генерация · сохранённый запрос') or first(key,folder+'/r0/request.json','Генерация · сохранённый запрос')
    ns.extend([node('input','Исходная карточка',summary='Требования, профиль и бюджет фиксируются.'),node('generate','Мир и стратегия' if model==SOL else 'База + расширение','model',model,'Полный кандидат одним ответом.', ['В ремонт можно вернуть весь кандидат; промежуточные стадии отдельно не замораживаются.'],p),node('cpu','CPU-проверки',summary='Компиляция, физика, политика и контроль общения.',details=['Синтаксис, статические ошибки и ограниченный поиск — разные причины остановки.','В исходном B2 компилятор мог раскрывать только первую синтаксическую ошибку.']),node('audit','Полный смысловой аудит','model',ASTRA,'Источник → проверяемые утверждения и трассы.', ['CPU исполняет утверждения; смысл ожидаемого результата задаёт аудитор.'],first(key,folder+'/r*/review_request.json','Аудит · сохранённый запрос') or first(key,folder+'/r*/audit_request_ready.json','Аудит · сохранённый пакет') or first(key,folder+'/r*/review_requests/executable_*/prompt.txt','Аудит · сохранённый промпт')),node('result','Финальный допуск',summary='Только после обязательных проверок.')])
    es.extend([edge('input','generate'),edge('generate','cpu'),edge('cpu','audit','CPU готов'),edge('audit','result','Нет блокирующих замечаний')])
    if version=='v8':
        ns.append(node('source-review','Финальная сверка источника','model',ASTRA,'Отдельная проверка исходных обязательств.'))
        es.remove(next(e for e in es if e['fromId']=='audit' and e['toId']=='result'))
        es.extend([edge('audit','source-review'),edge('source-review','result','Нет блокирующих замечаний')])
        ns.append(node('advice','Совет и границы ремонта','model',ASTRA,'Предложение исправления и защищённые поля.', ['Обвязка проверяет допустимость плана до нового ответа генератора.', 'Совет Astra не разрешает произвольное расширение области изменений.']))
        es.append(edge('source-review','advice','Подтверждённый дефект','repair'))
        es.extend([edge('cpu','advice','Подтверждённый дефект','repair'),edge('audit','advice','Воспроизведённый дефект','repair')]);feedbackFrom='advice'
    else:
        ns.append(node('feedback','Пакет фидбека',summary={'base':'Последний ответ и последние замечания.','fixed':'Все синтаксические ошибки с выражениями.','memory':'Замечания и накопленная история ремонтов.','sol':'Конкретный дефект мира или стратегии.'}.get(version,'Диагностика проверок.'),details=['Передача артефактов не означает сохранение памяти отдельной модельной сессии.']))
        es.extend([edge('cpu','feedback','Ошибка, не таймаут','repair'),edge('audit','feedback','Подтверждённая ошибка','repair')]);feedbackFrom='feedback'
    ns.append(node('repair','Ремонт полного кандидата','model',model,'Свежий контекст; общий лимит пять.',prompt=first(key,folder+'/r1/model_request.json','Ремонт · сохранённый запрос') or first(key,folder+'/r1/request.json','Ремонт · сохранённый запрос')))
    es.extend([edge(feedbackFrom,'repair','Разрешённый ремонт','repair'),edge('repair','cpu','Новая версия','repair')])
    if model==SOL:
        ns.append(node('timeout','Разбор CPU-таймаутов','model',ASTRA,'После лестницы 20 / 60 / 180 секунд.', ['В этой исторической версии отсутствие доказанного дефекта не превращало UNKNOWN в допуск.', 'WAITING_VERIFICATION_BUDGET сохранялся при незавершённом no_text.'],first(key,folder+'/r0/timeout_review_request.json','Таймаут · сохранённый запрос')))
        es.append(edge('cpu','timeout','Три таймаута','conditional'))
        ns.append(node('waiting','Ожидание проверки',summary='Не проигрыш и не принятая среда.'));es.append(edge('timeout','waiting','Нет доказанного дефекта','conditional'));es.append(edge('timeout','feedback','Найден воспроизводимый дефект','repair'))
    return g

families=[]
def family(id,title,subtitle,variants):families.append(dict(id=id,title=title,subtitle=subtitle,variants=[finish(v) for v in variants]))
def outcome(g,date,metric,summary,causes,refs,example,budget='Пять дополнительных ответов генератора на всю цепочку.'):
    g.update(date=date,metric=metric,summary=summary,causes=causes,sources=refs,example=example,budget=budget)
    return g

full=staged('full','Критик + аудит','data/generate_with_critic_recovery_20261201/upstream_repair/E117',review='each',critic=True)
outcome(full,'1–2 декабря','0/3 завершённых цепочек','Luna генерирует и критикует; Astra выполняет независимый полный аудит.', ['Все три цепочки израсходовали по пять ремонтов.','Реальные ошибки осмотров, владельца зависимого решения и утечки через публичное состояние.','Поздние замечания требовали перестройки уже принятых стадий.'],[recovery_report],'E117: анкер закрывал первый осмотр проушины. Astra воспроизвела нарушение, хотя общий CPU проходил на 12 конфигурациях.')
fast=dict(id='fast',label='Сокращённый критик',nodes=[node('candidate','Сохранённый кандидат'),node('cpu','CPU-проверка'),node('review','Один полный разбор','model',LUNA,'Находит ошибки и задаёт ожидаемые значения.'),node('execute','Исполнение утверждений',summary='Код проверяет предложенные моделью ожидания.'),node('confirm','Короткое подтверждение','model',LUNA,'Проверяет только уже найденные замечания.'),node('repair','Ремонт','model',LUNA,'Ответ по подтверждённому фидбеку.'),node('result','Регрессионный допуск')],edges=[edge(a,b) for a,b in [('candidate','cpu'),('cpu','review'),('review','execute'),('execute','confirm'),('confirm','repair'),('repair','cpu'),('confirm','result')]])
fast['nodes'][2]['prompt']=first('research','output/generate_with_critic_fast_20261201/jobs/E125_contract_r1_review_s2/prompt.txt','Сокращённый разбор · реальный промпт')
fast['nodes'][4]['prompt']=first('research','output/generate_with_critic_fast_20261201/jobs/E125_contract_r1_confirm_findings_s2/prompt.txt','Подтверждение замечаний · реальный промпт')
outcome(fast,'1 декабря','Новые три мира не запускались','Ускоренный вариант проверили сначала на сохранённых регрессионных случаях.', ['Пропустил обе известные ошибки ролей E009.','После ремонта E125 предъявлял замечания к старому ответу.','Ложно блокировал E075 из-за двойного подсчёта элементов.'],[fast_report],'E125: в новом контракте было 39 элементов, но замечание критика ссылалось на прежние 47.','Регрессионная проверка процедуры; это не серия из трёх новых сред.')
family('critic','Критик и аудит','Полный и сокращённый цикл Luna',[full,fast])
a=staged('a2','A2','data/pipeline_abc_run_20261202/A2_E117',review='each',formal=True)
outcome(a,'2–3 декабря','1/3 по общему финальному аудиту','Формальный контракт компилирует код; отдельного генераторного executable нет.', ['E081 остановилась на привязке старых регрессионных трасс к новым действиям; полного мира нет.','В E117 общий аудит подтвердил нарушение исходных правил.'],[common],'E081: неразрешённая привязка тестов — не доказанный дефект несуществующей финальной среды.')
family('formal','A2 · формальный поэтапный','Проверки и заморозка между стадиями',[a])
b=bundle('base','Исходный B2','research','data/pipeline_abc_run_20261202/B2_E081')
outcome(b,'2–3 декабря','2/3 → 5/6 по общему аудиту; случайные пять: 0/5','Целый пакет можно исправлять без границ между базой и расширением.', ['Результаты относятся к трём разным выборкам, а не повторениям одного эксперимента.','В шестёрке: 4/6 завершённых исходных цепочек и 5/6 общих аудитов конечного мира.','В случайной пятёрке: неполный синтаксический фидбек, ограничения поиска и настоящий дефект времени.'],[common,bc,random_report],'E161: в первом ответе шесть синтаксических ошибок; компилятор выдавал только первую, расходуя ремонты на постепенное раскрытие следующих.')
f=bundle('fixed','Полный фидбек','b2','data/b2_fixed_feedback_random5_20261203/E161',version='fixed')
outcome(f,'3 декабря','0/5 завершённых цепочек','Добавлены точные выражения и пакет синтаксических ошибок.', ['Непосредственные синтаксические ошибки исправлялись, но появлялись новые регрессии.','Остались CPU UNKNOWN, семантические споры и исчерпание ремонтов.','Свежие ответы и несколько изменений протокола не дают чистой оценки эффекта фидбека.'],[fixed_report],'E002 исправила четыре указанные синтаксические ошибки следующим ответом; затем проверка остановилась на неполном доказательстве поведения.')
m=bundle('memory','Память ремонтов','b2','data/b2_memory_random5_20261204/E027',version='memory')
outcome(m,'4 декабря','0/5 завершённых цепочек','В запросе ремонта сохраняется история замечаний и исправлений.', ['E154 прошла полный CPU, но обвязка остановилась на замене регрессионного свидетельства.','E002 превысила предел числа совместных выборов.','E027 прошла CPU; трактовка времени и ожидания осталась предметом аудита.'],[memory_report],'E154: STOP_ERROR при полном CPU PASS и двух оставшихся ремонтах. Это остановка процедуры, а не установленная неразрешимость мира.')
v=bundle('v8','B2 v8','recovery','data/b2_v8_recovery_20261204/E002',version='v8')
outcome(v,'4–5 декабря','0/8 на срезе 5 декабря','Astra предлагает исправление; обвязка ограничивает разрешённые изменения.', ['Ни одна цепочка не исчерпала пять ремонтов.','Таймеры, CPU-таймауты, границы правки, ошибки привязки и формата — разные причины остановки.','E154 была явно исключена из продолжения.'],[v8_report],'E002: сохранённый ответ после исправления обвязки прошёл CPU на 12 конфигурациях, но аудит воспроизвёл победу после истечения срока.')
family('bundle','B2 · целый мир одним ответом','Исходный пакет, фидбек, память и v8',[b,f,m,v])
cs=[]
for cid,label,metric,refs in [('c2','C2','0/3 по общему аудиту',[common]),('c3','C3','3/6 общих аудитов; 2/6 завершённых цепочек',[bc])]:
 g=staged(cid,label,'data/pipeline_abc_run_20261202/C2_E117' if cid=='c2' else 'data/pipeline_c3_resume_20261203/C3_E043')
 outcome(g,'2–3 декабря',metric,'Четыре свежих генераторных контекста; независимый аудит после полного мира.', ['Поздно обнаруженный дефект может затрагивать замороженный контракт.','C2: пропущены обязательные отношения исходной карточки. C3: обходы общения, тупики и конфликт с контрактом.'],refs,'C3 E133: общий аудит конечного мира PASS, но раскрытие информации перенесено с осмотра на переход вопреки своему контракту.' if cid=='c3' else 'E081: в реализации вообще не было события следующего появления врагов, относительно которого карточка задавала применение зелья.')
 cs.append(g)
family('staged','C2 / C3 · критик в конце','Поэтапная генерация с замороженными входами',cs)
ss=[]
for cid in ['b4','c4']:
 g=bundle(cid,cid.upper(),'research','data/pipeline_b4_c4_20261203/B4_E017') if cid=='b4' else staged(cid,cid.upper(),'data/pipeline_b4_c4_20261203/C4_E017')
 g['nodes'][0]['title']='Карточка + предметный интерфейс';g['nodes'][0]['summary']='Заранее заданы физические поля и проверяемые свойства.'
 outcome(g,'3 декабря','3/6 встроенных цепочек' if cid=='b4' else '0/6 встроенных цепочек','Дополнительные предметные проверки, остановка после terminal и согласованность движков.', ['Публикационный runtime сначала не содержал review.md; затем общий аудит запустили Python без Z3.','После исправления интерпретатора CPU прошли 3/6 B4 и 5/6 C4; это не итоговое смысловое принятие.','В C4 исправления часто затрагивали замороженные ранние стадии.'],[subject_report],'C4 E130: трасса засчитывала проход при закрытом маршруте. Исправленная CPU-проверка всё равно давала PASS; дефект обнаружил предметный аудит.')
 ss.append(g)
family('subject','B4 / C4 · предметные проверки','Пакет против этапов с одним предметным интерфейсом',ss)
sa=bundle('direct','Прямой Sol A','hardening','output/sol_a_vs_staged_strategy8_20261206/chains/A_E027',SOL,'sol')
outcome(sa,'6 декабря','5/8 принятых сред','Мир и исполняемая командная стратегия одним ответом; независимая Astra.', ['E044 и E117: незавершённое доказательство no_text после 20/60/180 секунд.','Волейбол: конфликт с исходными требованиями.','Принятие действует в профиле серии; это не свидетельство успешной игры LLM.'],[sol_summary,sol_report],'Приняты E046, E002, E027, E081, E094. Для E027 потребовался один ремонт.')
sl=staged('stages','Этапный Sol L','output/sol_a_vs_staged_strategy8_20261206/runtime/data/fast_generation_solpair_E002','hardening',SOL)
outcome(sl,'6 декабря','0/8 принятых сред','Четыре стадии, исполняемая стратегия и общий оценщик; финальная семантика постфактум.', ['Пять цепочек исчерпали шесть генераторных ответов: четыре стадии и два ремонта.','Три остановились на BLOCKED_INPUT_SIZE при подготовке пакета доказательств.','Сравнение меняет всю процедуру; это не чистая оценка пользы этапов.'],[sol_summary,sol_report],'L_E044, L_E046 и L_AUTHORED_VOLLEYBALL остановлены из-за размера входа; это не три доказанных дефекта мира.','Не более шести генераторных ответов: четыре исходных стадии + два общих ремонта.')
family('sol','Sol A / L · мир со стратегией','Одна модель и общий оценщик, разные процедуры',[sa,sl])
d=staged('pilot','Пилот','output/staged_deep_pilot_20261208/runs/E027','deep',SOL,deep=True)
outcome(d,'8 декабря','0/2; остановка до критика','Восемь полезных раундов, три связанных решения, ранний и финальный критик.', ['E027: проверка сообщила о неподдерживаемой числовой награде / командах.','E046: полный домен превысил возможность проверки 64 случаев.','E081 исключена до генерации: исходный запас сил несовместим с восемью полезными раундами.','Отчёт запуска устарел относительно двух более поздних check.json; именно они задают показанный итог.'],[deep_checks[0],deep_checks[1],deep_report],'Оба ответа получены, но обе цепочки остановились на базовом мире. Блоки последующих критиков показывают план протокола, а не выполненные вызовы.')
for n in d['nodes']:
    if n['id'] not in ['input','base','base-cpu']:n['unreached']=True
d['nodes'].append(node('unsupported','Остановка по профилю',summary='Оба запуска остановились здесь, до критика.',details=d['causes']))
d['edges'].append(edge('base-cpu','unsupported','UNSUPPORTED_CAPABILITY','conditional'))
family('deep','Staged-deep · сложные среды','Ранний критик и требования глубины игры',[d])

payload=dict(version=1,recordedAt='2026-12-10',scope='Исторические процедуры и сохранённые результаты. Это не новый запуск и не рейтинг моделей.',families=families,sources=sources)
(out/'data/pipelines.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n')
print(f'Exported {len(families)} families, {sum(len(f["variants"]) for f in families)} diagrams, {len(sources)} evidence files')
