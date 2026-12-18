// BakaitiWrapped roast bank. Every key has English lines and Hinglish lines (key + 'H').
// Hinglish lines only trigger in Hinglish chats (S.hi in analyze.js).
// Tone rule: tease the habit, crown the person. {n} is replaced with the member's name.
export const ROASTS = {
  intro: [
    'This chat works harder than a startup.',
    'Somebody check the group screen-time bill.',
    'Phone at 3%. Group chat still thriving.',
    'Imagine putting this hustle into a real job.',
    'Full-time friendship, part-time sleep.',
    'HR has requested the transcript (politely).',
    'Every phone here knows this ping sound by heart.',
    'Pure, unfiltered group chemistry all year.',
  ],
  introH: [
    'Kaam-dhandha chhod ke sab yahin base hain.',
    'Internet recharge ka poora hisaab yahin nikla.',
    'Yeh chat kabhi mute hone ka naam nahi leti.',
    'Itna content toh TV channels bhi nahi banate.',
  ],

  talker: [
    '{n} is the main server keeping this chat online.',
    '{n} treats this chat like a 24/7 live podcast.',
    'Somebody sponsor {n} a mechanical keyboard.',
    '{n} does not text; {n} delivers breaking news.',
    '{n} carries the conversation solo whenever needed.',
    'Without {n}, this notification bar would be quiet.',
    "{n}'s thumbs deserve an annual bonus.",
    'Basically {n} hosting a talk show with special guests.',
  ],
  talkerH: [
    '{n} ke bina is group mein sannaata chha jaaye.',
    '{n} ka keyboard kabhi thanda nahi padta.',
    '{n} akele hi poora entertainment sambhalte hain.',
    '{n} ke messages hi is chat ki dhadkan hain.',
  ],

  ghost: [
    'Reads every line. Drops one classic when it counts.',
    'Zero noise, maximum impact whenever {n} speaks.',
    '{n} has unlocked elite inner peace.',
    'Speaks rarely, yet steals the whole thread.',
    'Reads the entire drama silently, smiles, moves on.',
    '{n} waits for the perfect opening—and lands it.',
    'Quiet presence, unforgettable timing.',
    'Somewhere out there, {n} just liked a message and dipped.',
    '{n} treats every message like a limited-edition drop.',
    'Silent VIP of the whole chat.',
  ],
  ghostH: [
    'Padhta sab kuch hai, par bolta sirf climax pe hai.',
    '{n} ka ek message poore mahine ke barabar hota hai.',
    '{n} aaye, punchline maari, aur gayab.',
    'Kam bolte hain, par jab bolte hain toh chha jaate hain.',
  ],

  night: [
    'Bedtime is treated as a mild suggestion here.',
    'Your circadian rhythm filed a formal complaint.',
    'Best conversations start right after midnight.',
    '3 AM ideas, delivered live in HD.',
    'Even street owls check in to see what you guys are saying.',
    'Brightness at 1%, entertainment at 100%.',
    'Tomorrow-you will wake up and scroll through all of it.',
  ],
  nightH: [
    'Neend ka toh is group mein koi concept hi nahi hai.',
    'Raat ke 3 baje bhi full mehfil jami rehti hai.',
  ],

  morning: [
    'Up before sunrise, typing away.',
    'Morning energy that scares regular sleepers.',
    'Tea in one hand, keyboard in the other.',
    'Fresh sunrise, fresh opinions.',
    'Clock strikes 7 AM and this chat clocks in.',
  ],
  morningH: [
    'Subah-subah itni tez battery kahan se aati hai?',
    'Suraj se pehle yeh group jaag jaata hai.',
  ],

  afternoon: [
    'Peak work hours, zero actual work.',
    'Productivity: optional. Group banter: mandatory.',
    'Look busy—the chat is popping off.',
    'A lunch break that stretched till evening.',
    'Meetings on mute, banter on blast.',
  ],
  afternoonH: [
    'Office aur class dono ka break yahin banta hai.',
    'Kaam ke beech mein full Bakaiti mode on.',
  ],

  evening: [
    'Prime-time tea and evening drama.',
    'Chai, snacks, and nonstop commentary.',
    'Better storyline than any prime-time show.',
    'Sunset hits and the notifications start flying.',
    'Logged off work, logged straight into chaos.',
  ],
  eveningH: [
    'Shaam ki chai aur group ki gup-shup, perfect combo.',
    'Har shaam yahan naya episode release hota hai.',
  ],

  fast: [
    'Phone practically superglued to their palm.',
    'Replies before the notification banner finishes sliding.',
    'Already typing while you are still thinking.',
    'Never makes anybody wait on two grey ticks.',
    'Speed-run champion of the notification bar.',
  ],
  fastH: [
    'Message bhejne se pehle hi reply ready rehta hai.',
    'Reply speed mein toh rocket bhi peeche chhoot jaaye.',
  ],

  slow: [
    'Replies arrive via scenic route.',
    'Takes a business quarter to draft one "haha".',
    'Always fashionably late, always worth the wait.',
    'Reading at 2 PM, replying next Tuesday.',
    'Replies are slow-cooked for extra flavour.',
  ],
  slowH: [
    'Padh ke aaram se agle mahine reply denge.',
    'Inka reply aana kisi festival se kam nahi.',
  ],

  revival: [
    'Certified group-chat defibrillator.',
    'Refuses to let the vibe fade out.',
    'Drops one "yo" and wakes up the whole squad.',
    'Official emergency spark plug of this chat.',
    'Turns quiet days into 200-message threads.',
    'Saves every slow week single-handedly.',
    'The human alarm clock for this chat.',
    'Always brings the room back to life.',
  ],
  revivalH: [
    'Inke ek message se poora group wapas active ho jaata hai.',
    'Chat ki battery charge karne ki zimmedari inki hai.',
  ],

  words: [
    'You guys have officially trademarked this phrase.',
    'Top vocabulary, questionable restraint.',
    'Your keyboards basically auto-suggest this now.',
    'Same catchphrases, fresh drama every day.',
    'Oxford Dictionary is taking notes.',
    'Peak inside-joke vocabulary right here.',
  ],
  wordsH: [
    'Yehi shabd is group ki asli pehchaan ban chuke hain.',
    'Keyboard bhi ab yehi words pehle suggest karta hai.',
  ],

  media: [
    'Single-handedly eating up everyone’s phone storage.',
    'Cloud storage full? Send the invoice here.',
    'Speaks fluently in screenshots and reels.',
    '90% of your phone gallery came from this person.',
    'The official meme courier of the chat.',
  ],
  mediaH: [
    'Phone ki storage bharne ka poora credit inhe jaata hai.',
    'Har viral reel aur photo sabse pehle yahin aati hai.',
  ],

  deleted: [
    'Perfectionism in every single keystroke.',
    'Thought twice, edited cleanly, kept it classy.',
    'Second drafts only—standards stay high.',
    'Typo spotted, fixed in 0.4 seconds.',
    'Curating the chat history like a museum.',
  ],
  deletedH: [
    'Pehle sochte hain, phir likhte hain, phir edit karte hain.',
    'Har message ekdum polished final draft hota hai.',
  ],

  clean: [
    'Zero deleted texts. Bold confidence.',
    'Not a single backspace moment. Pure bravery.',
    'Every typo proudly preserved in history.',
    'Sends once, stands by it forever.',
  ],
  cleanH: [
    'Ek bhi message delete nahi? Kamaal ka confidence hai.',
  ],

  bigday: [
    'What exactly went down on this day?',
    'Either a huge announcement or peak chaos.',
    'Somebody said "quick update" and broke the counter.',
    'Zero real-world work happened on this date.',
    'One spark turned into an all-day marathon.',
    'History books will study this 24-hour stretch.',
  ],
  bigdayH: [
    'Us din aisa kya toofan aaya tha? Sach batao.',
    'Ek chhoti si baat aur poora din non-stop bakaiti.',
    'Us din kisi ne bhi kaam ko haath nahi lagaya.',
  ],

  emoji: [
    'This single emoji carried half the emotional load.',
    'Used so often it deserves royalty cheques.',
    'Says everything without typing a single letter.',
    'Official reaction button of the whole year.',
  ],
  emojiH: [
    'Is emoji ko ab salary milni shuru ho jaani chahiye.',
    'Poore saal keyboard ka sabse busy button yahin raha.',
  ],

  noemoji: [
    'Zero emojis. Pure, disciplined plain text.',
    'Communicates exclusively in crisp punctuation.',
    'No icons needed when the words hit this hard.',
    'Straight-faced delivery, every single day.',
  ],
  noemojiH: [
    'Bina ek bhi emoji ke poora saal nikaal diya? Gazab.',
  ],
};

// Slang lines: only mixed in when the chat itself uses online slang (S.young).
export const YOUNG = {
  intro: ['This chat has zero chill, fr.', 'Ate all the bandwidth and left no crumbs.', 'Screen time numbers are looking wild.'],
  talker: ['If yapping had an Olympic medal, {n} sweeps gold.', '{n} really hit "let me cook" and never left the kitchen.', '{n}: certified main character, no days off.'],
  ghost: ['{n} pulls up once a season and steals the whole arc.', '{n} is lowkey the final boss of timing.'],
  night: ['3 AM yapping sessions hit different.', 'Sleep schedule is fully delulu.'],
  words: ['One catchphrase carrying the whole timeline, fr.'],
  revival: ['Brings the whole timeline back online, no cap.'],
};

// Warm family / grown-up lines: only mixed in when S.grown is true.
export const GROWN = {
  intro: ['More love and chatter than a wedding week.', 'The morning wishes alone could fill a library.', 'More warmth and forwards than a festival season.', 'Phone storage full, hearts even fuller.'],
  talker: ['{n} could anchor an entire morning news channel.', '{n}: the official spokesperson and heartbeat of the family.', '{n} turns every good morning into a full update.', '{n} types faster than everyone else talks.'],
  ghost: ['{n} drops one warm thumbs-up and brightens the thread.', '{n} shows up for every birthday without fail. Respect.', '{n} is our quietest, kindest supporter.', '{n} stays busy, yet never forgets to check in.'],
  morning: ['Good morning delivered before the tea even boils.', 'Sunrise, filter coffee, and fifteen flower graphics.', 'The morning check-in starts right at 6 AM.'],
  night: ['Still wide awake past 11 PM—total night owls.', 'Past bedtime and still trading stories.', 'Late-night catching up, worth every yawn.'],
  media: ['Daily bouquet of morning roses, right on cue.', 'The official family album keeper.', 'Every good photo safely archived here.'],
  words: ['"Noted" and "Thank you" doing heavy lifting.', 'Polite, warm, and classy in every line.'],
  revival: ['Starts the day with a cheerful "Good morning".', 'The reliable morning bell of the chat.'],
  fast: ['Replies quicker than the younger generation.', 'Glasses on, instant reply sent.'],
  slow: ['Replies peacefully after the afternoon nap.', 'Takes time to read every word with care.'],
  bigday: ['Definitely a birthday or big celebration!', 'Good news dropped and everyone cheered twice.'],
  emoji: ['Folded hands and warm hearts doing all the work.', 'Kind emojis chosen with real care.'],
  planner: ['Organises every reunion without missing a detail.'],
  hype: ['Drops a genuine "Very nice 👍" under every single post.'],
  essay: ['Writes proper, thoughtful letters in text form.'],
  deleter: ['Edits neatly until every word reads just right.'],
  detective: ['Always makes sure everyone new is properly introduced.'],
  lurker: ['Reads along happily with morning tea every day.'],
  regular: ['Never misses a greeting or a milestone.'],
  artist: ['Roses, folded hands, and sunshine every single day.'],
  owl: ['Somehow up late and up early too.'],
  starter: ['Always first to wish everyone a great day.'],
};

// Role one-liners for personal cards and trading player cards.
export const ROLE_ROASTS = {
  talker: ['You are the engine of this chat.', 'Main character energy, 365 days.', 'Your thumbs earned a lifetime trophy.', 'You keep the vibes alive whenever it goes quiet.'],
  talkerH: ['Aapke bina group ka server hi down ho jaaye.'],
  ghost: ['Reads every twist, speaks only when it matters.', 'Quiet observation is your superpower.', 'Shows up once and steals the whole card.', 'Rare appearances, 100% memorable lines.'],
  ghostH: ['Kam bolte ho, par jab bolte ho toh baat ban jaati hai.'],
  owl: ['Your peak comedy unlocks after midnight.', 'Sleep is optional when the chat gets good.', 'Night-shift MVP, every single weekend.', 'The moon clocks in right alongside you.'],
  owlH: ['Raat ko jaagna aur subah tak bakaiti—classic.'],
  fast: ['Faster than the push notification itself.', 'Read receipts stand no chance against you.', 'Already typing while others are still blinking.', 'Formula-1 reflex on the keyboard.'],
  fastH: ['Aapka reply toh bullet train se bhi tez aata hai.'],
  starter: ['You spark every big conversation here.', 'Silence stands no chance around you.', 'First one to drop "what’s the plan?".', 'The official starter button of the group.'],
  starterH: ['Group ki mehfil shuru karne ka theka aapka hai.'],
  media: ['Walking archive of memes and clips.', 'Phone storage fears your forwarding speed.', 'Why explain it when a screenshot says it better?', 'Chief entertainment officer of the chat.'],
  mediaH: ['Memes aur photos ki full factory aap hi ho.'],
  deleter: ['Every line goes through quality control.', 'Drafted, refined, and delivered clean.', 'Backspace key working overtime for perfection.', 'Always sends the polished director’s cut.'],
  deleterH: ['Soch-samajh ke ekdum mast line bhejte hain.'],
  hype: ['Laughs at every joke, lifts every room.', 'Your 😂 keeps the confidence sky-high.', 'Front-row cheerleader for every rant.', 'Brings instant good energy to every thread.'],
  hypeH: ['Har joke ko aapki hansi se 10x boost milta hai.'],
  essay: ['Why send two words when four paragraphs work?', 'Writes mini-novels in every bubble.', 'Every update comes with full lore and chapters.', 'Storyteller-in-chief, zero shortcuts.'],
  essayH: ['Aapke ek message mein poori kahani hoti hai.'],
  planner: ['The reason plans actually leave the chat.', 'Human calendar with backup options ready.', 'Drops dates, times, and pins like a pro.', 'Organiser-in-chief through every season.'],
  plannerH: ['Plan aap banate ho, baaki sab bas "in" likhte hain.'],
  detective: ['Needs the full backstory—and gets it.', 'Always asks what everyone else was wondering.', 'Investigative journalist of the group chat.', 'Zero plot holes survive your questions.'],
  detectiveH: ['Har baat ki poori detail nikaal ke hi maante hain.'],
  artist: ['Fluent in pure emoji expression.', 'Says an entire paragraph in three icons.', 'Keyboard is 85% reactions and vibes.', 'Turns every reply into visual art.'],
  artistH: ['Emoji ke bina baat adhoori lagti hai aapko.'],
  lurker: ['Catches every detail without making a sound.', 'Low volume, top-tier awareness.', 'Always watching out for the highlights.', 'Quietly knows every inside joke by heart.'],
  lurkerH: ['Chupchaap sab note karte hain, kuch miss nahi hota.'],
  regular: ['Shows up, drops gold, keeps it balanced.', 'Dependable, chill, secretly the funniest one.', 'The steady glue holding the chat together.', 'Never too loud, never far away.'],
  regularH: ['Na zyada shor, na kam—ekdum balanced player.'],
};

export const PRAISE = {
  talker: 'Turns any dull day into a party.',
  ghost: 'Shows up right when it counts most.',
  owl: 'Always awake when you need company at 3 AM.',
  fast: 'Never leaves anyone waiting on read.',
  starter: 'Keeps the whole crew connected.',
  media: 'Curates the group’s funniest memories.',
  deleter: 'Keeps every message sharp and thoughtful.',
  hype: 'Makes everyone feel like a stand-up comic.',
  essay: 'Gives the full story with real heart.',
  planner: 'Turns "we should meet" into real plans.',
  detective: 'Genuinely cares about every update.',
  artist: 'Brings pure colour and feeling to every chat.',
  lurker: 'Never misses a moment from anyone.',
  regular: 'The rock everyone in the chat counts on.',
};

export const LIKELY = {
  talker: 'host a 3-hour podcast on a Tuesday',
  ghost: 'drop one text that wins the week',
  owl: 'send "u up?" at 3:14 AM',
  fast: 'reply before the message finishes sending',
  starter: 'revive the chat out of nowhere',
  media: 'fill everyone’s gallery before noon',
  deleter: 'rewrite "okay" four different ways',
  hype: 'laugh hardest at an average joke',
  essay: 'turn a yes/no question into a novel',
  planner: 'make the itinerary and the backup sheet',
  detective: 'ask "wait, start from the beginning?"',
  artist: 'reply to serious news with one emoji',
  lurker: 'remember every receipt from six months ago',
  regular: 'actually show up right on time',
};
