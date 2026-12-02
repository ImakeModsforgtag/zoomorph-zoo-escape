# 🌭 ZOOMORPH: Zoo Escape

A browser based **VR + PC multiplayer** game. You stole a hot dog, Frank the hot dog stand owner is furious, and your only hope is a **camouflage gun** that turns you into zoo animals. Blend in, act natural, and escape the zoo.

* **Three.js + WebXR** front end (works in Chrome / Edge on Windows and in the **Meta Quest Browser**)
* **Node.js + Express + Socket.IO** back end with real online rooms
* **Gorilla Tag style physical locomotion**: you move by pushing the world with your hands
* Ready to deploy as a **Render Web Service** (Blueprint included: `render.yaml`)

No Unity, no Unreal, no installs for players. Everything (models, textures, music, sound effects) is generated in code, so there are no asset files to go missing.

---

## 1. Run it locally (Windows)

You need **Node.js 18 or newer** (https://nodejs.org, the LTS installer is fine).

Open **Command Prompt** (press `Win`, type `cmd`, press Enter) and run:

```bat
cd %USERPROFILE%\Downloads
powershell -Command "Expand-Archive -Force ZOOMORPH_ZOO_ESCAPE_RENDER.zip ."
cd ZOOMORPH_ZOO_ESCAPE_RENDER
npm install
npm start
```

Then open **http://localhost:3000** in Chrome or Edge.

Run the automated multiplayer server tests with:

```bat
npm test
```

### Play on your Quest over your home network (optional)

WebXR needs HTTPS, so `http://<your-pc-ip>:3000` will load on the Quest but the **Enter VR** button will not appear. The easiest way to test VR is to deploy to Render (free HTTPS). For local testing you can use Quest Link / Air Link with Chrome on the PC, or a tunnel tool such as `ngrok http 3000`.

---

## 2. Deploy to Render

### Option A: Blueprint (recommended)

1. Create a new GitHub repository and upload the **contents** of this folder (so `package.json` and `render.yaml` are at the root of the repo).
   * In the browser: GitHub, **New repository**, then **uploading an existing file**, drag every file and folder in, then **Commit**. (Do not upload `node_modules`.)
2. Go to https://dashboard.render.com, then **New +**, then **Blueprint**.
3. Connect your GitHub account and pick the repository. Render reads `render.yaml` and creates the web service `zoomorph-zoo-escape`.
4. Click **Apply**. The first build takes a minute or two.
5. Open the URL Render gives you (like `https://zoomorph-zoo-escape.onrender.com`) and share it with friends.

### Option B: Manual Web Service

1. **New +**, then **Web Service**, then pick your repo.
2. Runtime: **Node**
3. Build command: `npm install`
4. Start command: `npm start`
5. Instance type: Free is fine to start.
6. (Optional) Health check path: `/health`

### Environment variables (all optional)

| Variable | Default | What it does |
|---|---|---|
| `PORT` | set by Render | Port the server listens on |
| `MAX_PLAYERS_PER_ROOM` | `10` | Room size limit |
| `CORS_ORIGIN` | `*` | Allowed origin for Socket.IO |
| `LEADERBOARD_FILE` | `data/leaderboard.json` | Where best escape times are saved |

Render supports WebSockets on Web Services out of the box, nothing else to configure.

---

## 3. How to play on PC

| Key | Action |
|---|---|
| **W A S D** | Move. Your arms really push the ground (knuckle walking) |
| **Mouse** | Look around (click the game to capture the mouse) |
| **Space** | Jump (both hands slam the ground). Monkeys: press in the air near a branch to grab and swing |
| **Shift** | Sprint (longer, faster strokes) |
| **Left click** | Fire the camouflage gun (as Frank in Hide & Seek: catch hiders) |
| **E** | Interact (steal hot dogs, eat bamboo, gift shop) or use your animal ability |
| **C** | Animal stance: crouch, turtle shell, flamingo one leg, penguin belly slide, crocodile submerge |
| **Q** | Throw a hot dog (animals and Frank go for it) |
| **R** | Reload the gun |
| **V** | Toggle third person view (see your animal) |
| **F** | Emote / animal noise |
| **H** | Show controls |
| **Esc / P** | Pause menu |

Hold **W** while facing a climbable surface (trees, poles, fences, rocks, ladders) to climb with your hands. Animals that can't climb will slide off walls; ladders work for everyone.

### The rules of disguise

* **Animal Act meter**: how natural you look. Moving faster than your animal should, climbing as a non climber, hopping around as a zebra, swimming as a giraffe, standing in the wrong habitat or firing the gun all lower it. Staying in your own habitat, standing near your herd (zebras), and using your stance in the right place raise it.
* **Frank's Suspicion meter**: rises while Frank can **see** you behaving unnaturally. Night, fog and rain make him see less. At 100% he chases you. Break line of sight, hide, or throw a hot dog to distract him.
* Before you steal anything you are just a zoo visitor. After the theft, Frank is looking for a **human** thief, so transform fast!

## 4. How to play in VR (Meta Quest)

1. Open your Render URL in the **Meta Quest Browser**.
2. Press **🥽 ENTER VR** at the bottom of the page.
3. If no round is running: **A** = Escape, **B** = Animal Chaos, **Y** = Time Trial. In a multiplayer room the host presses **A** to start.

| VR control | Action |
|---|---|
| Swing your arms against the ground / walls | Move, jump, climb (Gorilla Tag style) |
| **Grip** | Hold on to a surface (pull yourself up, hang from branches) |
| **Right trigger** | Fire the camouflage gun (it's in your right hand) |
| **Left trigger** | Throw a hot dog |
| **A** | Interact / animal ability |
| **B** (hold) | Animal stance (shell, one leg, slide, submerge, crouch) |
| **X** | Reload |
| **Y** | Leave the current round |
| **Right thumbstick** | Snap turn (smooth turning can be chosen in Settings) |

Look at your **left wrist** for the HUD: animal, timer, meters, objective and messages.

## 5. Multiplayer rooms

1. Main menu, then **🌐 MULTIPLAYER**.
2. Choose a mode and press **Create Room**. You get a 4 letter **room code**.
3. Press **📋 Copy invite link** and send it to friends (it looks like `https://your-app.onrender.com/?room=ABCD`). Opening the link joins the room automatically. Friends can also type the code and press **Join Room**.
4. The host (👑) picks the mode and presses **START ROUND**.

What is synchronized: player positions, head and both hands, animal transformations, animation poses, names, teams, hats and skins, gun beams, thrown hot dogs, noises and roars, golden hot dog pickups, Frank (the host runs his AI), all zoo animals, the day/night time, weather and the gate. If the host leaves, another player becomes host automatically.

## 6. Game modes

| Mode | Goal |
|---|---|
| 🌭 **Escape** | Steal hot dogs at Frank's stand, disguise yourself and get out through the main gate (south) or the secret tunnel exit |
| ⏱️ **Time Trial** | Escape within 4 minutes. Best times go on the leaderboard |
| 🎪 **Animal Chaos** | Free play: transform into everything, explore, find golden hot dogs. Frank never chases |
| 🙈 **Hide & Seek** | Online: one random player becomes Frank (20 second blindfold), everyone else hides for 3 minutes. Solo: hide from AI Frank |
| 🧟 **Infection** | AI Frank hunts everyone; caught players join Frank's team and can catch others. Survive 4 minutes |

## 7. What's in the zoo

Main entrance and exit gate, Frank's hot dog stand, Monkey Jungle (trees, branches, rope lines, platforms), Gorilla Grove (climbing frame, logs, rocks), Kangaroo Outback, Penguin Point (icy pool, icebergs, ice stairs), Elephant Springs (pond), Giraffe Heights (tall acacias, feeding platform), Zebra Savanna, Lion Kingdom (Pride Rock), Panda Paradise (bamboo forest), Flamingo Lagoon, the Aquarium (tanks with swimming fish), the Reptile House (crocodile pool, turtles, heat lamps), the Gift Shop (customize your look), the Zoo Vet (where caught players end up), Food Storage (with a **fake wall**), an **underground tunnel network** with ladders and hatches, a **secret room under the hot dog stand** and a **secret exit outside the walls**. Plus pushable crates, balls, barrels, trash cans and giant bouncy balls.

**Extras:** 10 golden hot dog collectibles, 2 secret transformations, 18 achievements, unlockable hats and skins, day/night cycle, rain and fog, random zoo events (lunch break, lockdown, feeding time, parade), Frank's voice lines and speech bubbles, procedural music that switches to chase music, round statistics, an online leaderboard, and graphics settings.

## 8. The 12 animals (+ 2 secrets)

Gorilla, Monkey, Zebra, Lion, Elephant, Giraffe, Penguin, Flamingo, Turtle, Kangaroo, Panda and Crocodile. Each has its own model, procedural animation, collision size, eye height, speed, jump power, climbing and swimming ability, sound and special ability (see the in game **Animal Collection**). Secret forms are unlocked by shooting things that aren't animals...

---

## 9. Project structure

```
server.js              Express + Socket.IO server (rooms, relay, host migration, leaderboard)
render.yaml            Render Blueprint
package.json
public/
  index.html           Menus + HUD markup, import map for Three.js
  css/style.css
  js/main.js           Boot, renderer, WebXR, render loop
  js/physics.js        Custom collision world (boxes, cylinders, bars, spheres, heightfield, water)
  js/player.js         Gorilla Tag style hand locomotion (PC + VR), body follow, climbing, swimming, swinging
  js/world.js          Zoo builder (terrain, habitats, buildings, tunnels, water, vegetation, sky, weather)
  js/animals.js        Animal stats, procedural models + animation, hats and skins
  js/npcs.js           Zoo animal AI (herds, climbing, sleeping, swimming, eating)
  js/owner.js          Frank: model, perception, suspicion, pathfinding, chasing
  js/gun.js            Camouflage gun
  js/game.js           Modes, rules, behaviour meter, abilities, hot dogs, collectibles, multiplayer glue
  js/net.js            Socket.IO client + interpolated remote players
  js/ui.js             Menus, HUD, VR wrist display
  js/audio.js          Procedural sound effects, ambience and music (Web Audio)
  js/effects.js        Particles, beams, speech bubbles
  js/save.js           Local progress (achievements, goldens, settings)
test/multiplayer-test.js  Automated server test (npm test)
```

## 10. Honest notes and limitations

* **Physics engine:** instead of Rapier the game uses a small custom collision engine written for hand locomotion (sphere vs. boxes, cylinders, branches and terrain). It is light enough for the Quest and gives exact control over the Gorilla Tag style hand sticking, but it is not a general rigid body engine: pushable props are simulated as spheres.
* **VR testing:** VR hand locomotion was tested with emulated controllers in an automated browser, not on a physical headset. Expect to fine tune feel (jump power, stroke sensitivity) on a real Quest. All values are in `public/js/player.js`.
* **Art style:** models are stylized low poly meshes built in code (no imported 3D files), with procedural textures, shadows, animated water and grass.
* **Leaderboard persistence:** times are saved to a JSON file on the server. Render's free instances have an ephemeral disk, so the leaderboard resets when the service restarts or redeploys. Add a Render Disk and point `LEADERBOARD_FILE` at it to keep it.
* **Free tier sleep:** Render free web services sleep after inactivity; the first visit after a while takes up to a minute to wake up.
* **Frank's voice** uses the browser's speech synthesis when available (Chrome and Edge on Windows). If it isn't available (for example some Quest Browser versions), subtitles and speech bubbles still show and a beep voice plays instead.
* **Multiplayer authority:** the host player's browser runs Frank and the zoo animals, the server validates catches and round results. It's designed for playing with friends, not for competitive anti cheat.
