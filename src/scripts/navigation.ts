const menuToggle = document.querySelector<HTMLButtonElement>('.menu-toggle');
const nav = document.querySelector<HTMLElement>('#site-nav');
const header = document.querySelector<HTMLElement>('.site-header');

if (menuToggle && nav && header) {
  const mobile = window.matchMedia('(max-width: 1020px)');

  function setMenu(open: boolean) {
    menuToggle?.setAttribute('aria-expanded', String(open));
    nav?.toggleAttribute('inert', mobile.matches && !open);
  }

  setMenu(false);
  menuToggle.hidden = false;
  menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
  mobile.addEventListener('change', () => setMenu(false));

  header.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuToggle.focus();
    }
  });

  document.addEventListener('click', (event) => {
    if (event.target instanceof Node && !header.contains(event.target)) setMenu(false);
  });

  for (const link of nav.querySelectorAll<HTMLAnchorElement>('a')) {
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      setMenu(false);
      if (link.pathname === window.location.pathname && link.hash) {
        document.getElementById(link.hash.slice(1))?.focus({ preventScroll: true });
      }
    });
  }
}
