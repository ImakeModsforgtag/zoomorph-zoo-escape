// Persistent progress (localStorage): settings, cosmetics, goldens, achievements, collection
export const ACHIEVEMENTS = {
  first_transform: { name: 'Shape Shifter', desc: 'Transform into an animal for the first time', icon: '🔫' },
  all_animals: { name: 'Zoologist', desc: 'Transform into all 12 zoo animals', icon: '📚' },
  secret_form: { name: 'Secret Recipe', desc: 'Discover a secret transformation', icon: '🤫' },
  escape: { name: 'Great Escape', desc: 'Escape the zoo with the stolen hot dogs', icon: '🏃' },
  escape_fast: { name: 'Speed Run', desc: 'Escape in under 2 minutes', icon: '⏱️' },
  no_chase: { name: 'Master of Disguise', desc: 'Escape without ever being chased', icon: '🎭' },
  golden_1: { name: 'Shiny!', desc: 'Find a golden hot dog', icon: '🌭' },
  golden_all: { name: 'Golden Glutton', desc: 'Find all 10 golden hot dogs', icon: '🏆' },
  tunnel: { name: 'Mole Person', desc: 'Discover the secret tunnels', icon: '🕳️' },
  roar: { name: 'King of the Zoo', desc: 'Roar as a lion', icon: '🦁' },
  distract: { name: 'Snack Attack', desc: 'Distract the owner with a thrown hot dog', icon: '🎯' },
  sky_high: { name: 'Sky High', desc: 'Climb higher than 7 meters', icon: '🧗' },
  splash: { name: 'Splash Zone', desc: 'Swim as a penguin or crocodile', icon: '💦' },
  vet_visit: { name: 'Vet Visit', desc: 'Get caught by the owner', icon: '🩺' },
  tagger: { name: 'Frank Jr.', desc: 'Catch another player as the seeker', icon: '👨‍🍳' },
  party: { name: 'Party Animals', desc: 'Play an online multiplayer round', icon: '🎉' },
  fake_wall: { name: 'Nothing To See Here', desc: 'Walk through the fake wall', icon: '🧱' },
  survivor: { name: 'Survivor', desc: 'Survive a Hide & Seek or Infection round', icon: '🛡️' },
};

const KEY = 'zoomorph_save_v1';
const DEFAULTS = {
  name: '', hat: 'party', skin: 'default',
  goldens: [], achievements: {}, collection: {}, best: {},
  settings: { quality: 'auto', shadows: true, renderScale: 1, sens: 1, invertY: false, fov: 75, volume: 0.8, music: 0.5, voice: true, snapTurn: 30, comfortVignette: false },
  rounds: 0, escapes: 0,
};
export class Save {
  constructor() {
    let d = {};
    try { d = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { d = {}; }
    this.data = Object.assign(structuredClone(DEFAULTS), d);
    this.data.settings = Object.assign(structuredClone(DEFAULTS.settings), d.settings || {});
  }
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* private mode */ } }
  get s() { return this.data.settings; }
  unlock(id) {
    if (this.data.achievements[id]) return false;
    this.data.achievements[id] = Date.now();
    this.write();
    return true;
  }
  addGolden(id) { if (!this.data.goldens.includes(id)) { this.data.goldens.push(id); this.write(); return true; } return false; }
  collect(animal) { if (!this.data.collection[animal]) { this.data.collection[animal] = Date.now(); this.write(); return true; } return false; }
  get goldenCount() { return this.data.goldens.length; }
}
