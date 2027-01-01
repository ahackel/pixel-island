# Pixel Island — design

A shipwreck survivor stranded on a tiny sand island with a few palms. Quest by quest, the sea brings something new. The survivor learns to eat and fish, builds a hut, gets fire from a storm, makes an axe, cuts down palms, and finally builds a raft and sails away. Setting sail ends the demo (see **First week**).

## Vision

- **Audience:** everyone from 10 years up: casual players, adventure fans, and fans of retro games.
- **What makes it fun (pillars):**
  1. **Story:** the sea brings something new each quest, and later there are other people to meet.
  2. **Cute art:** a small survivor, animals, a living island.
  3. **Retro feel:** like the old point-and-click adventures, with a modern touch.
  4. **Exploration:** islands, caves and a volcano to discover.
- **Crafting** plays a big role: there will be many items and recipes (the full list is still to be written).
- **Animals** are part of the world: fish, crabs, sharks, a dog and gulls so far, with more to come.
- **Price:** free. No monetisation.

## Art direction

- Retro pixel art inspired by the classic LucasArts adventures, with a modern touch.
- Low resolution on purpose, but the colours are rich and not held to a strict palette.
- Smooth gradients where they help, such as lighting and water. No dithering, and hard pixel edges everywhere else.
- Water is vivid turquoise round the land and a dark, muted blue in the deep, so a shark's fin fades into it. Two layers of irregular ripples slide over each other in opposite ways and lighten and darken its smooth gradient in a fine grain, faint at the shore and in the deep, and what lies or stands under it, wading legs too, wavers a pixel or so; what moves on it is white: waves rolling in, leaving foam that stays in place and breaks up into a thin net, and wavelets. No line stays along the beach between waves. Where cliffs stand in the sea, each wave surges up white along their foot and shrinks back. Dark reefs lie where the bed falls away to the deep; where the sharks swim the water is opaque and hides the bed, reefs and fish.
- Isometric view. Characters face 8 directions.
- Real-time shadows from the sun and the moon: darker towards where a thing touches the ground. On water they fade out with the depth, gone well before the deep.

### Leaving things out

The look is retro so that players use their imagination. **The task is always clear; the world never fully is.** These rules are for new work; pictures already painted stay as they are.

- **The unknown has no detail** (to be tried first on the next island on the horizon): what the survivor has not met yet is a flat, dark shape in one or two colours. It gains colour and detail once met.
- **Detail goes where the story is.** A few things in a scene get the colours and contrast; the rest stays calm.
- **Hint at texture, don't fill it in:** a few blades at the edge of the grass, three cracks in a cliff.
- **Shape first.** A thing is recognisable, or ambiguous on purpose, when filled in black.
- **Dark means empty.** No faint detail in the darkness: light decides what exists.
- **Show the effect, not the cause:** ripples without the fish, a swaying bush without the animal.
- **Skip the middle.** Show before and after; dust, a turned back or a short black hides the action between.
- **The world goes on past the edge.** Wrecks and ruins are cut off by sand, water or the map's edge, never shown whole.
- **Writing is never readable:** scribbled, torn or worn away. The game's own interface is not meant.
- **Big feelings from behind.** At solemn moments a character turns away or lowers their head.
- **One thing moves at a time** in a still scene, and empty space is allowed.
- **A mystery happens once, without comment:** no thought, icon or quest points at it, and who misses it loses nothing. One or two a quest at most.

Never left out: what can be tapped, where one can walk, what is in hand, why something failed, and faces in conversation. The survivor, the dog and the people met keep their detail.

For every new picture, ask: what question does it raise, and what can go before that question is lost? If it raises none, it is scenery: keep it simple.

## Story and world

- **Structure:** a chain of islands. Each island ends with a way to reach the next one, as the raft does in the demo.
- **Goal:** a mystery. The wreck was no accident: someone caused it. Clues on the islands, in the caves and from the people met point to who did it and why.
- **Each island is different:** its own layout and features, its own biome (plants and animals), and its own person to meet.
- **Carry-over:** only what fits in the bag and on the boat travels on. Each island starts mostly fresh, and islands left behind are not visited again.
- **People:** fellow castaways from the same wreck, scattered over the islands; a hermit who teaches skills; and traders or pirates passing by ship, who trade or cause trouble.
- **Length:** 5–10 hours for the whole game.
- **Guidance:** strict, one quest at a time on the first island (the tutorial), so it teaches. Later islands open up, with several goals at once.
- **Failure is gentle:** the survivor never dies. Fainting costs the rest of the day, as it does now.

## Crafting and animals

- Recipes are found by experimenting at the tree stump. The survivor's thoughts hint at what might fit. What was found, or told of, goes into the notebook, one for each player, carried from island to island; it shows nothing that is still to be found.
- Animals give materials (shells, feathers, hides) as well as food.
- **Pets:** different islands offer different pets, each with its own ability. A pet follows the survivor and finds things, digging up or pointing to hidden items and clues. It also reaches places the survivor can't: a parrot flies, a monkey climbs.
- Some animals are threats, like sharks, boars or snakes. Because failure is gentle, a threat costs time or items, never the survivor's life.

## Sound

Ambient and sparse: mostly waves, wind and birds, with a gentle melody now and then and simple effects.

## Scope

- **Demo:** one small island, the first week (done; see **First week**).
- **Island 2:** the rocky island, playable from start to finish as a prototype (see **Island 2: the prototype**).
- **Sea chart:** opened from the menu, and by itself once the raft has left the tutorial island behind: a sheet of old paper with open sea left for islands to come. It shows every island and sails to any of them; all are open from the start.
- **Next:** more islands, and new features (to be decided). Ideas so far:
  - **Caves:**
    - They are pitch dark, so a torch or lamp is needed; this builds on the fire and light systems.
    - They hold resources not found above ground (ore, crystals, clay) for new crafting.
    - They hold story clues: paintings, relics, hidden rooms.
    - They have adventure-style puzzles: levers, tides, blocked passages.
  - **An island with a volcano.**
  - **Bigger buildings, with walls placed freely:** walls, doors, roofs and floors snap to the iso grid, and each piece costs materials. This replaces the fixed hut plan.
  - **Other people** to meet (see **Story and world**).

## Platform

- Runs in the browser, on desktop and iPad. Tap or click to walk there. Pinch or the wheel zooms, with a limited zoom-out. Two fingers pan.
- Rotation (the scene editor's quarter turns) may come later; it is not in v1.
- Text in English and German, following the tools' `i18n.ts` convention.

## Repos and the split

- `pixel-island` (this repo) imports the engine through the Vite alias `@pixel`, pointing at `engine/`, a git subtree of pixel-engine pinned by `.engine-version`.
- The rule: anything any game could use goes to `pixel-engine`. Anything that is this game's rules or content stays here.

| pixel-engine (engine and tools) | pixel-island (game) |
|---|---|
| Time-of-day tint: day, sunset, night palettes | Day length, night timer, tiredness |
| Light sources (fire, torch) lighting a radius at night | Survival needs, fainting, speed penalties |
| Weather: rain, wind (flora sway already exists), lightning flash | Weather schedule and what weather does to the game |
| Touch camera: pinch zoom, two-finger pan, tap to walk | HUD, inventory UI, menus |
| Interactable objects and a "use item on target" hook | Which item on which target does what |
| Item format and icon rendering, generic inventory model | Items, recipes, day script (content JSON) |
| Structures built in stages (hut, fire pit, boat) | Which structures exist and what they need |
| Fade-to-black and screen transitions | Morning wash-up, events, progression, save |
| **Tools:** item & recipe editor, lighting/time-of-day preview, structure editor | **Tool:** day and event timeline editor |

Decided per tool: the generic editors live in pixel-engine and load and save JSON. The story-like timeline lives here.

## Day cycle

- The day lasts 10 minutes of play time and ends in a sunset transition, then night begins.
- The night lasts 5 minutes; its last half minute is the dawn, and then it is morning, slept or not. Who stays up is tired the next day, and faints if they never rest.
- **Sleep is the player's choice.** No quest forces a night: lying down on the blanket asks how long. By day until dark or until morning, by night a little while or until morning, or stay up after all. The screen fades to black while the time goes by. A rest gives back energy for as long as it lasts.
- The clock only runs while playing. It stops while the app is in the background or out of focus, without the menu, and goes on by itself on coming back; and there is a pause button. While paused the whole island stands still, sea and animals too.
- Night is darker, so seeing needs light (fire or torch). Some things happen mostly at night: crabs, turtles laying eggs, better fishing, stars.
- **The night is worth staying up for:**
  - Fish are half asleep: they swim at about a third of their pace and are easier to spear.
  - Fish or crab in hand, tapped on a campfire, is grilled and fills more than raw (0.7 instead of 0.5). With a pot in the bag, a tap on the fire hangs it over the flames to cook in instead. It stays there, out of the bag, until **Take the pot** beside the fire.
  - A tap on a campfire with nothing to cook and no pot sits the survivor down by it. Sitting there restores energy up to 60%, which is no bed but enough to stay up. Once a night a memory comes to them, four in all, in order (`fireside.*`).
  - In the first night a light swings to and fro far out at sea for not quite a minute. Nothing says so. It is the smuggler's, who tells on the second island of a light waved the night the ship went down.
- Weather is a system, and it lasts: a quest sets the weather when it starts (its own, or a fair one), and every day after that is the same until the next quest begins, so a day never dawns different for no reason. Storms can cause events, for example lightning setting a tree on fire, which is the first fire.

## Survival (light)

- **Hunger:** a palm drops a coconut in the night, but only once the last one on the island has been eaten; fish come later.
- **Energy:** drains with time and work, and sleep refills it.
- Low needs make the survivor slower. At zero they faint and wake the next morning, losing the rest of the day.
- At first, anywhere on the island that is not water is a safe place to sleep. The hut gives a better rest later.
- Saving is automatic when the survivor sleeps, at dawn and when a quest is done. Reloading resumes there, at that time of day. Each player has one save per island, on this device: no slots and no cloud.

## Interaction

- Tap the ground and the survivor walks there.
- Tap an object to use it with the empty hand or the current item.
- Where things overlap on the screen (a stick beside a crate, a rope by the burning stump, a palm's crown over what lies at its foot), a tap is for the one whose picture is closest to the finger, not for the first in reach.
- To use a tool: **select an item in the inventory, then tap the target** (axe + palm = chop). Food too: a tap only selects it, to give or cook.
- **Everything works by taps.** A thing tapped in the bag is in hand, and buttons over the bag say what it is for: eat, put down. Dragging does the same but is never needed: food onto the survivor is eaten, a tool there is taken in hand, a thing let go on what it is for is used on it (axe on a palm), anywhere else on the ground it is put down, and let go on the bag's edge nothing happens. The survivor says how the first time it is of use.
- **Who is stuck is helped:** after 50 seconds at the same step (20 in the first quest) the next small step is told, and again if it does not help. Pressing the quest's picture says what it is about; pressing again says the next step. A quest that takes several of the same shows how far it is (2/4).
- **Settings:** larger text for all that is said, and soft lightning that does not flash (on by itself where the device asks for less motion).
- Carrying: one item in the hand (drawn on the character, as with the wardrobe's held item) and a bag, shut until the backpack button at the bottom right (or the space key) opens it; a tap on the island shuts it again. A crate gives more storage later.
- **The survivor knows of no game:** they never speak of tapping or buttons. How to play is told by the narrator, in a plain box at the bottom with no face, over the dimmed island; it waits until a walk is over (`hint.` texts). The narrator also asks what there is to choose, such as how long to sleep. The box has a face only in a talk with somebody.
- **A bubble never walks along:** setting off closes it, and a thought that comes on the way is said on arriving. A story thought holds the walk until it is read; a shark's fin stops the survivor short. What a quest says closes the bag first.
- **No tap is lost on a message:** a tap beside a bubble or the narrator's box closes it and does what it is for (walk, a button); one on the message only closes it. A talk or a question is answered first.
- The survivor's thoughts appear as short speech bubbles and emotes and serve as hints ("I could split this with a sharp stone…").
- **Talking to people** is a classic adventure dialogue: tap a character, and they talk in bubbles. The player taps one of 2–3 replies, and some replies are just for fun.
- **Building on the grid** has its own build mode. A build button switches to a top-down grid overlay. The player picks a piece (wall, door, floor or roof) and taps to place it, and its cost comes out of the bag.

## Progression

- **Mornings:** key items wash up with the quest that needs them, which guarantees a path to the boat. Random wood comes on top.
- **The tutorial is laid out, not rolled:** what its quests bring (the stones, the crate, the hammer, the vine, the sailcloth) lies at named markers of the island's scene, set in the scene editor, the same every game. What is left to chance (the morning's wood, coconuts, fish, crabs) comes from one seed, which `?seed=` fixes; the playthrough plays a fixed seed, so it is the same game every run.
- **Learning** happens three ways:
  - finding an item that unlocks something (flint → fire, hook → fishing);
  - combining items (wood + stone + vine → axe);
  - events (lightning → burning tree → fire).
- **Building:** structures come first (hut, fire pit, rack, boat). Growing the island itself may come later.
- **Arc of the demo:** day 1: food → fishing with a spear → crabs by night → sleep; day 2: the crate → shelter → the storm → fire; day 3: the axe and logs → the raft and departure (see **First week**).

## First week

The demo is a chain of quests (`src/content/islands/tutorial/quests.json`), one at a time, each teaching one thing; the survivor's thought says what to do, and a picture by the bars keeps it in mind (no on-screen tutorial). A quest counts only what happens while it is the current one and brings what its task needs, so nothing can be done ahead of it. The story takes three days. Most quests start as soon as the one before is done; only the crate and the vine wait for a morning, and the storm for the dark. None of them needs the survivor to sleep, except the one that teaches it.

| # | Quest | Weather | What it brings | Done when |
|---|-------|---------|----------------|-----------|
| 1 | Eat something | sunny | coconuts, wood, 3 stones | something is eaten |
| 2 | Make a spear, catch a fish (day 1) | sunny | — | a fish is speared |
| 3 | Catch a crab after dark (day 1) | sunny | — | a crab is speared or grabbed |
| 4 | Sleep on the blanket (the first night) | sunny | — | a rest of any length, not a faint |
| 5 | Open the crate (day 2) | fair | the crate | it is smashed with a stone or the hammer: rope and two pieces of wood |
| 6 | Build the hut (day 2) | rain | the hammer | the hut's roof is on |
| 7 | Sit out the storm (breaks once it is dark, and wakes a sleeper) | storm | lightning burns a palm, once the survivor is awake | a little while under the hut's roof, awake or asleep |
| 8 | Light a campfire (the same night) | fair | — | wood is lit by the hut with a torch from it |
| 9 | Make an axe, cut 4 logs (day 3): the lightning made the island too dangerous to stay, so a raft is to be built | fair | the vine | four logs are cut |
| 10 | Build the raft, sail away (day 3) | windy | the cloth for the sail | the raft sets sail: the end |

Fire is found on this island (the lightning's, which the survivor cannot make again) and made on the rocky one (with flint).

Rules this sets:

- Crabs come out every night, and on windy days from the morning on.
- Sharks cruise the deep water; only the fin shows. They are why there is no swimming away.
- No animal stays by a fire: crabs run off sideways and fish turn and swim away from a campfire or the burning palm, and from a torch in hand, though a carried flame frightens them only half as far. The sharks, out in the deep, are not troubled by it.
- The island sits in the middle of a larger map, and the sea bed round it is laid by the distance to the nearest land: it falls away gently and has reached the deep before the map ends. The water's colours follow the depth, so a bed still shelving at the map's edge would show a seam against the open sea beyond it; and the shallows are where the crabs walk, so the wider they are, the further out a crab can wade, sinking and washing out with the water as it goes.
- At night the moon throws shadows as hard as the sun's, and stronger, since on a dark picture they would hardly show: no weather softens them, or things seem to float. Fog veils them with everything else, and at night it lies as a dark blue bank rather than a pale grey one.
- The survivor points out the tree stump the first time the bag holds what something can be made of, and how to put things down the first time the bag is full.
- There is one kind of wood, with one picture: for tools, the torch, the hut's walls, the mast and the campfire. Players took sticks and driftwood for the same thing. Each morning the sea leaves three pieces, up to seven lying about.
- The hut's place is marked out with lines scratched in the sand, from when the survivor has said they will build it until its walls stand. A tap anywhere in it walks there, and there the build button shows even while something is missing; a press then says what.
- Whatever is taken out of the bag shows in the survivor's hand. Fires light the dark around them.
- A wall of the hut that stands before the survivor shrinks to a stub just above the ground, each wall for itself and by the same rule inside the hut and behind it; the roof is off meanwhile, so the survivor is always seen.
- The hut's roof goes on a palm leaf at a time, from the eaves up: the first brings the poles and the lowest course of thatch, each further one a course more, the fourth closing it at the top. It looks improvised: crooked planks patched with boards, a sagging roof of uneven leaves, the poles sticking out.
- Rain and storms come only with their quests; other days are fair, and the weather holds from day to day until a quest changes it. It changes little by little: the sky clouds over, then the rain falls, and only then does the survivor look up and speak of it.
- Once the sea has brought stones, there are always two to be found: fewer than two on the island (lying about or in the bag) and the next morning brings them back up to two.
- While the campfire by the hut is the task, a torch lights no wood elsewhere: it is picked up instead, so none is wasted.
- In the rain the survivor sleeps only under the hut's roof. A storm night out of the hut wakes them with thunder.
- A palm tapped gives a leaf; with the axe in hand it is cut down for two logs (the sapling is too small): splinters fly, it tips over away from the survivor, and its stump stays. A stone or the hammer smashes the crate, the axe prises it open.
- Things are made at the tree stump by the camp, there from the start on both islands (`src/craft-ui.ts`). A tap on it puts it in the middle of the view, opens the bag with a tray of three places over it, and hides the day and bars. Things are tapped or dragged into the tray, and Craft makes something of them: right, it is in hand and in the notebook; something missing, they stay; wrong, they go back into the bag. The arrow, the backpack or a tap on the ground leads out. In the notebook, a tap on a thing lays out what it takes. The hut and raft are built in stages with a button that shows when the bag holds the next stage and the survivor stands in the right place (hut round the blanket, raft on the beach).

Open:

- How many palms the island can lose (fewer palms, fewer coconuts). The raft takes 4 logs, which is two palms.
- Whether the hut also shelters the campfire from rain.
- Whether a shark ever does more than show its fin.
- What the night crabs give besides food.

## Island 2: the rocky island

The raft from the first island lands here and breaks apart on the rocks, so the survivor is stranded again. The goal is a **map of the area** showing more islands, so the survivor knows where to go next. The survivor leaves on the **smuggler's boat**: he has one but is too scared to sail it alone, so with the map they sail on together, and he stays in the story.

**The island:**
- About 5 times the size of the first island, in distinct zones.
- **Shape:** a crescent bay. The raft breaks up in the sandy bay, between two rocky arms.
- **Heights:** one mountain: the beach, a plateau, and the outlook, a tall rock at its back reaching into the sea, joined by natural slopes (no stairs, no sand on rock). A rockslide shuts the way up to the plateau for good: the way up is through the mountain. Caves open in the cliff faces.
- **Zones:**
  - **Beach:** the landing bay.
  - **Forest:** in a sheltered valley behind the beach, with coconuts for the crab stew.
  - **Cliffs:** they ring the outside of the island.
  - **Caves:** one cave through the whole mountain, on several levels. The west mouth leads into the dog's cave; a ramp climbs to a gallery (mushrooms) and, past a rockfall to dig away, a chamber where daylight falls through the roof and a ladder leads up to the plateau. A hidden door leads on to a hall with a pool under a second gap in the roof (the spider, a ledge with a chest), the locked store with the map, and the smuggler's own room.
  - **Cove:** the smuggler's camp and boat, on the spit past the end of the mountain, behind a rock wall. His own cave is in the mountain's end; the survivor goes in from the camp only once they have come out in it from behind.
  - **Lookout:** the cliff top, the highest point. Once the map is in hand, the next island can be seen far off from here.
- **Zones open by story,** in this order: beach → forest → cove → small caves → deep cave → cliff top. The smuggler tells of each place as the favours go on, and it opens when a quest leads there.
- **The smuggler's entrance:** he saw the raft crash and came over to scout. He hides and watches, and the smell of the first meal finally brings him out.
- **Animals:** bats live in the caves. Seabirds nest on the plateau's rocky ledges, below the cliff top: they give eggs and steal food left lying out. Spiders:
  - Their webs block cave passages and are burned away with a torch or the lantern.
  - Their silk makes a net trap. Placed in shallow water or on the beach, it holds a fish or a crab the next morning.
  - A big cave spider is a mild threat: it scares the survivor off, so they drop what they hold or run back. It is never deadly.
  - The smuggler is terrified of them.
- **Time** keeps running in the caves, so coming out late means coming out into the dark.
- **Survival:** the same rules as the first island, but cooked food fills a lot, so hunger matters less and exploring matters more.
- **Skull and skeleton:**
  - A skull is a loose prop. It can be picked up, for a joke: shown to the smuggler, it makes him panic.
  - The skeleton is a full character rig preset in the engine, with every animation a person has. It is mostly placed as decoration: a placed skeleton holds one frozen frame of any animation (a sit, a lie, a stumble), such as slumped against a wall, lying in a trap or sitting by the chest.
  - Look: bone-white and chunky, but readable. Thin limbs with gaps at the joints and ribs, so it does not read as a solid body. The skull is a part that can come off, and is also the loose skull prop.
  - The wardrobe works on it (a hat, rags, a held item), so a skeleton can tell a story.
  - It never moves or reacts when placed. The survivor can be swapped to it in the editor to test the animations; that is not a game feature.
  - They belong in the caves and by the smuggler's traps, as a warning and for a bit of spooky fun. The smuggler has a nervous story about each one.

**The smuggler:**
- A cowardly braggart who is scared of the dark, the caves and spiders, so he needs the survivor. He is the comic relief.
- A bit mad from being alone: he tells himself bad jokes and laughs at them, and talks to Bernd, who never answers (the skull the survivor can bring him). He grows serious only once, when he owns up about the light.
- There is a hint that he knows more about the wreck than he says. This is the first hook into the mystery.
- **Cooking brings him out:** he can't cook, and the smell of the survivor's first meal draws him from his cove. He comes walking from his cave, out between the rocks he piled up, and keeps to the campfire (the last one lit) until he goes back.
- He trades in **favours**, not goods: the survivor does tasks, and he pays with the **lantern** (for the first dish), the **shovel** (for a cave fetch), **recipe hints** (dishes "his mum" made) and **wreck gossip** (a line of story each time, building the mystery hook). Which favour pays what:
  - fish soup → the lantern;
  - clearing the spiders from his camp → gossip;
  - a cave fetch → the shovel;
  - crab stew and the omelette → recipe hints and gossip;
  - mushroom stew, the last dish → he tells where the hidden door to his stash is.

  The favours are:
  - **Cook for him:** he's hungry and fussy, and wants particular dishes, which teaches the recipes:
    - **fish soup** (the first, easy one);
    - **crab stew** (crab and coconut from the forest strip);
    - **bird egg omelette** (eggs from the nests on the plateau);
    - **mushroom stew** (cave mushrooms, so only after the caves).
  - **Fetch from the caves:** things he's too scared to get himself, which leads the survivor deeper step by step.
  - **Scare off pests:** something keeps getting into his supplies, such as spiders in his camp. The survivor solves it without hurting anything.
- The map is in his **hidden stash, a treasure chest in the deepest cave**, guarded by his own old traps. They are:
  - a **hidden door**, found only after he says where it is;
  - **locked gates**: the key lies beyond a gap too small for the survivor, and the dog fetches it with **Go**;
  - a corridor behind **thick spider webs**.

**The dog:**
- A stray from the wreck, trapped in a cave. Free it and feed it, and it follows the survivor from then on.
- It trots after the survivor, and lies down when they rest or sleep.
- It chases off seabirds stealing food, but is scared of the big spider.
- It squeezes through gaps the survivor can't.
- **Commands:** tapping the dog shows a small menu:
  - **Go / fetch:** then tap a gap, a lever or an item. The dog goes there and fetches the item or pulls the lever.
  - **Stay / follow:** the dog waits where it is (on a pressure plate, say) or follows again.
  - **Sniff:** it searches around, circles and barks, and marks any buried spot nearby with a dig mark.
  - **Pet:** no use. It wags its tail and a little heart shows.

**New mechanics:**
- **Lantern:** a safe light that never goes out, and works in wind, rain and the caves. Unlike the torch, the caves need it.
- **Digging:** the smuggler pays a favour with his old shovel. Told to sniff, the dog marks where treasure is buried. Digging without the dog is blind and turns up mostly junk.
- **Treasure:** buried finds and hidden caches, with the map chest as the big one.
- **Cooking:** a pot washes up from the wreck. A campfire plus the pot makes a cooking setup, and combining ingredients makes better meals, found by experimenting the same way as making things at the tree stump.
- **Grid building:** the first free building is a **camp with a kitchen**, a shelter with a cooking corner.
- **Favours:** the smuggler's tasks, as the island's way of trading.
- **Cave puzzles:**
  - **Blocked passages:** rockfalls and spider webs.
  - **Dog puzzles:** the dog squeezes through a gap to fetch a key or pull a lever.
  - **The smuggler's traps:** the hidden door, locked gates and the web corridor in front of the stash (see **The smuggler**).

**Draft quest chain** (one way it could go; what the game has now is in **Island 2: the prototype**):

| # | Quest | Teaches |
|---|-------|---------|
| 1 | The raft breaks on the rocks; a pot washes up | the new island |
| 2 | Light a fire and cook a first meal | cooking |
| 3 | The smell draws the smuggler out: meet him | a person to talk to |
| 4 | Cook the dish he wants (first favour), and he pays with the lantern | favours, recipes |
| 5 | Build a camp with a kitchen on the grid | grid building |
| 6 | Clear the spiders from his camp | spiders, webs and fire |
| 7 | Fetch something from the first cave, and find the trapped dog | caves, dark |
| 8 | Free the dog and feed it a cooked meal | the pet |
| 9 | Fetch something from a cave for the smuggler's shovel, then dig where the dog marks | digging, treasure |
| 10 | Get through the smuggler's traps to the deepest cave and open the chest | cave puzzles |
| 11 | Take the map up to the lookout and see the next island on the horizon, then sail off on his boat and fade to the end card | the next island |

### Island 2: the prototype

The whole story can be played, in 17 quests (`src/content/islands/rocky/`), with rough scenes and placeholder pictures:

| Quests | What happens |
|---|---|
| wreck, meal | the pot from the wreck; a fire struck with flint, a fish soup |
| smuggler, soup | the smell brings the smuggler out; his bowl of soup pays the lantern |
| shelter, kitchen | the hut, then a kitchen beside it in four steps: stones, wood, fire, pot |
| spiders | the way to the cove opens; the three webs in his camp burnt, for spider silk and gossip |
| crab stew | a net of wood and silk, set overnight, holds a crab; cooked with a coconut |
| cave, dog | the web before the cave burnt; the dog's cage broken open, the dog fed |
| compass, treasure | the dog fetches the compass out of a gap, for the shovel; it smells out what is buried, two of three finds dug up |
| omelette, mushroom stew | the rockfall in the dog's cave dug away opens the ladder to the plateau with its nests; mushrooms from the cave |
| stash | the hidden door, the big spider, the key fetched by the dog, the web, the locked store with the map |
| lookout, sail | the map at the cairn on the cliff top; off with the smuggler |

**Simpler than designed, for now:**
- The camp is the hut plan of the first island and a kitchen in fixed stages: no free building on the grid.
- Dishes are recipes like those of the stump (`src/content/recipes.json`), made in the same way: a tap on the pot opens the bag with a grey tray, and Cook makes something of what lies in it. It works in the kitchen, and at any campfire with the pot over it or in the bag. A dish the smuggler asks for goes into the notebook as he tells of it (the effect `note`).
- Digging works only where the dog has found something: no blind digging, no junk.
- Five gulls circle over the plateau and the beach by day, come down to walk and peck or to swim on the sea (belly in the water, with a splash as they land and take off), and sleep by the nests at night. They are gone in a storm.
- A gull steals food left lying out (fish, crab, egg, mushroom, dishes; never coconuts, the bag or what is in hand), one at a time: it is noticed after about 6 seconds, circled over for 4, then taken. Food within 2 metres of the survivor or the dog, or near a fire, is safe, and so is all of it at night, while the survivor sleeps or reads, and while they are in a cave. What was stolen is gone, but all of it can be had again, so no quest is lost to a gull.
- There are no bats.
- The dog fetches, sniffs, stays and is petted; it chases gulls that come down near it, a thief before others, unless told to stay; it pulls no levers and fears nothing.
- The net trap has one place and holds only a crab.
- The end is the end card: the next island is told of, not seen.

**Seen, never explained** (see **Leaving things out**):
- The survivor wakes in the storm that broke the raft. The storm clears once the pot is found.
- At night a pair of eyes blinks out of the undergrowth here and there, and is gone when somebody comes near. What they belong to is never shown.
- The survivor, standing about, looks at what matters and starts, scowls or smiles at what happens (thunder, a drip, a shark, a thieving gull, the dog): seldom, and only one thing at a time. When the weather changes while they are awake, they stop and look up, surprised, before they say anything about it. When the lightning strikes the palm they jump, tremble and shout before they find words.
- The morning after the smuggler's soup, the bowl stands empty by the blanket: somebody was there in the night. It is gone when he goes back to his cove.

Open for this island: how much of the above is worth building, and the look of the scenes (all three can be changed in the scene editor; the story hangs on their markers).

### Island 2: what it needs

Written before the prototype, which covers most of it in a simple form. Based on what pixel-engine and this repo have today. Engine work is anything another game could use; the rest stays here.

**Already there to build on:**
- **Heights and cliffs:** the terrain height map, with slopes, cliffs and walking blocked across cliffs (`engine/world/terrain.ts`, `path.ts`).
- **Pieces on the grid:** buildings made of wall pieces on cell edges and roof pieces on cells (`engine/world/building/`). The hut already uses this.
- **Lights:** the day tint, and fires lighting a patch around them (`engine/world/daylight.ts`). The torch and campfire already use this.
- **Animals:** a dog preset (`engine/animals/animal-presets.ts`), and herds with poses and carrying (`herd.ts`).
- **People:** the character rig and the shared character editor, so the smuggler can be made in it.

**Engine work (pixel-engine):**

| Feature | What it means |
|---|---|
| Cave interiors | A second map per cave mouth, with a transition in and out. It is pitch dark there apart from carried and placed lights. |
| Cave editor | Caves made by hand in the scene editor rather than by code. See below. |
| Lantern light | A carried light that wind and rain don't put out. Probably a type of the existing lamp. |
| Bigger maps | An island 5 times the size: camera limits, and drawing only what's on screen if that becomes slow. |
| Skeleton | A bone-white rig preset with all the character animations and the wardrobe, placeable as a frozen frame; the skull detaches as a loose prop. |
| Dialogue UI | Speech bubbles for other characters, and 2–3 tappable replies (pixel-ui). |
| Build mode UI | A top-down grid overlay, a palette of pieces showing their costs, and tap to place. |
| More pieces | Floors and a kitchen corner (fire pit and pot), alongside the plank wall and thatch roof. Doors are in (scene doors on cell edges). |
| Companion | An animal that follows a character, lies down with it, and takes go, stay and fetch orders; built on the herd and path code. |
| Context menu | Tapping a creature shows a small menu of commands (the dog's). |
| Ground marks | Dig marks, and dug holes that stay in the ground. |
| New flora and animals | Rocky-island plants, bats, seabirds and spiders; webs as a prop that burns away. |

**Cave editor (spec).** A cave scene kind in the existing scene editor (`tools/scene`):
- **New → Cave** starts a map that is all solid rock. The map is made of 1×1 m cells, as for islands.
- **Carve and Fill tools:**
  - Carve drags open floor with the brush size, where size 1 is one cell. Fill drags rock back.
  - Rock walls appear by themselves on the edges the camera looks at, with their black caps. The front of a room has no walls and just ends at black.
  - Undo covers carve and fill.
- **Heights:** floors at any level, and rock is high ground (see **Heights, walls and ways**). The Raise, Lower, Shape and Material tools work in a cave as on an island.
- **Auto-dress:** rubble appears along the wall foot as you carve. Stalagmites, boulders, crystals and mushrooms are placed by hand.
  - Placing uses the existing Plant and Decor tools.
  - Crystals and mushrooms move from the game into engine decor: they glow, and they light the cells around them.
- **Wall torch:** a placeable torch on a wall that lights the cave.
- **Exit marker:** set on the cave's open edge. It lets daylight in and leads out. The island scene names which cave its mouth opens into.
- **Edit view:** lit as in the game, with a Bright toggle that lights everything evenly while carving. Play walks it with the lantern.
- **Settings:** size, darkness and tint (how dark and what colour the unlit cave is), and rubble amount.
- **The game loads its cave from an exported cave scene,** instead of generating it in `caveScene()`.

**Heights, walls and ways (built).** One model for islands and caves:
- **Height:** every cell has a whole level. Rock is ground at the rock level, so a cave is rock with floor carved out of it. Each scene has its own water line (none in a dry cave).
- **Shape:** each cell is smooth (it shares its corners with its smooth neighbours, so hills stay soft), cut (flat, with hard steps to what is beside it), a ramp (rising evenly over its run of ramp cells from one floor to the next) or a hole. A walker steps across an edge whose ends are within a level, onto ground that is not too steep.
- **Material:** sand, grass, stone, cave stone, dirt, brick or mine shoring. It gives a cell its top and its step faces, and on a cave's rock, its walls.
- **Rock in front of floor:** rock with only rock between it and the camera is never drawn. Rock that would hide floor is cut down to a stub for good, so every floor shows and nothing fades. Black silhouettes (jagged rock, stalagmites, stalactites) break up the cut edges.
- **Thin walls** stand on cell edges: plank, brick, stone or a fence. A wall counts its height from the higher side of a step. Walls the survivor stands behind dissolve, a straight run at a time; fences never do.
- **Ways:**
  - A **ladder** goes up a step of two levels or more; the survivor climbs it on the way.
  - A **hole** is a hole in the ground with a ladder down its back face, leading to another scene or another place in the same one.
  - A **door** stands on an edge, in a wall's place if there is one. It is closed (opened on the way), open, locked (it needs a key, used up) or hidden (it looks like the wall or the rock beside it; for now the hammer breaks through where the wall sounds hollow). The game saves each door's state.
- **The smuggler cave** shows most of it: a terrace sloping down to a hall with a pool, a ledge reached by a ladder, a brick store behind a locked door, and a daylight gap in the roof (the decor `roof-gap`: a beam by day, moonlight by night).

**Objects and the treasure chest (spec).** For the scene editor's Object tool and the game:
- **What can be placed:** every object preset (log, trough, hay, cabinet, cars and the rest) and the objects made in the object editor, in one picker, as the Animal tool offers saved animals and presets.
- **Rotating:** with the Move tool, select a placed object and turn it a quarter with a button or the R key. New objects face the way the last one was turned.
- **In the game, objects only stand in the way.** The crate keeps its pick-up and smash, and the chest opens. Nothing else is carried.
- **The chest looks like a classic pixel chest:** a box of dark planks, a domed lid of planks, grey iron bands round the box and lid, and an iron hasp at the front. It is built from object parts, so it turns all four ways and has an open state.
- **Opening:**
  - Its contents are chosen in the editor, from the island game's bag items, kept in a small shared list the editor reads.
  - A tap walks the survivor to it. The lid swings open over a few frames and then stays open, showing a dark inside.
  - What was in it goes into the bag. An opened chest stays open in the save.

**Game work (this repo):**
- Islands as content: a second island's map, quests and texts, with the first island's ending leading on to it.
- The smuggler: his dialogues, favours and reactions (to the skull, to spiders).
- The net trap's overnight catch, digging finds, the treasure chest and the map.
- Zones that open by story, the hidden door, the locked gates and their key.
- The dog's rules: when it barks and what it is scared of.
- Splitting `src/main.ts` (about 1,600 lines) so that each island's rules don't pile up in one file.

**Suggested order:**
1. Cave interiors and the lantern.
2. The smuggler and dialogue.
3. The dog as a companion with commands.
4. Build mode.
5. Cooking.
6. Digging and treasure.
7. Content and polish.

### Can the story be finished?

`src/story.ts` answers it from the data alone, for every island, in `npm test`: it walks the quests in order and, at each, works out what can be had by then and whether the quest's goal can be reached with it. Moving a quest, dropping a wash-up or changing a weather in the content shows up as "quest 6 "hut": the goal "hut" cannot be reached: nothing gives hammer". What it does not know: how many (four logs, four leaves), what is used up, and anything `main.ts` does that its small model leaves out (`HANDLER_YIELDS`, what each goal the code reports takes). `npm run playthrough` is the check for those: it plays the first island's tutorial in a real browser, from the first coconut to the raft sailing off, and `npm run playthrough:rocky` does the same for the rocky island (see the README).

## Survivor

- A player is a named character, kept on the device, with their own games and the same looks on every island. The first is made, and later ones are picked and made ("Players" in the menu), in **the wardrobe**: everyone stands in a line on a beach, the players first with their names under them, then the other kept characters, then strangers without end. Starting with a player goes on with their game; starting with anyone else asks for a name and begins a new one. Players can be renamed and, once asked, let go with their games. "New game" starts the island over as who plays. Whoever is in the middle is chosen, just by scrolling; from there the player starts, or goes close to dress them. A stranger is kept once changed or played; one's own can be let go. Everything can be undone.
- Close up, the categories are along the top, each button showing what is worn there, with the choices of the one open under them, its colours too. What there is to choose is one row along the bottom, scrolled through a fixed frame: whatever is in the frame is on, and colours are shown on the piece itself. Never two choices in one row.
- Dragging is never needed but works: a piece from the row onto the survivor, a piece off them, a colour onto whatever it falls on. A sideways drag or a scroll on them turns them, on with a flick.
- Everything is drawn in whole pixels, people at 8, the buttons at 4 or 2. It is laid out for an iPad on its side; any other screen gets that layout scaled, with more beach round it. A phone held upright is asked to be turned.
- Players may choose everything, all colours, trims and cuts; only tools, moods, poses and the skeleton are the wardrobe tool's. Clothes still look good without trying: a trim follows its colour until it is given its own, and strangers wear nine colours that go together, at most one bright piece each.
- On the island the survivor's face, their mood on it, is a button beside the bars: it opens the same close-up at any time, of them alone, the game standing still meanwhile. A new hat takes the place of one still lying on the beach.
- Copy and Paste carry a character as readable JSON, the same as the wardrobe tool's files.
- A costume (Santa's hat and coat) is there piece by piece like everything else, but hangs in its own colours, and no stranger wears it. The rest of Santa is red trousers, boots and a white beard.
- What players can wear is starred in the wardrobe tool: every garment has a star from the start, a new one too, and taking it away hides the garment from players and strangers. Who wears it already keeps it.
- Later: from the start on, only a player's clothes can be changed.
- Clothes can wear out over the days, once worn versions of them are painted.

## Numbers (now)

From `src/clock.ts`, `src/save.ts` and `src/content/items.json` (what each food fills); tune them there.

- Day: 10 minutes, the last minute of it sunset, then 30 s of dusk.
- Hunger empties in 15 minutes, energy in 20. Below 25% the survivor walks at half speed; at 0 they faint.
- A coconut gives 35% hunger, a fish 50%.
- The bag has 24 places. Things of a kind share one, however many, with their number on it, and stay where the player puts them.

## Open questions

- What the night creatures do for the game (food? materials?).
- What exactly a threat costs when it gets the survivor (time, items, an injury that slows them?).
- Who caused the wreck and why, and how the clues are spread over the islands.
- What the volcano does: a threat, a resource, the finale?
- How many islands, and which biome and person each one has.
- Whether the numbers above feel right over a whole week.
