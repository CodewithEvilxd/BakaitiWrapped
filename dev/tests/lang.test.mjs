// Chats from phones set to other languages: WhatsApp's own notes, words and laughs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, groupNameFromFile } from '../../public/js/parser.js';
import { analyze } from '../../public/js/analyze.js';

const LRM = '‎';

test('Android in another language: a repeated <…> note is media, and a repeated <…> tail is an edit note', () => {
  const m = parse([
    '12/3/26, 9:15 p. m. - Ana: hola a todos',
    '12/3/26, 9:16 p. m. - Luis: <Multimedia omitido>',
    '12/3/26, 9:17 p. m. - Ana: <Multimedia omitido>',
    '12/3/26, 9:18 p. m. - Luis: nos vemos mañana <Se editó este mensaje.>',
    '12/3/26, 9:19 p. m. - Ana: vale <Se editó este mensaje.>',
    '12/3/26, 9:20 p. m. - Luis: <3 te quiero',
  ].join('\n'));
  assert.equal(m.length, 6);
  assert.deepEqual(m.map(x => x.media), [false, true, true, false, false, false]);
  assert.equal(m[3].tx, 'nos vemos mañana');
  assert.equal(m[4].tx, 'vale');
  assert.equal(new Date(m[0].t).getHours(), 21);
});

test('a one-off <…> a person typed stays a message', () => {
  const m = parse('12/03/26, 21:15 - Max: <wichtig>\n12/03/26, 21:16 - Lena: ok');
  assert.equal(m[0].media, false);
  assert.equal(m[0].tx, '<wichtig>');
});

test('iPhone in another language: marked lines from people are media, the group\'s own lines are dropped', () => {
  const m = parse([
    `[12/03/2026 21:15:03] Família: ${LRM}As mensagens e as chamadas são protegidas com a criptografia de ponta a ponta.`,
    `[12/03/2026 21:15:30] Família: ${LRM}Ana adicionou João`,
    '[12/03/2026 21:16:03] Ana: oi gente',
    `[12/03/2026 21:17:03] João: ${LRM}imagem ocultada`,
    '[12/03/2026 21:18:03] João: kkkkk',
  ].join('\n'));
  assert.deepEqual(m.map(x => x.who), ['Ana', 'João', 'João']);
  assert.deepEqual(m.map(x => x.media), [false, true, false]);
});

test('Hindi, Tamil and Bengali words keep their vowel signs, and filler words are left out', () => {
  const lines = [];
  for (let i = 0; i < 30; i++) lines.push(`12/03/26, ${10 + (i % 10)}:${String(10 + i).padStart(2, '0')} - ${i % 2 ? 'राहुल' : 'प्रिया'}: क्या हाल है दोस्त`);
  const S = analyze(parse(lines.join('\n')), 2026);
  const w = S.words.map(x => x[0]);
  assert.ok(w.includes('दोस्त') && w.includes('हाल'), w.join(' '));
  assert.ok(!w.includes('क्या') && !w.includes('है'), w.join(' '));
});

test('laughs in other languages count', () => {
  const lines = ['jajaja', 'kkkkk', 'wkwkwk', 'mdr', 'хахаха', 'ههههه'].map((t, i) => `12/03/26, 21:${10 + i} - Ana: ${t}`);
  lines.push('12/03/26, 21:30 - Luis: ok');
  const S = analyze(parse(lines.join('\n')), 2026);
  assert.equal(S.people.find(p => p.n === 'Ana').lol, 6);
  assert.equal(S.people.find(p => p.n === 'Luis').lol, 0);
});

test('known wordings: deleted messages in other languages, single media notes and edit notes', () => {
  const m = parse([
    '12/03/26, 21:15 - Ana: Se eliminó este mensaje.',
    '12/03/26, 21:16 - Ana: <Mídia oculta>',
    '12/03/26, 21:17 - Ana: até amanhã <Mensagem editada>',
    '12/03/26, 21:18 - Ana: Pesan ini dihapus',
    '12/03/26, 21:19 - Ana: oi',
  ].join('\n'));
  assert.deepEqual(m.map(x => [x.del, x.media]), [[true, false], [false, true], [false, false], [true, false], [false, false]]);
  assert.equal(m[2].tx, 'até amanhã');
});

test('Arabic and Hindi digits, Arabic AM/PM', () => {
  const ar = parse('١٢/٣/٢٦، ٩:١٥ م - سارة: مرحبا\n١٢/٣/٢٦، ٩:١٦ ص - علي: أهلا');
  assert.equal(ar.length, 2);
  // sorted by time: 9:16 AM comes before 9:15 PM
  assert.equal(new Date(ar[0].t).getHours(), 9);
  assert.equal(new Date(ar[1].t).getHours(), 21);
  assert.equal(new Date(ar[0].t).getMonth(), 2);
  const hi = parse('१२/०३/२६, २१:१५ - राहुल: नमस्ते');
  assert.equal(hi.length, 1);
  assert.equal(new Date(hi[0].t).getHours(), 21);
});

test('group name from export file names in other languages', () => {
  assert.equal(groupNameFromFile('Chat de WhatsApp con Familia.txt'), 'Familia');
  assert.equal(groupNameFromFile('Conversa do WhatsApp com Amigos (1).txt'), 'Amigos');
  assert.equal(groupNameFromFile('Kuzenler ile WhatsApp Sohbeti.txt'), 'Kuzenler');
  assert.equal(groupNameFromFile('WhatsApp Chat mit Oma.txt'), 'Oma');
  assert.equal(groupNameFromFile('Чат WhatsApp с Друзья.txt'), 'Друзья');
});

test('top words fold a plural into its singular when both are used', async () => {
  const { mergePlurals } = await import('../../public/js/analyze.js');
  assert.deepEqual(mergePlurals({ room: 5, rooms: 3, guys: 7, guy: 2, parties: 2, party: 4, boxes: 3, box: 1 }),
    { room: 8, guys: 9, party: 6, boxes: 4 });
  // Left alone: no singular in the chat, or a word that only looks plural.
  assert.deepEqual(mergePlurals({ rooms: 3, bus: 4, bu: 1, class: 2, clas: 1, news: 5, new: 9, this: 3, thi: 1 }),
    { rooms: 3, bus: 4, bu: 1, class: 2, clas: 1, news: 5, new: 9, this: 3, thi: 1 });
});
