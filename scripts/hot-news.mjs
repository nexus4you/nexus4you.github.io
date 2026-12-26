// HOT 뉴스 publishes relative article links and occasionally unescaped '&' in RSS.
const board = 'https://www.kongju.ac.kr/bbs/KNU/2113/';
const feed = board + 'rssList.do?row=200';
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function field(item, name) {
  const value = item.match(new RegExp('<' + name + '>([\\s\\S]*?)</' + name + '>'))?.[1] ?? '';
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi, (raw, key) => {
      if (key[0] !== '#') return entities[key.toLowerCase()];
      const n = Number(key.slice(1).replace(/^x/i, '0x'));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : raw;
    }).replace(/\s+/g, ' ').trim();
}

function relevant(text) {
  const compact = text.normalize('NFKC').replace(/\s+/g, '');
  return /\bNEXUS\s+LAB(?:ORATORY)?\b/i.test(text) || compact.includes('차세대에너지시스템연구실')
    || (/유상훈교수|지도교수[:(·]?유상훈/.test(compact) && /기계자동차공학부|미래융합공학과|NEXUS/i.test(compact));
}

function valid({ id, title, date } = {}) {
  return /^\d{1,12}$/.test(id) && typeof title === 'string' && title.trim() && title.length <= 500
    && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
    && new Date(date).toISOString().slice(0, 10) === date;
}

export function parseHotNews(xml) {
  if (!xml.includes('<item>') || !xml.includes('</rss>')) throw new Error('Invalid HOT News RSS');
  const articles = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const title = field(item, 'title');
    const link = field(item, 'link');
    const id = link.match(/^(?:https:\/\/www\.kongju\.ac\.kr)?\/bbs\/KNU\/2113\/(\d+)\/artclView\.do$/)?.[1];
    const date = field(item, 'pubDate').slice(0, 10);
    if (valid({ id, title, date }) && relevant(title + ' ' + field(item, 'description'))) {
      articles.push({ id, date, title });
    }
  }
  return articles;
}

async function readSource(url, parse, optional = false) {
  try {
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (optional && res.status === 404) return [];
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const articles = parse(await res.text());
    if (!Array.isArray(articles)) throw new Error('Invalid HOT News list');
    return articles;
  } catch (error) {
    console.warn('HOT News 자료를 불러오지 못해 보관한 기사로 계속합니다.', url, error.message);
    return [];
  }
}

export async function hotNews({ items = [], excluded = [] }, siteUrl, offline) {
  // Recover earlier matches outside the RSS window from the last Pages build.
  const [previous, latest] = offline ? [[], []] : await Promise.all([
    readSource(siteUrl + '/news/hot-news.json', JSON.parse, true),
    readSource(feed, parseHotNews)
  ]);
  const blocked = new Set(excluded.map(String));
  const archive = new Map();
  for (const entry of [...previous, ...latest, ...items]) {
    if (!entry || !valid(entry) || blocked.has(String(entry.id))) continue;
    const { id, date, title } = entry;
    archive.set(String(id), { id: String(id), date, title });
  }
  console.log('HOT News RSS 일치', latest.length, '건, 표시', archive.size, '건');
  return [...archive.values()].sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
}

export function articleUrl(id) {
  return board + id + '/artclView.do';
}
