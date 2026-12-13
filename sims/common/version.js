// The version of the croquet rules a phone plays by. A croquet move carries the whole state of the match, and that state
// changes shape when the rules do, so the room function turns away a phone that is on another version (its page is stale)
// and a phone will not carry on a match that was started on an older one.
// 1: before versions (a room with no version). 2: Teams, bots and the four choices after a hit, never released on its own.
// 3: those joined with doubles, the round count and the lost turn.
export const CROQUET_VERSION = 3;
