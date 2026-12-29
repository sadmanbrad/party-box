import { html, render, useState } from './vendor/preact.js';
import { roomFromUrl, store, useKeepAwake, useRoom } from './net.js';
import { Avatar, Status, ranked } from './ui.js';
import { minigames } from './minigames/index.js';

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
  useKeepAwake();

  const open = (code, key) => {
    history.replaceState(null, '', hostUrl(code, key));
    store.set('host', JSON.stringify({ code, key }));
    setSession({ code, hello: { role: 'host', key } });
  };

  if (!session || refused) return html`<${Start} refused=${refused} onOpen=${open} />`;
  if (!state) return html`<main class="center"><p>Connecting…</p></main>`;

  return html`<div class="host">
    <${Status} online=${online} notice=${notice} />
    <header>
      <b class="logo">${state.code}</b>
      <a href=${`/screen?room=${state.code}`} target="_blank">Open big screen</a>
    </header>
    <main><${Stage} key=${`${state.phase}-${state.roundNo}`} state=${state} send=${send} /></main>
    <aside>
      <${Players} state=${state} send=${send} />
      <${GameControls} state=${state} send=${send} />
    </aside>
  </div>`;
}

function Start({ refused, onOpen }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  let last = null;
  try { last = JSON.parse(store.get('host')); } catch { /* nothing usable saved */ }

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/rooms', { method: 'POST' });
      if (!response.ok) throw new Error();
      const { code, hostKey } = await response.json();
      onOpen(code, hostKey);
    } catch {
      setError("Couldn't create a room. Check your connection and try again.");
      setBusy(false);
    }
  };
  return html`<main class="phone join">
    <h1 class="logo">Box Party</h1>
    <div class="stack">
      <p>You're the host: you pick the minigames, judge the answers and run the show.</p>
      ${(error || refused) && html`<p class="error" role="alert">${error ?? refused.message}</p>`}
      <button class="primary" disabled=${busy} onClick=${create}>Create a room</button>
      ${last && !refused && html`<button class="quiet" onClick=${() => onOpen(last.code, last.key)}>Go back to room ${last.code}</button>`}
    </div>
  </main>`;
}

function Stage({ state, send }) {
  if (state.phase === 'round') {
    const { round } = state;
    const { Host } = minigames[round.gameId];
    const hot = state.players.find((p) => p.id === round.hotSeat);
    return html`<p class="now-playing"><${Avatar} look=${hot.look} /> <span><b>${hot.name}</b> is in the hot seat<br />${round.title}</span></p>
      <${Host} state=${state} round=${round} hot=${hot} send=${send} />`;
  }
  if (state.phase === 'final') {
    return html`<section class="stack"><h1>That's the show!</h1>
      <button class="primary" onClick=${() => send({ t: 'newGame' })}>New game, same people</button>
      <button class="quiet" onClick=${() => send({ t: 'backToLobby' })}>Not done yet, keep playing</button></section>`;
  }
  if (!state.players.length) {
    return html`<section class="stack"><h1>Waiting for players</h1>
      <p>Put the big screen on the TV. Players scan its QR code, or go to <b>${location.host}</b> and enter <b>${state.code}</b>.</p></section>`;
  }
  return html`<${RoundSetup} state=${state} send=${send} />`;
}

const randomFrom = (list, not) => {
  const others = list.filter((x) => x !== not);
  return others[Math.floor(Math.random() * others.length)] ?? list[0];
};

function RoundSetup({ state, send }) {
  const [gameId, setGameId] = useState(null);
  const [pickedSeat, setPickedSeat] = useState(null);
  const [prompt, setPrompt] = useState(null);

  const game = state.games.find((g) => g.id === gameId);
  // Unless you choose, it's the turn of whoever has been up least.
  const fewest = Math.min(...state.players.map((p) => p.turns));
  const hotSeat = state.players.find((p) => p.id === pickedSeat) ?? state.players.find((p) => p.turns === fewest);

  const pickGame = (g) => {
    setGameId(g.id);
    setPrompt(g.prompts && { ...randomFrom(g.prompts) });
  };
  const shufflePrompt = () => setPrompt({ ...randomFrom(game.prompts.filter((p) => p.topic !== prompt.topic)) });
  const field = (key, label, max) => html`<label class="field">${label}
    <input value=${prompt[key]} maxlength=${max} onInput=${(e) => setPrompt({ ...prompt, [key]: e.target.value })} />
  </label>`;

  return html`<section class="stack">
    <h1>Round ${state.roundNo + 1}</h1>
    <h2>Hot seat</h2>
    <div class="chips">${state.players.map((p) => html`<button key=${p.id} type="button" aria-pressed=${p.id === hotSeat.id} onClick=${() => setPickedSeat(p.id)}>
      <${Avatar} look=${p.look} size="1.8em" />${p.name}${!p.online && ' (away)'}
    </button>`)}</div>
    <h2>Minigame</h2>
    <div class="games">${state.games.map((g) => html`<button key=${g.id} type="button" aria-pressed=${g.id === gameId} onClick=${() => pickGame(g)}>
      <b>${g.title}</b><span>${g.howTo}</span>
    </button>`)}</div>
    ${game && prompt && html`<div class="prompt-editor">
      <div class="row"><h2>Spectrum</h2><button type="button" class="quiet small" onClick=${shufflePrompt}>Shuffle</button></div>
      ${field('topic', 'Everyone writes…', 60)}
      <div class="pair">${field('low', 'Level 1 means', 40)}${field('high', 'Level 10 means', 40)}</div>
    </div>`}
    <div class="actions"><button class="primary" disabled=${!game} onClick=${() => send({ t: 'startRound', gameId, hotSeat: hotSeat.id, prompt })}>
      ${game ? `Start with ${hotSeat.name}` : 'Pick a minigame'}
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
