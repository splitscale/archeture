+++
id = "blk_e81b"
section = "s4.8"
render_as = "deflist"
cites = ["src_app_rs_chat"]
origin = "agent"
rev = 3
+++

The state machine diagram shows the states of one chat in the app module. The states come from the `running` flag and the `agent_session` field of the Chat struct.

New
: The chat has no agent session. The next message starts a new agent session. Compact is not possible in this state, because there is nothing to compact.

Running
: An agent CLI process runs for the chat. The app refuses a new message, a compact or a clear until the run ends. chat_stop kills the process, and the reader thread then sends the done event.

Resumable
: The chat has the ID of an agent session from the last session event. The next message passes this ID to the agent CLI (`--resume` or `codex exec resume`). The compact command is available only for Claude Code.

done with session
: The run ends, and the agent CLI reported a session ID. The app clears the running flag and the process handle.

done without session
: The run fails before the agent CLI reports a session, for example because the program is not installed. The app writes a done event with the error text.

chat_clear
: The app removes the agent session ID and writes a cleared event. The transcript stays.

chat_close
: The app kills a running process and removes the chat tab. The transcript stays in the session file, and chat_open can reopen it.