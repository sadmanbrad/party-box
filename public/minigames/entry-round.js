// The shared parts of "everyone submits, then we go through them" minigames:
// the submit stage and the closing summary. Pairs with src/minigames/entry-round.js.
import { html, useState } from '../vendor/preact.js';
import { Avatar, Spectrum, plus } from '../ui.js';

/** Wrap a game's per-entry components with the shared stages. */
export function entryRoundViews({ ask, question, PlayerEntry, HostEntry, ScreenEntry, ResultMark }) {
  return {
    Player(props) {
      const { round, hot, me } = props;
      if (round.stage === 'submit') {
        if (!round.submitters.includes(me.id)) {
          return html`<section class="center"><h1>You're in the hot seat</h1><p>The others are writing.</p></section>`;
        }
        return html`<${PlayerSubmit} ...${props} ask=${ask} question=${question} />`;
      }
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
      if (round.stage === 'submit') return html`<${HostSubmit} ...${props} />`;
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
        <p class="step">Entry ${index + 1} of ${total}, written by ${current.byName}</p>
        <h1 class="entry-text">${current.text}</h1>
        <${HostEntry} ...${props} act=${act} finished=${finished} />
        <div class="actions">
          ${finished
            ? html`<button class="primary" onClick=${() => act({ t: 'next' })}>${last ? 'Show the results' : 'Next entry'}</button>`
            : html`<button class="quiet" onClick=${() => act({ t: 'next' })}>Skip this one, no points</button>`}
        </div>
        <${Queue} title="Still to come" ...${props} />
      </section>`;
    },

    Screen(props) {
      const { round, hot } = props;
      if (round.stage === 'submit') return html`<${ScreenSubmit} ...${props} ask=${ask} question=${question} />`;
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

const Question = ({ round, question }) => html`${question(round)}`;

function PlayerSubmit({ round, send, ask, question }) {
  const [text, setText] = useState(round.yourEntry ?? '');
  const [editing, setEditing] = useState(false);

  if (round.yourEntry && !editing) {
    return html`<section class="center">
      <p>Packed and shipped:</p>
      <h1 class="entry-text">${round.yourEntry}</h1>
      <button class="quiet" onClick=${() => { setText(round.yourEntry); setEditing(true); }}>Change it</button>
    </section>`;
  }
  const submit = (event) => {
    event.preventDefault();
    if (text.trim() && send({ t: 'submit', text })) setEditing(false);
  };
  return html`<form class="stack" onSubmit=${submit}>
    <h1><${Question} round=${round} question=${question} /></h1>
    ${round.prompt && html`<${Spectrum} prompt=${round.prompt} />`}
    <label class="field">${ask}
      <input value=${text} maxlength=${round.maxLength} onInput=${(e) => setText(e.target.value)} autocomplete="off" enterkeyhint="send" />
    </label>
    <button class="primary" disabled=${!text.trim()}>Send it</button>
  </form>`;
}

function HostSubmit(props) {
  const { round, send } = props;
  const missing = round.submitters.length - round.submitted.length;
  return html`<section class="stack">
    <p class="step">Everyone is writing</p>
    <h1>${missing > 0 ? `Waiting for ${missing}` : 'Everyone is in!'}</h1>
    ${round.prompt && html`<p>${round.prompt.topic}</p><${Spectrum} prompt=${round.prompt} />`}
    <div class="actions">
      <button class="primary" disabled=${!round.total} onClick=${() => send({ t: 'startPlay' })}>
        ${missing > 0 ? 'Close entries and start' : 'Start'}
      </button>
    </div>
    <${Queue} title="Entries so far" ...${props} />
  </section>`;
}

const Queue = ({ round, send, title }) => round.queue.length > 0 && html`<div class="queue">
  <h2>${title}</h2>
  <ul>${round.queue.map((e) => html`<li key=${e.id}>
    <span><b>${e.text}</b> ${e.byName}</span>
    <button class="quiet small" onClick=${() => send({ t: 'removeEntry', entryId: e.id })}>Remove</button>
  </li>`)}</ul>
</div>`;

function ScreenSubmit({ state, round, ask, question }) {
  const writers = state.players.filter((p) => round.submitters.includes(p.id));
  return html`<section class="scene submit-scene">
    <h1><${Question} round=${round} question=${question} /></h1>
    ${round.prompt && html`<${Spectrum} prompt=${round.prompt} />`}
    <p class="lead">${ask} on your phone. ${round.submitted.length} of ${writers.length} in.</p>
    <ul class="writers">${writers.map((p) => {
      const done = round.submitted.includes(p.id);
      return html`<li key=${p.id} class=${done ? 'done' : ''}>
        <${Avatar} look=${p.look} size="4em" /><span>${p.name}</span><em>${done ? 'In' : 'Writing…'}</em>
      </li>`;
    })}</ul>
  </section>`;
}

const Results = ({ round, ResultMark }) => html`<ol class="results">
  ${round.results.map((r) => html`<li key=${r.id}>
    <span><b>${r.text}</b> <small>${r.byName}</small></span>
    ${r.points === null ? html`<span class="mark">Skipped</span>` : html`<${ResultMark} result=${r} />`}
    <strong>${r.points === null ? '' : plus(r.points)}</strong>
  </li>`)}
</ol>`;
