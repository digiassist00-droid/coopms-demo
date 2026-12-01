// Keeps members' names out of anything sent to the AI provider: names are replaced by ID numbers (ID-017).
// The app shows the real name next to each ID again when it displays the answer.
const LETTER = "A-Za-zÀ-ÖØ-öø-ÿ";
const BEFORE = '(?<![' + LETTER + '0-9])', AFTER = '(?![' + LETTER + '0-9])';
// Words that are also people's names. A lone word like this is only treated as a name right after a name marker ("ni May", "for Joy").
const COMMON = new Set(('still may joy love grace hope faith rose angel mark will bill art sunny lucky happy baby boy girl jun june july april august rain sky dawn summer winter ' +
  'star gem pearl ruby jade amber lily iris daisy violet ivy olive heaven honey princess prince king queen duke baron junior senior major ' +
  'ang mga niya siya ako ikaw kami tayo sila ito iyon dito doon wala hindi opo mahal ligaya luz sol bato ' +
  'the and for you not but all can has had was are who how why loan loans coop osf yield weekly monthly basis member members admin total paid pay due date amount').split(' '));
const PARTICLE = new Set(['de', 'del', 'dela', 'la', 'las', 'los', 'jr', 'sr', 'ii', 'iii', 'iv', 'ng', 'mc', 'san', 'sta', 'sto', 'von', 'van', 'da', 'di', 'y']);
const MARKER = '(?:si|ni|kay|kina|sina|nina|for|to|of|by|from|with|member|account|kay\\s+na|si\\s+na)';
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function tokensOf(name) { return String(name || '').split(new RegExp('[^' + LETTER + "']+")).map((t) => t.replace(/^'+|'+$/g, '')).filter((t) => t.length >= 3 && !PARTICLE.has(t.toLowerCase())); }

function buildMasker(members) {
  const list = Object.keys(members || {}).map((id) => ({ id, name: String((members[id] && members[id].name) || '').trim() })).filter((m) => m.name);
  const byToken = new Map();
  list.forEach((m) => { m.tokens = tokensOf(m.name); new Set(m.tokens.map((t) => t.toLowerCase())).forEach((t) => { if (!byToken.has(t)) byToken.set(t, []); byToken.get(t).push(m.id); }); });
  const rules = [];
  // 1. whole names (spacing and the dot after an initial may vary), longest first
  list.slice().sort((a, b) => b.name.length - a.name.length).forEach((m) => {
    const words = m.name.split(/\s+/).map((w) => escRe(w.replace(/\.$/, '')) + '\\.?');
    if (words.length > 1) rules.push([new RegExp(BEFORE + words.join('\\s+') + AFTER, 'gi'), m.id]);
    if (m.tokens.length > 2) rules.push([new RegExp(BEFORE + escRe(m.tokens[0]) + '\\s+' + escRe(m.tokens[m.tokens.length - 1]) + AFTER, 'gi'), m.id]);   // "first last"
    if (words.length === 1 && m.tokens.length === 1 && !COMMON.has(m.tokens[0].toLowerCase())) rules.push([new RegExp(BEFORE + words[0] + AFTER, 'gi'), m.id]);
  });
  // 2. single words: a word only one member has becomes that member's ID; a word several members share becomes [ID-a/ID-b]
  Array.from(byToken.keys()).sort((a, b) => b.length - a.length).forEach((t) => {
    const ids = byToken.get(t), to = ids.length === 1 ? ids[0] : ids.length <= 6 ? '[' + ids.join('/') + ']' : null;
    if (!to) return;
    if (COMMON.has(t)) rules.push([new RegExp('(' + BEFORE + MARKER + '\\s+)' + escRe(t) + AFTER, 'gi'), '$1' + to]);
    else rules.push([new RegExp(BEFORE + escRe(t) + AFTER, 'gi'), to]);
  });
  return function mask(text) {
    let s = String(text == null ? '' : text);
    for (const [re, to] of rules) s = s.replace(re, to);
    return scrub(s);
  };
}

// Contact details have no business in a prompt either.
function scrub(text) {
  return String(text == null ? '' : text)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, '[email removed]')
    .replace(/(?<![0-9])(?:\+?63|0)[\s-]?9\d{2}[\s-]?\d{3}[\s-]?\d{4}(?![0-9])/g, '[phone removed]');
}

module.exports = { buildMasker, scrub, tokensOf };
