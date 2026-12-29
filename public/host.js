import { html, render, useEffect, useState } from './vendor/preact.js';
import { roomFromUrl, store, useKeepAwake, useRoom } from './net.js';
import { Avatar, Status, ranked } from './ui.js';
import { viewsFor } from './rules/index.js';
import { LibraryEditor, SetSummary, useLibrary } from './library.js';

// The host key travels after the #, which browsers never send to the server or
// in referrers. Whoever has the full link is the host.
const hostUrl = (code, key) => `/host?room=${code}#${key}`;

function App() {
  const [session, setSession] = useState(() => {
    const code = roomFromUrl();
    const key = location.hash.slice(1);
    return code && key ? { code, hello: { role: 'host', key } } : null;
  });
  const { state, online, notice, refused, send } = useRoom(session);
  const library = useLibrary(session);
  const [editing, setEditing] = useState(false);
  useEffect(() => scrollTo(0, 0), [editing]);
  useKeepAwake();

  const open = (code, key) => {
    history.replaceState(null, '', hostUrl(code, key));
    store.set('host', JSON.stringify({ code, key }));
    setSession({ code, hello: { role: 'host', key } });
  };

  if (!session || refused) return html`<${Start} refused=${refused} onOpen=${open} />`;
  if (!state) return html`<main class="center"><p>Connecting…</p></main>`;

  const showEditor = editing && state.phase !== 'round';
  return html`<div class="host">
    <${Status} online=${online} notice=${notice} />
    <header>
      <b class="logo">${state.code}</b>
      <nav>
        ${state.phase !== 'round' && html`<button class="quiet small" onClick=${() => setEditing(!editing)}>${editing ? 'Back' : 'Your prompts'}</button>`}
        <a href=${`/screen?room=${state.code}`} target="_blank">Open big screen</a>
      </nav>
    </header>
    <main>
      <!-- Hidden rather than removed, so switching never loses a choice or a half-written set. -->
      <div hidden=${showEditor}><${Stage} key=${`${state.phase}-${state.roundNo}`} state=${state} send=${send} library=${library} onEditPrompts=${() => setEditing(true)} /></div>
      <div hidden=${!showEditor}><${LibraryEditor} rules=${state.rules} library=${library} onClose=${() => setEditing(false)} /></div>
    </main>
    <aside>
      <${Players} state=${state} send=${send} />
      <${GameControls} state=${state} send=${send} />
    </aside>
  </div>`;
}

function Start({ refused, onOpen }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  let last = null;
  try { last = JSON.parse(store.get('host')); } catch { /* nothing usable saved */ }

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/rooms', { method: 'POST', body: JSON.stringify({ password }) });
      const { code, hostKey, error } = await response.json();
      if (!error) return onOpen(code, hostKey);
      setError(error);
    } catch {
      setError("Couldn't create a room. Check your connection and try again.");
    }
    setBusy(false);
  };
  return html`<main class="phone join">
    <h1 class="logo">Box Party</h1>
    <form class="stack" onSubmit=${create}>
      <p>You're the host: you pick the categories, judge the answers and run the show.</p>
      <input type="text" name="username" autocomplete="username" value="host" hidden />
      <label class="field">Host password
        <input type="password" name="password" autocomplete="current-password" value=${password} onInput=${(e) => setPassword(e.target.value)} />
      </label>
      ${(error || refused) && html`<p class="error" role="alert">${error ?? refused.message}</p>`}
      <button class="primary" disabled=${busy}>Create a room</button>
      ${last && !refused && html`<button type="button" class="quiet" onClick=${() => onOpen(last.code, last.key)}>Go back to room ${last.code}</button>`}
    </form>
  </main>`;
}

function Stage({ state, send, library, onEditPrompts }) {
  if (state.phase === 'round') {
    const { round } = state;
    const { Host } = viewsFor(round);
    const hot = state.players.find((p) => p.id === round.hotSeat);
    return html`<p class="now-playing"><${Avatar} look=${hot.look} /> <span><b>${hot.name}</b> is in the hot seat<br />${round.category.title}, level ${round.level}</span></p>
      <${Host} state=${state} round=${round} hot=${hot} send=${send} />`;
  }
  if (state.phase === 'final') {
    return html`<section class="stack"><h1>That's the show!</h1>
      <button class="primary" onClick=${() => send({ t: 'newGame' })}>New game, same people</button>
      <button class="quiet" onClick=${() => send({ t: 'backToLobby' })}>Not done yet, keep playing</button></section>`;
  }
  if (!state.players.length) {
    return html`<section class="stack"><h1>Waiting for players</h1>
      <p>Put the big screen on the TV. Players scan its QR code, or go to <b>${location.host}</b> and enter <b>${state.code}</b>.</p>
      <button class="quiet" onClick=${onEditPrompts}>Prepare your prompts</button></section>`;
  }
  return html`<${RoundSetup} state=${state} send=${send} library=${library} onEditPrompts=${onEditPrompts} />`;
}

/** Best set for this moment: not played yet tonight, then closest to the level, easier before harder. */
function bestFirst(sets, category, used) {
  const rank = (s) => [used.has(s.id) ? 1 : 0, Math.abs(s.level - category.level), s.level];
  return [...sets].sort((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
}

function RoundSetup({ state, send, library, onEditPrompts }) {
  const [categoryId, setCategoryId] = useState(null);
  const [pickedSeat, setPickedSeat] = useState(null);
  const [pickedSet, setPickedSet] = useState(null);

  const category = state.categories.find((c) => c.id === categoryId);
  // Unless you choose, it's the turn of whoever has been up least.
  const fewest = Math.min(...state.players.map((p) => p.turns));
  const hotSeat = state.players.find((p) => p.id === pickedSeat) ?? state.players.find((p) => p.turns === fewest);

  const used = new Set(state.usedSets);
  const sets = category && library.sets ? bestFirst(library.sets.filter((s) => s.categoryId === categoryId), category, used) : [];
  const set = sets.find((s) => s.id === pickedSet) ?? sets[0];

  return html`<section class="stack">
    <h1>Round ${state.roundNo + 1}</h1>
    <h2>Hot seat</h2>
    <div class="chips">${state.players.map((p) => html`<button key=${p.id} type="button" aria-pressed=${p.id === hotSeat.id} onClick=${() => setPickedSeat(p.id)}>
      <${Avatar} look=${p.look} size="1.8em" />${p.name}${!p.online && ' (away)'}
    </button>`)}</div>
    <h2>Category</h2>
    ${library.categories && !state.categories.length && html`<button class="quiet" onClick=${onEditPrompts}>Create your first category</button>`}
    <div class="categories">${state.categories.map((c) => html`<button key=${c.id} type="button" aria-pressed=${c.id === categoryId} onClick=${() => setCategoryId(c.id)}>
      <b>${c.title}</b><em>Level ${c.level}, up to ${c.reward} points each</em><span>${c.tagline}</span>
    </button>`)}</div>
    ${category && html`<div class="library">
      <div class="row"><h2>Prompts</h2><button type="button" class="quiet small" onClick=${onEditPrompts}>Edit prompts</button></div>
      ${!library.sets && html`<p>Loading your prompts…</p>`}
      ${library.sets && !sets.length && html`<p>This category has no prompts yet.</p>`}
      ${set && set.level !== category.level && html`<p>${used.has(set.id) ? "You've played everything here." : `Nothing new at level ${category.level}, so this is the closest.`} It still pays level ${category.level} points.</p>`}
      <ul class="sets">${sets.map((s) => html`<li key=${s.id}><button type="button" aria-pressed=${s === set} onClick=${() => setPickedSet(s.id)}>
        <${SetSummary} set=${s} used=${used.has(s.id)} />
      </button></li>`)}</ul>
    </div>`}
    <div class="actions"><button class="primary" disabled=${!set} onClick=${() => send({ t: 'startRound', categoryId, hotSeat: hotSeat.id, set })}>
      ${!category ? 'Pick a category' : set ? `Start with ${hotSeat.name}` : 'No prompts to play'}
    </button></div>
  </section>`;
}

const Players = ({ state, send }) => state.players.length > 0 && html`<details class="panel" open=${state.phase !== 'round'}>
  <summary>Players and scores</summary>
  <ul class="players">${ranked(state.players).map((p) => html`<li key=${p.id} class=${p.online ? '' : 'away'}>
    <${Avatar} look=${p.look} size="2em" />
    <span><b>${p.name}</b>${!p.online && ' away'}</span>
    <strong>${p.score}</strong>
    <button class="quiet small" aria-label=${`Take 10 points from ${p.name}`} onClick=${() => send({ t: 'adjustScore', playerId: p.id, delta: -10 })}>−10</button>
    <button class="quiet small" aria-label=${`Give ${p.name} 10 points`} onClick=${() => send({ t: 'adjustScore', playerId: p.id, delta: 10 })}>+10</button>
    <button class="quiet small" onClick=${() => confirm(`Remove ${p.name} and their score from the game?`) && send({ t: 'kick', playerId: p.id })}>Kick</button>
  </li>`)}</ul>
</details>`;

function GameControls({ state, send }) {
  if (state.phase === 'round') {
    if (state.round.stage === 'done') return null;
    return html`<button class="quiet" onClick=${() => confirm('Stop this round now? Points already earned are kept.') && send({ t: 'endRound' })}>Stop this round</button>`;
  }
  if (state.phase !== 'lobby' || !state.roundNo) return null;
  return html`<button class="quiet" onClick=${() => send({ t: 'showFinal' })}>End the show and crown the winner</button>`;
}

render(html`<${App} />`, document.getElementById('app'));
