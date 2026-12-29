import { html, render, useState } from './vendor/preact.js';
import { cleanCode, roomFromUrl, useKeepAwake, useRoom } from './net.js';
import { Avatar, Status, ranked } from './ui.js';
import { minigames } from './minigames/index.js';

const sessionFor = (code) => (code.length === 4 ? { code, hello: { role: 'screen' } } : null);

function App() {
  const [session, setSession] = useState(() => sessionFor(roomFromUrl()));
  const { state, online, notice, refused } = useRoom(session);
  useKeepAwake();

  if (!session || refused) {
    return html`<${EnterCode} error=${refused?.message} onCode=${(code) => {
      history.replaceState(null, '', `/screen?room=${code}`);
      setSession(sessionFor(code));
    }} />`;
  }
  if (!state) return html`<main class="scene"><h1>Connecting…</h1></main>`;

  return html`<div class="tv">
    <${Status} online=${online} notice=${notice} />
    <${Scene} state=${state} />
    ${state.phase === 'round' && html`<${Ticker} state=${state} />`}
  </div>`;
}

function Scene({ state }) {
  const { phase, round, players, roundNo } = state;
  if (phase === 'round') {
    const { Screen } = minigames[round.gameId];
    const hot = players.find((p) => p.id === round.hotSeat);
    return html`<div class="round-frame">
      <header><b>${round.title}</b><span class="hot-tag"><${Avatar} look=${hot.look} size="1.8em" />${hot.name} is in the hot seat</span></header>
      <${Screen} state=${state} round=${round} hot=${hot} />
    </div>`;
  }
  if (phase === 'final') return html`<${Podium} players=${players} />`;
  return roundNo ? html`<${Scoreboard} state=${state} />` : html`<${Lobby} state=${state} />`;
}

const JoinCard = ({ code }) => html`<div class="join-card">
  <img src=${`/api/qr?room=${code}`} alt="" />
  <p>Scan, or go to<br /><b>${location.host}</b></p>
  <strong>${code}</strong>
</div>`;

const Lobby = ({ state }) => html`<main class="scene lobby">
  <div>
    <h1 class="logo">Box Party</h1>
    <p class="lead">${state.players.length ? `${state.players.length} in the room. The host starts when everyone's here.` : 'Get your phone out and climb in.'}</p>
    <ul class="writers">${state.players.map((p) => html`<li key=${p.id} class="done"><${Avatar} look=${p.look} size="4em" /><span>${p.name}</span></li>`)}</ul>
  </div>
  <${JoinCard} code=${state.code} />
</main>`;

function Scoreboard({ state }) {
  const list = ranked(state.players);
  const top = Math.max(1, ...list.map((p) => p.score));
  return html`<main class="scene scoreboard">
    <div>
      <h1>After round ${state.roundNo}</h1>
      <ol class=${list.length > 8 ? 'two-columns' : ''}>${list.map((p) => html`<li key=${p.id}>
        <span class="rank">${p.rank}</span><${Avatar} look=${p.look} size="2.2em" /><span class="name">${p.name}</span>
        <span class="bar"><i style=${{ width: `${Math.max(0, (p.score / top) * 100)}%` }}></i></span><strong>${p.score}</strong>
      </li>`)}</ol>
    </div>
    <${JoinCard} code=${state.code} />
  </main>`;
}

function Podium({ players }) {
  const list = ranked(players);
  const [first, second, third] = list;
  const winners = list.filter((p) => p.rank === 1);
  return html`<main class="scene final">
    <h1>${winners.length > 1 ? `It's a tie: ${winners.map((p) => p.name).join(' and ')}` : `${first.name} wins!`}</h1>
    <div class="podium">${[second, first, third].filter(Boolean).map((p) => html`<div key=${p.id} class=${`place place-${p.rank}`}>
      <${Avatar} look=${p.look} size="6em" /><b>${p.name}</b><div class="plinth"><span>${p.rank}</span>${p.score}</div>
    </div>`)}</div>
    ${list.length > 3 && html`<p class="lead">${list.slice(3).map((p) => html`<span key=${p.id}>${p.rank}. ${p.name} ${p.score}</span>`)}</p>`}
  </main>`;
}

const Ticker = ({ state }) => html`<footer class="ticker">
  <ol>${ranked(state.players).slice(0, 6).map((p) => html`<li key=${p.id}><${Avatar} look=${p.look} size="1.5em" />${p.name} <b>${p.score}</b></li>`)}</ol>
  <span>Join: ${location.host} <b>${state.code}</b></span>
</footer>`;

function EnterCode({ error, onCode }) {
  const [code, setCode] = useState('');
  return html`<main class="scene enter-code"><h1 class="logo">Box Party</h1>
    <form onSubmit=${(e) => { e.preventDefault(); onCode(code); }}>
      <label class="field">Room code, from the host's page
        <input class="code" autofocus value=${code} onInput=${(e) => setCode((e.target.value = cleanCode(e.target.value)))} autocomplete="off" spellcheck=${false} />
      </label>
      ${error && html`<p class="error" role="alert">${error}</p>`}
      <button class="primary" disabled=${code.length !== 4}>Show this room</button>
    </form></main>`;
}

render(html`<${App} />`, document.getElementById('app'));
