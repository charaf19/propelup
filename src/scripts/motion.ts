const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (!reducedMotion.matches && document.documentElement.dataset.motion !== 'off' && 'IntersectionObserver' in window) {
  const sections = document.querySelectorAll<HTMLElement>('[data-reveal]');
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || target.getAttribute('data-reveal-state') !== 'waiting') continue;

      target.setAttribute('data-reveal-state', 'shown');
      observer.unobserve(target);
    }
  }, { rootMargin: '0px 0px -24px 0px' });

  for (const section of sections) {
    if (section.getBoundingClientRect().top < window.innerHeight) continue;

    section.dataset.revealState = 'waiting';
    observer.observe(section);
  }

  function showImmediately(section: Element | null) {
    if (!section?.hasAttribute('data-reveal-state')) return;

    observer.unobserve(section);
    section.removeAttribute('data-reveal-state');
  }

  function showAnchor() {
    const target = document.getElementById(window.location.hash.slice(1));
    showImmediately(target?.closest('[data-reveal]') ?? null);
    target?.querySelectorAll('[data-reveal-state]').forEach(showImmediately);
  }

  showAnchor();
  window.addEventListener('hashchange', showAnchor);
  document.addEventListener('focusin', (event) => {
    if (event.target instanceof Element) {
      showImmediately(event.target.closest('[data-reveal]'));
    }
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) sections.forEach(showImmediately);
  });
  window.addEventListener('propelup:motion', () => {
    if (document.documentElement.dataset.motion === 'off') sections.forEach(showImmediately);
  });
}
