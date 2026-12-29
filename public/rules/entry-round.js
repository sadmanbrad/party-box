// The shared parts of "go through the host's prompts one by one" rules:
// moving between entries and the closing summary. Pairs with src/rules/entry-round.js.
import { html } from '../vendor/preact.js';
import { Avatar, plus } from '../ui.js';

/** Wrap the rules' per-entry components with the shared stages. */
export function entryRoundViews({ PlayerEntry, HostEntry, ScreenEntry, ResultMark }) {
  return {
    Player(props) {
      const { round, hot, me } = props;
      if (round.stage === 'done') {
        return html`<section class="center">
          <h1>${hot.id === me.id ? 'You' : hot.name} made ${round.points} points</h1>
          <p>Next round is coming up.</p>
        </section>`;
      }
      return html`<${PlayerEntry} key=${round.current.id} ...${props} isHot=${hot.id === me.id} />`;
    },

    Host(props) {
      const { round, hot, send } = props;
      if (round.stage === 'done') {
        return html`<section class="stack">
          <h1>${hot.name} made ${round.points} points</h1>
          <${Results} round=${round} ResultMark=${ResultMark} />
          <div class="actions"><button class="primary" onClick=${() => send({ t: 'endRound' })}>Back to the scoreboard</button></div>
        </section>`;
      }
      const { current, index, total } = round;
      const act = (msg) => send({ ...msg, entryId: current.id });
      const finished = current.points !== null;
      const last = index + 1 === total;
      return html`<section class="stack" key=${current.id}>
        <p class="step">${index + 1} of ${total}</p>
        <h1 class="entry-text">${current.text}</h1>
        <${HostEntry} ...${props} act=${act} finished=${finished} />
        <div class="actions">
          ${finished
            ? html`<button class="primary" onClick=${() => act({ t: 'next' })}>${last ? 'Show the results' : 'Next one'}</button>`
            : html`<button class="quiet" onClick=${() => act({ t: 'next' })}>Skip this one, no points</button>`}
        </div>
        ${round.queue.length > 0 && html`<div class="queue">
          <h2>Still to come</h2>
          <ul>${round.queue.map((e) => html`<li key=${e.id}>
            <span><b>${e.text}</b></span>
            <button class="quiet small" onClick=${() => send({ t: 'removeEntry', entryId: e.id })}>Leave out</button>
          </li>`)}</ul>
        </div>`}
      </section>`;
    },

    Screen(props) {
      const { round, hot } = props;
      if (round.stage === 'done') {
        return html`<section class="scene results-scene">
          <h1><${Avatar} look=${hot.look} size="1.6em" /> ${hot.name} made ${round.points} points</h1>
          <${Results} round=${round} ResultMark=${ResultMark} />
        </section>`;
      }
      return html`<${ScreenEntry} key=${round.current.id} ...${props} finished=${round.current.points !== null} />`;
    },
  };
}

const Results = ({ round, ResultMark }) => html`<ol class="results">
  ${round.results.map((r) => html`<li key=${r.id}>
    <span><b>${r.text}</b></span>
    ${r.points === null ? html`<span class="mark">Skipped</span>` : html`<${ResultMark} result=${r} category=${round.category} />`}
    <strong>${r.points === null ? '' : plus(r.points)}</strong>
  </li>`)}
</ol>`;
