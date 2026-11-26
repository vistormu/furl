import smoke from './generated/bend/smoke/smoke.mjs';

const app = document.getElementById('app')!;
const out = smoke.forward({$: 'Slots', a: 0, b: 1, c: 2, d: 3});
app.textContent = 'furl';
app.dataset.ready = 'true';
app.dataset.smoke = JSON.stringify([out.a, out.b, out.c, out.d]);
