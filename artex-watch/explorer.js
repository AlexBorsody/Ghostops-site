const el = id => document.getElementById(id);
const monthFormat = new Intl.DateTimeFormat('en', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const statusStyles = new Map([
  ['Confirmed compromise', 'confirmed'],
  ['Targeting observed', 'targeting'],
  ['Activity observed', 'activity']
]);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  if (tag === 'button') node.type = 'button';
  return node;
}

function increment(counts, value) {
  counts.set(value, (counts.get(value) || 0) + 1);
}

async function start() {
  const response = await fetch('./evidence.json', {cache: 'no-cache'});
  if (!response.ok) throw Error('Dataset unavailable');
  const {records, sources} = await response.json();
  const byId = new Map(records.map(record => [record.id, record]));
  const topics = new Map();
  const months = new Set();
  const index = sources.map(source => {
    const linkedRecords = source.records.map(id => byId.get(id)).filter(Boolean);
    const tags = [...new Set([...source.tags, ...linkedRecords.flatMap(record => record.tags)])];
    const search = [source.publisher, source.title, ...tags, ...linkedRecords.map(record => record.title)]
      .join(' ').toLowerCase();
    const date = /^\d{4}-(?:0[1-9]|1[0-2])-\d{2}$/.test(source.date) ? source.date : '';
    const month = date ? date.slice(0, 7) : 'undated';
    for (const tag of tags) increment(topics, tag);
    months.add(month);
    return {...source, records: linkedRecords.map(record => record.id), tags, date, month, search};
  });

  let topic = '';
  let selected = '';
  let activeMonth = '';
  const query = el('query');
  const evidence = el('status');
  const panel = el('campaigns');
  const archive = el('articles');
  const cloud = el('cloud');
  const timeline = el('timeline');
  const topicButtons = new Map();
  const monthButtons = new Map();

  const sortedTags = [...topics].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [tag, total] of sortedTags) {
    const button = element('button', tag + ' ');
    button.append(element('small', String(total)));
    button.dataset.tag = tag;
    button.style.fontSize = (0.85 + 0.82 * total / sortedTags[0][1]) + 'rem';
    button.setAttribute('aria-label', `${tag}, ${total} ${total === 1 ? 'source' : 'sources'}`);
    button.onclick = () => {
      topic = topic === tag ? '' : tag;
      selected = '';
      render();
    };
    topicButtons.set(tag, button);
    cloud.append(button);
  }

  if (timeline) {
    for (const month of [...months].sort()) {
      const label = month === 'undated' ? 'Undated' : monthFormat.format(new Date(month + '-01T00:00:00Z'));
      const button = element('button', null, 'timeline-month');
      const bar = element('span', null, 'timeline-bar');
      const count = element('span', null, 'timeline-count');
      bar.setAttribute('aria-hidden', 'true');
      button.dataset.month = month;
      button.append(element('span', label, 'timeline-label'), bar, count);
      button.onclick = () => {
        activeMonth = activeMonth === month ? '' : month;
        render();
      };
      monthButtons.set(month, {button, bar, count, label});
      timeline.append(button);
    }
  }

  function render() {
    const term = query.value.trim().toLowerCase();
    const status = evidence.value;
    const allowed = id => !status || byId.get(id).status === status;
    const matching = index.filter(source =>
      (!topic || source.tags.includes(topic)) &&
      (!status || source.records.some(allowed)) &&
      source.search.includes(term));
    const hits = matching.filter(source => !activeMonth || source.month === activeMonth);
    const linkedCounts = new Map();
    for (const source of hits) {
      for (const id of source.records) increment(linkedCounts, id);
    }
    const groups = records.filter(record => linkedCounts.has(record.id) && allowed(record.id))
      .sort((a, b) => linkedCounts.get(b.id) - linkedCounts.get(a.id));
    if (!groups.some(record => record.id === selected)) selected = '';
    const visible = hits.filter(source => !selected || source.records.includes(selected))
      .sort((a, b) => b.date.localeCompare(a.date) || a.publisher.localeCompare(b.publisher));

    for (const [tag, button] of topicButtons) button.setAttribute('aria-pressed', String(tag === topic));
    const monthCounts = new Map();
    for (const source of matching) {
      if (!selected || source.records.includes(selected)) increment(monthCounts, source.month);
    }
    const peak = Math.max(1, ...monthCounts.values());
    for (const [month, {button, bar, count, label}] of monthButtons) {
      const total = monthCounts.get(month) || 0;
      bar.style.width = `${100 * total / peak}%`;
      count.textContent = String(total);
      button.setAttribute('aria-label', `${label}, ${total} ${total === 1 ? 'source' : 'sources'}`);
      button.setAttribute('aria-pressed', String(month === activeMonth));
    }

    const filters = [topic, monthButtons.get(activeMonth)?.label].filter(Boolean);
    el('counts').textContent = [
      `${groups.length} campaign ${groups.length === 1 ? 'record' : 'records'}`,
      `${visible.length} of ${index.length} sources`, ...filters
    ].join(' · ');
    el('selection').textContent = selected ? byId.get(selected).summary : 'Select a campaign to isolate its reporting. Dates refer to publication.';

    const groupButtons = new Map();
    panel.replaceChildren();
    for (const record of groups) {
      const total = linkedCounts.get(record.id);
      const button = element('button', null, 'record-button');
      const bar = element('span', null, 'meter');
      button.dataset.id = record.id;
      button.dataset.status = statusStyles.get(record.status) || '';
      button.setAttribute('aria-pressed', String(selected === record.id));
      bar.setAttribute('aria-hidden', 'true');
      bar.style.width = `${100 * total / linkedCounts.get(groups[0].id)}%`;
      button.append(element('span', record.title),
        element('small', `${record.status} · ${total} linked ${total === 1 ? 'source' : 'sources'}`), bar);
      button.onclick = () => {
        selected = selected === record.id ? '' : record.id;
        render().get(record.id)?.focus();
      };
      groupButtons.set(record.id, button);
      panel.append(button);
    }
    if (!groups.length) panel.append(element('p', 'No matching campaign records.'));

    archive.replaceChildren();
    archive.scrollTop = 0;
    for (const source of visible) {
      const row = element('div', null, 'article-line');
      const link = element('a', source.title);
      link.href = source.url;
      row.append(element('small', [source.publisher, source.date].filter(Boolean).join(' · ')),
        link, element('small', source.tags.join(' · ')));
      archive.append(row);
    }
    if (!visible.length) archive.append(element('p', 'No matching sources. Clear the filters to see the full archive.'));
    return groupButtons;
  }

  function resetCampaignAndRender() {
    selected = '';
    render();
  }

  query.oninput = resetCampaignAndRender;
  evidence.onchange = resetCampaignAndRender;
  el('clear').onclick = () => {
    topic = '';
    activeMonth = '';
    query.value = '';
    evidence.value = '';
    resetCampaignAndRender();
  };
  render();
}

start().catch(() => {
  el('counts').textContent = 'The index could not load. Reload the page or use the dataset link below.';
});
