// Optional local report. Each UTC day contains [Codex, Antigravity, Codex cache, Antigravity cache].
export function summarizeEnvironments(sources, { agent, date, start, end, history, containers }) {
  const rows = [];
  const idle = [];
  const sum = { codex: 0, agy: 0, cache: 0, total: 0 };
  for (const [name, { days, status, synced }] of Object.entries(sources)) {
    if (containers && name === 'host') continue;
    const entries = Object.entries(days);
    if (!entries.length && status === 'ok') {
      idle.push(name);
      continue;
    }
    const row = { name, status, synced, codex: 0, agy: 0, cache: 0 };
    for (const [day, counts] of entries) {
      if (!history && (date ? !day.startsWith(date) : (start && day < start) || (end && day > end))) continue;
      if (agent !== 'antigravity') {
        row.codex += counts[0];
        row.cache += counts[2];
      }
      if (agent !== 'codex') {
        row.agy += counts[1];
        row.cache += counts[3];
      }
    }
    row.total = row.codex + row.agy;
    for (const key of Object.keys(sum)) sum[key] += row[key];
    rows.push(row);
  }
  return { rows: rows.sort((a, b) => b.total - a.total), idle, sum };
}

export function initEnvironmentPanel({ t, formatNumber, formatSharePercent, getActiveViewContainer }) {
  const panel = document.getElementById('environments');
  const find = selector => panel.querySelector(selector);
  const empty = document.getElementById('empty-state-container');
  const bar = find('#env-bar');
  const list = find('#env-rows');
  const template = find('#env-row').content.firstElementChild;
  const time = find('#env-time');
  const colors = ['#1285ff', '#a361ed', '#ff9246', '#ec568a', '#596cf3'];
  const timestamp = value => value.slice(5, 16).replace('T', ' ');
  let report, previous;
  document.querySelector('.local-scope').hidden = false;

  function render() {
    const params = new URLSearchParams(location.search);
    const agent = params.get('agent') || 'all';
    panel.hidden = !['all', 'codex', 'antigravity'].includes(agent);
    if (panel.hidden) return;
    // Keep the all-time toggle usable even on days with no usage.
    const anchor = empty.classList.contains('hidden')
      ? getActiveViewContainer().querySelector('.dashboard-grid') : empty;
    if (panel.nextElementSibling !== anchor) anchor.before(panel);
    if (!report) return;

    const history = find('#env-all').checked;
    const containers = find('#env-containers').checked;
    const stale = Date.now() - Date.parse(report.checked) > 42 * 60000;
    const key = [location.search, history, containers, report.checked, stale, t('env_title')].join('|');
    if (key === previous) return;
    previous = key;
    const date = params.get('date');
    const start = params.get('start');
    const end = params.get('end');
    const { rows, idle, sum } = summarizeEnvironments(report.sources, { agent, date, start, end, history, containers });
    const expanded = new Set([...list.querySelectorAll('details[open]')].map(el => el.dataset.key));
    bar.replaceChildren();
    list.replaceChildren();

    let containerIndex = 0;
    for (const row of [...rows, sum]) {
      const isTotal = row === sum;
      const color = row.name === 'host' ? '#20b79e' : colors[containerIndex++ % colors.length];
      if (!isTotal && row.total) {
        const segment = document.createElement('span');
        segment.style.backgroundColor = color;
        segment.style.flexGrow = row.total;
        bar.append(segment);
      }
      const item = template.cloneNode(true);
      item.dataset.key = isTotal ? '' : row.name;
      item.open = expanded.has(item.dataset.key);
      const name = item.querySelector('.env-name');
      name.textContent = isTotal ? t('agent_share_total_row') : row.name === 'host' ? t('env_host') : row.name;
      if (!isTotal) {
        const icon = document.createElement('span');
        icon.className = row.name === 'host' ? 'env-host' : 'env-container';
        icon.style.backgroundColor = color;
        name.before(icon);
        if (['stopped', 'error', 'partial'].includes(row.status)) {
          const issue = document.createElement('small');
          issue.textContent = t(`env_${row.status}`) + (row.synced ? ` · ${t('env_last')} ${timestamp(row.synced)}` : '');
          name.append(issue);
        }
      }
      item.querySelector('.env-tokens').textContent = formatNumber(row.total);
      item.querySelector('.env-share').textContent = formatSharePercent(row.total, sum.total);
      const detail = item.querySelector('dl');
      function addMetric(label, count) {
        const cell = document.createElement('div');
        const term = document.createElement('dt');
        const value = document.createElement('dd');
        term.textContent = label;
        value.textContent = formatNumber(count);
        cell.append(term, value);
        detail.append(cell);
      }
      if (agent !== 'antigravity') addMetric('Codex', row.codex);
      if (agent !== 'codex') addMetric('Antigravity', row.agy);
      addMetric(t('cache_read_label'), row.cache);
      list.append(item);
    }
    find('#env-idle').textContent = idle.length ? `${t('env_idle')}  ${idle.join(' · ')}` : '';
    find('#env-period').textContent = history ? t('env_history') : `${date || (start && end ? start + ' – ' + end : t('env_history'))} · UTC`;
    if (params.has('dir')) find('#env-period').textContent += ` · ${t('session_cwd_filter_all')}`;
    time.classList.toggle('late', stale);
    time.textContent = `${t(stale ? 'env_late' : 'env_checked')}  ${timestamp(report.checked)} (UTC+8)`;
  }

  async function refresh() {
    if (document.hidden) return;
    try {
      const response = await fetch('/static/environments.json', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      report = await response.json();
      render();
    } catch {
      previous = null;
      time.classList.add('late');
      time.textContent = t('env_failed');
    }
  }

  find('button').addEventListener('click', event => {
    const content = find('#env-content');
    content.hidden = !content.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!content.hidden));
  });
  panel.addEventListener('change', render);
  document.addEventListener('visibilitychange', refresh);
  return { render, refresh };
}
