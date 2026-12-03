# OpenScreen demo plan: archeture v0.3.0 release video

## Request

Plan the release video for archeture v0.3.0 with the `openscreen-demo` skill. Plan only: nothing is recorded yet. Nothing is posted without the user's explicit yes.

## Decided so far (2026-12-03)

- Format: 16:9, 1920x1080, no mouse-follow, as the user asked for the last video. Ending: a launch demo for the GitHub release and X, 40 to 50 s.
- No text overlay (decided 2026-12-03): no callouts, no title card, no burned-in captions. The picture and the zooms carry each beat. The explainers below are the voiceover.
- Audio is separate (decided 2026-12-03): the take records no microphone and no system sound. The voiceover is its own recording, made after the cut and laid onto it. The video is delivered silent as well as mixed, and the voiceover as its own file.
- OpenScreen 2.4.0 at `~/Applications/Openscreen.AppImage`, MCP server registered at user scope.
- Demo data: a copy of this repo in the session scratchpad, so the rename in beat 2 never touches the real code. `.archeture/` is tracked in git now; the copy keeps the real one untouched as well.
- The agent in beat 3 is the real Claude Code, not a stand-in. Its wait is fast-forwarded with `addSpeed`, never faked.

## Message

Change the code, and archeture shows which docs no longer match, then helps you fix them.

## Storyboard (about 46 s, 16:9)

| Time | On screen | Zoom on |
|---|---|---|
| 0 to 4 s | The SAD at the block that describes a chat run (cites `send()` in `src/app.rs`) | wide until 2.5 s |
| 4 to 12 s | In a terminal beside the app, `send` is renamed. Three seconds later the graph rebuilds: the block turns stale and the footer count goes up | the block status, then the footer |
| 12 to 21 s | Open the issue list, click **Fix with agent**; the agent rewrites the block (wait sped up) | the issue, then the new text |
| 21 to 30 s | Test Specification: click the `COND-008` chip in TC-008, Section 4 flashes the row; back in the case, set Status to **Passed** | the chip, the row, the dropdown |
| 30 to 38 s | Project Charter: Ctrl + Alt + J, type two meeting notes, Enter; they land in Meeting notes with the time | the notes bar and Section 0 |
| 38 to 46 s | Claude Code in a terminal: "which test cases cover the conflict bar?" It calls `doc_graph` and answers TC-007 and TC-008 | the tool call and the answer |
| 46 to 48 s | Hold on the answer | wide, hold |

## Explainers (voiceover for each beat)

Budget: about 2.3 spoken words a second, with half a second of air at each end. Each line states only what the screen shows and what the code really does.

| Beat | Time | Words max | Explainer | What it rests on |
| --- | --- | --- | --- | --- |
| 1 | 0 to 4 s | 8 | archeture ties every doc block to your code. | Each block keeps `cites`, IDs of nodes in the code graph (`src/doc.rs`, `Block`). |
| 2 | 4 to 12 s | 17 | Rename a function. The graph rebuilds from the syntax tree, and the citing block turns stale. | The code watcher rebuilds `graph.json` 3 s after a change, with no model (`src/app.rs`, `code_worker`). A cite missing from the graph makes the block stale (`src/doc.rs`, outline status). |
| 3 | 12 to 21 s | 19 | Validate flags the stale block. Fix with agent sends it to Claude Code, which rewrites it from the graph. | `validate` reports cites not in the graph. The agent reads the graph through the MCP tools and writes with a rev check (`src/mcp.rs`). |
| 4 | 21 to 30 s | 19 | Each test case mentions its condition by ID. One click finds the row. The status is a dropdown. | A Condition row holds `[COND-008](#id:COND-008)`; validate checks the ID exists in Section 4. Status options come from the defaults and the values in use (`web/src/fields.ts`). |
| 5 | 30 to 38 s | 17 | In a meeting, Ctrl Alt J saves a note with the time. The agent drafts the charter. | `append_note` adds one line to Section 0 with no rev check (`src/app.rs`). The charter prompt drafts the other sections from those lines (`src/kinds/charter.toml`). |
| 6 | 38 to 46 s | 17 | Your own agent reads the docs too. doc_graph gives it a map, not the whole text. | `doc_graph` returns one line per section, block, row and link, about a third of the text's size (`src/docgraph.rs`). |
| 7 | 46 to 48 s | 4 | archeture 0.3, on GitHub. | |

Spoken at a normal pace, each line ends at least half a second before its beat does. They are never shown on screen. Without a voiceover, they become the text of the X post and the release note, in the same order.

## Takes

- Take A (beats 1 to 5): the app window, `chrome --app=http://127.0.0.1:4310 --window-size=1600,1000 --user-data-dir=<temp folder>`. The rename in beat 2 runs from a script while the app records, so the window stays clean; a second, small terminal take of the rename is optional, inserted with `insertClip`.
- Take B (beat 6): a terminal window with Claude Code, connected to `archeture -C <copy> mcp`, large font, no prompt that shows the user name or path. Joined after take A with `insertClip`.
- Drive take A with a Playwright script and hand its log to `setPointerTrack`, or the user drives the real mouse with `waitForRecording`.

## Staging notes

- Copy the repo to the scratchpad without `target/` and `node_modules/`; start `archeture -C <copy> open --no-browser --port 4310`.
- Before the take: the copy's graph is current, and validate shows no stale block, so beat 2 starts clean.
- Do not open the **Agent** menu in the header: it shows the account e-mail and plan usage.
- Hide the folder path in the header (it shows the scratchpad path) with a blur, or start the copy from a short path such as `~/demo/archeture`.
- Beat 6 asks the real agent: run it once before the take so the answer is known, and keep the take's answer only if it matches the docs.

## Edit notes

- `setAspectRatio` `16:9`, `setEditorSettings` with `formatFollowCursor: false`.
- Cut the setup, the agent wait (or `addSpeed` it), and the gap between the rename and the rebuild down to about one second.
- Zooms: `addAutoZooms` after the cuts, then `depth: 2` on the stale status, the chip and the dropdown; `depth: 1` where the action and the result are apart (the footer count, the notes bar and Section 0).
- No `addAnnotation` text and no captions. A blur annotation only if something private shows.
- Export 1080p MP4. Review with `getContactSheet` and `getFrames` at each beat before handing it over: with no text, each beat must read from the picture alone, so each zoom has to land on the thing that changes.

## Audio (separate from the picture)

1. Cut the picture first, silent, to the beat times above. Lock it: after this, no trim moves a beat.
2. Record the voiceover as one WAV file, 48 kHz, one take per beat or the whole script in one go. Read each line to the cue sheet below, while the silent cut plays.
3. `importMedia` with the WAV, then `addAudio` per beat at its cue, so each line can move on its own. Duck nothing: there is no other sound.
4. Level: about -14 LUFS integrated, true peak at -1 dBTP or lower (`getAudioReport`).
5. Export twice: `archeture-0.3-silent.mp4` and `archeture-0.3.mp4` with the voiceover. `exportAudio` writes the voiceover alone, `archeture-0.3-voiceover.wav`, for re-use and for other languages.

Cue sheet (ruler seconds of the locked cut):

| Cue | Starts at | Ends by | Line |
| --- | --- | --- | --- |
| 1 | 0.5 s | 3.5 s | archeture ties every doc block to your code. |
| 2 | 4.5 s | 11.5 s | Rename a function. The graph rebuilds from the syntax tree, and the citing block turns stale. |
| 3 | 12.5 s | 20.5 s | Validate flags the stale block. Fix with agent sends it to Claude Code, which rewrites it from the graph. |
| 4 | 21.5 s | 29.5 s | Each test case mentions its condition by ID. One click finds the row. The status is a dropdown. |
| 5 | 30.5 s | 37.5 s | In a meeting, Ctrl Alt J saves a note with the time. The agent drafts the charter. |
| 6 | 38.5 s | 45.5 s | Your own agent reads the docs too. doc_graph gives it a map, not the whole text. |
| 7 | 46.2 s | 47.8 s | archeture 0.3, on GitHub. |

Each line starts half a second after its beat and ends half a second before the next one, so the voice never runs over a cut. Say "doc graph" for `doc_graph`.

## Deliver

- Three files: the silent MP4, the MP4 with the voiceover, and the voiceover WAV. Plus one frame and drafts for the GitHub release note line and an X post. Attach or post nothing without the user's yes for each one.

## Previous video (2026-12-02)

The v0.2 demo: `~/Videos/archeture-demo/archeture-demo-16x9.mp4` (16:9, 59 s, no callouts) and `archeture-reels.mp4` (9:16, older cut).
