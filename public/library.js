// The host's prompt categories and the prompts in them: loading, saving and editing.
import { html, useCallback, useEffect, useState } from './vendor/preact.js';

const LEVELS = [1, 2, 3, 4, 5]; // the server's MAX_LEVEL
const OFFLINE = "Couldn't reach the server. Your text is still here, so try again.";

/**
 * Returns { categories, sets, save, remove }, where the lists are null while
 * loading. save and remove take { category } or { set }, and resolve to
 * { error } or the new { categories, sets }.
 */
export function useLibrary(session) {
  const [library, setLibrary] = useState({ categories: null, sets: null });

  const request = useCallback(async (method, input) => {
    try {
      const response = await fetch(`/api/library?room=${session.code}`, {
        method, headers: { 'x-host-key': session.hello.key }, body: input && JSON.stringify(input),
      });
      const result = await response.json();
      if (!result.error) setLibrary(result);
      return result;
    } catch {
      return { error: OFFLINE };
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    let timer = null;
    let stopped = false;
    const load = async () => {
      const { error } = await request('GET');
      if (error && !stopped) timer = setTimeout(load, 3000);
    };
    load();
    return () => { stopped = true; clearTimeout(timer); };
  }, [session]);

  return { ...library, save: (input) => request('PUT', input), remove: (input) => request('DELETE', input) };
}

const countOf = ({ items }) => (items.length === 1 ? '1 prompt' : `${items.length} prompts`);

export const SetSummary = ({ set, used }) => html`
  <em>Level ${set.level}</em>
  <span><b>${set.title || set.items[0]}</b><small>${set.low && `${set.low} to ${set.high}, `}${countOf(set)}${used && ', already played'}</small></span>`;

export function LibraryEditor({ rules, library, onClose }) {
  const [draft, setDraft] = useState(null); // { category } or { set } being written
  const { categories, sets, save, remove } = library;
  useEffect(() => scrollTo(0, 0), [draft]);

  const newSet = (category) => setDraft({ set: { categoryId: category.id, level: 1, title: '', low: '', high: '', items: '' } });
  const close = () => setDraft(null);

  if (draft?.set) {
    const category = categories.find((c) => c.id === draft.set.categoryId);
    return html`<${SetForm} key="set" draft=${draft.set} category=${category} prompts=${rules.find((r) => r.id === category.rules).prompts}
      save=${save} remove=${remove} onDone=${close} />`;
  }
  if (draft?.category) {
    const count = sets.filter((s) => s.categoryId === draft.category.id).reduce((n, s) => n + s.items.length, 0);
    // A new category is no use without prompts, so go straight on to those.
    const done = (result) => (draft.category.id ? close() : newSet(result.categories.at(-1)));
    return html`<${CategoryForm} key="category" draft=${draft.category} rules=${rules} count=${count} save=${save} remove=${remove} onCancel=${close} onDone=${done} />`;
  }

  return html`<section class="stack">
    <h1>Your prompts</h1>
    <p>Saved for every party. A category goes up a level each time it's played, and uses your prompts for that level.</p>
    ${!categories && html`<p>Loading…</p>`}
    ${categories?.map((category) => {
      const own = sets.filter((s) => s.categoryId === category.id).sort((a, b) => a.level - b.level);
      return html`<div class="library" key=${category.id}>
        <div class="row"><h2>${category.title}</h2><button class="quiet small" aria-label=${`Edit category ${category.title}`} onClick=${() => setDraft({ category })}>Edit category</button></div>
        <ul class="sets">${own.map((set) => html`<li key=${set.id}><button onClick=${() => setDraft({ set: { ...set, items: set.items.join('\n') } })}>
          <${SetSummary} set=${set} />
        </button></li>`)}</ul>
        <button class="quiet" aria-label=${`Add prompts to ${category.title}`} onClick=${() => newSet(category)}>Add prompts</button>
      </div>`;
    })}
    ${categories && html`<button class="new-category" onClick=${() => setDraft({ category: { rules: null, title: '', tagline: '', yes: '', no: '' } })}>New category</button>`}
    <div class="actions"><button class="primary" onClick=${onClose}>Back to the game</button></div>
  </section>`;
}

/** What both forms share: the values, saving, deleting, and not losing work by accident. */
function useForm({ draft, onCancel, onDone }) {
  const [values, setValues] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (key, value) => setValues((now) => ({ ...now, [key]: value }));
  return {
    values, set, busy, error,
    type: (key) => (e) => set(key, e.target.value),
    async run(work, whenDone = onDone) {
      setBusy(true);
      const result = await work();
      setBusy(false);
      if (result.error) setError(result.error);
      else whenDone(result);
    },
    cancel() {
      if (JSON.stringify(values) === JSON.stringify(draft) || confirm('Leave without saving your changes?')) onCancel();
    },
  };
}

const FormEnd = ({ form, onDelete }) => html`
  ${form.error && html`<p class="error" role="alert">${form.error}</p>`}
  <div class="actions stack">
    <button class="primary" disabled=${form.busy}>${form.busy ? 'Saving…' : 'Save'}</button>
    <div class="pair">
      <button type="button" class="quiet" disabled=${form.busy} onClick=${form.cancel}>Cancel</button>
      ${onDelete && html`<button type="button" class="quiet" disabled=${form.busy} onClick=${onDelete}>Delete</button>`}
    </div>
  </div>`;

function CategoryForm({ draft, rules, count, save, remove, onCancel, onDone }) {
  const form = useForm({ draft, onCancel, onDone });
  const { values, set, type } = form;
  const chosen = rules.find((r) => r.id === values.rules);
  const submit = (event) => {
    event.preventDefault();
    form.run(() => save({ category: values }));
  };
  const erase = () => {
    const also = count ? ` and its ${count === 1 ? 'prompt' : `${count} prompts`}` : '';
    if (confirm(`Delete "${draft.title}"${also}? This can't be undone.`)) form.run(() => remove({ category: { id: draft.id } }), onCancel);
  };

  return html`<form class="stack" onSubmit=${submit}>
    <h1>${draft.id ? 'Edit category' : 'New category'}</h1>
    <label class="field">Name<input value=${values.title} maxlength="30" onInput=${type('title')} /></label>
    <label class="field">What the hot seat has to do<input value=${values.tagline} maxlength="50" placeholder="Sing it like an opera" onInput=${type('tagline')} /></label>
    ${draft.id
      ? html`<p>Played as: ${chosen.name}. ${chosen.howTo}</p>`
      : html`<div class="field" role="group" aria-label="How it's played">How it's played
          <div class="categories">${rules.map((r) => html`<button key=${r.id} type="button" aria-pressed=${r === chosen} onClick=${() => set('rules', r.id)}>
            <b>${r.name}</b><span>${r.howTo}</span>
          </button>`)}</div>
        </div>`}
    ${chosen?.answers && html`<div class="pair">
      <label class="field">Your yes button<input value=${values.yes} maxlength="10" placeholder="Bravo" onInput=${type('yes')} /></label>
      <label class="field">Your no button<input value=${values.no} maxlength="10" placeholder="Boo" onInput=${type('no')} /></label>
    </div>`}
    <${FormEnd} form=${form} onDelete=${draft.id && erase} />
  </form>`;
}

function SetForm({ draft, category, prompts, save, remove, onDone }) {
  const form = useForm({ draft, onCancel: onDone, onDone });
  const { values, set, type } = form;
  const submit = (event) => {
    event.preventDefault();
    form.run(() => save({ set: { ...values, items: values.items.split('\n') } }));
  };
  const erase = () => confirm("Delete these prompts? This can't be undone.") && form.run(() => remove({ set: { id: draft.id } }));

  return html`<form class="stack" onSubmit=${submit}>
    <h1>${draft.id ? 'Edit prompts' : 'Add prompts'}</h1>
    <p>${category.title}: ${category.tagline}</p>
    <div class="field" role="group" aria-label="Level">Level
      <div class="levels">${LEVELS.map((n) => html`<button key=${n} type="button" aria-pressed=${n === values.level} onClick=${() => set('level', n)}>${n}</button>`)}</div>
    </div>
    <label class="field">${prompts.title}<input value=${values.title} maxlength="60" onInput=${type('title')} /></label>
    ${prompts.spectrum && html`<div class="pair">
      <label class="field">1 means<input value=${values.low} maxlength="40" onInput=${type('low')} /></label>
      <label class="field">10 means<input value=${values.high} maxlength="40" onInput=${type('high')} /></label>
    </div>`}
    <label class="field">${prompts.items}, one per line
      <textarea rows="8" value=${values.items} onInput=${type('items')}></textarea>
    </label>
    <${FormEnd} form=${form} onDelete=${draft.id && erase} />
  </form>`;
}
