// Rank the two newest calendar years together. Older years fill any gaps, one year at a time.
function selectPapers(papers) {
  const cutoff = Math.max(...papers.map((paper) => paper.year)) - 1;
  const tier = (paper) => Math.max(0, cutoff - paper.year);
  const score = (value) => Number.isFinite(value) ? value : -1;
  return [...papers].sort((a, b) =>
    tier(a) - tier(b) ||
    score(b.jcrPercentile) - score(a.jcrPercentile) ||
    score(b.impactFactor) - score(a.impactFactor) ||
    (b.date ?? '').localeCompare(a.date ?? '')
  ).slice(0, 3);
}

export function featuredPublications(papers, { paperCard, bi }) {
  const selected = selectPapers(papers);
  if (!selected.length) return `<p class="empty">${bi('No featured papers yet.', '등록된 주요 논문이 없습니다.')}</p>`;
  const cards = selected.map((paper) => paperCard(paper, { showCaption: false })).join('');
  if (selected.length === 1) return cards;

  const icon = (path) => `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const button = (attr, content, en, ko) => `<button type="button" aria-controls="featured-papers" ${attr}>${content}<span class="sr-only">${bi(en, ko)}</span></button>`;
  return `<div data-featured-carousel role="group" aria-roledescription="carousel" aria-label="Featured publications">
    <div id="featured-papers">${cards}</div>
    <div class="featured-controls" hidden>
      ${button('data-featured-step="-1"', icon('M12.5 4.5 7 10l5.5 5.5'), 'Previous publication', '이전 논문')}
      <div class="featured-pages">${selected.map((_, i) =>
        button(`data-featured-page="${i}"`, '', `Show publication ${i + 1} of ${selected.length}`, `${selected.length}편 중 ${i + 1}번째 논문 보기`)
      ).join('')}</div>
      ${button('data-featured-step="1"', icon('M7.5 4.5 13 10l-5.5 5.5'), 'Next publication', '다음 논문')}
      <button type="button" data-featured-play aria-controls="featured-papers">
        <span>${icon('M7 5v10m6-10v10')}<span class="sr-only">${bi('Pause slideshow', '자동 넘김 일시 정지')}</span></span>
        <span hidden>${icon('M6 4v12l9-6z')}<span class="sr-only">${bi('Play slideshow', '자동 넘김 시작')}</span></span>
      </button>
    </div>
    <p class="sr-only" data-featured-status aria-live="polite" aria-atomic="true"></p>
  </div>`;
}
