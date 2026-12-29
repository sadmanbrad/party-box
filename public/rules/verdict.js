import { html } from '../vendor/preact.js';
import { Avatar, plus } from '../ui.js';
import { entryRoundViews } from './entry-round.js';

const answer = ({ yes }, category) => (yes ? category.yes : category.no);

function PlayerEntry({ round, hot, isHot }) {
  const { current, category } = round;
  if (current.points !== null) {
    return html`<section class="center">
      <p>${current.text}</p>
      <h1>${answer(current, category)}!</h1>
      <p class="points">${plus(current.points)}</p>
    </section>`;
  }
  return html`<section class="center">
    <p>${isHot ? `${category.tagline}:` : `${hot.name} is up:`}</p>
    <h1 class="entry-text">${current.text}</h1>
    ${isHot && html`<p>Do it out loud. The host decides.</p>`}
  </section>`;
}

function HostEntry({ round, hot, act, finished }) {
  const { current, category } = round;
  if (finished) return html`<p class="verdict-line">You said: ${answer(current, category)}. <b>${plus(current.points)}</b></p>`;
  return html`<p>${category.tagline}. Hear ${hot.name} out, then decide.</p>
    <div class="verdict">
      <button class="yes" onClick=${() => act({ t: 'verdict', yes: true })}>${category.yes}</button>
      <button class="no" onClick=${() => act({ t: 'verdict', yes: false })}>${category.no}</button>
    </div>`;
}

function ScreenEntry({ round, hot, finished }) {
  const { current, category, index, total } = round;
  const said = answer(current, category);
  return html`<section class="scene verdict-scene">
    <p class="lead"><${Avatar} look=${hot.look} size="2.2em" /> ${hot.name} is up <span>${index + 1} of ${total}</span></p>
    <div class="product">
      <h1>${current.text}</h1>
      ${finished && html`<div class=${`stamp ${current.yes ? 'yes' : 'no'} ${said.length > 6 ? 'long' : ''}`}>${said}</div>`}
    </div>
    <p class="lead foot">${finished ? html`<span class="points">${plus(current.points)}</span>` : category.tagline}</p>
  </section>`;
}

const ResultMark = ({ result, category }) => html`<span class="mark">${answer(result, category)}</span>`;

export const { Player, Host, Screen } = entryRoundViews({
  PlayerEntry, HostEntry, ScreenEntry, ResultMark,
});
