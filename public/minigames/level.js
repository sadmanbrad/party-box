import { html } from '../vendor/preact.js';
import { Avatar, LevelPad, Spectrum, plus } from '../ui.js';
import { entryRoundViews } from './entry-round.js';

const question = (round) => round.prompt.topic || `Something between "${round.prompt.low}" and "${round.prompt.high}"`;

function PlayerEntry({ round, hot, isHot, send }) {
  const { current, prompt } = round;
  if (current.points !== null) {
    return html`<section class="center">
      <p>${current.text}</p>
      <h1>Host said ${current.hostLevel}, ${isHot ? 'you' : hot.name} said ${current.guess}</h1>
      <p class="points">${plus(current.points)}</p>
    </section>`;
  }
  if (!isHot) {
    return html`<section class="center"><h1 class="entry-text">${current.text}</h1><p>${hot.name} is trying to match the host. Heckle freely.</p></section>`;
  }
  return html`<section class="stack">
    <p>What level did the host give this?</p>
    <h1 class="entry-text">${current.text}</h1>
    <${Spectrum} prompt=${prompt} />
    <${LevelPad} label="Your guess" value=${current.guess} onPick=${(level) => send({ t: 'guess', entryId: current.id, level })} />
    <p>${current.guess ? `Locked on ${current.guess}. You can still change it until the reveal.` : 'Tap a number.'}</p>
  </section>`;
}

function HostEntry({ round, hot, act, finished }) {
  const { current, prompt } = round;
  if (finished) {
    return html`<p class="verdict-line">You said <b>${current.hostLevel}</b>, ${hot.name} said <b>${current.guess}</b>. <b>${plus(current.points)}</b></p>`;
  }
  const ready = current.hostLocked && current.guessLocked;
  return html`<${Spectrum} prompt=${prompt} />
    <${LevelPad} label="Your level" value=${current.hostLevel} onPick=${(level) => act({ t: 'hostLevel', level })} />
    <p>${current.guessLocked ? `${hot.name} has locked in.` : `${hot.name} is still choosing.`} Your number stays secret until you reveal it.</p>
    <button class="primary" disabled=${!ready} onClick=${() => act({ t: 'reveal' })}>
      ${ready ? 'Reveal' : current.hostLocked ? `Waiting for ${hot.name}` : 'Pick your level first'}
    </button>`;
}

function ScreenEntry({ round, hot, finished }) {
  const { current, prompt, index, total } = round;
  return html`<section class="scene level-scene">
    <p class="lead">${question(round)} <span>${index + 1} of ${total}</span></p>
    <h1 class="entry-card">${current.text}</h1>
    <div class="stairs">
      ${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => html`<div key=${n} class=${`stair ${finished && n === current.hostLevel ? 'hit' : ''}`} style=${{ '--n': n }}>
        <div class="standing">
          ${finished && n === current.guess && html`<span class="marker guess"><${Avatar} look=${hot.look} size="3em" />${hot.name}</span>`}
          ${finished && n === current.hostLevel && html`<span class="marker host">Host</span>`}
        </div>
        <div class="block">${n}</div>
      </div>`)}
    </div>
    <div class="stairs-foot">
      <b>${prompt.low}</b>
      ${finished
        ? html`<span class="points">${plus(current.points)}</span><small>Written by ${current.byName}</small>`
        : html`<span class=${`lock ${current.hostLocked ? 'on' : ''}`}>Host ${current.hostLocked ? 'locked in' : 'is choosing…'}</span>
               <span class=${`lock ${current.guessLocked ? 'on' : ''}`}>${hot.name} ${current.guessLocked ? 'locked in' : 'is choosing…'}</span>`}
      <b>${prompt.high}</b>
    </div>
  </section>`;
}

const ResultMark = ({ result }) => html`<span class="mark">Host ${result.hostLevel}, guess ${result.guess}</span>`;

export const { Player, Host, Screen } = entryRoundViews({
  ask: 'Write your answer', question, PlayerEntry, HostEntry, ScreenEntry, ResultMark,
});
