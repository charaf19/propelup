export {};

const motionControls = document.querySelectorAll<HTMLButtonElement>('[data-motion-toggle]');
const root = document.documentElement;

function updateMotionControls() {
  for (const control of motionControls) {
    control.hidden = false;
    control.setAttribute('aria-pressed', String(root.dataset.motion === 'off'));
  }
}

updateMotionControls();

function restoreMotionPreference() {
  try {
    const saved = localStorage.getItem('propelup-motion');
    if ((saved === 'off') === (root.dataset.motion === 'off')) return;
    if (saved === 'off') root.dataset.motion = 'off';
    else delete root.dataset.motion;
    updateMotionControls();
    window.dispatchEvent(new Event('propelup:motion'));
  } catch {}
}

window.addEventListener('pageshow', (event) => { if (event.persisted) restoreMotionPreference(); });
window.addEventListener('storage', (event) => { if (event.key === 'propelup-motion') restoreMotionPreference(); });

for (const control of motionControls) {
  control.addEventListener('click', () => {
    const reduce = root.dataset.motion !== 'off';
    if (reduce) root.dataset.motion = 'off';
    else delete root.dataset.motion;

    try {
      if (reduce) localStorage.setItem('propelup-motion', 'off');
      else localStorage.removeItem('propelup-motion');
    } catch {}

    updateMotionControls();
    window.dispatchEvent(new Event('propelup:motion'));
  });
}
