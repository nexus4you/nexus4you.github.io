const mobileNavigation = window.matchMedia('(max-width: 900px)');
const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#navigation');

function setMenu(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  navigation.hidden = mobileNavigation.matches && !open;
}

if (menuToggle && navigation) {
  const sync = () => {
    menuToggle.hidden = !mobileNavigation.matches;
    setMenu(false);
  };
  sync();
  mobileNavigation.addEventListener('change', sync);
  menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
  document.querySelector('.site-header').addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuToggle.focus();
    }
  });
}

const carousel = document.querySelector('[data-carousel]');
if (carousel && carousel.querySelectorAll('.slide').length > 1) {
  const slides = [...carousel.querySelectorAll('.slide')];
  const controls = carousel.querySelector('.slide-controls');
  const pager = [...controls.querySelectorAll('[data-slide]')];
  const play = controls.querySelector('[data-play]');
  const status = carousel.querySelector('[data-slide-status]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let position = 0;
  let timer;
  let paused = reducedMotion.matches;
  let pointerInside = false;
  let focusInside = false;

  function syncPlayback() {
    window.clearInterval(timer);
    play.textContent = paused ? '▶' : 'Ⅱ';
    play.setAttribute('aria-label', paused ? 'Resume slideshow' : 'Pause slideshow');
    play.setAttribute('aria-pressed', String(paused));
    if (!paused && !pointerInside && !focusInside && !document.hidden) {
      timer = window.setInterval(() => show(position + 1), 8000);
    }
  }

  function show(index, announce = false) {
    position = (index + slides.length) % slides.length;
    slides.forEach((slide, number) => { slide.hidden = number !== position; });
    pager.forEach((button, number) => {
      button.setAttribute('aria-current', String(number === position));
    });
    if (announce) status.textContent = slides[position].getAttribute('aria-label');
  }

  controls.hidden = false;
  pager.forEach((button) => button.addEventListener('click', () => show(Number(button.dataset.slide), true)));
  controls.querySelectorAll('[data-step]').forEach((button) => {
    button.addEventListener('click', () => show(position + Number(button.dataset.step), true));
  });
  play.addEventListener('click', () => {
    paused = !paused;
    syncPlayback();
  });
  carousel.addEventListener('pointerenter', () => { pointerInside = true; syncPlayback(); });
  carousel.addEventListener('pointerleave', () => { pointerInside = false; syncPlayback(); });
  carousel.addEventListener('focusin', () => { focusInside = true; syncPlayback(); });
  carousel.addEventListener('focusout', (event) => {
    focusInside = carousel.contains(event.relatedTarget);
    syncPlayback();
  });
  controls.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(position + (event.key === 'ArrowLeft' ? -1 : 1), true);
      pager[position].focus();
    }
  });
  reducedMotion.addEventListener('change', (event) => {
    paused = event.matches;
    syncPlayback();
  });
  document.addEventListener('visibilitychange', syncPlayback);
  syncPlayback();
}

// Retain bookmarks to the former section links.
const sectionNav = document.querySelector('.research-nav, .publication-nav, .news-nav');
if (sectionNav) {
  function followSectionHash() {
    const target = [...sectionNav.querySelectorAll('a')].find((a) => a.dataset.section === location.hash.slice(1));
    if (!target) return;
    if (target.hasAttribute('aria-current')) {
      history.replaceState(history.state, '', target.pathname + location.search);
      window.scrollTo(0, 0);
    } else {
      location.replace(target.pathname + location.search);
    }
  }
  window.addEventListener('hashchange', followSectionHash);
  followSectionHash();
}

for (const filter of document.querySelectorAll('[data-publication-filter]')) {
  const panel = filter.closest('[data-panel]');
  const result = panel.querySelector('[data-results]');
  const empty = panel.querySelector('[data-no-results]');
  const normalize = (value) => value.normalize('NFKC').toLowerCase().trim();
  const records = [...panel.querySelectorAll('[data-record]')].map((row) => ({
    row,
    years: row.dataset.year.split(' ').filter(Boolean).map((year) => String(Math.max(filter.dataset.archiveYear, year))),
    text: normalize(row.textContent + ' ' + (row.dataset.keywords || ''))
  }));

  function update() {
    const terms = normalize(filter.elements.query.value).split(/\s+/).filter(Boolean);
    const year = filter.elements.year.value;
    let visible = 0;
    for (const record of records) {
      const match = (!year || record.years.includes(year)) && terms.every((term) => record.text.includes(term));
      record.row.hidden = !match;
      visible += Number(match);
    }
    result.textContent = `${visible} ${result.dataset.label}${visible === 1 ? '' : 's'}`;
    empty.hidden = visible > 0;
  }

  filter.hidden = false;
  filter.addEventListener('submit', (event) => event.preventDefault());
  filter.addEventListener('input', update);
  filter.addEventListener('change', update);
  filter.addEventListener('reset', () => window.requestAnimationFrame(update));
  update();
}

const newsFilter = document.querySelector('[data-news-filter]');
if (newsFilter) {
  const rows = document.querySelectorAll('[data-news-year]');
  const emptyNews = document.querySelector('[data-news-empty]');
  const currentYear = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Seoul' }).format(new Date()));
  const options = newsFilter.querySelector('.year-option').parentElement;
  for (let year = 2028; year <= currentYear; year++) {
    if (options.querySelector(`input[value="${year}"]`)) continue;
    const option = options.firstElementChild.cloneNode(true);
    const input = option.querySelector('input');
    input.defaultChecked = false;
    input.checked = false;
    input.value = String(year);
    option.querySelector('span').textContent = String(year);
    const next = [...options.children].find(label => {
      const value = label.querySelector('input').value;
      return value && Number(value) < year;
    });
    options.insertBefore(option, next || null);
  }
  function filterNews() {
    const year = newsFilter.querySelector(':checked').value;
    let count = 0;
    for (const row of rows) {
      row.hidden = Boolean(year && row.dataset.newsYear !== year);
      if (!row.hidden) count++;
    }
    emptyNews.hidden = count > 0;
    emptyNews.textContent = year ? `No posts from ${year}.` : 'No posts yet.';
  }
  newsFilter.hidden = false;
  newsFilter.addEventListener('change', filterNews);
  filterNews();
}
