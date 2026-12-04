# Release video plan: archeture v0.3.0 (revised 2026-12-03)

## Direction

Close shots of the real interface, in 4K, in the style of "Introducing Linear Releases" and "Introducing Linear Diffs". Wide shots that dolly out, and one flat wide of the whole app, give context. The film has no voiceover, no title cards and no text over the app. Music and effects come from ElevenLabs.

## Message

Change the code, and archeture shows which docs no longer match, then helps you fix them.

## Catch phrase

**Your docs don't do this.**

It goes in the words around the film: the post's first line, the video's title or description, and the thumbnail. It sits best right before the moment it points at, the squiggle that appears when the code changes (shots 6 to 8). The film itself keeps no text on screen (see Direction). To show it in the film, the one place is a final card after shot 22, which would change that rule.

## Look

| Trait | Rule |
| --- | --- |
| Ground | The app's dark theme, `rgb(28, 28, 30)`, also past the edge of the page |
| Falloff | Blur only (none in shot 5), no vignette: camera depth of field, plus a lens blur that grows toward the frame edges |
| Camera | Every shot moves. Close shots push in or follow the action; wide shots dolly out from a detail to the whole window |
| Cuts | Straight cuts on the bar (2.5 s), with dips to black after shots 5 to 9 |
| Finish | Light grain over the whole film |
| Format | 3840x2160, 60 fps, 72.5 s, H.264 |

## Shots

| No. | Time (s) | Comp | What happens | Camera |
| --- | --- | --- | --- | --- |
| 1 | 0 to 2.5 | `a1_start` | A fresh start screen; Choose folder | Title, then down to the button |
| 2 | 2.5 to 5 | `a2_folder` | `~/dev/archeture` is open and has no documents; New document | Path, then down to the row |
| 3 | 5 to 10 | `a3_newdoc` | The New document dialog: kind, title, outline, Create empty | Travels across the dialog |
| 4 | 10 to 12.5 | `a4_created` | The new, empty document | Wide dolly out |
| 5 | 12.5 to 17.5 | `w0_app` | The whole app, chat open: the agent writes 4.1 to 4.8 and the page follows its latest write | Wide, flat and sharp, no blur; a slow pull back on a near-black ground |
| 6 | 17.5 to 22.5 | `01_code` | `fn send(` becomes `fn start_run(` | Close on the line |
| 7 | 22.5 to 25 | `02_outline` | 4.7 turns orange in the outline | Close |
| 8 | 25 to 30 | `03_para` | The squiggle, then its hover card | Close, low angle |
| 9 | 30 to 32.5 | `04_fix` | Fix all with agent | Close on the button |
| 10 | 32.5 to 37.5 | `05_chat` | Claude Code replaces the stale cite | Close on the chat |
| 11 | 37.5 to 40 | `06_clear` | The squiggle clears at 38.4 s; the music lifts | Close |
| 12 | 40 to 42.5 | `07_noproblems` | Problems shows 0 and 0 | Close |
| 13 | 42.5 to 45 | `w1_sad` | The architecture document | Wide dolly out |
| 14 | 45 to 47.5 | `08_chip` | The COND-008 chip | Close |
| 15 | 47.5 to 50 | `09_row` | The condition row blinks | Close |
| 16 | 50 to 52.5 | `10_status` | Status goes from Todo to Passed | Close |
| 17 | 52.5 to 55 | `w2_test` | The test specification | Wide dolly out |
| 18 | 55 to 60 | `11_notes` | A note is typed, lands in the list, Commit | Follows the caret, then swings to Commit |
| 19 | 60 to 62.5 | `12_done` | The note is in Section 0 | Close |
| 20 | 62.5 to 65 | `w3_charter` | The project charter | Wide dolly out |
| 21 | 65 to 67.5 | `13_export` | Export, PDF | Close |
| 22 | 67.5 to 72.5 | `14_agent` | The agent works while the page scrolls, then a person types section 2; fade out | Chat, then wide dolly out to the whole app |

`14_agent` replaces the wordmark close-up (`14_mark`).

## Pointer (post-process)

Screenshots do not include the mouse pointer, so one is added after the shots are rendered. It is a transparent overlay on its own FilmCraft track. Its position comes from each shot's camera path, so it sits on the page in perspective and moves with it. A press shrinks the pointer for about 0.1 s and lands on the same frame as its click sound.

| Shot | Pointer |
| --- | --- |
| 1, 2, 3 | Moves to Choose folder, New document and Create empty; presses each |
| 9 | Moves to Fix all with agent; presses |
| 14 | Moves to the COND-008 chip; presses |
| 16 | Opens the list, moves to Passed; presses |
| 18 | Moves to Commit after the note lands; presses |
| 21 | Moves to PDF; presses |
| 8 | Rests on the squiggle for the hover card; no press |
| Others | No pointer |

## Sound

| Track | Source |
| --- | --- |
| Music | ElevenLabs take 4, made longer with whole-bar loops (5 s twice and 7.5 s once in the intro, 10 s after the lift). No new generation |
| Effects | Clicks: "mouse clicks" by chestnutjam, Freesound 399443, CC0 (https://freesound.org/people/chestnutjam/sounds/399443/). Key taps: ElevenLabs. All placed on the actions on screen. Each pointer press has a click |
| Mix | Built in FilmCraft from separate clips: Music (5), Clicks (8) and Typing (57). Measured on a copy of the mix: see the levels in the project. The export can normalize to -14 LUFS |

## How it is made

1. Capture: the release build runs on copies of this repo, and Chromium takes stills at 3 to 8 times the page size. Shot 5 is a sequence of 102 frames and shot 22 one of 152.
2. Compose: EffectCraft places each capture on a plane under a 3D camera with depth of field and renders each shot. The GPU runs out of memory on many shots, so the CPU renders them.
3. Assemble: FilmCraft puts the shots, the grain and the two audio tracks on one sequence and exports the film.

## What is real

- Every interface frame is from the running app, and shots 5, 10 and 22 use real Claude Code runs. Shot 5 plays about 13 times faster than it ran, and shot 22 about 5 times.
- The folder dialog belongs to the desktop, not the app, and is not filmed. The capture script answers it with the folder.
- The person who scrolls and types in shot 22 is a script. A script also scrolls shot 5 to the latest write; the app does not do that by itself. The agent writes whole blocks, so no agent text is shown as typed.
- The header path in shots 5 and 22 was replaced with `~/dev/archeture`, because those runs needed the real home folder. Shots 1 to 4 and the other wide shots show a real `~/dev/archeture`.
- Camera moves, blur, grain and the mouse pointer are added.

## Rules

- No user name or private path on screen, and the Agent menu stays closed: it shows the account e-mail and plan usage.
- The film stays out of the repository.
- Nothing is posted without the user's explicit yes for that post.

## Status

- [x] Captures, comps and previews of all 22 shots
- [x] 4K render of all 22 shots
- [x] Pointer overlay, with each press on its click sound
- [x] FilmCraft assembly of the 72.5 s film, checked on stills
- [ ] Final export and review. Waits for the user's go-ahead
- [ ] Release of a build with `remove_code_ref`. In the published 0.3.0, Fix with agent cannot clear a stale cite, so shots 10 to 12 show behavior that release does not have

## Superseded

The voiceover (`voiceover.md`), the title cards, the Claude Code terminal shot, the CSS stage and the screen-recording [shot list](shot-list.md).
