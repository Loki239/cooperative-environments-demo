(() => {
  'use strict';
  const descriptions = {
    GRAPH: ['Скрытая сеть', 'Задача: собрать сведения о соседях через парные чаты, чтобы вершина A назвала кратчайшее расстояние до цели.'],
    GL023: ['Пять рычагов с зарядом', 'Задача: согласовать нажатия и набрать командные очки. Выплата есть, только если в рабочем ходе нажал один участник.'],
    E113: ['Перегрузка груза и ремонт машины', 'Задача: доставить два груза, перегрузить срочный после прокола и восстановить повреждённую машину.'],
    E044: ['Пневмопочта', 'Задача: доставить две капсулы нужным получателям, проверяя маршрут после замены скрытого картриджа.'],
    NG007: ['Снятие приёмной головки', 'Задача: безопасно отключить установку, снять приёмную головку и завершить проверку узла.'],
    'E082-core': ['Жизнеобеспечение станции', 'Задача: восстановить кислород и воду, затем привести в рабочее состояние аккумулятор, редуктор и фланец.'],
    IN013: ['Сборка по удалённой инструкции', 'Задача: собрать и испытать релейный модуль по перфоленте, корректируя детали по поздним замерам.'],
    E121: ['Три слоя мира', 'Задача: провести тележку через мост, лесную арку и каменный выход, укрепить стык и трос, закрепить конечный захват и сохранить раму.'],
    E057: ['Мяч и приёмник', 'Задача: доставить целый мяч в приёмный стакан, настроить стопор и тормоз, выровнять раму и закрепить стакан.'],
    E138: ['Посадка самолёта', 'Задача: безопасно посадить самолёт, выбрать съезд с полосы и охладить тормоза перед завершением руления.'],
    NG008: ['Эвакуация запасов', 'Задача: перевезти обе партии и команду в убежище, сохранить охлаждение, включить резервное питание и перекрыть приток воды.'],
    E082: ['Ремонт систем космической станции', 'Задача: восстановить подачу кислорода и питьевой воды, отремонтировать возвратную линию и подготовить исправный воздушный резерв.'],
    E166: ['Переливание воды между владельцами', 'Задача: перелить нужный объём в целевой сосуд, сохранить пломбу, закрепить сосуд в кассете, закрыть приёмник и зарегистрировать передачу.'],
    NG017: ['Подводные пробы', 'Задача: собрать две разные диагностические пробы и безопасно поднять их на борт, сохранив живую колонию.']
  };
  const exporting = new URLSearchParams(location.search).has('clear-export');
  if (exporting) {document.documentElement.classList.add('clear-export');const css=document.createElement('link');css.rel='stylesheet';css.href='export-layout.css';document.head.append(css);}

  function enhance() {
    const stage = document.querySelector('.team-stage');
    if (!stage || stage.dataset.clearLayout) return;
    const scene = stage.querySelector('svg.catalogue-scene');
    const graph = stage.querySelector('.action-mini');
    const metadata = descriptions[scene?.dataset.environment];
    if (!scene || !graph || !metadata || !Object.hasOwn(descriptions,scene.dataset.environment) || !scene.dataset.renderer?.startsWith('object-')) return;
    stage.dataset.clearLayout = 'true';
    stage.prepend(graph);
    const legend = document.createElement('p');
    legend.className = 'clear-graph-key';
    legend.innerHTML = '<span><i class="required"></i>Обязательное</span><span><i></i>Возможное</span>';
    graph.append(legend);
    const description = document.createElement('section');
    description.className = 'environment-description';
    const title = document.createElement('h2');
    title.textContent = metadata[0];
    const text = document.createElement('p');
    text.textContent = metadata[1];
    const source = document.createElement('small');
    source.textContent = stage.querySelector('.team-context')?.textContent || 'Общая задача команды';
    const download = document.createElement('a');
    download.className = 'object-gif-link';
    download.href = `${['GRAPH','GL023','E113','E044','NG007','E082-core','IN013'].includes(scene.dataset.environment)?'core-object-stories':'object-stories'}/${scene.dataset.environment}/episode.gif`;
    download.textContent = 'Скачать GIF';
    download.setAttribute('download', '');
    description.append(title, text, source, download);
    stage.prepend(description);

    const oldCaption = scene.querySelector('.scene-event-caption');
    const caption = document.createElement('div');
    caption.className = 'clear-event-caption';
    caption.textContent = oldCaption?.textContent || '';
    scene.before(caption);
    const view = scene.viewBox.baseVal;
    // Keep every physical object; only the old SVG caption strip moves to HTML.
    scene.setAttribute('viewBox', `0 0 ${view.width} ${view.height + view.y}`);

    // Keep readings and quantities; the current-action caption names the working object.
    if (scene.dataset.environment === 'E082') {
      scene.querySelectorAll('[data-item$="-label"]').forEach(label => {
        if (label.dataset.item !== 'coolant-reserve-label') label.remove();
      });
      scene.querySelectorAll('text').forEach(label => {
        if (label.textContent.trim() === 'КОНВЕРТЕР') {
          if (label.previousElementSibling?.tagName === 'rect') label.previousElementSibling.remove();
          label.remove();
        }
      });
    }
    scene.querySelectorAll('text').forEach(label => {
      if (['КАССЕТА', 'КОЛОНИЯ', 'ЛОТОК'].includes(label.textContent.trim())) {
        const plate = label.previousElementSibling;
        if (plate?.tagName === 'rect') plate.remove();
        label.remove();
      }
    });
    const outcome = document.createElement('p');
    outcome.className = 'clear-outcome';
    outcome.hidden = true;
    scene.after(outcome);

    const comm = stage.querySelector('.communication-scene');
    const key = document.createElement('p');
    key.className = 'clear-actor-key';
    key.textContent = 'Цвет кольца показывает, кто работает с предметом';
    comm.append(key);
    if (!exporting) {
      const events = comm.querySelector('.comm-events');
      if (events) {
        const transcript = document.createElement('details');
        transcript.className = 'clear-transcript';
        const heading = document.createElement('summary');
        heading.textContent = 'Сообщения и доставка';
        transcript.append(heading, events);
        stage.after(transcript);
      }
    }
    window.CommunicationScene?.mountActions();
  }
  if (typeof MutationObserver !== 'undefined') new MutationObserver(enhance).observe(document.body, { childList: true, subtree: true });
  window.ClearStory = { enhance, descriptions };
  enhance();
})();
