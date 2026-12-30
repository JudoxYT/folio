// Voegt de Mac-updatebestanden (latest-mac.yml) van de Apple-chip- en de Intel-build samen.
// Elke Mac-build uploadt zijn eigen latest-mac.yml met alleen zijn eigen .dmg erin; de laatste overschrijft
// de eerste. Folio kiest bij bijwerken de .dmg voor zijn eigen chip uit "files", dus beide moeten erin staan.
//
// Gebruik: node merge-mac-yml.mjs <uitvoer> <invoer> [<invoer> ...]
// Ontbrekende of lege invoer wordt overgeslagen. Alleen bestanden van de nieuwste versie tellen mee.
import fs from 'node:fs';

const [out, ...inputs] = process.argv.slice(2);
if (!out || !inputs.length) {
  console.error('Gebruik: node merge-mac-yml.mjs <uitvoer> <invoer> [<invoer> ...]');
  process.exit(2);
}

const unq = (v) => v.trim().replace(/^'(.*)'$/, '$1').replace(/^"(.*)"$/, '$1');

/** Leest het eenvoudige YAML dat electron-builder schrijft. */
function parse(text) {
  const doc = { files: [] };
  let cur = null;
  let inFiles = false;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let m;
    if ((m = line.match(/^(\w+):\s*(.*)$/))) {
      inFiles = m[1] === 'files';
      cur = null;
      if (!inFiles) doc[m[1]] = unq(m[2]);
    } else if (inFiles && (m = line.match(/^\s*-\s*(\w+):\s*(.*)$/))) {
      cur = { [m[1]]: unq(m[2]) };
      doc.files.push(cur);
    } else if (inFiles && cur && (m = line.match(/^\s+(\w+):\s*(.*)$/))) {
      cur[m[1]] = unq(m[2]);
    }
  }
  return doc;
}

const newer = (a, b) => {
  const pa = String(a).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
};

const docs = inputs
  .filter((f) => fs.existsSync(f) && fs.statSync(f).size > 0)
  .map((f) => parse(fs.readFileSync(f, 'utf8')))
  .filter((d) => d.version && d.files.length);
if (!docs.length) {
  console.log('Geen Mac-updatebestanden gevonden; niets samen te voegen.');
  process.exit(0);
}

const version = docs.reduce((v, d) => (newer(d.version, v) ? d.version : v), docs[0].version);
const byUrl = new Map();
let releaseDate = '';
for (const d of docs.filter((x) => x.version === version)) {
  for (const f of d.files) if (f.url) byUrl.set(f.url, f);
  if (d.releaseDate && d.releaseDate > releaseDate) releaseDate = d.releaseDate;
}
// Vaste volgorde: Apple-chip eerst, dan Intel, dan de rest.
const rank = (u) => (/-arm64\./.test(u) ? 0 : /-x64\./.test(u) ? 1 : 2);
const files = [...byUrl.values()].sort((a, b) => rank(a.url) - rank(b.url) || a.url.localeCompare(b.url));
const main = files[0];

const lines = [`version: ${version}`, 'files:'];
for (const f of files) {
  lines.push(`  - url: ${f.url}`);
  for (const [k, v] of Object.entries(f)) if (k !== 'url') lines.push(`    ${k}: ${v}`);
}
lines.push(`path: ${main.url}`);
if (main.sha512) lines.push(`sha512: ${main.sha512}`);
if (releaseDate) lines.push(`releaseDate: '${releaseDate}'`);
fs.writeFileSync(out, lines.join('\n') + '\n');
console.log(`latest-mac.yml ${version}: ${files.map((f) => f.url).join(', ')}`);
