(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.CardCatalog = api;
    if (root.document) {
      const start = () => api.init(root.document, root);
      if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start, { once: true });
      else start();
    }
  }
})(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';

  const PAGE_SIZE = 30;
  const idCollator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
  const FIELD_LABELS = {
    title: 'Название', name: 'Название', id: 'Идентификатор', description: 'Описание', summary: 'Краткое описание',
    goal: 'Цель', objective: 'Цель', premise: 'Исходная ситуация', common_goal: 'Общая цель', proposed_scenario: 'Предлагаемый сценарий',
    domain: 'Домен', family: 'Семейство', roles: 'Роли', agents: 'Агенты', players: 'Игроки', actions: 'Действия', action: 'Действие',
    rules: 'Правила', mechanics: 'Механика', communication: 'Общение', message: 'Сообщение', messages: 'Сообщения',
    horizon: 'Горизонт', turn_limit: 'Лимит ходов', reward: 'Награда', condition: 'Условие', termination: 'Условия окончания',
    source_idea: 'Исходная идея', source_pdf_pages: 'Страницы исходного PDF', proposed_by: 'Кем предложено', source_id: 'ID источника',
    short_description: 'Краткое описание', payload: 'Содержимое', origin: 'Источник', label: 'Версия', environment: 'Среда',
    variants: 'Варианты', selection: 'Прежний отбор', source_kinds: 'Виды источника', in_database: 'Есть в исходной базе',
    domain_id: 'Домен', family_id: 'Прежнее семейство', demos: 'Демонстрации'
  };

  function normalizeText(value) {
    return String(value == null ? '' : value).normalize('NFC').toLocaleLowerCase('ru-RU');
  }

  function createSearchIndex(cards) {
    return cards.map(card => JSON.stringify(card).normalize('NFC').toLocaleLowerCase('ru-RU'));
  }

  function hasDemo(card) {
    return Array.isArray(card.demos) && card.demos.length > 0;
  }

  function compareIds(left, right) {
    const a = String(left && left.id != null ? left.id : '');
    const b = String(right && right.id != null ? right.id : '');
    return idCollator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
  }

  function filterCards(cards, filters, searchIndex) {
    const active = filters || {};
    const tokens = normalizeText(active.q).trim().split(/\s+/).filter(Boolean);
    const textIndex = searchIndex || createSearchIndex(cards);
    return cards.filter((card, index) => {
      if (active.domain && card.domain_id !== active.domain) return false;
      if (active.family && card.family_id !== active.family) return false;
      if (active.demo === 'yes' && !hasDemo(card)) return false;
      if (active.demo === 'no' && hasDemo(card)) return false;
      return tokens.every(token => (textIndex[index] || '').includes(token));
    }).sort(compareIds);
  }

  function parseHash(hash) {
    const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    const pageValue = Number.parseInt(params.get('page') || '1', 10);
    const demoValue = params.get('demo');
    return {
      q: params.get('q') || '',
      domain: params.get('domain') || '',
      family: params.get('family') || '',
      demo: demoValue === 'yes' || demoValue === 'no' ? demoValue : '',
      card: params.get('card') || '',
      page: Number.isFinite(pageValue) && pageValue > 0 ? pageValue : 1
    };
  }

  function buildHash(state) {
    const value = state || {};
    const params = new URLSearchParams();
    if (value.q) params.set('q', String(value.q));
    if (value.domain) params.set('domain', String(value.domain));
    if (value.family) params.set('family', String(value.family));
    if (value.demo === 'yes' || value.demo === 'no') params.set('demo', value.demo);
    if (value.card) params.set('card', String(value.card));
    const page = Number.parseInt(value.page, 10);
    if (Number.isFinite(page) && page > 1) params.set('page', String(page));
    const query = params.toString();
    return query ? '#' + query : '#';
  }

  function isSafeHref(value) {
    if (typeof value !== 'string' || value.length === 0 || value !== value.trim() || /[\\\u0000-\u0020\u007f]/.test(value)) return false;
    if (/^https?:\/\//i.test(value)) {
      try {
        const parsed = new URL(value);
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password;
      } catch (_error) {
        return false;
      }
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('/') || value.startsWith('\\')) return false;
    const parts = value.split('#');
    if (parts.length > 2) return false;
    const withoutHash = parts[0];
    const pathAndQuery = withoutHash.split('?');
    if (pathAndQuery.length > 2) return false;
    const path = pathAndQuery[0];
    const query = pathAndQuery[1];
    const validSegment = segment => segment === '.' || segment === '..' || /^[A-Za-z0-9._~!$&'()*+,;=@%-]+$/.test(segment);
    if (path) {
      const pathSegments = path.split('/');
      if (pathSegments[pathSegments.length - 1] === '') pathSegments.pop();
      if (!pathSegments.length || !pathSegments.every(validSegment)) return false;
    }
    const validTail = tail => tail === undefined || /^[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/.test(tail);
    return validTail(query) && validTail(parts[1]);
  }

  function init(document, window) {
    const $ = id => document.getElementById(id);
    const els = {
      status: $('catalogue-status'), error: $('load-error'), errorMessage: $('load-error-message'), retry: $('retry-load'),
      coverage: $('coverage-count'), downloads: $('downloads'), provenance: $('provenance-details'),
      domainGuide: $('domain-guide-list'), search: $('search'), domain: $('domain-filter'), family: $('family-filter'), demo: $('demo-filter'),
      clear: $('clear-filters'), resultsCount: $('results-count'), results: $('results-list'), empty: $('empty-state'),
      loadMore: $('load-more'), detail: $('detail-panel')
    };
    if (!els.results || !window.fetch) return;

    let catalogue = null;
    let searchIndex = [];
    let cardJsonUrl = null;
    let cardJsonId = '';
    let lastRenderedCardId = '';

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }

    function setSafeLink(link, href) {
      if (!isSafeHref(href)) return false;
      link.href = href;
      if (/^https?:\/\//i.test(href)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      return true;
    }

    function formatBytes(bytes) {
      if (!Number.isFinite(Number(bytes)) || Number(bytes) < 0) return '';
      const value = Number(bytes);
      if (value < 1000) return value.toLocaleString('ru-RU') + ' байт';
      if (value < 1000000) return (value / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' КБ';
      return (value / 1000000).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' МБ';
    }

    function bytesAndHash(item) {
      const pieces = [];
      if (item.bytes != null) pieces.push(formatBytes(item.bytes));
      if (item.sha256) pieces.push('SHA-256: ' + item.sha256);
      return pieces.join(' · ');
    }

    function renderDownloadMetadata(list, item) {
      const row = element('li');
      if (isSafeHref(item.path)) {
        const link = element('a', '', item.label || item.path);
        setSafeLink(link, item.path);
        row.appendChild(link);
      } else row.appendChild(element('span', '', item.label || item.path || 'Исходный файл'));
      const meta = bytesAndHash(item);
      if (meta) row.appendChild(element('span', 'download-meta', ' — ' + meta));
      list.appendChild(row);
    }

    function renderDownloads(data) {
      if (!els.downloads) return;
      const sourceDownloads = (data.source && Array.isArray(data.source.downloads)) ? data.source.downloads : [];
      for (const item of sourceDownloads) {
        if (!item || !isSafeHref(item.path)) continue;
        const wrapper = element('div', 'download-item');
        const link = element('a', '', item.label || 'Скачать исходный файл');
        if (!setSafeLink(link, item.path)) continue;
        link.download = '';
        wrapper.appendChild(link);
        if (item.bytes != null) wrapper.appendChild(element('span', 'download-meta', formatBytes(item.bytes)));
        els.downloads.appendChild(wrapper);
      }
    }

    function renderProvenance(data) {
      if (!els.provenance) return;
      const source = data.source || {};
      els.provenance.replaceChildren();
      const intro = element('p', '', 'Каталог собран из зафиксированной версии исходного репозитория. Бинарные оригиналы доступны ниже с контрольными суммами; журналов генерации и исследовательской инфраструктуры в публикации нет.');
      els.provenance.appendChild(intro);

      const metadata = element('dl', 'provenance-metadata');
      const addField = (label, value, href) => {
        if (value === undefined || value === null || value === '') return;
        const row = element('div', 'provenance-row');
        row.appendChild(element('dt', '', label));
        const dd = element('dd');
        if (href && isSafeHref(href)) {
          const link = element('a', '', value);
          setSafeLink(link, href);
          dd.appendChild(link);
        } else dd.textContent = String(value);
        row.appendChild(dd);
        metadata.appendChild(row);
      };
      const repository = typeof source.repository === 'string' && isSafeHref(source.repository) ? source.repository.replace(/\/$/, '') : '';
      addField('Репозиторий', source.repository || '', repository || '');
      const commit = String(source.commit || '');
      addField('Закреплённая версия', commit, repository && /^[A-Fa-f0-9]{7,64}$/.test(commit) ? repository + '/commit/' + commit : '');
      addField('Ветка', source.branch);
      addField('Версия зафиксирована', source.observed_at_moscow);
      addField('Карточек исходной базы', source.base_count);
      addField('Записей SQLite', source.sqlite_count);
      addField('Записей рабочего архива', source.working_count);
      addField('Демо на главной', source.site_entry_count);
      addField('Дополнений сайта вне базы', source.site_only_count);
      els.provenance.appendChild(metadata);

      const notes = element('ul', 'provenance-notes');
      notes.appendChild(element('li', '', 'Предложенные домены помогают искать карточки по теме и действиям, но не подтверждают общий исполняемый движок.'));
      notes.appendChild(element('li', '', 'Прежние семейства отражают сохранённую редакторскую группировку; одинаковая динамика мира не проверялась.'));
      notes.appendChild(element('li', '', 'Карточки главной страницы могут быть дополнительными записями вне исходной базы 468 ID.'));
      els.provenance.appendChild(notes);

      const packagedFiles = Array.isArray(source.downloads) ? source.downloads : [];
      if (packagedFiles.length) {
        els.provenance.appendChild(element('h3', '', 'Опубликованные копии источников'));
        const list = element('ul');
        for (const file of packagedFiles) renderDownloadMetadata(list, file);
        els.provenance.appendChild(list);
      }

      const files = Array.isArray(source.original_files) ? source.original_files : [];
      if (files.length) {
        els.provenance.appendChild(element('h3', '', 'Закреплённые файлы источника'));
        const list = element('ul');
        for (const file of files) {
          const item = { ...file, path: file.url || file.path, label: file.path || file.url };
          renderDownloadMetadata(list, item);
        }
        els.provenance.appendChild(list);
      }
    }

    function labelForField(key) {
      return Object.prototype.hasOwnProperty.call(FIELD_LABELS, key) ? FIELD_LABELS[key] : key;
    }

    function renderValue(value, depth) {
      const level = depth || 0;
      if (value === null) return element('span', 'value-null', 'null');
      if (Array.isArray(value)) {
        if (!value.length) return element('span', 'value-empty', 'Пустой список');
        if (level > 24) return element('pre', 'value-scalar', JSON.stringify(value, null, 2));
        const list = element('ol', 'value-array');
        for (const entry of value) {
          const item = element('li');
          item.appendChild(renderValue(entry, level + 1));
          list.appendChild(item);
        }
        return list;
      }
      if (typeof value === 'object') {
        const entries = Object.entries(value);
        if (!entries.length) return element('span', 'value-empty', 'Пустой объект');
        if (level > 24) return element('pre', 'value-scalar', JSON.stringify(value, null, 2));
        const list = element('dl', 'value-object');
        for (const [key, nested] of entries) {
          const row = element('div');
          const term = element('dt');
          term.appendChild(document.createTextNode(labelForField(key)));
          if (labelForField(key) !== key) term.appendChild(element('code', '', key));
          row.appendChild(term);
          const description = element('dd');
          description.appendChild(renderValue(nested, level + 1));
          row.appendChild(description);
          list.appendChild(row);
        }
        return list;
      }
      return element('span', 'value-scalar', typeof value === 'string' ? value : String(value));
    }

    function renderDomainGuide(data) {
      if (!els.domainGuide) return;
      els.domainGuide.replaceChildren();
      const counts = new Map();
      for (const card of data.cards) counts.set(card.domain_id, (counts.get(card.domain_id) || 0) + 1);
      const domains = [...(data.domains || [])].sort((a, b) => idCollator.compare(String(a.title || a.id), String(b.title || b.id)));
      for (const domain of domains) {
        const item = element('li', 'domain-guide-item');
        item.appendChild(element('strong', '', domain.title || domain.id));
        item.appendChild(element('span', 'domain-count', (counts.get(domain.id) || 0).toLocaleString('ru-RU') + ' карточек'));
        item.appendChild(element('p', '', domain.description || 'Описание для этого домена не указано.'));
        const button = element('button', '', 'Показать карточки домена');
        button.type = 'button';
        button.dataset.domainFilter = domain.id;
        item.appendChild(button);
        els.domainGuide.appendChild(item);
      }
    }

    function addOption(select, value, label) {
      const option = element('option', '', label);
      option.value = value;
      select.appendChild(option);
    }

    function populateFilters(data) {
      const domains = [...(data.domains || [])].sort((a, b) => idCollator.compare(String(a.title || a.id), String(b.title || b.id)));
      const families = [...(data.families || [])].sort((a, b) => idCollator.compare(String(a.title || a.id), String(b.title || b.id)));
      if (els.domain) {
        els.domain.replaceChildren();
        addOption(els.domain, '', 'Все домены');
        for (const item of domains) addOption(els.domain, item.id, item.title || item.id);
      }
      if (els.family) {
        els.family.replaceChildren();
        addOption(els.family, '', 'Все семейства');
        for (const item of families) addOption(els.family, item.id, item.title || item.id);
      }
      for (const control of [els.search, els.domain, els.family, els.demo, els.clear]) if (control) control.disabled = false;
    }

    function sortedCards(filters) {
      return filterCards(catalogue.cards, filters, searchIndex);
    }

    function setState(next, replace) {
      const hash = buildHash(next);
      if (window.location.hash === hash) {
        render();
      } else if (replace) {
        const url = window.location.pathname + window.location.search + hash;
        window.history.replaceState(null, '', url);
        render();
      } else {
        window.location.hash = hash;
      }
    }

    function createCardLink(card, state) {
      const item = element('li', 'card-item');
      const link = element('a', 'card-link');
      link.href = buildHash({ ...state, card: card.id });
      if (state.card === card.id) link.setAttribute('aria-current', 'true');
      const heading = element('span', 'card-title');
      heading.appendChild(element('span', 'card-id', card.id));
      heading.appendChild(element('span', 'card-short-title', '(' + (card.title || 'Без названия') + ')'));
      link.appendChild(heading);
      if (card.summary) link.appendChild(element('span', 'card-summary', card.summary));
      const badges = element('span', 'card-badges');
      const domain = catalogue.domainById.get(card.domain_id);
      const family = catalogue.familyById.get(card.family_id);
      if (domain) badges.appendChild(element('span', 'badge', domain.title || domain.id));
      if (family) badges.appendChild(element('span', 'badge', 'Семейство: ' + (family.title || family.id)));
      if (hasDemo(card)) badges.appendChild(element('span', 'badge', 'Есть демо'));
      if (badges.childNodes.length) link.appendChild(badges);
      item.appendChild(link);
      return item;
    }

    function detailMatchesFilters(card, state) {
      return sortedCards(state).some(match => match.id === card.id);
    }

    function focusDetailHeading(heading) {
      try { heading.focus({ preventScroll: true }); }
      catch (_error) { heading.focus(); }
      if (typeof heading.scrollIntoView === 'function') heading.scrollIntoView({ block: 'start' });
    }

    function renderDetail(state) {
      if (!els.detail) return;
      const card = state.card ? catalogue.cardById.get(state.card) : null;
      if (cardJsonUrl && (!card || card.id !== cardJsonId)) {
        window.URL.revokeObjectURL(cardJsonUrl);
        cardJsonUrl = null;
        cardJsonId = '';
      }
      els.detail.replaceChildren();
      if (!state.card) {
        lastRenderedCardId = '';
        const placeholder = element('div', 'detail-placeholder');
        placeholder.appendChild(element('p', 'eyebrow', 'Подробности'));
        placeholder.appendChild(element('h2', '', 'Выберите карточку'));
        placeholder.appendChild(element('p', 'muted', 'Здесь откроются описание, полные оригиналы и варианты карточки, а также ссылки на связанные демонстрации.'));
        els.detail.appendChild(placeholder);
        return;
      }
      const needsFocus = state.card !== lastRenderedCardId;
      lastRenderedCardId = state.card;
      if (!card) {
        const missing = element('div', 'detail-placeholder');
        missing.appendChild(element('p', 'eyebrow', 'Подробности'));
        const missingTitle = element('h2', '', 'Карточка не найдена');
        missingTitle.tabIndex = -1;
        missing.appendChild(missingTitle);
        missing.appendChild(element('p', 'muted', 'В текущем каталоге нет записи по этой ссылке. Проверьте её или выберите карточку из списка.'));
        const close = element('button', 'text-button', 'Закрыть карточку');
        close.type = 'button';
        close.addEventListener('click', () => setState({ ...state, card: '', page: 1 }, false));
        missing.appendChild(close);
        els.detail.appendChild(missing);
        if (needsFocus) focusDetailHeading(missingTitle);
        return;
      }

      const id = element('span', 'detail-id', card.id);
      const title = element('h2', 'detail-title');
      title.tabIndex = -1;
      title.appendChild(id);
      title.appendChild(element('span', 'detail-short-title', '(' + (card.title || 'Без названия') + ')'));
      els.detail.appendChild(title);
      if (card.summary) els.detail.appendChild(element('p', 'detail-lead', card.summary));

      const meta = element('div', 'detail-meta');
      const domain = catalogue.domainById.get(card.domain_id);
      const family = catalogue.familyById.get(card.family_id);
      if (domain) meta.appendChild(element('span', 'badge', 'Домен: ' + (domain.title || domain.id)));
      if (family) meta.appendChild(element('span', 'badge', 'Прежнее семейство: ' + (family.title || family.id)));
      meta.appendChild(element('span', 'badge', card.in_database ? 'Есть в исходной базе 468 карточек' : 'Дополнение сайта вне исходной базы'));
      els.detail.appendChild(meta);

      if (!detailMatchesFilters(card, state)) {
        const note = element('p', 'direct-note', 'Карточка открыта по прямой ссылке; текущий поиск или фильтры не включают её в список.');
        const showButton = element('button', 'text-button', 'Снять только мешающие фильтры');
        showButton.type = 'button';
        showButton.addEventListener('click', () => {
          const next = { ...state, page: 1 };
          if (next.q && !filterCards([card], { q: next.q }, [searchIndex[catalogue.cards.indexOf(card)]]).length) next.q = '';
          if (next.domain && card.domain_id !== next.domain) next.domain = '';
          if (next.family && card.family_id !== next.family) next.family = '';
          if (next.demo === 'yes' && !hasDemo(card) || next.demo === 'no' && hasDemo(card)) next.demo = '';
          setState(next, false);
        });
        note.appendChild(document.createTextNode(' '));
        note.appendChild(showButton);
        els.detail.appendChild(note);
      }

      const actions = element('div', 'detail-actions');
      const download = element('a', 'button secondary', 'Скачать JSON карточки');
      download.id = 'card-json-download';
      download.download = 'card-' + String(card.id).replace(/[^A-Za-z0-9._-]/g, '_') + '.json';
      if (!cardJsonUrl) {
        cardJsonUrl = window.URL.createObjectURL(new Blob([JSON.stringify(card, null, 2) + '\n'], { type: 'application/json;charset=utf-8' }));
        cardJsonId = card.id;
      }
      download.href = cardJsonUrl;
      actions.appendChild(download);
      const close = element('button', 'text-button', 'Закрыть карточку');
      close.type = 'button';
      close.addEventListener('click', () => setState({ ...state, card: '', page: 1 }, false));
      actions.appendChild(close);
      els.detail.appendChild(actions);

      if (card.source_kinds && card.source_kinds.length) {
        const sources = element('section', 'detail-section');
        sources.appendChild(element('h3', '', 'Виды источника'));
        const chips = element('div', 'detail-meta');
        for (const kind of card.source_kinds) chips.appendChild(element('span', 'badge', kind));
        sources.appendChild(chips);
        els.detail.appendChild(sources);
      }

      const demos = Array.isArray(card.demos) ? card.demos : [];
      if (demos.length) {
        const demoSection = element('section', 'detail-section');
        demoSection.appendChild(element('h3', '', 'Связанные демонстрации'));
        for (const demo of demos) {
          const row = element('p', 'demo-link-row');
          const link = element('a', '', 'Открыть демо: ' + (demo.id || card.id) + ' (' + (demo.title || card.title || 'Без названия') + ')');
          if (isSafeHref(demo.href)) setSafeLink(link, demo.href);
          else link.removeAttribute('href');
          row.appendChild(link);
          if (demo.kind) row.appendChild(element('span', 'secondary-text', ' · ' + demo.kind));
          if (demo.gif && isSafeHref(demo.gif)) {
            const preview = element('img', 'demo-gif');
            preview.src = demo.gif;
            preview.alt = 'CPU-повтор ' + (demo.title || card.id);
            preview.loading = 'lazy';
            preview.width = 360;
            preview.height = 360;
            row.appendChild(preview);
          }
          demoSection.appendChild(row);
        }
        els.detail.appendChild(demoSection);
      }

      if (card.selection !== null && card.selection !== undefined) {
        const selection = element('details', 'variant selection-disclosure');
        selection.appendChild(element('summary', '', 'Сохранённый прежний отбор и связанные поля'));
        const body = element('div', 'variant-body');
        body.appendChild(renderValue(card.selection, 0));
        selection.appendChild(body);
        els.detail.appendChild(selection);
      }

      const variantsSection = element('section', 'detail-section');
      variantsSection.appendChild(element('h3', '', 'Оригиналы и варианты'));
      variantsSection.appendChild(element('p', 'family-note', 'Каждая сохранённая версия раскрывается отдельно; исходный вариант и источник не объединяются в пересказ.'));
      for (const variant of Array.isArray(card.variants) ? card.variants : []) {
        const details = element('details', 'variant');
        const summary = element('summary', '', variant.label || 'Версия без названия');
        details.appendChild(summary);
        const body = element('div', 'variant-body');
        const origin = element('p', 'variant-origin');
        origin.appendChild(document.createTextNode('Источник: '));
        if (isSafeHref(variant.origin)) {
          const link = element('a', '', variant.origin);
          setSafeLink(link, variant.origin);
          origin.appendChild(link);
        } else origin.appendChild(document.createTextNode(String(variant.origin || 'не указан')));
        body.appendChild(origin);
        body.appendChild(renderValue(variant.payload, 0));
        details.appendChild(body);
        variantsSection.appendChild(details);
      }
      els.detail.appendChild(variantsSection);
      if (needsFocus) focusDetailHeading(title);
    }

    function render() {
      if (!catalogue) return;
      const state = parseHash(window.location.hash);
      const matches = sortedCards(state);
      const visibleCount = Math.min(matches.length, Math.max(1, state.page) * PAGE_SIZE);
      const visible = matches.slice(0, visibleCount);
      if (els.search && els.search.value !== state.q) els.search.value = state.q;
      if (els.domain) els.domain.value = state.domain;
      if (els.family) els.family.value = state.family;
      if (els.demo) els.demo.value = state.demo;
      els.results.replaceChildren(...visible.map(card => createCardLink(card, state)));
      els.empty.hidden = matches.length > 0;
      els.results.hidden = matches.length === 0;
      if (matches.length === 0) els.resultsCount.textContent = '0 карточек по заданным условиям';
      else els.resultsCount.textContent = 'Показано ' + visibleCount.toLocaleString('ru-RU') + ' из ' + matches.length.toLocaleString('ru-RU') + ' карточек';
      els.loadMore.hidden = visibleCount >= matches.length;
      els.loadMore.textContent = 'Показать ещё ' + Math.min(PAGE_SIZE, matches.length - visibleCount).toLocaleString('ru-RU') + ' карточек';
      renderDetail(state);
    }

    function validateData(data) {
      if (!data || data.schema_version !== 1 || !data.source || !Array.isArray(data.cards) || !Array.isArray(data.domains) || !Array.isArray(data.families)) {
        throw new Error('Формат JSON-каталога не соответствует ожидаемой версии 1.');
      }
      for (const card of data.cards) {
        if (!card || typeof card.id !== 'string' || typeof card.title !== 'string' || !Array.isArray(card.variants) || !Array.isArray(card.demos)) {
          throw new Error('В JSON-каталоге найдена карточка с неполной структурой.');
        }
      }
    }

    async function load() {
      if (els.error) els.error.hidden = true;
      if (els.status) els.status.textContent = 'Загружаем JSON-каталог…';
      try {
        const response = await window.fetch('data.json', { cache: 'no-cache' });
        if (!response.ok) throw new Error('Сервер вернул код ' + response.status + '.');
        const data = await response.json();
        validateData(data);
        const sorted = [...data.cards].sort(compareIds);
        catalogue = {
          ...data,
          cards: sorted,
          domainById: new Map(data.domains.map(item => [item.id, item])),
          familyById: new Map(data.families.map(item => [item.id, item])),
          cardById: new Map(sorted.map(card => [card.id, card]))
        };
        searchIndex = createSearchIndex(sorted);
        populateFilters(catalogue);
        renderDownloads(catalogue);
        renderProvenance(catalogue);
        renderDomainGuide(catalogue);
        const baseCount = Number(catalogue.source.base_count) || 0;
        const siteOnlyCount = Number(catalogue.source.site_only_count) || sorted.filter(card => !card.in_database).length;
        if (els.coverage) els.coverage.textContent = 'В исходной базе — ' + baseCount.toLocaleString('ru-RU') + ' ID; дополнений сайта вне базы — ' + siteOnlyCount.toLocaleString('ru-RU') + '.';
        if (els.status) els.status.textContent = 'Загружено ' + sorted.length.toLocaleString('ru-RU') + ' карточек. Поиск по всем версиям выполняется в браузере.';
        render();
      } catch (error) {
        if (els.status) els.status.textContent = 'Каталог временно недоступен.';
        if (els.errorMessage) els.errorMessage.textContent = 'Не удалось загрузить каталог: ' + (error && error.message ? error.message : 'неизвестная ошибка');
        if (els.error) els.error.hidden = false;
      }
    }

    if (els.retry) els.retry.addEventListener('click', load);
    if (els.search) els.search.addEventListener('input', () => {
      const state = parseHash(window.location.hash);
      state.q = els.search.value;
      state.page = 1;
      setState(state, true);
    });
    for (const [control, key] of [[els.domain, 'domain'], [els.family, 'family'], [els.demo, 'demo']]) {
      if (!control) continue;
      control.addEventListener('change', () => {
        const state = parseHash(window.location.hash);
        state[key] = control.value;
        state.page = 1;
        setState(state, false);
      });
    }
    if (els.clear) els.clear.addEventListener('click', () => {
      const state = parseHash(window.location.hash);
      setState({ ...state, q: '', domain: '', family: '', demo: '', page: 1 }, false);
    });
    if (els.loadMore) els.loadMore.addEventListener('click', () => {
      const state = parseHash(window.location.hash);
      state.page = Math.max(1, state.page) + 1;
      setState(state, false);
    });
    if (els.domainGuide) els.domainGuide.addEventListener('click', event => {
      const button = event.target.closest('button[data-domain-filter]');
      if (!button) return;
      const state = parseHash(window.location.hash);
      state.domain = button.dataset.domainFilter;
      state.page = 1;
      setState(state, false);
    });
    window.addEventListener('hashchange', render);
    window.addEventListener('pagehide', event => {
      if (event.persisted || !cardJsonUrl) return;
      window.URL.revokeObjectURL(cardJsonUrl);
      cardJsonUrl = null;
      cardJsonId = '';
    });
    load();
  }

  return { PAGE_SIZE, createSearchIndex, filterCards, parseHash, buildHash, isSafeHref, init };
});
