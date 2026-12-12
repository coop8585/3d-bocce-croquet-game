# Croquet rebuild: backyard rules, Teams game, eight balls and bots

Design, 2026-12-12. Status: approved by Cooper on 2026-12-12, with one change he asked for (a bot replaces a person who leaves, section 7).

## Why

The way you shoot in croquet (aim, then power) is right. The way the game plays is not. Today it is an every-player-for-themselves race for up to four, with tournament-style hit rules. Cooper and Matthew play a backyard game: partners, up to eight balls, and a simpler rule for what you get when you hit another ball. This rebuild makes the phone game play like that one.

## What gets built

### 1. Shot rules (apply to every croquet game)

- A turn starts with one shot.
- **Wicket:** going through your next wicket, in the right direction, earns one more shot. Two wickets in one shot earn two. (Same as today.)
- **Far stake:** hitting it after the seventh wicket earns one more shot, and your trip back starts at once. (Same as today.)
- **Hitting another ball:** earns one thing, your pick of four buttons:
  1. **Send, foot on.** Your ball goes against theirs and stays put. Theirs is blasted away along the line you choose. That is your shot. Your turn ends.
  2. **Send, no foot.** Your ball goes against theirs and both roll along the line you choose. Theirs goes about three times as far as yours. That is your shot.
  3. **Mallet head away.** Your ball goes 9 inches from theirs, on the side you pick. Then you take one shot.
  4. **Play it here.** Your ball stays where it stopped. You take one shot.
- **Once per turn:** each other ball can earn you this only once in a turn, so you can hit Blue, then Red, then Black in one turn and get the buttons each time. Going through a wicket no longer resets it. (Today it does.) Cooper confirmed this reading.
- Bonus shots do not pile up, apart from two wickets in one shot. (Same as today.)
- **It counts everywhere:** a ball knocked through its next wicket or into its next stake by anyone gets the credit. That includes an opponent knocking you into the home stake to put you out, and a ball knocked into the far stake taking its place in the partner order. The player whose ball was knocked earns no extra shot from it. (Same as today.)
- A ball that leaves the lawn comes back a mallet head inside the boundary. (Same as today.)

Kept from today for the odd cases: if your ball goes through your wicket and then hits a ball in the same shot, both count. If it hits a ball first and then rolls through the wicket, the wicket does not count.

### 2. The Teams game (new, and the main croquet game)

- 4, 6 or 8 balls. Bots fill every spot a person does not take.
- Order of play is fixed by colour for the whole game.
- **On the way down everyone plays alone.** The order balls hit the far stake sets the partners: first with last, second with second-to-last, and so on.
- A pair is shown as soon as it is certain. Until then the screen says partners are decided at the far stake.
- **On the way back**, hitting the home stake after all 14 wickets takes you out. Your ball leaves the lawn and you wait for your partner.
- A stake only counts when your ball touches it. So you can run both end wickets and hold off the stake on purpose: at the far end to stay back, or at home to stay in and help your partner or bother the other teams. The risk is that someone knocks you into it.
- **A team wins when both partners are out.** The game ends there.

### 3. The race (today's game, kept as a second choice)

Two to four players, every player for themselves, first to hit the home stake wins. It uses the new shot rules above. It starts with no bots, but a person who leaves is replaced by one (section 7).

### 4. Eight balls

- Colours in order: Blue, Red, Black, Yellow, Green, Orange, then two more (Purple and Pink unless they read badly on the lawns). Shades are tuned so every ball stands out on both yards.
- The six player characters repeat when there are more than six balls.

### 5. Bots

- One skill level: a decent backyard player who makes the easy shots and misses some long ones.
- A bot goes for its next wicket or stake, and lines up first when the angle is bad.
- It takes a hit on a nearby ball when that helps it more than its wicket shot.
- After a hit it usually sets up a mallet head away, in line for its wicket. It sends an opponent away (foot on) when that opponent is sitting in front of its own wicket, or when the bot has no good shot of its own. It never sends its partner away.
- It always takes a stake when it gets there. Bots do not play the hold-back strategy.
- A bot's turn plays at the pace of watching a friend's shot, with no thinking pause.
- Bots are named after their character with "(bot)" after it.

### 6. Home screen and rooms

- Croquet gets a choice: **Teams** (4, 6 or 8 balls) or **Race** (2 to 4 players). Teams with 4 balls is the default.
- **Friends on their own phones:** the host picks the game and number of balls and sends the invite. Friends take seats as they join. When the host starts, every empty seat becomes a bot. The host can start alone.
- **Sharing one phone:** pick how many people are playing here (1 up to the number of balls). The rest are bots. This stays the side option it is today.
- Online, one phone plays the bots' turns and sends each one like any other move: the phone of the lowest-numbered seat that still has a person in it.

### 7. When someone leaves an online croquet match

Cooper's rule: a bot replaces them, and the same person can take the spot back.

- When a person leaves, a bot takes over their ball from its next shot. It keeps their name with "(bot)" after it. The match carries on for everyone else.
- If they leave in the middle of their turn, the bot finishes that turn from where it stands.
- The same person can come back. Their phone remembers the seat, so opening the game again shows "Rejoin your match". They take the ball back at the start of its next shot.
- If the person whose phone was playing the bots leaves, the next phone in seat order takes that job over.
- If everyone leaves, the match waits. Whoever comes back first picks it up. The room still closes 24 hours after it was made.
- This covers both croquet games. Bocce is unchanged: someone leaving still ends a bocce match.

### What you see

After a hit:

```
You hit Black (JBock).
[ Send, foot on ] [ Send, no foot ] [ Mallet head away ] [ Play it here ]
```

Top of the screen in a six-ball Teams game. Red and Green were third and fourth to the far stake, so they are partners. Blue and Orange got there first and second; their partners will be Black and Yellow, in whichever order those two arrive:

```
● Red  Coop (you) · Wicket 9 · 1 shot · partner: Green
Red 8 + Green 7 | Blue 12 (1st)  Orange 9 (2nd) | Black 5  Yellow 3
```

End of the game:

```
Blue and Orange win!
Both hit the home stake in 31 turns.
[ Rematch ] [ Leave ]
```

When someone leaves, and when they come back:

```
Matt left. A bot is playing Black for now.
Matt is back on Black.
```

On the home screen of a phone that left a match still running:

```
Your croquet match is still going (room K7QPD).
[ Rejoin your match ]   Forget this match
```

## Not in this build

- Angled no-foot shots that split the two balls in different directions. The no-foot send goes in one line.
- More than one bot skill level, and choosing bots at the start of a race.
- A way to hand a turn to a bot when a person goes quiet without leaving (closed the app, lost signal). That person still holds up the match until they come back or tap Leave.
- Coming back on a different phone, or a new friend taking a bot's seat after the match has started.
- The other croquet games Cooper mentioned. Teams is first.
- Any change to bocce, the yards, the player art, or how a shot is aimed and struck.

## What would make this a failure

- The shot feels different from today.
- Phones in the same room disagree about where the balls are or whose turn it is.
- Bots make people wait, get stuck, or play nonsense.
- Bocce breaks when this ships.
- A croquet match in progress when this ships goes wrong silently, instead of telling the players to start a new match.

## Approaches considered

**The game**

1. Rework croquet in place: keep the shooting, yards and ball physics, replace the rules with one rule set that runs both Teams and the race. **Chosen.** One set of rules to keep right.
2. Add Teams as a separate game beside today's croquet. Safer for today's game, but the same code would exist twice and today's game would keep the wrong hit rules.
3. Start croquet over from scratch. Throws away the shooting that is already right.

**Bots online**

1. One phone plays the bots and sends their moves. **Chosen.** Small server change.
2. The server plays the bots. Needs the ball physics rebuilt on the server.

Cooper left the how to Claude, so both choices are Claude's calls.

## Calls Claude made (Cooper can overrule any of them)

- The race stays as a second choice.
- A team wins when both partners are out, and the game ends there.
- On a no-foot send your own ball moves, so if it runs your next wicket or hits a ball you have not hit this turn, it earns the usual bonus. On a foot-on send your ball does not move, so the turn always ends.
- A wicket and a hit in the same shot: the wicket counts as progress, and the hit's four buttons replace any shots you had left. So running two wickets and bumping a ball in one shot gives you the four buttons, not two shots plus the buttons. This is how today's game treats a hit, and it is one line to flip.
- When the update ships, a croquet match already in progress cannot carry on: the new rules keep score differently. Phones in that match get a clear message to start a new match. Matthew should release when nobody is mid-game.
- The no-foot send moves their ball about three times as far as yours.
- Mallet head away means exactly 9 inches, on any side you pick.
- Bot behaviour as listed above, one skill level.
- The two extra colours, and bot names.
- Around Cooper's leaving rule: coming back works from the same phone only; the bots are played by the lowest-numbered seat that still has a person; the rule covers the race as well as Teams; a person takes the ball back at the start of its next shot, not mid-shot.

## Notes for the builder

Constraints from the project's own rules (`CLAUDE.md` in the repo):

- Feet, inches and mph on screen. Never metric.
- The ball physics must stay deterministic. A move travels as aim, power and a snapshot of the result; other phones replay it and then take the snapshot as the truth.
- Every new move field must be added to the checks in `netlify/functions/room.mjs`.
- Players are most of the drawing cost on a phone. Eight figures must not all be built or drawn when one is on screen.
- `npm run check` (lint, typecheck, tests, build) must pass. Nothing is installed in the folder yet, so `npm ci` comes first.
- Work on branch `croquet-teams` in Cooper's fork. Never push to Matthew's `main`: that is a live release. Matthew sees a preview and a pull request first.
- Commits use the GitHub no-reply address. Credits stay as they are.

Where the changes land:

- `sims/croquet/rules.js`: rewritten. One engine with a mode (`teams` or `race`). The per-turn "already hit" list replaces deadness and is cleared only when the turn ends. The after-hit phase offers four options. It tracks the order balls reach the far stake, works out partners (rank k pairs with rank N-1-k, certain once both are in or only one ball is left), marks balls out, and decides the team win. Pure logic, as today.
- `sims/croquet/course.js`: eight colours.
- `sims/croquet/game.js`: any number of balls up to eight; the four-button choice; placing for the sends and the mallet-head option; the two send shots; removing a ball that is out; partner display; a compact scoreboard for eight; the bot turn driver; the team win banner.
  - Foot-on send: the striker's ball is not struck. The other ball is launched along the line from the striker's ball through it, at about the speed a normal shot of that power gives. No hit is recorded between the two.
  - No-foot send: both balls are launched along that line, the other ball faster, so that on level grass it travels about three times as far.
  - Today's "croquet stroke" strikes the striker's ball into the touching ball, and the physics leaves the striker's ball almost dead. It already behaves like a foot-on send. It is replaced by the two sends above.
- `sims/croquet/bot.js`: new, pure logic. Given the match state, ball positions, court and a random source, it returns the bot's aim and power, and its choice after a hit. It may try candidate shots on a copy of the world. Small aim and power error makes it miss sometimes.
- `netlify/functions/room.mjs`: croquet rooms carry a mode. Teams rooms have 4, 6 or 8 seats and keep that number at the start; seats with no person become bots, listed on the room. A stroke for a bot seat is accepted only from the driver: the lowest-numbered seat that is not on the bot list. A new shot-kind field on a stroke (`foot`, `roll` or absent) is validated.
- Leaving and coming back, in `room.mjs`: in a started croquet room a `left` event puts that seat on the bot list (the player record and its token stay). A new `back` event, accepted only with that seat's token, takes it off again. Both are stored as events so every phone sees them in order. Bocce rooms keep today's behaviour. Check that a stroke with eight players still fits the 8,000-byte event limit.
- Matches that straddle the release. File names are not hashed, so one phone can reload into the new code while another keeps the old page, and every stroke carries the full rules state, whose shape changes. Do not convert between the two. Stamp new rooms with a rules version, and have the phone send its version when it creates, joins and sends a move.
  - The server refuses a join or a move from a phone whose version is older than the room's.
  - New code that opens a croquet room with no version stamp (made before the release) does not try to play it: it shows "The game was updated. Start a new match." and leaves the room.
  - New code that receives a refusal for its version shows "Reload to get the latest version."
  - Bocce rooms are not affected: their state does not change.
- `app.js`: Teams or Race choice, ball count, eight player slots and names, the lobby showing open seats as future bots, starting local games with bots, and telling the game which seats are bots and whether this phone drives them.
  - Leaving a started croquet match keeps the saved seat and marks it as left, instead of clearing it. The home screen then offers "Rejoin your match" (which sends `back` and walks into the room, as the reload path does today) and "Forget this match".
  - Today the shell keeps `left` events to itself and shows "The match cannot go on without them". For croquet it passes `left` and `back` to the game instead, which changes its bot list, works out again who drives the bots, and says who left or came back. The bocce banner stays.
  - A phone that takes over as driver in the middle of a bot's turn plays that turn from the last snapshot. The room's sequence check already refuses a second copy of the same move.
- `README.md` and the repo's `CLAUDE.md`: the rules sections updated to match.

Tests:

- `test/croquet-rules.test.js` rewritten for the new rules: each of the four options, once per turn with no reset at a wicket, a foot-on send ending the turn, partner pairing for 4, 6 and 8, a ball knocked into the far stake taking its rank, a ball knocked into the home stake going out, out balls skipped, the team win, and the race still working.
- New bot tests: a bot alone finishes the course on both yards within a set number of turns; an all-bot game of 4, 6 and 8 reaches a winning team; the same random seed gives the same game.
- `test/room.test.js`: modes, 4/6/8 seats, bots listed at the start, bot strokes refused from anyone but the driver, a seat becoming a bot on `left` and a person again on `back` (right token only), the driver moving on when the driver leaves, the shot-kind check, the version stamp and its refusals, and bocce rooms unchanged.
- `test/physics.test.js`: the two sends (who moves, how far, same result every time).

Left to the builder: gestures for placing a ball, the exact colour shades, the layout of the eight-ball scoreboard, bot tuning numbers, and how figures are shared or built lazily.

## To decide at delivery (not blocking the build)

Matthew's rule is a preview before anything goes live, and real-finger testing on iPhones is his and Cooper's. Claude cannot publish to Matthew's Netlify site. The likely answer is a throwaway preview site on Cooper's own Netlify account, which needs Cooper's yes when the time comes.
