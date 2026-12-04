# Shot list: archeture v0.3.0 release video

Superseded on 2026-12-03 by the shots table in [plan.md](plan.md). This is the first, screen-recorded version.

The frames below come from the app at the take's window size, 1600x1000, on a copy of this repo. They show where each shot starts and where its zoom lands. The plan is in [plan.md](plan.md), and the voiceover script in [voiceover.md](voiceover.md).

Format: 16:9, 1080p, no text on screen, voiceover added as separate audio.

| Shot | Beat | Time | Frame | Action | Zoom |
| --- | --- | --- | --- | --- | --- |
| 1 | 1 | 0 to 4 s | ![](shots/01-sad-block.png) | The SAD rests on 4.7 Interaction view, at the discussion of the chat run. The outline shows 4.7 in the normal colour. | Wide until 2.5 s, then `depth: 1` on the discussion |
| 2 | 2 | 4 to 12 s | ![](shots/02-stale.png) | `send()` in `src/app.rs` is renamed by the take script. About 3 s later the graph rebuilds: the warning "The cite src_app_rs_send is not in the graph." appears under the block, 4.7 turns orange in the outline, and the footer warnings go from 0 to 1. | `depth: 2` on the warning, then pull back to show the outline and the footer |
| 3 | 3 | 12 to 16 s | ![](shots/03-issues.png) | Click the footer counts. The list shows Fix all with agent and the stale cite. Click **Fix with agent** on the issue. | `depth: 2` on the issue list |
| 3b | 3 | 16 to 21 s | No frame: the real agent writes it during the take | The agent's chat steps run (sped up), then the block shows the new text and the warning is gone. | `depth: 1` on the block |
| 4 | 4 | 21 to 25 s | ![](shots/04-case.png) | Test Specification, TC-008. The Condition row shows the COND-008 chip. | `depth: 2` on the Condition row |
| 5 | 4 | 25 to 27 s | ![](shots/05-condition-row.png) | Click the chip. Section 4 scrolls to COND-008 and the row flashes. | `depth: 2` on the row, in before the click lands |
| 6 | 4 | 27 to 30 s | ![](shots/06-status.png) | Back on TC-008, open Status and pick **Passed**. | `depth: 2` on the dropdown |
| 7 | 5 | 30 to 35 s | ![](shots/07-notes-bar.png) | Project Charter. Ctrl + Alt + J opens the notes bar. The first note is in, the second is typed. | `depth: 1` on the bar and the notes above it |
| 8 | 5 | 35 to 38 s | ![](shots/08-meeting-notes.png) | Esc closes the bar. Section 0 shows both notes with their time. | `depth: 2` on Section 0 |
| 9 | 6 and 7 | 38 to 48 s | ![](shots/09-agent-reads-docs.png) | Take B: Claude Code asks which test cases cover the conflict bar, calls `doc_graph`, and answers TC-007 and TC-008. Hold the answer to the end. This frame is a mock-up built from the real `doc_graph` answer; the take records the real terminal. | `depth: 1` on the tool call, then on the answer, then wide for the hold |

## Notes for the take

- The flash on the COND-008 row (shot 5) is faint in the dark theme and fades in about 1.4 s. The zoom must be in before the click, or the flash needs to be stronger before recording.
- The status dropdown (shot 6) opens above the field and covers Expected result. That is fine for the beat, but the zoom must hold both the field and the list.
- The header shows the project's folder path. Start the copy from a short path, such as `~/demo/archeture`, so the path reads cleanly and shows no user name.
- Do not open the **Agent** menu: it shows the account e-mail and plan usage.
- Shot 2 needs the code watcher on (the default) and the graph current before the take, so the block starts clean.
