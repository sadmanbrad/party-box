import { html } from '../vendor/preact.js';
import { Avatar, plus } from '../ui.js';
import { entryRoundViews } from './entry-round.js';

const question = () => 'Name a household object that is clearly terrible';

function PlayerEntry({ round, hot, isHot }) {
  const { current } = round;
  if (current.points !== null) {
    return html`<section class="center">
      <p>${current.text}</p>
      <h1>${current.bought ? 'Sold!' : 'The host passed'}</h1>
      <p class="points">${plus(current.points)}</p>
    </section>`;
  }
  return html`<section class="center">
    <p>${isHot ? 'Make the host buy this:' : `${hot.name} is selling:`}</p>
    <h1 class="entry-text">${current.text}</h1>
    ${isHot && html`<p>Say it out loud. No refunds.</p>`}
  </section>`;
}

function HostEntry({ round, hot, act, finished }) {
  if (finished) return html`<p class="verdict-line">${round.current.bought ? 'You bought it.' : 'You passed.'} <b>${plus(round.current.points)}</b></p>`;
  return html`<p>Hear ${hot.name} out, then decide.</p>
    <div class="verdict">
      <button class="buy" onClick=${() => act({ t: 'verdict', buy: true })}>Buy</button>
      <button class="pass" onClick=${() => act({ t: 'verdict', buy: false })}>Pass</button>
    </div>`;
}

function ScreenEntry({ round, hot, finished }) {
  const { current, index, total } = round;
  return html`<section class="scene sucks-scene">
    <p class="lead"><${Avatar} look=${hot.look} size="2.2em" /> ${hot.name} is selling <span>${index + 1} of ${total}</span></p>
    <div class="product">
      <h1>${current.text}</h1>
      ${finished && html`<div class=${`stamp ${current.bought ? 'sold' : 'passed'}`}>${current.bought ? 'Sold' : 'Pass'}</div>`}
    </div>
    <p class="lead foot">${finished
      ? html`<span class="points">${plus(current.points)}</span> <small>Brought to you by ${current.byName}</small>`
      : 'Would you buy it?'}</p>
  </section>`;
}

const ResultMark = ({ result }) => html`<span class="mark">${result.bought ? 'Sold' : 'Pass'}</span>`;

export const { Player, Host, Screen } = entryRoundViews({
  ask: 'Write your object', question, PlayerEntry, HostEntry, ScreenEntry, ResultMark,
});
