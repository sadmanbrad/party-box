// Bits shared by all three views.
import { html } from './vendor/preact.js';

const COLORS = ['#ffc93c', '#ff7ab6', '#5fd3a4', '#6fc3ff', '#ff8a5c', '#b79bff', '#c9e265', '#f2efe6'];
const MOUTHS = [
  'M23 47q9 7 18 0', // smile
  'M25 45h14q-1 9-7 9t-7-9z', // grin
  'M24 49q4-5 8 0t8 0', // wobble
];

/** Every player is a box with a face. 8 colours x 3 faces = 24 distinct looks. */
export function Avatar({ look, size = '2.5em' }) {
  const color = COLORS[look % COLORS.length];
  return html`<svg class="avatar" viewBox="0 0 64 60" style=${{ width: size, height: size }} aria-hidden="true">
    <path d="M10 22 2 12h22l8 10 8-10h22l-8 10z" fill=${color} style="filter:brightness(.72)" />
    <rect x="10" y="22" width="44" height="36" fill=${color} />
    <circle cx="24" cy="37" r="4" fill="#15172b" /><circle cx="40" cy="37" r="4" fill="#15172b" />
    <path d=${MOUTHS[look % MOUTHS.length]} fill=${look % 3 === 1 ? '#15172b' : 'none'} stroke="#15172b" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>`;
}

/** Highest score first; equal scores share a rank. */
export function ranked(players) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return sorted.map((p) => ({ ...p, rank: sorted.findIndex((q) => q.score === p.score) + 1 }));
}

export const Status = ({ online, notice }) => html`
  ${!online && html`<div class="status offline" role="status">Reconnecting…</div>`}
  ${online && notice && html`<div class="status" role="alert">${notice}</div>`}`;

export const Spectrum = ({ prompt }) => html`<div class="spectrum">
  <span><b>1</b>${prompt.low}</span><i></i><span><b>10</b>${prompt.high}</span>
</div>`;

export const LevelPad = ({ value, onPick, label }) => html`<div class="level-pad" role="group" aria-label=${label}>
  ${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => html`
    <button key=${n} type="button" aria-pressed=${n === value} onClick=${() => onPick(n)}>${n}</button>`)}
</div>`;

export const plus = (n) => (n > 0 ? `+${n}` : `${n}`);
