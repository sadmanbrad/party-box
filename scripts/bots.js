// Fake players, for rehearsing on your own:
//   npm run bots -- ABCD            6 bots join room ABCD on your PC
//   npm run bots -- ABCD 10 https://box-party.example.workers.dev
// They write entries and guess when in the hot seat. Ctrl+C makes them leave.
const [code, count = '6', site = 'http://localhost:8787'] = process.argv.slice(2);
if (!/^[a-z]{4}$/i.test(code ?? '')) {
  console.error('Usage: npm run bots -- ROOMCODE [how many] [site address]');
  process.exit(1);
}

const NAMES = ['Ada', 'Bruno', 'Cleo', 'Dmitri', 'Esra', 'Fitz', 'Gus', 'Hana', 'Ines', 'Jonas', 'Kiki', 'Lars', 'Mo', 'Nadia', 'Otto', 'Pia', 'Quinn', 'Rosa', 'Sven', 'Tara'];
const ENTRIES = ['A single wet sock', 'Lamp that only screams', 'Pineapple', 'Glass hammer', 'Soup, but in a tube', 'Karaoke at 6 am', 'Left-handed carpet', 'Doorbell with opinions', 'A goose', 'Unsalted regret', 'Fork with one prong', 'Decaf'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const later = (fn) => setTimeout(fn, 500 + Math.random() * 2500);

for (const name of NAMES.slice(0, Number(count))) play(name);

function play(name) {
  const ws = new WebSocket(`${site.replace(/^http/, 'ws')}/api/ws?room=${code.toUpperCase()}`);
  const send = (msg) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg));
  let handled = null; // the last thing this bot reacted to

  ws.onopen = () => send({ t: 'hello', role: 'player', token: `bot-${code.toUpperCase()}-${name}`.padEnd(16, '-'), name });
  ws.onclose = ({ code: reason }) => {
    if (reason === 4003 || reason === 4004) return; // kicked, or no such room
    console.log(`${name} lost the connection, retrying`);
    setTimeout(() => play(name), 2000);
  };
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.t === 'error') return console.log(`${name}: ${msg.message}`);
    const { round, you, roundNo } = msg.state;
    const task = round && `${roundNo}/${round.stage}/${round.current?.id ?? ''}`;
    if (!task || task === handled) return;
    handled = task;
    if (round.stage === 'submit' && round.submitters.includes(you)) later(() => send({ t: 'submit', text: pick(ENTRIES) }));
    if (round.current && round.hotSeat === you) later(() => send({ t: 'guess', entryId: round.current.id, level: 1 + Math.floor(Math.random() * 10) }));
  };
}
