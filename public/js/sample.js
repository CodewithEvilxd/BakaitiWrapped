// Made-up sample chats, written in Android export format so they run through the real parser.
// Every group, name and message here is invented.

const p2 = n => String(n).padStart(2, '0');
const line = (t, who, txt) => { const d = new Date(t); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}, ${p2(d.getHours())}:${p2(d.getMinutes())} - ${who ? who + ': ' : ''}${txt}`; };

export function makeChat(cfg, year) {
  let s = cfg.seed;
  const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const pickW = (arr, f) => { let t = 0; for (const a of arr) t += f(a); let x = r() * t; for (const a of arr) { x -= f(a); if (x <= 0) return a; } return arr[arr.length - 1]; };
  const M = cfg.members, P = cfg.phrases, X = cfg.extras || ['😂', '😂😂', '🙏', '❤️', '👀'];
  const HW = cfg.hours.map((w, i) => ({ w, i }));
  const out = [];
  const begin = new Date(year - 1, 8, 1, 10, 2).getTime();
  out.push(line(begin, '', 'Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them. Tap to learn more.'));
  out.push(line(begin, '', `${M[0].n} created group "${cfg.group}"`));
  const end = new Date(year, 11, 5);
  for (const d = new Date(year - 1, 8, 1); d <= end; d.setDate(d.getDate() + 1)) {
    const k = `${d.getMonth() + 1}-${d.getDate()}`, thisYear = d.getFullYear() === year;
    const dow = d.getDay(), weekend = dow === 0 || dow === 6;
    let n = Math.floor(r() * (cfg.rate * (weekend ? cfg.weekend : 1)) + .25);
    if (thisYear && cfg.spikes && cfg.spikes[k]) n += cfg.spikes[k];
    for (let i = 0; i < n; i++) {
      const h = pickW(HW, o => o.w).i;
      let t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, Math.floor(r() * 60), Math.floor(r() * 60)).getTime();
      const len = 5 + Math.floor(r() * r() * cfg.len);
      let who = pickW(M, m => m.st), prev = null;
      for (let j = 0; j < len; j++) {
        if (j) {
          let nx = pickW(M, m => m.w);
          if (nx === who && r() < .55) nx = pickW(M, m => m.w);
          prev = who; who = nx;
          t += 1000 * (who === prev ? 2 + r() * 25 : who.rep * (.25 + r() * 1.5));
        }
        let txt;
        if (r() < who.med) txt = '<Media omitted>';
        else if (r() < who.del) txt = 'This message was deleted';
        else {
          txt = P[Math.floor(r() * P.length)];
          if (r() < .35) txt += ' ' + who.emo.repeat(1 + Math.floor(r() * 3));
          else if (r() < .12) txt += ' ' + X[Math.floor(r() * X.length)];
        }
        out.push(line(t, who.n, txt));
      }
    }
  }
  return out.join('\n');
}

const NIGHT = [6, 4.5, 2.5, 1, .4, .2, .2, .5, 1, 1.5, 2, 2, 3, 3, 2, 2, 2, 2.5, 3, 3.5, 4.5, 5.5, 6.5, 7];
const LATE = [8, 8, 6, 3, 1, .2, .1, .2, .5, 1, 1.5, 2, 2.5, 2.5, 2, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8];
const MORNING = [.1, .05, 0, 0, 0, .5, 4, 8, 7, 5, 3, 2, 2.5, 2, 1.5, 1.5, 2, 2.5, 3.5, 4, 3.5, 2.5, 1, .3];
const OFFICE = [0, 0, 0, 0, 0, 0, 0, .2, .8, 2.5, 4, 4.5, 5, 4, 4.5, 6, 8, 6, 3, 1, .5, .3, .1, 0];
const EVENING = [.5, .2, 0, 0, 0, 0, .3, 1, 1.5, 1.5, 1.5, 1.5, 2, 2, 2, 2, 2.5, 3.5, 5, 7, 8, 7, 4, 2];

export const GROUPS = {
  goa: {
    group: 'Goa Gang 🏖️', seed: 42, rate: 1.5, weekend: 1.6, len: 45, hours: NIGHT,
    spikes: { '10-16': 5, '10-17': 14, '10-18': 5, '10-19': 5, '3-4': 4 },
    phrases: ['bro what', 'bro what', 'bro what', 'kal ka plan kya hai', 'who is up', 'coming in 5', 'send pics', 'Goa when??', 'Goa when??', 'lmao', 'same', 'ok', 'nahi yaar', 'chal theek hai', 'kaun aa raha hai', 'this is so true', 'plan cancel?', 'bhai sach mein', 'night out saturday?', 'haha', 'done', 'on my way', 'wait what', "I can't", 'literally me', 'who is ordering food', 'dinner at 9?', 'send the location', 'sorry was asleep', 'pakka?', "let's go", 'are we still on?', 'no way'],
    members: [
      { n: 'Rahul Mehta', w: 31, rep: 50, st: 1, emo: '💀', med: .05, del: .035 },
      { n: 'Priya Shah', w: 22, rep: 20, st: 1.2, emo: '😭', med: .07, del: .004 },
      { n: 'Sneha Iyer', w: 17, rep: 75, st: 3.4, emo: '✨', med: .09, del: .004 },
      { n: 'Kabir Singh', w: 14, rep: 430, st: .6, emo: '🔥', med: .06, del: .004 },
      { n: 'Meera Nair', w: 13, rep: 95, st: .8, emo: '🥲', med: .3, del: .006 },
      { n: 'Ankit Rao', w: .14, rep: 900, st: .02, emo: '👍', med: 0, del: 0 }],
  },
  hostel: {
    group: 'Hostel 4B 🛏️', seed: 7, rate: 2.4, weekend: 1.2, len: 50, hours: LATE,
    spikes: { '4-20': 8, '4-21': 8, '11-24': 10, '11-25': 6 },
    phrases: ['maggi?', 'maggi?', 'who has notes', 'proxy laga de', 'attendance kitna hai', 'bro exam kal hai??', 'canteen chal', 'wifi gaya phir se', 'lmao', 'bro what', 'sleep is for the weak', 'assignment bhej', 'kaun jaag raha hai', 'ded', 'room 12 mein aaja', 'ordering pizza, who is in', 'warden aa raha hai', 'bhai light gayi', 'gg', 'chalo cricket', 'kal 8 baje class hai'],
    members: [
      { n: 'Arjun', w: 40, rep: 25, st: 1.5, emo: '💀', med: .04, del: .01 },
      { n: 'Dev', w: 18, rep: 45, st: 1, emo: '😭', med: .06, del: .005 },
      { n: 'Kunal', w: 15, rep: 60, st: 2.5, emo: '🤡', med: .12, del: .02 },
      { n: 'Ishaan', w: 12, rep: 90, st: .8, emo: '😴', med: .05, del: .005 },
      { n: 'Yash', w: 10, rep: 140, st: .6, emo: '🔥', med: .08, del: .004 },
      { n: 'Tanmay', w: 6, rep: 300, st: .3, emo: '🙃', med: .03, del: .002 },
      { n: 'Rohan', w: .3, rep: 1200, st: .02, emo: '👍', med: 0, del: 0 }],
  },
  family: {
    group: 'Sharma Parivar 🏡', seed: 99, rate: 1.6, weekend: 1.3, len: 22, hours: MORNING,
    spikes: { '11-8': 6, '8-15': 4, '3-14': 5 },
    phrases: ['Good morning', 'Good morning', 'Good morning', 'khana kha liya?', 'Happy birthday beta', 'call karo', 'reached?', 'Forwarded as received', 'very nice', 'beta kab aa rahe ho', 'ok', 'take care', 'weather is very nice today', 'send photos', 'who is coming for Diwali', 'thank you all', 'so sweet', 'proud of you'],
    extras: ['🙏', '🌸', '❤️', '🎂', '🌞'],
    members: [
      { n: 'Mummy', w: 34, rep: 35, st: 3, emo: '🙏', med: .12, del: .01 },
      { n: 'Papa', w: 16, rep: 300, st: 1, emo: '👍', med: .1, del: .002 },
      { n: 'Nani', w: 18, rep: 200, st: 2, emo: '🌸', med: .45, del: .002 },
      { n: 'Riya', w: 14, rep: 60, st: .6, emo: '😂', med: .06, del: .02 },
      { n: 'Aarav', w: 10, rep: 600, st: .3, emo: '😅', med: .03, del: .01 },
      { n: 'Chachu', w: .25, rep: 2400, st: .02, emo: '👍', med: 0, del: 0 }],
  },
  office: {
    group: 'Office Chai ☕', seed: 314, rate: 2.6, weekend: .08, len: 30, hours: OFFICE,
    spikes: { '6-30': 8, '9-12': 6, '12-1': 3 },
    phrases: ['chai?', 'chai?', 'chai?', 'standup in 5', 'who broke prod', 'lunch?', 'pushing now', 'meeting moved', 'done', 'can we take this offline', 'friday plan?', 'on a call', 'pls review', 'ship it', 'this could have been an email', 'brb', 'same', 'lol', 'ok'],
    extras: ['☕', '😂', '🙏', '👀'],
    members: [
      { n: 'Neha Kapoor', w: 30, rep: 30, st: 1.4, emo: '☕', med: .05, del: .004 },
      { n: 'Vikram Joshi', w: 22, rep: 55, st: 1, emo: '😅', med: .05, del: .02 },
      { n: 'Sana Ali', w: 20, rep: 18, st: 2.6, emo: '✨', med: .04, del: .004 },
      { n: 'Rohit Das', w: 18, rep: 120, st: .7, emo: '🫠', med: .06, del: .004 },
      { n: 'Anil Sir', w: 2, rep: 1800, st: .3, emo: '👍', med: .02, del: 0 }],
  },
  football: {
    group: 'Sunday Football ⚽', seed: 2024, rate: 1.1, weekend: 2.4, len: 28, hours: EVENING,
    spikes: { '7-14': 8, '12-1': 5 },
    phrases: ["who's in sunday?", "who's in sunday?", 'in', 'in', 'out', 'need 2 more', 'turf booked', 'bring bibs', 'gg', 'who scored that', 'rain check?', 'running late', 'same teams?', 'pay the turf guy', 'ankle still dead', 'rematch?'],
    extras: ['⚽', '🔥', '😂', '💪'],
    members: [
      { n: 'Leo Fernandes', w: 26, rep: 40, st: 3, emo: '⚽', med: .08, del: .004 },
      { n: 'Aditya', w: 20, rep: 70, st: 1, emo: '🔥', med: .05, del: .004 },
      { n: 'Fahad', w: 16, rep: 50, st: .8, emo: '💪', med: .06, del: .01 },
      { n: 'Joel', w: 14, rep: 160, st: .6, emo: '😂', med: .12, del: .004 },
      { n: 'Sam', w: 12, rep: 220, st: .4, emo: '🥲', med: .05, del: .03 },
      { n: 'Nikhil', w: 9, rep: 400, st: .3, emo: '🙌', med: .04, del: .004 }],
  },
};

// ---- Regional versions of the samples ----
// Visitors see sample groups with names from their part of the world (picked from the device's
// time zone, see region.js). The chat patterns stay the same; names, group names and phrases change.
// 'in' (South Asia) is the set above. Names are invented and chosen to be common, not famous.
const EN = {
  goa: ['bro what', 'bro what', 'bro what', "what's the plan tomorrow", 'who is up', 'coming in 5', 'send pics', 'beach trip when??', 'beach trip when??', 'lmao', 'same', 'ok', 'nah', 'fine, deal', 'who is coming', 'this is so true', 'plan cancelled?', 'for real?', 'night out saturday?', 'haha', 'done', 'on my way', 'wait what', "I can't", 'literally me', 'who is ordering food', 'dinner at 9?', 'send the location', 'sorry was asleep', 'promise?', "let's go", 'are we still on?', 'no way'],
  hostel: ['pizza?', 'pizza?', 'who has notes', 'sign me in for class', 'how bad is my attendance', 'bro exam is tomorrow??', 'dining hall?', 'wifi is down again', 'lmao', 'bro what', 'sleep is for the weak', 'send the assignment', 'who is awake', 'ded', 'come to room 12', 'ordering pizza, who is in', 'RA is coming', 'power is out', 'gg', 'basketball?', '8 am class tomorrow'],
  family: ['Good morning', 'Good morning', 'Good morning', 'did you eat?', 'Happy birthday dear', 'call me', 'reached?', 'Forwarded as received', 'very nice', 'when are you coming home', 'ok', 'take care', 'weather is very nice today', 'send photos', 'who is coming for the holidays', 'thank you all', 'so sweet', 'proud of you', 'God bless'],
  office: ['coffee?', 'coffee?', 'coffee?', 'standup in 5', 'who broke prod', 'lunch?', 'pushing now', 'meeting moved', 'done', 'can we take this offline', 'friday plan?', 'on a call', 'pls review', 'ship it', 'this could have been an email', 'brb', 'same', 'lol', 'ok'],
  football: ["who's in sunday?", "who's in sunday?", 'in', 'in', 'out', 'need 2 more', 'pitch booked', 'bring bibs', 'gg', 'who scored that', 'rain check?', 'running late', 'same teams?', 'who has the ball', 'ankle still dead', 'rematch?'],
};
const R = (groups, names, extra = {}, phrases = {}) => ({ groups, names, extra, phrases });
export const REGIONS = {
  us: R(['Cabo Crew 🏖️', 'Dorm 4B 🛏️', 'The Millers 🏡', 'Office Coffee ☕', 'Sunday Soccer ⚽'], {
    goa: ['Jake Miller', 'Maya Johnson', 'Chloe Kim', 'Marcus Brown', 'Sofia Martinez', 'Ethan Clark'],
    hostel: ['Tyler', 'Jordan', 'Kevin', 'Malik', 'Ryan', 'Noah', 'Ben'],
    family: ['Mom', 'Dad', 'Grandma', 'Emma', 'Liam', 'Uncle Joe'],
    office: ['Sarah Collins', 'David Park', 'Aisha Patel', 'Chris Walker', 'Greg (Manager)'],
    football: ['Leo Rossi', 'Danny', 'Carlos', 'Jamal', 'Sam', 'Nate'] }, { football: ['soccer, not football', 'field booked'] }),
  eu: R(['Ibiza Crew 🏖️', 'Flat 4B 🛏️', 'Family Chat 🏡', 'Office Coffee ☕', 'Sunday Football ⚽'], {
    goa: ['Tom Becker', 'Sofia Rossi', 'Emma Laurent', 'Lucas Müller', 'Ana Silva', 'Jonas Berg'],
    hostel: ['Luca', 'Max', 'Hugo', 'Finn', 'Mateo', 'Oscar', 'Elias'],
    family: ['Mum', 'Dad', 'Gran', 'Lily', 'Oliver', 'Uncle Pete'],
    office: ['Hannah Weber', 'Pierre Dubois', 'Elena Costa', 'Mark Jansen', 'Mr. Schmidt'],
    football: ['Leo Fischer', 'Marco', 'Kai', 'Theo', 'Sam', 'Niko'] }, { goa: ['ciao', 'merci'], family: ['cheers love'] }),
  latam: R(['Viaje a Cancún 🏖️', 'Depto 4B 🛏️', 'Familia García 🏡', 'Cafecito ☕', 'Fútbol del Domingo ⚽'], {
    goa: ['Mateo López', 'Valentina Ruiz', 'Camila Torres', 'Diego Ramírez', 'Lucía Gómez', 'Andrés Rojas'],
    hostel: ['Santi', 'Nico', 'Juanpa', 'Tomás', 'Benja', 'Gabo', 'Rodrigo'],
    family: ['Mamá', 'Papá', 'Abuela', 'Sofi', 'Martín', 'Tío Carlos'],
    office: ['Daniela Castro', 'Javier Morales', 'Paula Vargas', 'Ricardo Silva', 'Don Jorge'],
    football: ['Leo Fernández', 'Pablo', 'Rafa', 'Joaquín', 'Sergio', 'Nacho'] },
    { goa: ['jajaja', 'vamos!', '¿quién viene?', 'dale'], hostel: ['jajaja', 'dale'], family: ['Buenos días', 'Buenos días', 'bendiciones'], office: ['dale', 'jajaja'], football: ['vamos!', 'golazo'] }),
  me: R(['Dubai Weekend 🏖️', 'Dorm 4B 🛏️', 'Family Group 🏡', 'Office Karak ☕', 'Friday Football ⚽'], {
    goa: ['Omar Haddad', 'Layla Hassan', 'Noor Khalil', 'Yusuf Amin', 'Sara Nasser', 'Karim Saleh'],
    hostel: ['Ahmed', 'Khalid', 'Faisal', 'Hamza', 'Ali', 'Tariq', 'Rami'],
    family: ['Mama', 'Baba', 'Teta', 'Lina', 'Adam', 'Uncle Samir'],
    office: ['Reem Al Mansoori', 'Hassan Aziz', 'Dana Khoury', 'Majed Saeed', 'Mr. Nabil'],
    football: ['Ziad Farah', 'Malik', 'Omar', 'Bilal', 'Sami', 'Nabil'] },
    { goa: ['yalla', 'yalla', 'habibi', 'wallah'], hostel: ['yalla', 'wallah'], family: ['Sabah al khair', 'mashallah', 'inshallah'], office: ['karak?', 'yalla'], football: ['yalla', "who's in friday?"] },
    { football: EN.football.map(p => p.replace('sunday', 'friday')) }),
  af: R(['Zanzibar Trip 🏖️', 'Hostel 4B 🛏️', 'Family Group 🏡', 'Office Tea ☕', 'Sunday Football ⚽'], {
    goa: ['Tunde Adeyemi', 'Amara Okafor', 'Zanele Dlamini', 'Kwame Mensah', 'Wanjiru Kamau', 'Chidi Eze'],
    hostel: ['Sipho', 'Kofi', 'Emeka', 'Brian', 'Tendai', 'Musa', 'Ola'],
    family: ['Mum', 'Dad', 'Grandma', 'Ada', 'Tobi', 'Uncle Femi'],
    office: ['Ngozi Bello', 'Thabo Nkosi', 'Fatou Diallo', 'Peter Otieno', 'Mr. Okonkwo'],
    football: ['Samuel Mwangi', 'Yaw', 'Ibrahim', 'Lebo', 'Sam', 'Jide'] },
    { goa: ['we move', 'no wahala', 'eish'], hostel: ['abeg', 'eish'], family: ['God is good', 'amen'], office: ['tea?', 'no wahala'] }),
  asia: R(['Bali Trip 🏖️', 'Dorm 4B 🛏️', 'Family Group 🏡', 'Office Coffee ☕', 'Sunday Football ⚽'], {
    goa: ['Wei Chen', 'Mei Lin', 'Yuna Park', 'Kenji Sato', 'Minh Tran', 'Arif Rahman'],
    hostel: ['Jun', 'Hiro', 'Daniel', 'Kai', 'Ming', 'Ravi', 'Ken'],
    family: ['Mom', 'Dad', 'Grandma', 'Hana', 'Ethan', 'Uncle Lee'],
    office: ['Grace Tan', 'Kevin Wong', 'Siti Aisyah', 'Ryan Lim', 'Mr. Lee'],
    football: ['Leo Santos', 'Jun', 'Hafiz', 'Tom', 'Sam', 'Kenta'] },
    { goa: ['ok lah', 'haha'], hostel: ['ok lah', 'jiayou'], family: ['eat already?'], office: ['ok lah', 'kopi?'] }),
};
export const REGION_NAMES = { in: 'South Asia', us: 'North America & Oceania', eu: 'Europe', latam: 'Latin America', me: 'Middle East & North Africa', af: 'Africa', asia: 'East & Southeast Asia' };

// The five sample groups, in the visitor's region.
export function groupsFor(region = 'in') {
  const r = REGIONS[region];
  if (!r) return GROUPS;
  const out = {};
  Object.keys(GROUPS).forEach((k, i) => {
    const g = GROUPS[k];
    out[k] = { ...g, group: r.groups[i], phrases: [...(r.phrases[k] || EN[k]), ...(r.extra[k] || [])],
      extras: k === 'office' ? ['☕', '😂', '🙏', '👀'] : g.extras,
      members: g.members.map((m, j) => ({ ...m, n: r.names[k][j] || m.n })) };
  });
  return out;
}
