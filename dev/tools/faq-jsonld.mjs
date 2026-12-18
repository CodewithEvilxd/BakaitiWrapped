// Keeps the FAQ that search engines read (the FAQPage in index.html's JSON-LD) identical to the
// FAQ visitors see. Search engines treat FAQ data that isn't on the page as misleading markup,
// so the structured copy is rebuilt from the visible <details> list on every release.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', mdash: '—', ndash: '–' };
const text = h => h.replace(/<[^>]+>/g, '')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)
  .replace(/\s+/g, ' ').trim();

// The questions and answers visitors can see, in page order.
export function visibleFaq(html) {
  const i = html.indexOf('id="faq"');
  if (i < 0) return [];
  const sec = html.slice(i, html.indexOf('</section>', i));
  return [...sec.matchAll(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map(m => ({ q: text(m[1]), a: text(m[2]) }));
}

const LD = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;

// The questions and answers in the structured data.
export function structuredFaq(html) {
  const m = html.match(LD); if (!m) return [];
  const faq = (JSON.parse(m[2])['@graph'] || []).find(x => x['@type'] === 'FAQPage');
  return faq ? faq.mainEntity.map(q => ({ q: q.name, a: q.acceptedAnswer.text })) : [];
}

// index.html with the structured FAQ rebuilt from the visible one.
export function syncFaq(html) {
  const m = html.match(LD); if (!m) return html;
  const data = JSON.parse(m[2]);
  const faq = (data['@graph'] || []).find(x => x['@type'] === 'FAQPage');
  if (!faq) return html;
  faq.mainEntity = visibleFaq(html).map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }));
  return html.replace(LD, (_, a, __, c) => a + JSON.stringify(data) + c);
}
