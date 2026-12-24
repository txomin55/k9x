// The page around the chain. Every text comes from data.json, and goes in as text; the 3D is in scene.js.

const data = await (await fetch('data.json')).json();
const say = data.page;
const pieces = new Map(data.pieces.map((p) => [p.id, p]));
const connections = new Map(data.connections.map((c) => [c.id, c]));
const moments = new Map(data.moments.map((m) => [m.id, m.text]));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const upright = matchMedia('(max-aspect-ratio: 9/10)'); // the same as in style.css

const $ = (id) => document.getElementById(id);
const card = $('card');

/** h('p', { class: 'x', onclick: f }, 'text', node, ...) */
function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(2).filter(Boolean));
  return node;
}

for (const node of document.querySelectorAll('[data-text]')) node.textContent = say[node.dataset.text];
$('labels').setAttribute('aria-label', say.sceneLabel);
$('meanwhile').textContent = data.meanwhile;

/** A link to another site. */
const out = (text, url, props = {}) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', ...props },
  text, h('span', { class: 'only-read' }, ` (${say.newTab})`), h('span', { class: 'out', 'aria-hidden': 'true' }, ' ↗'));
/** A site that lets itself be shown here opens in a dialog. With Ctrl, or the middle button, it is still a link. */
const inside = (part) => h('a', { href: part.url, 'aria-haspopup': 'dialog', onclick: (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  view(part);
} }, part.text);
/** A text of the data that may have links in it: 'text', or ['text', { text, url, inside }, ...]. */
const rich = (value) => [value].flat().map((part) => (typeof part === 'string' ? part : part.inside ? inside(part) : out(part.text, part.url)));
const lines = (p) => p.goesTo.map((line) => h('p', {}, rich(line)));

/** The icons are decoration, in the colour of the text. Some technologies have none. */
function icon(name) {
  const node = h('span', { class: 'icon', 'aria-hidden': 'true' });
  node.style.maskImage = `url("vendor/icons/${name}.svg")`;
  return node;
}
const tags = (p) => h('ul', { class: 'tags' }, p.builtWith.map((t) => h('li', {}, t.icon && icon(t.icon), t.name)));
const federations = (p) => h('ul', { class: 'tags' }, p.federations.map((f) => h('li', {}, h('b', {}, f.name), ` ${f.country}`)));
const outlet = (p) => (p.private ? h('span', { class: 'private' }, say.private) : p.link && out(say.openRepository, p.link, { class: 'open', 'aria-label': `${say.openRepository}: ${p.repository ?? p.kind} (${say.newTab})` }));

/** How a connection is seen from one of its ends. */
function from(c, id) {
  const out = c.from === id;
  const other = pieces.get(out ? c.to : c.from);
  return { other, way: c.twoWay ? say.both : out ? say.to : say.from, arrow: c.twoWay ? '↔' : out ? '→' : '←' };
}

// ---------------------------------------------------------------- Another site, in a dialog

const viewer = $('viewer');
function view({ url, inside: title }) {
  const loading = h('p', { class: 'loading', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), say.loading);
  viewer.replaceChildren(
    h('div', { class: 'head' },
      h('h2', { id: 'viewer-title' }, title),
      out(say.openOutside, url),
      h('button', { type: 'button', class: 'close', 'aria-label': say.close, onclick: () => viewer.close() }, h('span', { 'aria-hidden': 'true' }, '✕'))),
    // It cannot take this page to another address
    h('div', { class: 'site' }, loading,
      h('iframe', { src: url, title, referrerpolicy: 'no-referrer', onload: () => loading.remove(), sandbox: 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox' })));
  scene?.sleep(true);
  viewer.showModal();
}
viewer.addEventListener('click', (event) => { if (event.target === viewer) viewer.close(); }); // outside of it
viewer.addEventListener('close', () => {
  viewer.replaceChildren(); // the site stops
  scene?.sleep(location.hash === '#text');
});

// ---------------------------------------------------------------- Text version

function drawText(noScene) {
  const between = (c) => `${pieces.get(c.from).name} ${c.twoWay ? '↔' : '→'} ${pieces.get(c.to).name}`;
  const fact = (name, value) => value && [h('dt', {}, name), h('dd', {}, value)];
  $('text').replaceChildren(
    noScene ? h('p', { class: 'notice' }, say.noWebgl) : '',
    h('section', {},
      h('h2', {}, data.about.title),
      h('p', { class: 'lead' }, data.about.lead),
      data.about.paragraphs.map((text) => h('p', {}, text))),
    h('section', {},
      h('h2', {}, say.howItWorks),
      h('ol', {}, data.moments.map((m) => h('li', {}, m.text))),
      h('p', {}, data.meanwhile)),
    h('section', {},
      h('h2', {}, say.pieces),
      data.pieces.map((p) => h('article', { 'data-piece': p.id },
        h('h3', {}, p.name, ' ', h('small', {}, p.repository ?? p.kind)),
        p.lead && h('p', {}, rich(p.lead)),
        h('dl', {},
          fact(say.responsible, p.responsible && [p.responsible, p.note && h('p', {}, p.note)]), fact(say.federations, p.federations && federations(p)),
          fact(say.notFor, p.notFor), fact(say.goesTo, p.goesTo && lines(p)),
          fact(say.builtWith, p.builtWith && tags(p)), fact(say.goodToKnow, p.goodToKnow)),
        h('p', { class: 'outlet' }, outlet(p))))),
    h('section', {},
      h('h2', {}, say.allConnections),
      h('ul', { class: 'travels' }, data.connections.map((c) => h('li', {}, h('b', {}, c.what), h('small', {}, between(c)), h('span', {}, c.text))))),
  );
}

// ---------------------------------------------------------------- Card

let scene = null;
let opener = null; // what opened the card, and gets the focus back
let lit = null; // the connection that is lit
const labels = new Map();

function open(id, button, ...children) {
  opener = button;
  light(null, id);
  card.dataset.piece = id ?? '';
  card.replaceChildren(...children.flat().filter(Boolean));
  card.hidden = false;
  card.scrollTop = 0;
  document.body.classList.add('open');
  for (const node of [...labels.values(), $('about-button')]) node.setAttribute('aria-expanded', String(node === button));
  fit();
  $('card-title').focus({ preventScroll: true });
}

function close({ refocus = true } = {}) {
  if (card.hidden) return;
  card.hidden = true;
  document.body.classList.remove('open');
  opener.setAttribute('aria-expanded', 'false');
  light(null, null);
  fit();
  if (refocus) opener.focus({ preventScroll: true });
}

const head = (title, kind) => h('div', { class: 'head' },
  h('div', {}, h('h2', { id: 'card-title', tabindex: -1 }, title), kind && h('p', { class: 'kind' }, kind)),
  h('button', { type: 'button', class: 'close', 'aria-label': say.close, onclick: () => close() }, h('span', { 'aria-hidden': 'true' }, '✕')));

function openAbout() {
  open(null, $('about-button'),
    head(data.about.title),
    h('div', { class: 'first' }, h('p', { class: 'lead' }, data.about.lead)),
    h('div', { class: 'rest' }, data.about.paragraphs.map((text) => h('p', {}, text))));
}

function openPiece(id) {
  const p = pieces.get(id);
  const fact = (name, ...value) => h('section', {}, h('h3', {}, name), value);
  const related = data.connections.filter((c) => c.from === id || c.to === id);
  open(id, labels.get(id),
    head(p.name, p.repository ?? p.kind),
    h('div', { class: 'first' },
      p.responsible && h('h3', {}, say.responsible),
      h('p', { class: 'lead' }, p.responsible ?? rich(p.lead)),
      p.note && h('p', { class: 'note' }, p.note)),
    h('div', { class: 'rest' },
      p.federations && fact(say.federations, federations(p)),
      p.notFor && fact(say.notFor, h('p', {}, p.notFor)),
      p.goesTo && fact(say.goesTo, lines(p)),
      p.builtWith && fact(say.builtWith, tags(p)),
      h('section', { class: 'good' }, h('h3', {}, say.goodToKnow), h('p', {}, p.goodToKnow)),
      related.length > 0 && fact(say.connections, h('ul', { class: 'connections' }, related.map((c) => connectionRow(c, id)))),
      h('p', { class: 'outlet' }, outlet(p))));
}

function connectionRow(c, id) {
  const { other, way, arrow } = from(c, id);
  return h('li', { 'data-connection': c.id },
    h('button', { type: 'button', 'aria-expanded': 'false', 'aria-controls': `about-${c.id}`, onclick: () => light(lit === c.id ? null : c.id, id) },
      h('span', { class: 'arrow', 'aria-hidden': 'true' }, arrow),
      h('span', {}, h('b', {}, c.what), h('small', {}, `${way} ${other.name}`))),
    h('div', { id: `about-${c.id}`, hidden: true },
      h('p', {}, c.text),
      h('button', { type: 'button', class: 'go', onclick: () => openPiece(other.id) }, `${say.see} ${other.name}`)));
}

/** Lights up a connection, or only the piece when there is none. */
function light(connection, piece) {
  lit = connection;
  const c = connections.get(connection);
  scene.choose(c ? { connection, ends: [c.from, c.to] } : piece ? { piece } : null);
  for (const row of card.querySelectorAll('[data-connection]')) {
    const on = row.dataset.connection === connection;
    row.firstElementChild.setAttribute('aria-expanded', String(on));
    row.lastElementChild.hidden = !on;
    if (on) row.scrollIntoView({ block: 'nearest' });
  }
  $('travels').hidden = !c;
  if (c) $('travels').textContent = c.what;
}

// ---------------------------------------------------------------- What floats over the scene

for (const p of data.pieces) {
  const node = h('button', { type: 'button', class: 'label', 'aria-expanded': 'false', onclick: () => openPiece(p.id) }, p.name);
  $('labels').append(node);
  labels.set(p.id, node);
}

// The names of the federations, at the start of their lanes. The card has them all, for those who do not see them here
const sources = data.pieces.find((p) => p.federations).federations.map((f) => {
  const node = h('span', { class: 'source', 'aria-hidden': 'true' }, f.name);
  $('labels').append(node);
  return node;
});

let free = null; // the part of the window that the page leaves to the chain
function fit(now) {
  const top = $('bar').offsetHeight;
  const covered = [top, 0, $('caption').offsetHeight, 0];
  if (!card.hidden) {
    if (upright.matches) covered[2] = card.offsetHeight;
    else covered[1] = innerWidth - card.offsetLeft;
  }
  free = { left: 0, top, right: innerWidth - covered[1], bottom: innerHeight - covered[2] };
  scene.fit(upright.matches, covered, now);
}

/** Called by the scene on every frame: puts the names where their pieces are. */
function follow({ moment, labelAt, middleOf, names }) {
  const text = moment ? moments.get(moment) : data.still;
  if ($('moment').textContent !== text) $('moment').textContent = text;
  const put = (node, { x, y }) => {
    const half = node.offsetWidth / 2;
    const tall = node.offsetHeight;
    const inside = y > free.top - 4 && y + tall < free.bottom + 4 && x > free.left && x < free.right;
    const at = Math.min(Math.max(x - half, free.left + 6), free.right - 2 * half - 6);
    node.style.transform = `translate(${at.toFixed(1)}px, ${Math.min(Math.max(y, free.top), free.bottom - tall).toFixed(1)}px)`;
    return inside;
  };
  for (const [id, node] of labels) {
    const inside = put(node, labelAt(id));
    // On a phone, with a card open, only the names that it is about
    const about = lit ? [connections.get(lit).from, connections.get(lit).to] : [card.dataset.piece];
    const other = upright.matches && !card.hidden && !about.includes(id);
    node.classList.toggle('away', (!inside || other) && node !== document.activeElement);
  }
  const room = names[1].x - names[0].x; // between two lanes: with little of it, every other name goes lower
  for (const [i, node] of sources.entries()) {
    const at = names.find((n) => n.source === i);
    node.hidden = !at || room < 25 || at.y > free.bottom - 10;
    if (node.hidden) continue;
    node.style.opacity = at.here;
    node.style.transform = `translate(${at.x.toFixed(1)}px, ${(at.y + (room < 40 && names.indexOf(at) % 2 ? 13 : 0)).toFixed(1)}px) translateX(-50%)`;
  }
  if (lit) {
    const { x, y } = middleOf(lit);
    put($('travels'), { x, y: y - $('travels').offsetHeight / 2 });
  }
}

let paused = false;
function pause(value) {
  paused = value;
  scene.pause(value);
  $('pause').classList.toggle('paused', value);
  $('pause').setAttribute('aria-label', value ? say.resume : say.pause);
  $('pause').title = value ? say.resume : say.pause;
}

// ---------------------------------------------------------------- Start

function route() {
  const reading = location.hash === '#text' || !scene;
  document.body.classList.toggle('reading', reading);
  if (reading && scene) close({ refocus: false });
  $('chain').hidden = $('about-button').hidden = $('text-link').hidden = reading;
  $('text').hidden = !reading;
  $('scene-link').hidden = !reading || !scene;
  if (scene && !reading) fit(true);
  scene?.sleep(reading);
  scrollTo(0, 0);
}

try {
  const { createScene } = await import('./scene.js');
  scene = createScene({ canvas: $('scene'), reducedMotion, onFrame: follow, onPick: (id) => (id ? openPiece(id) : close()) });
  pause(false);
  // ?t=3.2 stops there, to look at one moment
  const t = new URLSearchParams(location.search).get('t');
  if (t !== null) { scene.seek(Number(t) || 0); pause(true); }
} catch (error) {
  scene = null;
  console.warn('The 3D scene could not start:', error.message);
}
drawText(!scene);
route();

addEventListener('hashchange', route);
addEventListener('popstate', route);
addEventListener('resize', () => { if (scene && location.hash !== '#text') fit(true); });
$('scene-link').addEventListener('click', (event) => {
  event.preventDefault();
  history.pushState(null, '', location.pathname + location.search);
  route();
  $('text-link').focus();
});
$('text-link').addEventListener('click', () => setTimeout(() => $('scene-link').focus({ preventScroll: true })));
$('about-button').addEventListener('click', () => (opener === $('about-button') && !card.hidden ? close() : openAbout()));
$('pause').addEventListener('click', () => pause(!paused));
addEventListener('keydown', (event) => { if (event.key === 'Escape' && scene && !viewer.open) close(); });
