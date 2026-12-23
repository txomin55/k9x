// The page around the scene. Every text comes from data.json; the 3D is in scene.js.

const data = await (await fetch('data.json')).json();
const say = data.page;
const repositories = new Map(data.repositories.map((r) => [r.id, r]));
const connections = new Map(data.connections.map((c) => [c.id, c]));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const $ = (id) => document.getElementById(id);
const panel = $('panel');

/** h('p', { class: 'x', onclick: f }, 'text', node, ...) */
function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== undefined && child !== false));
  return node;
}

const list = (items, className) => h('ul', { class: className }, items.map((item) => h('li', {}, item)));
const between = (c) => `${repositories.get(c.from).short} ${c.twoWay ? '↔' : '→'} ${repositories.get(c.to).short}`;
const outlet = (r) => (r.private
  ? h('span', { class: 'private' }, say.private)
  : h('a', { class: 'button', href: r.url }, say.openRepository));

for (const node of document.querySelectorAll('[data-text]')) node.textContent = say[node.dataset.text];
$('stage').setAttribute('aria-label', say.sceneLabel);

// ---------------------------------------------------------------- Text version

function drawText(withoutScene) {
  $('text').replaceChildren(
    withoutScene ? h('p', { class: 'notice' }, say.noWebgl) : '',
    h('section', {},
      h('h2', { tabindex: -1 }, data.about.title),
      data.about.paragraphs.map((text) => h('p', {}, text))),
    h('section', {},
      h('h2', {}, say.repositories),
      data.repositories.map((r) => [
        h('h3', {}, r.id),
        h('p', {}, h('strong', {}, `${r.place}. `), r.why),
        h('p', {}, r.summary),
        h('h4', {}, say.does), list(r.does, 'facts'),
        h('h4', {}, say.doesNot), list(r.doesNot, 'facts not'),
        h('h4', {}, say.technology), list(r.technology, 'chips'),
        h('p', { class: 'outlet' }, outlet(r)),
      ]).flat()),
    h('section', {},
      h('h2', {}, say.connections),
      h('table', { class: 'table' },
        h('tbody', {}, data.connections.map((c) => h('tr', {},
          h('td', {}, h('strong', {}, between(c))),
          h('td', {}, c.what),
          h('td', {}, c.text)))))),
    h('section', {},
      h('h2', {}, say.howItWorks),
      h('ol', {}, data.animation.map((step) => h('li', {}, h('strong', {}, `${step.title}. `), step.text))),
      h('p', {}, h('strong', {}, `${say.meanwhile} `), data.aside.text)),
  );
}

// ---------------------------------------------------------------- Panel

let scene = null;
let opener = null;
const labels = new Map();

function show(children, { caption = false, focus = true } = {}) {
  panel.classList.toggle('caption', caption);
  // Read aloud only what changes on its own: otherwise the focus already does it
  panel.setAttribute('aria-live', focus ? 'off' : 'polite');
  panel.replaceChildren(...children.flat().filter(Boolean));
  panel.scrollTop = 0;
  if (focus) panel.querySelector('h2')?.focus({ preventScroll: true });
}

const head = (title, name) => h('div', { class: 'head' },
  h('div', {}, name && h('p', { class: 'name' }, name), h('h2', { tabindex: -1 }, title)),
  h('button', { type: 'button', class: 'button close', 'aria-label': say.close, onclick: home }, '✕'));

const connectionRows = (items) => h('ul', { class: 'rows' }, items.map((c) => h('li', {},
  h('button', { type: 'button', 'data-connection': c.id, onclick: () => openConnection(c.id) }, h('b', {}, c.what), between(c)))));

function home(event) {
  leaveTour();
  scene.select(null);
  show([
    h('h2', { tabindex: -1 }, say.hint),
    h('p', { class: 'lead' }, data.about.paragraphs[0]),
    h('p', { class: 'start' }, h('button', { type: 'button', id: 'play', class: 'button primary', onclick: () => playStep(0) }, say.play)),
    h('h3', {}, say.connections),
    connectionRows(data.connections),
  ], { focus: false });
  if (event) {
    const back = opener?.() ?? $('play');
    back.classList.remove('away');
    back.focus({ preventScroll: true });
  }
  opener = null;
}

function openAbout() {
  leaveTour();
  opener = () => $('about-button');
  scene.select(null);
  show([head(data.about.title), data.about.paragraphs.map((text, i) => h('p', { class: i ? undefined : 'lead' }, text))]);
}

function openRepository(id) {
  const r = repositories.get(id);
  leaveTour();
  opener = () => labels.get(id);
  scene.select('repository', id);
  show([
    head(r.place, r.id),
    h('p', { class: 'lead' }, r.summary),
    h('h3', {}, say.does), list(r.does, 'facts'),
    h('h3', {}, say.doesNot), list(r.doesNot, 'facts not'),
    h('h3', {}, say.technology), list(r.technology, 'chips'),
    h('h3', {}, say.why), h('p', {}, r.why),
    h('h3', {}, say.relatedConnections),
    connectionRows(data.connections.filter((c) => c.from === id || c.to === id)),
    h('p', { class: 'outlet' }, outlet(r)),
  ]);
}

function openConnection(id) {
  const c = connections.get(id);
  leaveTour();
  opener = () => panel.querySelector(`[data-connection="${id}"]`);
  scene.select('connection', id);
  show([
    head(c.what, between(c)),
    h('p', { class: 'lead' }, c.text),
    h('div', { class: 'controls' }, [c.from, c.to].map((end) => h('button',
      { type: 'button', class: 'button', onclick: () => openRepository(end) }, repositories.get(end).place))),
  ]);
}

// ---------------------------------------------------------------- Animation

const tour = { step: -1, paused: false, over: false, told: null, telling: false };

function leaveTour() {
  if (tour.step < 0) return;
  Object.assign(tour, { step: -1, told: null, telling: false });
  scene.stop();
}

function playStep(index, focus = true) {
  const step = data.animation[index];
  const last = index === data.animation.length - 1;
  Object.assign(tour, { step: index, paused: false, over: false });
  opener = null;
  scene.play(index);
  const pause = h('button', { type: 'button', class: 'button primary', onclick: togglePause }, say.pause);
  tour.button = pause;
  show([
    h('div', { class: 'head' },
      h('div', {},
        h('p', { class: 'count' }, `${index + 1} / ${data.animation.length}`),
        h('h2', { tabindex: -1 }, step.title)),
      h('button', { type: 'button', class: 'button close', 'aria-label': say.close, onclick: home }, '✕')),
    h('p', { class: 'lead' }, step.text),
    list(step.connections.map((id) => connections.get(id).what), 'travels'),
    h('div', { class: 'controls' },
      // With reduced motion each scene is a still, so there is nothing to pause
      !reducedMotion.matches && pause,
      h('button', { type: 'button', class: 'button', disabled: index === 0, onclick: () => playStep(index - 1) }, say.previous),
      !last && h('button', { type: 'button', class: 'button', onclick: () => playStep(index + 1) }, say.next)),
  ], { caption: true, focus });
}

function togglePause() {
  if (tour.over) return playStep(0);
  tour.paused = !tour.paused;
  scene.pause(tour.paused);
  tour.button.textContent = tour.paused ? say.resume : say.pause;
}

function stepEnded() {
  if (tour.step < data.animation.length - 1) return playStep(tour.step + 1, false);
  tour.over = true;
  tour.button.textContent = say.again;
}

// ---------------------------------------------------------------- What floats over the scene

function addLabels() {
  for (const r of data.repositories) {
    const node = h('button', { type: 'button', class: 'label', onclick: () => openRepository(r.id) }, r.short, h('small', {}, r.place));
    $('labels').append(node);
    labels.set(r.id, node);
  }
  $('aside').append(h('b', {}, say.meanwhile), ` ${data.aside.text}`);
}

/** The animation says what the plane does once: the first time that it passes. */
function tellAside(frame) {
  if (tour.step >= 0 && tour.told === null && frame.delivering) {
    Object.assign(tour, { told: tour.step, telling: true });
  }
  // Until it goes away or, when nothing moves, until the next scene
  if (!frame.passing || (reducedMotion.matches && tour.step !== tour.told)) tour.telling = false;
  $('aside').hidden = !tour.telling;
}

const bubbles = new Map();

/** Called by the scene on every frame: puts the labels and the bubbles where their places are. */
function follow(frame) {
  const { width, height } = frame;
  const place = (node, point, lift, margin = 6) => {
    const w = node.offsetWidth;
    const tall = node.offsetHeight;
    const x = Math.min(Math.max(point.x - w / 2, margin), width - w - margin);
    const y = Math.min(Math.max(point.y - tall * lift, margin), height - tall - margin);
    node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  };
  const taken = [];
  for (const [id, node] of labels) {
    const point = frame.point('label', id);
    const flies = id === data.aside.place;
    const wanted = frame.shows(id);
    let shown = wanted && point.visible;
    if (shown || flies) place(node, point, point.above ? 1 : 0);
    if (shown) {
      const [x, y] = node.style.transform.match(/-?[\d.]+(?=px)/g).map(Number);
      const area = { left: x, top: y, right: x + node.offsetWidth, bottom: y + node.offsetHeight };
      // The name of the plane gives way to the ones that do not move
      if (flies) shown = !taken.some((o) => area.left < o.right + 4 && area.right > o.left - 4 && area.top < o.bottom + 4 && area.bottom > o.top - 4);
      else taken.push(area);
    }
    // The plane can always be reached with the keyboard, also when it is far away
    node.classList.toggle('faint', wanted && flies && !shown);
    node.classList.toggle('away', !shown && !(wanted && flies) && node !== document.activeElement);
  }
  tellAside(frame);
  const wanted = new Map();
  if (frame.speaker) wanted.set(`say:${frame.speaker}`, { who: frame.speaker, text: repositories.get(frame.speaker).saying, kind: 'bubble' });
  for (const s of frame.sounds) wanted.set(`${s.who}:${s.text}`, { who: s.who, text: s.text, kind: s.speech ? 'bubble' : 'shout' });
  for (const [key, node] of bubbles) if (!wanted.has(key)) { node.remove(); bubbles.delete(key); }
  for (const [key, b] of wanted) {
    if (!bubbles.has(key)) {
      const node = h('div', { class: b.kind }, h('span', {}, b.text));
      $('bubbles').append(node);
      bubbles.set(key, node);
    }
    place(bubbles.get(key), frame.point('voice', b.who), b.kind === 'bubble' ? 1.25 : 1, 14);
  }
}

// ---------------------------------------------------------------- Start

async function startScene() {
  const { createScene } = await import('./scene.js');
  scene = createScene({
    canvas: $('scene'), data, reducedMotion, onFrame: follow, onStepEnd: stepEnded,
    onPick: openRepository,
  });
  addLabels();
  home();
}

function route() {
  const reading = location.hash === '#text' || !scene;
  document.body.classList.toggle('reading', reading);
  $('world').hidden = reading;
  $('text').hidden = !reading;
  $('about-button').hidden = reading;
  $('text-link').hidden = reading;
  $('scene-link').hidden = !reading || !scene;
  scene?.sleep(reading);
  scrollTo(0, 0);
}

try {
  await startScene();
} catch (error) {
  scene = null;
  console.warn('The 3D scene could not start:', error.message);
}
drawText(!scene);
route();

addEventListener('hashchange', route);
$('scene-link').addEventListener('click', (event) => {
  event.preventDefault();
  history.pushState(null, '', location.pathname + location.search);
  route();
});
addEventListener('popstate', route);
$('about-button').addEventListener('click', openAbout);
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && scene && location.hash !== '#text' && panel.querySelector('.close')) home(event);
});
