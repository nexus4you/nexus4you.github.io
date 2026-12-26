import { brandIcons } from './brand-icons.mjs';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir, rm, stat } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
async function versionedAsset(name) {
  const bytes = await readFile(new URL(`assets/${name}`, root));
  return `/assets/${name}?v=${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}`;
}
const [stylesheet, script] = await Promise.all(['site.css', 'site.js'].map(versionedAsset));
const read = async (name) => JSON.parse(await readFile(new URL(`data/${name}.json`, root), 'utf8'));
const readList = async (name) => (await read(name)).items ?? [];
const [site, researchData, members, alumni, publications, notice, gallery, facilities, funding, partners, slideSettings] =
  await Promise.all([
    read('site'),
    read('research'),
    ...['members', 'alumni', 'publications', 'notice', 'gallery', 'facilities',
      'funding', 'partners', 'slides'].map(readList)
  ]);
const { items: research = [], focus = [] } = researchData;
const [patents, conferences, projectData] = await Promise.all([readList('patents'), readList('conferences'), read('projects')]);
const { items: projects = [] } = projectData;
const researcher = projectData.researcher?.trim() || '';
members.push(...alumni.map((person) => ({ ...person, category: 'alumni' })));
const posts = [
  ...notice.map((post) => ({ ...post, category: 'notice' })),
  ...gallery.map((post) => ({ ...post, category: 'gallery' }))
];

const menu = ['Home', 'About', 'Research', 'Members', 'Publications', 'Facilities', 'News', 'Contact'];
const groups = { professor: 'Professor', graduate: 'Graduate Students', undergraduate: 'Undergraduate Researchers', alumni: 'Alumni' };
const board = {
  notice: { name: 'Notice', url: '/news/', title: 'Notice & News', description: 'Announcements from NEXUS LAB.', emptyLabel: 'No notices yet.' },
  gallery: { name: 'Gallery', url: '/news/gallery/', title: 'Photo Gallery', description: 'Photos from NEXUS LAB. events and activities.', emptyLabel: 'No gallery posts yet.' }
};

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
);
// Optional English CMS fields take precedence, with the original text as a fallback.
function english(item, field) {
  const value = item[field + 'En'];
  return (Array.isArray(value) ? value.length : value?.trim()) ? value : item[field];
}
const contentLang = (text) => /[가-힣]/.test(text) ? 'ko' : 'en';
const referencedImages = new Set();
function asset(file) {
  const relative = (file ?? '').replace(/^\/assets\/images\//, '');
  const segments = relative.split('/');
  if (segments.some((segment) => !segment || segment.startsWith('.') || segment.includes('\\'))) {
    throw new Error(`이미지 경로 오류: ${file}`);
  }
  const url = `/assets/images/${segments.map(encodeURIComponent).join('/')}`;
  referencedImages.add(url);
  return url;
}
const photo = (file, alt, className = '', eager = false) => file
  ? `<img class="${className}" src="${asset(file)}" alt="${escape(alt)}"${contentLang(alt) === 'ko' ? ' lang="ko"' : ''} decoding="async" ${eager ? '' : 'loading="lazy"'}>`
  : `<div class="media-placeholder ${className}" aria-hidden="true">Image unavailable</div>`;
const path = (name) => name === 'Home' ? '/' : `/${name.toLowerCase()}/`;
const link = (href, label, type = 'text-link') => `<a class="${type}" href="${escape(href)}">${escape(label)}</a>`;
const validExternal = (value) => {
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error(`HTTPS URL 필요: ${value}`);
  return url.href;
};
const dateLabel = (date) => date ? `<time datetime="${escape(date)}">${escape(date)}</time>` : '<span>Date unavailable</span>';
const recent = (a, b) => (b.date ?? '').localeCompare(a.date ?? '');
// Pages CMS adds new entries to the end of each list. Stable sort preserves latest-first ties.
const sortedPosts = [...posts].reverse().sort(recent);
const papers = [...publications].sort((a, b) => b.year - a.year || recent(a, b));
const featured = papers.filter((paper) => paper.featured);
const yearOptions = (years, label = String) => ['', ...years].map((year) =>
  `<label class="year-option"><input type="radio" name="year" value="${escape(year)}"${year === '' ? ' checked' : ''}><span>${escape(year ? label(year) : 'All')}</span></label>`
).join('');
const postPath = (post) => `/posts/${post.slug}/`;
const description = 'NEXUS LAB. at Kongju National University studies hydrogen energy, electrochemistry, energy materials and systems.';

for (const [label, entries, key, allowed] of [
  ['구성원', members, 'category', groups],
  ['게시글', posts, 'category', board]
]) {
  for (const entry of entries) if (!Object.hasOwn(allowed, entry[key])) throw new Error(`${label} 분류 오류: ${entry[key]}`);
}
const researchIds = new Set(['topic', 'project']);
for (const item of research) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || researchIds.has(item.id)) {
    throw new Error(`연구 분야 주소 ID 오류: ${item.id}`);
  }
  researchIds.add(item.id);
}
for (const paper of publications) {
  if (!Number.isInteger(paper.year) || paper.year < 1900 || paper.year > 9999) {
    throw new Error(`논문 출판 연도 오류: ${paper.title}`);
  }
  for (const field of ['jcrPercentile', 'impactFactor']) {
    const value = paper[field];
    if (value == null || value === '') continue;
    if (!Number.isFinite(value) || value < 0 || (field === 'jcrPercentile' && value > 100)) {
      throw new Error(`논문 지표 오류 (${field}): ${paper.title}`);
    }
  }
}
const slugs = new Set();
for (const post of posts) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) || slugs.has(post.slug)) throw new Error(`게시글 slug 오류: ${post.slug}`);
  slugs.add(post.slug);
}

const logo = await brandIcons(root, asset(site.labLogo || "Symbol_og.png"));
const brand = (src, wordmark) => `<a class="brand" href="/" aria-label="${escape(site.name)} home">
  <img src="${src}" width="42" height="42" alt="">
  <span class="brand-rule"></span>
  ${wordmark && site.name === 'NEXUS LAB.'
    ? `<span class="brand-wordmark"><img src="${wordmark}" width="1941" height="829" alt="${escape(site.fullName)}"></span>`
    : `<strong>${escape(site.name)}</strong>`}
</a>`;

function header(active) {
  return `<a class="skip" href="#main">Skip to content</a>
  <header class="site-header"><div class="container header-inner">${brand(logo.source, logo.wordmark)}
    <button type="button" class="menu-toggle" aria-controls="navigation" aria-expanded="false" hidden>Menu <span aria-hidden="true">☰</span></button>
    <nav id="navigation" aria-label="Main navigation">${menu.map((name) => `<a href="${path(name)}"${name === active ? ' aria-current="page"' : ''}>${name}</a>`).join('')}</nav>
  </div></header>`;
}

function labAddress(includeRoom = false) {
  const { roomEn, campusEn, addressEn, room, address } = site.contact;
  const lines = [includeRoom && roomEn, campusEn, addressEn].filter(Boolean);
  const korean = [includeRoom && room, address].filter(Boolean);
  return `<address>
    ${lines.length ? `<span>${lines.map(escape).join('<br>')}</span>` : ''}
    <span lang="ko">${korean.map(escape).join('<br>')}</span>
  </address>`;
}

const footer = `<footer class="site-footer"><div class="container footer-main">
  <div>${brand(logo.footer, logo.footerWordmark)}<p>${escape(site.fullName)}</p></div>
  <div>${labAddress()}${link('/contact/', 'Contact & Directions')}</div>
</div><div class="container footer-bottom">© ${escape(site.name)} · Kongju National University</div></footer>`;

function shell(title, desc, content, { active = title, url = path(title), image = 'hero.jpg', noindex = false } = {}) {
  const pageTitle = title === 'Home' ? site.name : `${title} | ${site.name}`;
  const canonical = site.siteUrl + url;
  return `<!doctype html><!-- generated by scripts/build.mjs -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(pageTitle)}</title>
<meta name="description" content="${escape(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${escape(canonical)}">`}
<meta property="og:type" content="website">
<meta property="og:locale" content="${contentLang(title) === 'ko' ? 'ko_KR' : 'en_US'}">
<meta property="og:title" content="${escape(pageTitle)}">
<meta property="og:description" content="${escape(desc)}">
<meta property="og:url" content="${escape(canonical)}">
<meta property="og:image" content="${escape(site.siteUrl + asset(image))}">
${logo.tags}
<link rel="stylesheet" href="${stylesheet}">
<script type="module" src="${script}"></script>
</head>
<body>
${header(active)}
<main id="main" tabindex="-1">${content}</main>
${footer}
</body>
</html>
`;
}

const hero = (title, lead, actions = '') => `<section class="page-hero"><div class="container">
  <p class="eyebrow"><span class="accent-line" aria-hidden="true"></span>${escape(site.name)}</p>
  <h1>${escape(title)}</h1>${lead ? `<p class="page-lead">${escape(lead)}</p>` : ''}${actions}
</div></section>`;
const heading = (title, href, label) => `<div class="section-head"><h2>${escape(title)}</h2>${href ? link(href, label) : ''}</div>`;
const empty = (message) => `<p class="empty">${escape(message)}</p>`;

function researchGrid(isHome = false) {
  return `<div class="research-grid ${isHome ? 'home-research' : ''}">${research.map((item) => {
    const text = `<div class="research-copy"><h3>${escape(item.name)}</h3><p>${escape(english(item, 'description'))}</p></div>`;
    const image = photo(item.image, english(item, 'alt'), 'research-image');
    return isHome
      ? `<a class="research-card" href="/research/#${escape(item.id)}">${image}${text}</a>`
      : `<article class="research-card" id="${escape(item.id)}">${text}${image}</article>`;
  }).join('')}</div>`;
}

function paperImage(paper) {
  if (paper.cover) return photo(paper.cover, `${paper.journal} journal cover`, 'paper-image');
  return photo(paper.preview, `${paper.journal} first page of the article`, 'paper-image');
}

function paperLink(url, label, className = 'text-link', showArrow = false) {
  const arrow = showArrow ? ' <span aria-hidden="true">↗</span>' : '';
  return `<a class="${className}" href="${escape(validExternal(url))}" target="_blank" rel="noopener noreferrer" aria-label="${escape(label)} (opens in a new tab)">${escape(label)}${arrow}</a>`;
}

function paperCard(paper, { showCaption = true } = {}) {
  const external = paper.url || (paper.doi && `https://doi.org/${paper.doi}`);
  return `<article class="paper" data-paper data-year="${escape(paper.year)}">
    ${paper.cover || paper.preview ? `<figure>${paperImage(paper)}${showCaption ? `<figcaption>${paper.cover ? 'Journal cover' : 'First page'}</figcaption>` : ''}</figure>` : ''}
    <div><p class="meta">${escape(paper.journal)} · ${escape(paper.year)}</p>
    <h3 data-title>${escape(paper.title)}</h3>
    <p data-authors>${escape(paper.authors.join(', '))}</p>
    ${paper.doi ? `<p class="doi">DOI ${paperLink(`https://doi.org/${paper.doi}`, paper.doi)}</p>` : ''}
    <div class="button-group">${external ? paperLink(external, 'View Publication', 'button outline') : ''}
    ${paper.coverUrl ? link(validExternal(paper.coverUrl), 'View Journal Cover', 'button outline') : ''}</div></div>
  </article>`;
}

function authorList(names = []) {
  return names.map((author) => {
    const name = escape(author);
    return ['sang-hoon you', '유상훈'].includes(author.trim().toLowerCase()) ? `<strong>${name}</strong>` : name;
  }).join(', ');
}

function journalMetrics({ jcrPercentile, impactFactor }) {
  const values = [];
  if (Number.isFinite(jcrPercentile)) {
    const top = Number((100 - jcrPercentile).toFixed(2));
    values.push(`JCR Top ${top}%`);
  }
  if (Number.isFinite(impactFactor)) values.push(`IF ${impactFactor}`);
  return values.length ? `<span class="journal-metrics">${values.join(' · ')}</span>` : '';
}

function journalArticle(paper) {
  const external = paper.url || (paper.doi && `https://doi.org/${paper.doi}`);
  const citation = [
    paper.volume && `Vol. ${paper.volume}`,
    paper.issue && `No. ${paper.issue}`,
    paper.pages && `pp. ${paper.pages}`
  ].filter(Boolean).join(', ');
  const links = [
    external ? paperLink(external, 'View Publication', 'text-link journal-link', true) : '',
    paper.coverUrl ? `<a class="text-link journal-link" href="${escape(validExternal(paper.coverUrl))}">View Journal Cover <span aria-hidden="true">↗</span></a>` : ''
  ].filter(Boolean);
  const hasImage = paper.cover || paper.preview;
  return `<article class="journal-row${hasImage ? ' journal-with-image' : ''}" data-paper data-record data-year="${escape(paper.year)}">
    <div class="journal-info">
      <p class="journal-meta"><span>${escape(paper.journal)}</span><span class="journal-year">${escape(paper.year)}</span>
        ${citation ? `<span class="journal-citation">${escape(citation)}</span>` : ''}
        ${journalMetrics(paper)}
      </p>
      <h3 data-title>${escape(paper.title)}</h3>
      <p class="journal-authors" data-authors>${authorList(paper.authors)}</p>
      ${paper.doi || paper.date ? `<p class="journal-doi">
        ${paper.date ? `<span>Published ${dateLabel(paper.date)}</span>` : ''}
        ${paper.doi ? `<span>DOI ${paperLink(`https://doi.org/${paper.doi}`, paper.doi)}</span>` : ''}
      </p>` : ''}
${links.length ? `<div class="journal-links">${links.join('')}</div>` : ''}
    </div>
${hasImage ? `<figure class="journal-figure">
      <a href="${asset(paper.cover || paper.preview)}" aria-label="Enlarge ${paper.cover ? 'journal cover' : 'first page'} for ${escape(paper.title)}">${paperImage(paper)}</a>
      ${paper.cover ? `<figcaption>${paper.frontCover ? 'Featured on the Front Cover' : 'Featured on the Cover'}</figcaption>` : ''}
    </figure>` : ''}
  </article>`;
}

const yearOf = (date) => date?.slice(0, 4);
const patentDates = (p) => [yearOf(p.applicationDate), yearOf(p.registrationDate)].filter(Boolean);
function projectYears(project) {
  const start = yearOf(project.startDate);
  const end = yearOf(project.endDate);
  if (!start || !end) return [start || end].filter(Boolean);
  if (end < start) throw new Error(`연구 기간 오류: ${project.title}`);
  return Array.from({ length: end - start + 1 }, (_, i) => String(Number(start) + i));
}

const archiveYear = 2023;
function recordSection({ id, label, entries, yearsFor, yearLabel, placeholder, render }) {
  const years = [...new Set(entries.flatMap(yearsFor).filter(Boolean).map((year) => Math.max(archiveYear, year)))].sort((a, b) => b - a);
  const displayYear = (year) => year === archiveYear ? `${year} & earlier` : year;
  const yearControl = id === 'project'
    ? `<select name="year" aria-label="${yearLabel}"><option value="">All years</option>
        ${years.map((year) => `<option value="${year}">${escape(displayYear(year))}</option>`).join('')}</select>`
    : `<fieldset class="year-filter"><legend class="sr-only">${yearLabel}</legend><div>${yearOptions(years, displayYear)}</div></fieldset>`;
  return `<section class="container section publication-section" data-panel id="${id}">
    <h2 class="sr-only">${label}</h2>
    <form class="filters" data-publication-filter data-archive-year="${archiveYear}" hidden role="search" aria-label="Search ${label}s">
      ${yearControl}
      <div class="journal-query">
        <label><span class="sr-only">${placeholder}</span><input type="search" name="query" placeholder="${placeholder}"></label>
        <button type="reset" class="journal-reset">Reset</button>
      </div>
    </form>
    <div class="result-line">
      <p class="filter-status" data-results data-label="${label}" role="status">${entries.length} ${label}${entries.length === 1 ? '' : 's'}</p>
      ${id === 'paper' ? '<p>JCR rankings and impact factors are shown as of publication.</p>' : ''}
    </div>
    ${entries.map(render).join('')}
    <p class="empty" data-no-results ${entries.length ? 'hidden' : ''}>${entries.length ? 'No results match your search.' : 'No entries yet.'}</p>
  </section>`;
}

function record({ title, years, meta, tag, authors, details, keywords }) {
  const fields = details.filter(([, value]) => value);
  return `<article class="journal-row" data-record data-year="${escape(years.join(' '))}" data-keywords="${escape(keywords.filter(Boolean).join(' '))}">
    <div class="journal-info">
      ${meta || tag ? `<p class="journal-meta">${meta ? `<span>${escape(meta)}</span>` : ''}${tag ? `<span class="journal-year">${escape(tag)}</span>` : ''}</p>` : ''}
      <h3 data-title>${escape(title)}</h3>
      ${authors?.length ? `<p class="journal-authors" data-authors>${authorList(authors)}</p>` : ''}
      ${fields.length ? `<dl class="record-details">${fields.map(([key, value]) => `<div><dt>${key}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>` : ''}
    </div>
  </article>`;
}

const patentCountries = { 대한민국: 'Republic of Korea', 일본: 'Japan', 미국: 'United States', 유럽: 'Europe' };
const patentStatus = { 출원: 'Filed', 등록: 'Granted' };

function patentRow(patent) {
  const event = (number, date) => [number, date].filter(Boolean).join(' · ');
  return record({
    title: english(patent, 'title'), years: patentDates(patent),
    meta: patentCountries[patent.country] || patent.country, tag: patentStatus[patent.status] || patent.status,
    authors: english(patent, 'inventors'),
    keywords: [patent.title, ...patent.inventors, patent.country, patent.status],
    details: [
      ['Application', event(patent.applicationNumber, patent.applicationDate)],
      ['Grant', event(patent.registrationNumber, patent.registrationDate)]
    ]
  });
}

function conferenceRow(item) {
  const conference = english(item, 'conference');
  return record({
    title: item.title || conference, years: [yearOf(item.date)],
    meta: item.title ? conference : '', tag: item.type, authors: item.authors,
    keywords: [item.conference, item.organizer],
    details: [['Date', item.date], ['Location', item.location], ['Organizer', english(item, 'organizer')]]
  });
}

const isLeadProject = (item) => Boolean(researcher) && item.pi?.trim() === researcher;
const projectMonth = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
function projectPeriod({ startDate, endDate }) {
  const dates = [startDate, endDate].filter(Boolean);
  if (!dates.length) return '';
  const month = (iso) => `<time datetime="${escape(iso)}" title="${escape(iso)}">${projectMonth.format(new Date(iso))}</time>`;
  if (!startDate) return 'Through ' + month(endDate);
  if (!endDate) return 'From ' + month(startDate);
  if (startDate.slice(0, 7) === endDate.slice(0, 7)) return month(startDate);
  return dates.map(month).join(' – ');
}

function projectRow(item) {
  const lead = isLeadProject(item);
  const period = projectPeriod(item);
  const [agency, program] = (english(item, 'agency') || '').split(/,\s*(.*)/);
  const [shortName, fullName] = (program || '').split(/\(([A-Za-z]+ [^()]+)\)$/);
  const title = item.titleEn?.trim() || item.displayTitle?.trim() || item.title;
  const pi = english(item, 'pi');
  return `<article class="journal-row project-row" data-record data-year="${escape(projectYears(item).join(' '))}"
      data-keywords="${escape([item.title, item.displayTitle, item.agency, item.agencyEn, item.pi].filter(Boolean).join(' '))}">
    <div class="journal-info">
      <div class="project-source">
        ${agency ? `<span>${escape(agency)}</span>` : ''}
        ${shortName ? `<span class="project-program"${fullName ? ` title="${escape(fullName)}"` : ''}>${escape(shortName)}</span>` : ''}
      </div>
      <h3 data-title>${escape(title)}</h3>
      <dl class="record-details">
        ${pi ? `<div><dt>Principal Investigator</dt><dd${lead ? ' class="lead-investigator"' : ''}>${escape(pi)}</dd></div>` : ''}
        ${period ? `<div><dt>Research Period</dt><dd>${period}</dd></div>` : ''}
      </dl>
    </div>
  </article>`;
}

function newsRow(post) {
  const cover = post.cover?.image;
  return `<article class="news-row" data-news-year="${escape(post.date?.slice(0, 4))}">
    <a class="news-story${cover ? ' with-photo' : ''}" href="${postPath(post)}">
      ${cover ? photo(cover, post.cover.alt, 'news-thumb') : ''}
      <div><div class="news-date">${dateLabel(post.date)}</div><h3 lang="${contentLang(post.title)}">${escape(post.title)}</h3>
      ${post.summary ? `<p lang="${contentLang(post.summary)}">${escape(post.summary)}</p>` : ''}
      <span class="news-more">Read more <span aria-hidden="true">→</span></span></div>
    </a></article>`;
}

function latestUpdate(category) {
  const post = sortedPosts.find((item) => item.category === category);
  const { title, url, emptyLabel } = board[category];
  const arrow = '<span aria-hidden="true">→</span>';
  const body = post ? `<a class="update-story" href="${postPath(post)}">
    ${post.cover?.image ? photo(post.cover.image, post.cover.alt, 'update-image') : ''}
    <span class="update-date">${dateLabel(post.date)}</span>
    <h4 lang="${contentLang(post.title)}">${escape(post.title)}</h4>
    ${post.summary ? `<p lang="${contentLang(post.summary)}">${escape(post.summary)}</p>` : ''}
    <span class="update-more">Read more ${arrow}</span></a>` :
    `<p class="update-empty"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>${emptyLabel}</p>`;
  return `<section><header><h3>${title}</h3><a href="${url}" aria-label="View all ${title}">View all ${arrow}</a></header>${body}</section>`;
}

const lineBreaks = (value) => escape(value).replace(/\r?\n/g, '<br>');
function slideLink(slide) {
  const label = english(slide, 'buttonLabel');
  if (!label || !slide.buttonUrl) return '';
  const href = /^\/(?![\/\\])/.test(slide.buttonUrl) && !slide.buttonUrl.includes('\\')
    ? slide.buttonUrl : validExternal(slide.buttonUrl);
  return link(href, label, 'button primary');
}
function slideMarkup(slide, index) {
  const headingTag = index === 0 ? 'h1' : 'h2';
  const eyebrow = slide.eyebrow && slide.eyebrow.toLowerCase() !== slide.label.toLowerCase()
    ? `<p class="eyebrow">${escape(slide.eyebrow)}</p>` : '';
  const slideTitle = english(slide, 'title');
  const body = english(slide, 'body');
  const title = slide.kind === 'custom' ? slideTitle : slide.label;
  const subtitle = slide.kind === 'intro' ? english(site.about, 'title') : slideTitle;
  const heading = `<header class="slide-heading">${eyebrow}
    <${headingTag}>${escape(title)}</${headingTag}>
    ${slide.kind !== 'custom' ? `<p class="slide-subtitle">${escape(subtitle)}</p>` : ''}
  </header>`;
  if (index === 0 && slide.kind === 'intro') {
    const tagline = `${escape(slideTitle)}${slide.subtitle || slide.accent ? '<br>' : ''}${escape(slide.subtitle)}${slide.accent ? `<em>${escape(slide.accent)}</em>` : ''}`;
    return `<div class="intro-layout${slide.image ? ' intro-with-image' : ''}">
      <div class="intro-copy">
        ${heading}
        ${tagline ? `<p class="slide-tagline">${tagline}</p>` : ''}
        ${body ? `<p class="hero-description">${lineBreaks(body)}</p>` : ''}
        ${slideLink(slide)}
      </div>
      ${slide.image ? photo(slide.image, english(slide, 'alt'), 'intro-image', true) : ''}
    </div>`;
  }

  let content;
  switch (slide.kind) {
    case 'intro':
    case 'custom': {
      const lead = slide.kind === 'intro' ? `${escape(slideTitle)} ` : '';
      const tagline = `${lead}${escape(slide.subtitle)}${slide.accent ? `<em>${escape(slide.accent)}</em>` : ''}`;
      content = `<div class="slide-content${slide.image ? ' slide-split' : ''}"><div class="slide-copy">
        ${tagline ? `<p class="slide-tagline">${tagline}</p>` : ''}
        ${body ? `<p class="hero-description">${lineBreaks(body)}</p>` : ''}
        ${slideLink(slide)}
      </div>${slide.image ? photo(slide.image, english(slide, 'alt'), 'hero-art', index === 0) : ''}</div>`;
      break;
    }
    case 'funding':
      content = `<div class="slide-content"><div class="funding-grid${funding.length > 3 ? ' slide-item-overflow' : ''}">${funding.map((item) => `<div><strong>${escape(english(item, 'label'))}</strong></div>`).join('')}</div></div>`;
      break;
    case 'partners':
      content = `<div class="slide-content"><div class="partner-grid${partners.length > 4 ? ' slide-item-overflow' : ''}">${partners.map((partner) => `<div>${partner.logo ? photo(partner.logo, partner.name, 'partner-logo') : escape(partner.name)}</div>`).join('')}</div></div>`;
      break;
    case 'publications': {
      const paper = featured[0];
      const hasImage = paper?.cover || paper?.preview;
      return `<div class="featured-layout${hasImage ? ' featured-with-image' : ''}">
        <div class="featured-copy">${heading}
          ${paper ? `<p class="hero-description">${escape(paper.journal)} · ${escape(paper.year)}</p>
          <p class="featured-title">${escape(paper.title)}</p>` : ''}
          ${slideLink(slide)}
        </div>
        ${hasImage ? `<figure>${paperImage(paper)}</figure>` : ''}
      </div>`;
    }
    default:
      throw new Error(`슬라이드 유형 오류: ${slide.kind}`);
  }
  return `${heading}${content}`;
}
const slides = slideSettings.map((slide, index) => ({ label: slide.label, markup: slideMarkup(slide, index) }));
const homeHero = slides.length ? `<section class="home-hero" aria-label="Lab highlights" aria-roledescription="carousel" data-carousel>
  <div class="container carousel-inner">
    <div class="slide-stage" id="slides" aria-live="off">${slides.map((slide, index) =>
      `<div class="slide" role="group" aria-roledescription="slide" aria-label="${escape(slide.label)} (${index + 1}/${slides.length})" ${index ? 'hidden' : ''}>${slide.markup}</div>`
    ).join('')}</div>
    <div class="slide-controls" hidden>
      <div class="slide-pager${slides.length > 4 ? ' slide-pager-overflow' : ''}" aria-label="Choose a slide">${slides.map((slide, index) =>
        `<button type="button" data-slide="${index}" aria-controls="slides" aria-current="${index === 0}" aria-label="${escape(slide.label)}"><span aria-hidden="true">${escape(slide.label)}</span></button>`
      ).join('')}</div>
      <div class="slide-arrows">
        <button type="button" data-step="-1" aria-label="Previous slide">‹</button>
        <button type="button" data-play aria-label="Pause slideshow" aria-pressed="false">Ⅱ</button>
        <button type="button" data-step="1" aria-label="Next slide">›</button>
      </div>
    </div>
    <p class="sr-only" data-slide-status aria-live="polite"></p>
  </div>
</section>` : `<section class="page-hero"><div class="container"><h1>${escape(site.name)}</h1></div></section>`;
const home = `${homeHero}
<section class="container section">
  <p class="eyebrow"><span class="accent-line"></span> OUR RESEARCH</p>
  ${heading('Research Areas', '/research/', 'View all topics')}
  <p class="section-lead">We study electrochemical energy conversion from materials and interfaces to complete systems.</p>
  ${researchGrid(true)}
</section>
<section class="muted-section home-featured"><div class="container section">
  ${heading('Featured Publications', '/publications/', 'View all papers')}
  ${featured.length ? featured.slice(0, 2).map((paper) => paperCard(paper, { showCaption: false })).join('') : empty('No featured papers yet.')}
</div></section>
<section class="container section latest-updates" aria-labelledby="updates-title">
  <p class="eyebrow">INSIDE NEXUS LAB.</p><h2 id="updates-title">Latest Updates</h2>
  <div class="home-updates">${latestUpdate('notice')}${latestUpdate('gallery')}</div>
</section>`;

const about = `${hero('About', 'Our lab and research goals')}
<div class="container section">
  <section class="about-grid" aria-labelledby="about-intro">
    <div><h2 id="about-intro">${escape(english(site.about, 'title'))}</h2>
    <p class="about-name" lang="en">${escape(site.fullName)}</p>
    <p>${lineBreaks(english(site.about, 'body'))}</p>
    <p class="button-group">${link('/research/', 'Research', 'button primary')}${link('/members/', 'Members', 'button outline')}</p></div>
    ${photo(site.about.image, english(site.about, 'alt'), 'about-image')}
  </section>
  ${research.length ? `<section class="subsection about-goals">${heading('Research Goals')}
    <p class="section-lead">We investigate how materials and interfaces affect the performance of energy devices and systems.</p>
    <ul class="goal-grid">${research.map((item) => `<li>${link(`/research/#${item.id}`, item.name)}<p>${escape(english(item, 'description'))}</p></li>`).join('')}</ul>
  </section>` : ''}
</div>`;

const researchPages = [{
  id: 'topic', name: 'Topic', url: '/research/', description: 'Research on hydrogen energy, materials, electrodes and energy systems.',
  content: `<div id="topic">
  <section class="container section research-section">${heading('Research Areas')}${researchGrid()}</section>
  <div class="muted-section"><section class="container section">${heading('Scientific Focus')}
    <div class="focus-grid">${focus.map((item) => `<article><h3>${escape(item.title)}</h3><p>${escape(english(item, 'detail'))}</p></article>`).join('')}</div>
  </section></div>
</div>`
}, {
  name: 'Project', url: '/research/project/', description: 'Research projects, investigators and funding agencies at NEXUS LAB.',
  id: 'project', label: 'project', entries: projects.sort((a, b) =>
    (b.startDate || '').localeCompare(a.startDate || '') || (b.endDate || '').localeCompare(a.endDate || '')),
  yearsFor: projectYears, yearLabel: 'Project year', placeholder: 'Title, agency or PI', render: projectRow
}];

const profileText = (value) => typeof value === 'string' ? value.trim() : '';

function profileDetails(person) {
  const email = profileText(person.email);
  const phone = profileText(person.phone);
  const dial = phone.replace(/[\s()-]/g, '');
  const items = [
    ['E-mail', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? link(`mailto:${email}`, email) : ''],
    ['Tel', /^\+?[0-9]+$/.test(dial) ? link(`tel:${dial}`, phone) : escape(phone)],
    ['Office', escape(profileText(english(person, 'office')))]
  ].filter(([, value]) => value);
  return items.length
    ? `<dl class="profile-contacts">${items.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`
    : '';
}

function profileSections(person) {
  const research = profileText(english(person, 'research'));
  const career = profileText(person.career);
  const lists = [
    ['Education', english(person, 'education')],
    ['Professional Experience', english(person, 'experience')],
    ['Selected Research Achievements', person.researchHighlights]
  ];
  const sections = [
    research ? ['Research Interests', `<p>${lineBreaks(research)}</p>`] : null,
    ...lists.map(([label, entries]) => {
      const items = (entries ?? []).map(profileText).filter(Boolean);
      return items.length ? [label, `<ul>${items.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>`] : null;
    }),
    career ? ['After Graduation', `<p>${lineBreaks(career)}</p>`] : null
  ].filter(Boolean);
  return sections.map(([label, body]) => `<section class="profile-section"><h4>${label}</h4>${body}</section>`).join('');
}

function profileAffiliation(person) {
  return [english(person, 'affiliation'), person.department, person.position, person.period]
    .map(profileText).filter(Boolean).map((value) => `<p>${escape(value)}</p>`).join('');
}

const memberCard = (person) => {
  const isStudent = person.category === 'graduate' || person.category === 'undergraduate';
  const meta = isStudent
    ? [english(person, 'affiliation'), person.department, person.position, person.period].map(profileText).filter(Boolean).join(', ')
    : '';
  return `<article class="member-card">
  ${photo(person.image, `Portrait of ${person.name}`, 'portrait')}
  <div class="member-info">
    <h3>${escape(person.name)}</h3>
${isStudent ? (meta ? `<p class="student-meta">${escape(meta)}</p>` : '') : profileAffiliation(person)}
${profileDetails(person)}
${profileSections(person)}
  </div>
</article>`;
};
const professorProfile = (person) => {
  const affiliation = profileAffiliation(person);
  return `<article class="professor-profile">
  ${photo(person.image, `Portrait of ${person.name}`, 'professor-portrait')}
  <div class="professor-info">
    <p class="eyebrow" lang="en">PRINCIPAL INVESTIGATOR</p>
    <h3>${escape(person.name)}</h3>
${affiliation ? `<div class="professor-affiliation">${affiliation}</div>` : ''}
${profileDetails(person)}
${profileSections(person)}
  </div>
</article>`;
};
const membersPage = `${hero('Members', 'People at NEXUS LAB.')}
<div class="container section members-content">
  ${Object.entries(groups).map(([id, name]) => {
    const people = members.filter((person) => person.category === id);
    return `<section class="subsection member-group" id="${id}"><div class="section-head"><h2>${escape(name)}</h2></div>${people.length ? `<div class="members-grid">${people.map(id === 'professor' ? professorProfile : memberCard).join('')}</div>` : empty('No members listed yet.')}</section>`;
  }).join('')}
</div>`;

const publicationPages = [{
  name: 'Paper', url: '/publications/', description: 'Journal articles with JCR rankings and impact factors at publication.',
  id: 'paper', label: 'paper', entries: papers, yearsFor: (paper) => [paper.year],
  yearLabel: 'Publication year', placeholder: 'Title, author, DOI', render: journalArticle
}, {
  name: 'Patent', url: '/publications/patent/', description: 'Patent applications and grants from NEXUS LAB.',
  id: 'patent', label: 'patent',
  entries: patents.sort((a, b) => (b.registrationDate || b.applicationDate || '').localeCompare(a.registrationDate || a.applicationDate || '')),
  yearsFor: patentDates, yearLabel: 'Filing or grant year', placeholder: 'Title, inventor, number', render: patentRow
}, {
  name: 'Conference', url: '/publications/conference/', description: 'Conference presentations and participation by NEXUS LAB.',
  id: 'conference', label: 'conference', entries: conferences.sort(recent), yearsFor: (item) => [yearOf(item.date)],
  yearLabel: 'Conference year', placeholder: 'Event, title, author', render: conferenceRow
}];

const newsPages = Object.entries(board).map(([id, { name, url, title, description, emptyLabel }]) => {
  const entries = sortedPosts.filter((post) => post.category === id);
  const years = [...new Set(['2027', ...entries.map((post) => yearOf(post.date)).filter(Boolean)])].sort().reverse();
  const content = `<section class="container section lab-news" id="${id}" aria-labelledby="news-heading">
    <h2 class="sr-only" id="news-heading">${escape(title)}</h2>
    ${entries.length ? `<fieldset class="year-filter" data-news-filter hidden>
      <legend class="sr-only">Post year</legend><div>${yearOptions(years)}</div>
    </fieldset>` : ''}
    ${entries.map(newsRow).join('')}
    <p class="news-empty" data-news-empty role="status"${entries.length ? ' hidden' : ''}>${emptyLabel}</p>
  </section>`;
  return { id, name, url, description, content };
});

const pageGroups = [
  { title: 'Research', navClass: 'research-nav', label: 'Research topics and projects', pages: researchPages },
  { title: 'Publications', navClass: 'publication-nav', label: 'Publications and presentations', pages: publicationPages },
  { title: 'News', navClass: 'news-nav', label: 'Lab news', pages: newsPages }
];

function sectionPage({ title, navClass, label, pages }, current) {
  const nav = `<nav class="${navClass}" aria-label="${label}">
    ${pages.map(({ id, name, url }) =>
      `<a href="${url}" data-section="${id}"${id === current.id ? ' aria-current="page"' : ''}>${name}</a>`
    ).join('\n    ')}
  </nav>`;
  return hero(title, '', nav) + (current.content ?? recordSection(current));
}

const facilitiesPage = `${hero('Facilities', 'Research equipment and laboratories')}
<section class="container section facilities-section">${heading('Research Equipment')}
  ${facilities.length ? `<div class="post-grid equipment-grid">${facilities.map((item) => `<article class="post-card equipment-card">
    ${photo(item.image, item.alt || item.name, 'post-image')}
    <div class="post-copy"><h3>${escape(item.name)}</h3><p>${escape(english(item, 'description'))}</p></div>
  </article>`).join('')}</div>` : `${empty('No equipment listed yet.')}`}
</section>`;

const mapQuery = encodeURIComponent(site.contact.mapQuery);
const contact = `${hero('Contact', 'Visit NEXUS LAB.')}
<div class="container section contact-grid"><section class="contact-details">
  <h2>Lab Location</h2>${labAddress(true)}
  <h3>Contact Information</h3><p>${escape(site.contact.name)}</p>
  <dl><dt>E-mail</dt><dd>${link(`mailto:${site.contact.email}`, site.contact.email)}</dd>
  <dt>Tel.</dt><dd>${link(`tel:${site.contact.phone.replaceAll('-', '')}`, site.contact.phone)}</dd></dl>
  <a class="text-link map-link" href="https://www.google.com/maps/search/?api=1&amp;query=${mapQuery}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/></svg>View on Google Maps <span aria-hidden="true">↗</span></a>
</section><div class="contact-map"><iframe class="map" title="Map of Kongju National University, Cheonan Campus" src="https://maps.google.com/maps?q=${mapQuery}&amp;output=embed" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div></div>`;

const pages = {
  Home: [description, home],
  About: ['About NEXUS LAB. and our research goals.', about],
  Members: ['Meet our professor, student researchers and alumni.', membersPage],
  Facilities: ['Research equipment and facilities at NEXUS LAB.', facilitiesPage],
  Contact: ['Lab address, contact information and Cheonan Campus map.', contact]
};

async function save(relative, content) {
  const file = new URL(relative, root);
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, content);
}
const documents = Object.entries(pages).map(([page, [desc, content]]) =>
  [`.${path(page)}index.html`, shell(page, desc, content)]
);
for (const group of pageGroups) {
  for (const page of group.pages) {
    documents.push([`.${page.url}index.html`, shell(`${page.name} | ${group.title}`, page.description, sectionPage(group, page), {
      active: group.title, url: page.url
    })]);
  }
}
for (const post of sortedPosts) {
  const content = `<article class="container section article">
    ${link(board[post.category].url, `Back to ${board[post.category].name}`)}
    <header class="article-header"><p class="meta">${escape(board[post.category].title)} · ${dateLabel(post.date)}</p>
    <h1 lang="${contentLang(post.title)}">${escape(post.title)}</h1><p lang="${contentLang(post.summary)}">${escape(post.summary)}</p></header>
    ${(post.body ?? []).map((paragraph) => `<p lang="${contentLang(paragraph)}">${escape(paragraph)}</p>`).join('')}
    ${post.images?.length ? `<div class="article-gallery">${post.images.map((image) =>
      `<figure lang="${contentLang(image.caption || image.alt)}"><a href="${asset(image.image)}">${photo(image.image, image.alt)}</a>${image.caption ? `<figcaption>${escape(image.caption)}</figcaption>` : ''}</figure>`
    ).join('')}</div>` : ''}
  </article>`;
  documents.push([`.${postPath(post)}index.html`, shell(post.title, post.summary, content, {
    active: 'News', url: postPath(post), image: post.cover?.image || undefined
  })]);
}

documents.push(['404.html', shell('Page not found', 'The requested page could not be found.', `
  ${hero('Page not found', 'Check the address or return to the home page.')}
  <div class="container section">${link('/', 'Back to Home', 'button primary')}</div>
`, { url: '/404.html', noindex: true })]);

const missingImages = await Promise.all([...referencedImages].map(async (image) => {
  try {
    if ((await stat(new URL(`.${image}`, root))).isFile()) return null;
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  }
  return decodeURIComponent(image);
}));
const missing = missingImages.filter(Boolean);
if (missing.length) throw new Error(`홈페이지에서 참조 중인 이미지가 없습니다: ${missing.join(', ')}`);

for (const [relative, content] of documents) await save(relative, content);

const postsDir = new URL('posts/', root);
for (const entry of await readdir(postsDir, { withFileTypes: true }).catch((error) => {
  if (error.code === 'ENOENT') return [];
  throw error;
})) {
  if (entry.isDirectory() && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.name) && !slugs.has(entry.name)) {
    const stalePage = new URL(`${entry.name}/index.html`, postsDir);
    const html = await readFile(stalePage, 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    });
    if (html.includes('<!-- generated by scripts/build.mjs -->')) await rm(stalePage);
  }
}

await save('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[
  ...menu.map(path), ...pageGroups.flatMap(({ pages }) => pages.slice(1).map((page) => page.url)), ...sortedPosts.map(postPath)
].map((page) => `\n  <url><loc>${escape(site.siteUrl + page)}</loc></url>`).join('')}\n</urlset>\n`);
await save('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.siteUrl}/sitemap.xml\n`);
console.log(`정적 메뉴 ${menu.length}개, 게시글 ${sortedPosts.length}개 생성 완료`);
