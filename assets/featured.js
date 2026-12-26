const featured = document.querySelector('.home-featured [data-featured-carousel]');
if (featured) {
  const cards = [...featured.querySelectorAll('#featured-papers > .paper')];
  const pages = [...featured.querySelectorAll('[data-featured-page]')];
  const play = featured.querySelector('[data-featured-play]');
  const status = featured.querySelector('[data-featured-status]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let paused = reducedMotion.matches;
  let visible = false;
  let hovered = false;
  let focused = featured.matches(':focus-within');
  let timer;

  function schedule() {
    clearTimeout(timer);
    play.firstElementChild.hidden = paused;
    play.lastElementChild.hidden = !paused;
    if (visible && !paused && !hovered && !focused && !document.hidden) {
      timer = setTimeout(() => move(1), 8000);
    }
  }

  function select(index) {
    current = index;
    cards.forEach((card, i) => { card.inert = i !== current; });
    pages.forEach((page, i) => page.setAttribute('aria-current', String(i === current)));
    schedule();
  }

  function move(step, announce = false) {
    if (!step) return;
    const outgoing = cards[current];
    const offset = Math.sign(step) * 100;
    select((current + step + cards.length) % cards.length);
    const incoming = cards[current];
    if (!reducedMotion.matches && incoming.animate) {
      // Animate just the adjacent pair, including when wrapping from last to first.
      const frame = (x) => ({ transform: `translateX(${x}%)`, visibility: 'visible' });
      const timing = { duration: 440, easing: 'cubic-bezier(.22,.65,.26,1)' };
      cards.forEach((card) => card.getAnimations().forEach((animation) => animation.cancel()));
      outgoing.animate([frame(0), frame(-offset)], timing);
      incoming.animate([frame(offset), frame(0)], timing);
    }
    if (announce) status.textContent = `${current + 1} / ${cards.length} · ${incoming.querySelector('h3').textContent}`;
  }

  pages.forEach((page, i) => page.addEventListener('click', () => move(i - current, true)));
  featured.querySelectorAll('[data-featured-step]').forEach((button) => {
    button.addEventListener('click', () => move(Number(button.dataset.featuredStep), true));
  });
  featured.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const steps = { ArrowLeft: -1, ArrowRight: 1, Home: -current, End: cards.length - 1 - current };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    move(steps[event.key], true);
    pages[current].focus({ preventScroll: true });
  });
  play.addEventListener('click', () => {
    paused = !paused;
    schedule();
  });
  reducedMotion.addEventListener('change', () => {
    paused = reducedMotion.matches;
    schedule();
  });
  featured.addEventListener('pointerenter', (event) => {
    hovered = event.pointerType !== 'touch';
    schedule();
  });
  featured.addEventListener('pointerleave', () => { hovered = false; schedule(); });
  featured.addEventListener('focusin', () => { focused = true; schedule(); });
  featured.addEventListener('focusout', (event) => {
    focused = featured.contains(event.relatedTarget);
    schedule();
  });
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(featured);

  select(0);
  featured.dataset.ready = '';
  featured.querySelector('.featured-controls').hidden = false;
}
