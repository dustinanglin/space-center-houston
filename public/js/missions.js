// ============================================================
//  ALL THE GAME CONTENT LIVES HERE. Edit freely.
//
//  type "answer": the crew types something they found on site.
//  type "photo":  the crew texts a photo; Mission Control approves it.
//  answers:       any of these is accepted (case, spaces and punctuation ignored).
//  code:          the override word Mission Control can text if there is no signal.
//  slot:          which piece of the ship art appears (see art.js).
//  bonus: true    is never needed to launch.
// ============================================================

export const ZONES = {
  plaza:  { name: 'The Great Hall',        real: 'Main Plaza' },
  mars:   { name: 'The Red Annex',         real: 'Outpost Mars' },
  iss:    { name: 'The Orbital Archive',   real: 'International Space Station Gallery' },
  artemis:{ name: 'The Moonbound Wing',    real: 'Artemis Exhibit' },
  star:   { name: 'The Vault of Starships',real: 'Starship Gallery' },
  crews:  { name: 'The Hall of Explorers',  real: 'Astronaut Gallery, with the spacesuits' },
  yard:   { name: 'The Outer Boneyard',    real: 'Independence Plaza (outdoors)' },
  tram:   { name: 'The Far Outposts',      real: 'NASA tram tour' },
};

export const MISSIONS = [
  {
    id: 'legs', slot: 'legs', zone: 'plaza', code: 'TOUCHDOWN', type: 'photo',
    part: 'Landing Legs',
    title: 'Get her standing',
    story: 'The ship is lying on her side. We need legs built for setting down somewhere strange.',
    where: 'Look UP. A spidery lander with gold foil on its legs hangs overhead.',
    find: 'Lunar Module LTA-8',
    task: 'Strike your best "we just landed" pose with the lander in the shot, and send it to Mission Control.',
    hint: 'It hangs from the ceiling in or near the main plaza. It looks like a gold and silver spider.',
    fact: 'LTA-8 never flew. Astronauts sat inside it in a giant vacuum chamber here in Houston in 1968 to prove a lander could keep a crew alive.',
  },
  {
    id: 'robot', slot: 'robot', zone: 'iss', code: 'BEEPBOOP', type: 'photo',
    part: 'Repair Robot',
    title: 'Hire a mechanic',
    story: 'Two pairs of hands are not enough. The archive is said to hold a helper with a golden head.',
    where: 'Search the space station gallery for a humanoid robot.',
    find: 'Robonaut 2',
    task: 'Copy the robot\'s pose exactly. Send Mission Control a photo with both of you in it.',
    hint: 'Robonaut 2 has a shiny helmet head, a white body and very human hands.',
    fact: 'Robonaut 2 was the first humanoid robot in space. It was built to use the same tools astronauts use.',
  },
  {
    id: 'power', slot: 'power', zone: 'mars', code: 'CURIOUS', type: 'answer',
    part: 'Nuclear Power Core',
    title: 'Restore power',
    story: 'All lights are out. Somewhere in the Red Annex is a car-sized explorer that runs on a nuclear battery.',
    where: 'Find the biggest rover model in the Mars exhibit.',
    find: 'Curiosity rover model',
    task: 'Count carefully: how many wheels does the big rover have?',
    placeholder: 'Number of wheels',
    answers: ['6', 'six'],
    hint: 'Walk all the way around it and count both sides. The rover is named Curiosity.',
    fact: 'Curiosity turns heat from plutonium into electricity, so it can keep driving at night and through dust storms.',
  },
  {
    id: 'fuel', slot: 'fuel', zone: 'mars', code: 'REDROCK', type: 'photo',
    part: 'Red Planet Fuel Crystals',
    title: 'Fill the tank',
    story: 'The tank is dry. Our scanner says a piece of an actual other planet is close enough to touch.',
    where: 'Find the piece of Mars you are allowed to touch.',
    find: 'Touchable Martian meteorite',
    task: 'Touch another planet. Send Mission Control a photo of a crew hand on the Mars rock.',
    hint: 'Stay in Outpost Mars and look for a small dark rock with a sign that invites you to touch it.',
    fact: 'Something smashed into Mars so hard that this rock was thrown into space, and it eventually fell to Earth.',
  },
  {
    id: 'suits', slot: 'suits', zone: 'artemis', code: 'SUITUP', type: 'photo',
    part: 'New Spacesuits',
    title: 'Suit up',
    story: 'Our suits were shredded in the crash. We need the newest model on the planet.',
    where: 'Find the next-generation moonwalking suit that you can touch.',
    find: 'Artemis next-generation spacesuit',
    task: 'Inspect the suit by touching it, then send Mission Control a photo of the inspection in progress.',
    hint: 'It is in the Artemis exhibit, near the big glowing Moon.',
    fact: 'Moonwalkers in these suits should be able to kneel and bend much more easily than the Apollo crews, who mostly hopped.',
  },
  {
    id: 'shield', slot: 'shield', zone: 'star', code: 'SPLASHDOWN', type: 'answer',
    part: 'Heat Shield',
    title: 'Survive the heat',
    story: 'We cannot fly through an atmosphere with a hole in our hull. Find a ship that came home scorched and still in one piece.',
    where: 'Find the real Apollo 17 capsule in the Starship Gallery.',
    find: 'Apollo 17 command module',
    task: 'Find the last name of the commander of Apollo 17.',
    placeholder: 'Commander\'s last name',
    answers: ['cernan', 'gene cernan', 'eugene cernan', 'eugene a cernan', 'captain cernan'],
    hint: 'Three people flew it: Evans, Schmitt and the commander. The commander\'s name starts with C.',
    fact: 'Gene Cernan was the last person to walk on the Moon in the Apollo program. The capsule hit the air at about 25,000 miles per hour.',
  },
  {
    id: 'air', slot: 'air', zone: 'star', code: 'LOVELL', type: 'answer',
    part: 'Air Scrubber',
    title: 'Fix the air',
    story: 'Carbon dioxide is building up. A crew once saved themselves by making a square filter fit a round hole.',
    where: 'Find the odd homemade box from Apollo 13. It is small, so look closely in the display cases.',
    find: 'Apollo 13 lithium hydroxide canister',
    task: 'What sticky household material is holding it together?',
    placeholder: 'Sticky material',
    answers: ['duct tape', 'ducttape', 'duck tape', 'ductape', 'gray tape', 'grey tape', 'tape'],
    hint: 'It is gray, it comes on a roll, and there is probably some in your garage.',
    fact: 'Engineers in Houston could only use things the crew had on board: plastic bags, cardboard, a hose and tape.',
  },
  {
    id: 'compass', slot: 'compass', zone: 'star', code: 'MOONSTONE', type: 'photo',
    part: 'Lunar Compass',
    title: 'Find our heading',
    story: 'Navigation is dead. A true piece of the Moon will give the compass something to point at.',
    where: 'Find the Moon rock you can touch. It is kept near a vault.',
    find: 'Touchable Moon rock, Lunar Samples Vault',
    task: 'Touch the Moon. Send Mission Control a photo of a crew hand on the rock.',
    hint: 'Look for the Lunar Vault in the Starship Gallery. The rock is small and polished smooth by millions of fingers.',
    fact: 'There are only a few places on Earth where anyone can touch a piece of the Moon.',
  },
  {
    id: 'wings', slot: 'wings', zone: 'yard', code: 'PIGGYBACK', type: 'answer',
    part: 'Wings and Flight Controls',
    title: 'Give her wings',
    story: 'Our fins snapped off. Outside there is a flying machine that carried other flying machines on its back.',
    where: 'Go to the jumbo jet with a space shuttle on top.',
    find: 'Shuttle Independence on NASA 905',
    task: 'NASA gave the big jet a three-digit number. What is it?',
    placeholder: 'Three digits',
    answers: ['905', 'nasa 905', 'nasa905', 'n905na', 'nine zero five'],
    hint: 'Check the tail of the jet, or the signs around it. It starts with a 9.',
    fact: 'This 747 used to carry airline passengers. NASA put a sign on its back telling crews to "attach orbiter here, black side down".',
  },
  {
    id: 'engine', slot: 'engine', zone: 'yard', code: 'IGNITION', type: 'answer',
    part: 'Main Engines',
    title: 'Light the candle',
    story: 'The big one. No engines, no escape. Find a rocket that has already been to space and back, twice.',
    where: 'Find the long rocket lying on its side outdoors. You can walk underneath it.',
    find: 'SpaceX Falcon 9 booster',
    task: 'Go to the back end. How many engines does it have?',
    placeholder: 'Number of engines',
    answers: ['9', 'nine'],
    hint: 'There is one in the middle and a ring around it. The rocket\'s name is also a clue.',
    fact: 'This booster delivered supplies to the space station twice in 2017, landing itself upright both times.',
  },

  // ---------- bonus: ship decorations, never required ----------
  {
    id: 'saturn', slot: 'boosters', zone: 'tram', code: 'BIGROCKET', type: 'answer', bonus: true,
    part: 'Booster Rockets',
    title: 'Talk to the giant',
    story: 'Scouts report a sleeping giant inside a long building at Rocket Park.',
    where: 'Ride the Rocket Park tram.',
    find: 'Saturn V',
    task: 'How many huge engines are on the bottom of the first stage?',
    placeholder: 'Number of engines',
    answers: ['5', 'five'],
    hint: 'One in the middle, and one at each corner.',
    fact: 'The Saturn V is taller than the Statue of Liberty, and this one was built from parts meant for real flights.',
  },
  {
    id: 'training', slot: 'pennant', zone: 'tram', code: 'CADET', type: 'photo', bonus: true,
    part: 'Astronaut Pennant',
    title: 'Spy on the astronauts',
    story: 'The locals train their explorers in one enormous room. Learn their secrets.',
    where: 'Ride the Astronaut Training Facility tram.',
    find: 'Astronaut Training Facility',
    task: 'Send Mission Control a photo of the strangest machine you can see.',
    hint: 'Look for rovers, robots and full-size pieces of spacecraft.',
    fact: 'Astronauts practice here until the real thing feels familiar.',
  },
  {
    id: 'galley', slot: 'galley', zone: 'iss', code: 'SNACKTIME', type: 'photo', bonus: true,
    part: 'Space Galley',
    title: 'Stock the pantry',
    story: 'It is a long flight home and all we have is half a granola bar.',
    where: 'Find the packaged astronaut food in the space station gallery.',
    find: 'Astronaut food display',
    task: 'Agree on one menu item. Send Mission Control a photo of it, plus your review.',
    hint: 'Look for clear plastic packets of food in a display case.',
    fact: 'Astronauts often use tortillas instead of bread, because floating crumbs can get into equipment.',
  },
  {
    id: 'speech', slot: 'star', zone: 'star', code: 'WECHOOSE', type: 'answer', bonus: true,
    part: 'Captain\'s Gold Star',
    title: 'Give a speech',
    story: 'Every great launch needs a great speech. One was given from a wooden stand kept right here.',
    where: 'Find President Kennedy\'s lectern.',
    find: 'John F. Kennedy lectern',
    task: 'At which Houston university did he say "We choose to go to the Moon"?',
    placeholder: 'University',
    answers: ['rice', 'rice university', 'rice stadium'],
    hint: 'It shares its name with something you might eat with beans.',
    fact: 'Kennedy gave the speech in a football stadium on a very hot day in September 1962.',
  },
  {
    id: 'crew', slot: 'patch', zone: 'crews', code: 'ALLABOARD', type: 'photo', bonus: true,
    part: 'Official Mission Patch',
    title: 'Join the crew wall',
    story: 'Every crew that flew from this land has its picture on one great wall. A real crew needs a real patch, so let\'s learn from the experts.',
    where: 'Find the wall of flight crew pictures, from Mercury to today. Real spacesuits should be close by.',
    find: 'Wall of NASA flight crews',
    task: 'Choose your favorite crew and send Mission Control a photo of their picture. Extra style points if you copy their pose!',
    hint: 'Look for the spacesuit collection, also called the Astronaut Gallery. If you can\'t find it, ask a staff member where the astronaut crew photos are.',
    fact: 'The first crews were just one person in a tiny Mercury capsule. Space shuttle crews usually had five to seven people.',
  },
];

export const CORE = MISSIONS.filter(m => !m.bonus);
export const byId = id => MISSIONS.find(m => m.id === id);

//  kind "photo": crew sends a photo, Mission Control clears it.
//  kind "valves": in-game, both crew members hold a valve down together.
export const ALARMS = [
  { id: 'valves', code: 'MAYDAY1', kind: 'valves', secs: 90, title: 'Coolant leak',
    text: 'The reactor is overheating! Two crew members must hold both valves down together until the pressure drops.' },
  { id: 'selfie', code: 'MAYDAY2', kind: 'photo', secs: 240, title: 'Identity scan',
    text: 'The planet\'s defense system thinks you are intruders! Prove you are astronauts: take a crew selfie in front of any spacecraft.' },
  { id: 'logo', code: 'MAYDAY3', kind: 'photo', secs: 180, title: 'Lost beacon',
    text: 'We lost your signal! Find a NASA logo and send Mission Control a photo of it so we can lock on.' },
  { id: 'float', code: 'MAYDAY4', kind: 'photo', secs: 120, title: 'Gravity failure',
    text: 'Artificial gravity is failing! Send a photo of a crew member floating. A well-timed jump counts.' },
  { id: 'snack', code: 'MAYDAY5', kind: 'photo', secs: 900, title: 'Crew energy critical',
    text: 'Life support says the crew is running on empty! Eat some space food, or any snack, and send proof.' },
];

export const normalize = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

export function checkAnswer(m, input) {
  const v = normalize(input);
  if (!v) return null;
  if (v === normalize(m.code)) return 'code';
  if (m.type === 'answer' && m.answers.some(a => normalize(a) === v)) return 'answer';
  return null;
}
