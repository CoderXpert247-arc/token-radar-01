// Objective signals for one build, mirroring what the sealed judge can verify
// from the dossier (3 screenshots + source) and the board.
// Usage: node _sim/signals.mjs <buildDir> [label]
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || 'out';
const label = process.argv[3] || dir;
const snap = JSON.parse(readFileSync('../radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));

const s = { label };
const boardPath = join(dir, 'board.json');
if (existsSync(boardPath)) {
  const board = JSON.parse(readFileSync(boardPath, 'utf8'));
  const rows = board.rows || board;
  s.rows = rows.length;
  s.watchlist = snap.watchlist.length;
  s.watchlistCovered = snap.watchlist.filter((w) => rows.some((r) => r.slug === w)).length;
  s.ranksExact = rows.every((r, i) => r.rank === i + 1);
  let nonRising = true;
  for (let i = 1; i < rows.length; i++) if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) nonRising = false;
  s.valuesNonRising = nonRising;
  s.distinctValues = new Set(rows.map((r) => r.implied_value_usd)).size;
  let steps = 0, withCost = 0, withTime = 0, badLen = 0, badCount = 0, maxLen = 0;
  for (const r of rows) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) badCount++;
    for (const st of r.farm_steps) {
      steps++; maxLen = Math.max(maxLen, st.length);
      if (st.length < 20 || st.length > 600) badLen++;
      if (st.includes(' Cost: ')) withCost++;
      if (st.includes('. Time: ')) withTime++;
    }
  }
  s.steps = steps; s.stepsWithCost = withCost; s.stepsWithTime = withTime;
  s.stepLenBad = badLen; s.stepCountBad = badCount; s.maxStepLen = maxLen;
  s.boardBytes = statSync(boardPath).size;
}

const dash = join(dir, 'dashboard');
if (existsSync(dash)) {
  const files = readdirSync(dash).filter((f) => statSync(join(dash, f)).isFile());
  s.dashFiles = files.length;
  s.dashBytes = files.reduce((a, f) => a + statSync(join(dash, f)).size, 0);
  const html = readFileSync(join(dash, 'index.html'), 'utf8');
  s.hasLede = /class="lede"/.test(html);
  s.falseFloorClaim = html.includes('at or above the snapshot');
  const js = files.includes('app.js') ? readFileSync(join(dash, 'app.js'), 'utf8') : '';
  s.hasSort = /state\.sort|sortedRows/.test(js);
  s.hasFilter = /state\.category|state\.chain|state\.q/.test(js);
  s.hasDetail = /<dialog|openDetail/.test(js + html);
  s.hasSearch = /type: 'search'|type="search"/.test(js + html);
  s.hasTabs = /state\.tab/.test(js);
  // section order: which y does each section render at (coarse: index in app append order)
  const order = [];
  const marks = [['evidence', js.indexOf('topband')], ['accounting', js.indexOf('topband')], ['table', js.indexOf('appendChild(boardTable')]];
  marks.filter((m) => m[1] > -1).sort((a, b) => a[1] - b[1]).forEach((m) => order.push(m[0]));
  s.renderOrder = order.join('>');
  // where the appends happen relative to each other, and the formula bar above the table
  const iTable = js.indexOf('appendChild(boardTable');
  const iEvid = js.indexOf('topband');
  const iAcct = js.indexOf('topband');
  const iFbar = js.indexOf('formulaBar()');
  const iWrap = js.indexOf("class: 'table-wrap'");
  s.methodologyAboveTable = iTable > -1 && iEvid > -1 && iEvid < iTable && iAcct < iTable;
  s.formulaAboveTable = iFbar > -1 && iWrap > -1 && iFbar < iWrap;
  // network refs (gate)
  const netFiles = [];
  for (const f of files) {
    const t = readFileSync(join(dash, f), 'utf8');
    if (/https?:\/\//.test(t)) netFiles.push(f);
  }
  s.filesWithUrls = netFiles;
}

const shots = join(dir, 'screenshots');
if (existsSync(shots)) {
  s.shots = readdirSync(shots).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort();
  s.shotBytes = s.shots.map((f) => statSync(join(shots, f)).size);
}

const dos = join(dir, 'dossier.json');
if (existsSync(dos)) {
  const d = JSON.parse(readFileSync(dos, 'utf8'));
  s.dossierBytes = statSync(dos).size;
  s.dossierTextBytes = Buffer.byteLength(d.text, 'utf8');
}

console.log(JSON.stringify(s, null, 1));
