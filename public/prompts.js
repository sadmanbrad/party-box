// The host's saved prompt sets: loading, saving, and the editor for them.
import { html, useCallback, useEffect, useState } from './vendor/preact.js';

const LEVELS = [1, 2, 3, 4, 5]; // the server's MAX_LEVEL
const OFFLINE = "Couldn't reach the server. Your text is still here, so try again.";

/** Returns the saved sets (null while loading) and `change`, which resolves to an error message or null. */
export function useLibrary(session) {
  const [sets, setSets] = useState(null);

  const request = useCallback(async (method, set) => {
    try {
      const response = await fetch(`/api/prompts?room=${session.code}`, {
        method, headers: { 'x-host-key': session.hello.key }, body: set && JSON.stringify(set),
      });
      const { sets, error } = await response.json();
      if (error) return error;
      setSets(sets);
      return null;
    } catch {
      return OFFLINE;
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    let timer = null;
    let stopped = false;
    const load = async () => {
      const error = await request('GET');
      if (error && !stopped) timer = setTimeout(load, 3000);
    };
    load();
    return () => { stopped = true; clearTimeout(timer); };
  }, [session]);

  return { sets, change: request };
}

export const countOf = (set) => (set.items.length === 1 ? '1 prompt' : `${set.items.length} prompts`);

export function PromptEditor({ games, library, onClose }) {
  const [draft, setDraft] = useState(null); // the set being written, with items as text
  const { sets, change } = library;
  useEffect(() => scrollTo(0, 0), [draft]);

  if (draft) return html`<${SetForm} draft=${draft} game=${games.find((g) => g.id === draft.gameId)} change=${change} onDone=${() => setDraft(null)} />`;
  const edit = (set) => setDraft({ ...set, items: set.items.join('\n') });
  const add = (game) => setDraft({ gameId: game.id, level: 1, title: '', low: '', high: '', items: '' });

  return html`<section class="stack">
    <h1>Your prompts</h1>
    <p>Saved for every party. A minigame goes up a level each time it's played, and uses your prompts for that level.</p>
    ${!sets && html`<p>Loading…</p>`}
    ${sets && games.map((game) => {
      const own = sets.filter((s) => s.gameId === game.id).sort((a, b) => a.level - b.level);
      return html`<div class="library" key=${game.id}>
        <div class="row"><h2>${game.title}</h2><button class="quiet small" onClick=${() => add(game)}>New set</button></div>
        ${!own.length && html`<p>Nothing here yet. Add a set to play this one.</p>`}
        <ul class="sets">${own.map((set) => html`<li key=${set.id}><button onClick=${() => edit(set)}>
          <${SetSummary} set=${set} />
        </button></li>`)}</ul>
      </div>`;
    })}
    <div class="actions"><button class="primary" onClick=${onClose}>Back to the game</button></div>
  </section>`;
}

export const SetSummary = ({ set, used }) => html`
  <em>Level ${set.level}</em>
  <span><b>${set.title}</b><small>${set.low && `${set.low} to ${set.high}, `}${countOf(set)}${used && ', already played'}</small></span>`;

function SetForm({ draft, game, change, onDone }) {
  const [set, setSet] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { prompts } = game;
  const edit = (key) => (e) => setSet((now) => ({ ...now, [key]: e.target.value }));

  const run = async (method, body) => {
    setBusy(true);
    const problem = await change(method, body);
    setBusy(false);
    if (problem) setError(problem);
    else onDone();
  };
  const save = (event) => {
    event.preventDefault();
    run('PUT', { ...set, items: set.items.split('\n') });
  };
  const cancel = () => {
    if (JSON.stringify(set) === JSON.stringify(draft) || confirm('Leave without saving your changes?')) onDone();
  };

  return html`<form class="stack" onSubmit=${save}>
    <h1>${set.id ? 'Edit set' : 'New set'}</h1>
    <p>${game.title}</p>
    <div class="field" role="group" aria-label="Level">Level
      <div class="levels">${LEVELS.map((n) => html`<button key=${n} type="button" aria-pressed=${n === set.level} onClick=${() => setSet((now) => ({ ...now, level: n }))}>${n}</button>`)}</div>
    </div>
    <label class="field">${prompts.title}<input value=${set.title} maxlength="60" onInput=${edit('title')} /></label>
    ${prompts.spectrum && html`<div class="pair">
      <label class="field">1 means<input value=${set.low} maxlength="40" onInput=${edit('low')} /></label>
      <label class="field">10 means<input value=${set.high} maxlength="40" onInput=${edit('high')} /></label>
    </div>`}
    <label class="field">${prompts.items}, one per line
      <textarea rows="8" value=${set.items} onInput=${edit('items')}></textarea>
    </label>
    ${error && html`<p class="error" role="alert">${error}</p>`}
    <div class="actions stack">
      <button class="primary" disabled=${busy}>${busy ? 'Saving…' : 'Save'}</button>
      <div class="pair">
        <button type="button" class="quiet" disabled=${busy} onClick=${cancel}>Cancel</button>
        ${set.id && html`<button type="button" class="quiet" disabled=${busy} onClick=${() => confirm(`Delete "${draft.title}"? This can't be undone.`) && run('DELETE', { id: set.id })}>Delete</button>`}
      </div>
    </div>
  </form>`;
}
