import { html, render, useEffect, useState } from './vendor/preact.js';
import { cleanCode, roomFromUrl, store, useKeepAwake, useRoom } from './net.js';
import { Avatar, Status, ranked } from './ui.js';
import { minigames } from './minigames/index.js';

/** This phone's secret for a room: what gets you your seat back after a refresh. */
function tokenFor(code) {
  let token = store.get(`token:${code}`);
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    store.set(`token:${code}`, token);
  }
  return token;
}

function App() {
  const [session, setSession] = useState(() => {
    const code = roomFromUrl();
    const token = code && store.get(`token:${code}`);
    return token ? { code, hello: { role: 'player', token } } : null;
  });
  const { state, online, notice, refused, send } = useRoom(session);
  useKeepAwake();

  const join = (code, name, claim) => {
    store.set('name', name);
    history.replaceState(null, '', `/?room=${code}`);
    setSession({ code, hello: { role: 'player', token: tokenFor(code), name, claim } });
  };

  if (!session || refused) return html`<${JoinForm} refused=${refused} onJoin=${join} />`;
  if (!state) return html`<main class="center"><p>Connecting…</p></main>`;

  const me = state.players.find((p) => p.id === state.you);
  if (!me) return html`<main class="center"><p>You're no longer in this game.</p></main>`;
  const isHot = state.round?.hotSeat === me.id;

  return html`<div class=${`phone ${isHot ? 'hot' : ''}`}>
    <${Status} online=${online} notice=${notice} />
    <header>
      <${Avatar} look=${me.look} />
      <b>${me.name}</b>
      ${isHot && html`<span class="tag">Hot seat</span>`}
      <strong>${me.score}</strong>
    </header>
    <main><${Body} state=${state} me=${me} send=${send} /></main>
  </div>`;
}

function Body({ state, me, send }) {
  if (state.phase === 'round') {
    const { round } = state;
    const { Player } = minigames[round.gameId];
    const hot = state.players.find((p) => p.id === round.hotSeat);
    return html`<${Player} key=${state.roundNo} state=${state} round=${round} hot=${hot} me=${me} send=${send} />`;
  }
  const { rank } = ranked(state.players).find((p) => p.id === me.id);
  if (state.phase === 'final') {
    return html`<section class="center"><${Avatar} look=${me.look} size="9em" />
      <h1>${rank === 1 ? 'You win!' : `You finished number ${rank}`}</h1><p>${me.score} points</p></section>`;
  }
  return html`<section class="center"><${Avatar} look=${me.look} size="9em" />
    <h1>${state.roundNo ? `You're number ${rank}` : "You're in!"}</h1>
    <p>Watch the big screen. The host picks what happens next.</p></section>`;
}

function JoinForm({ refused, onJoin }) {
  const [code, setCode] = useState(roomFromUrl());
  const [name, setName] = useState(store.get('name') ?? '');
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => setDismissed(false), [refused]);

  const message = !dismissed && refused?.code !== 'need-name' && refused?.message;
  const submit = (event) => { event.preventDefault(); onJoin(code, name.trim()); };
  const edit = (set) => (e) => { setDismissed(true); set(e.target.value); };

  return html`<main class="phone join">
    <h1 class="logo">Box Party</h1>
    <form class="stack" onSubmit=${submit}>
      <label class="field">Room code
        <input class="code" value=${code} onInput=${(e) => { setDismissed(true); setCode((e.target.value = cleanCode(e.target.value))); }} autocomplete="off" autocapitalize="characters" spellcheck=${false} placeholder="ABCD" />
      </label>
      <label class="field">Your name
        <input value=${name} maxlength="14" onInput=${edit(setName)} autocomplete="nickname" />
      </label>
      ${message && html`<p class="error" role="alert">${message}</p>`}
      ${message && refused.code === 'name-offline'
        ? html`<button class="primary" type="button" onClick=${() => onJoin(code, name.trim(), true)}>Yes, that's me</button>`
        : html`<button class="primary" disabled=${code.length !== 4 || !name.trim()}>Join</button>`}
    </form>
    <p class="other-roles"><a href="/host">Host a game</a><a href="/screen">Open the big screen</a></p>
  </main>`;
}

render(html`<${App} />`, document.getElementById('app'));
