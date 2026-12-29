# Skipped steps

Each time that the agent skips a step of [CLAUDE.md](../CLAUDE.md), newest first. Times are Spanish time. It is public: what
happened, never what was said in the chat.

| When | Issue | Step that was skipped | What happened | Who noticed |
|---|---|---|---|---|
| 2026-12-29 13:39 | #70 | Always work from the folder of the workspace | The conversation was started in `k9x-etl`, and the agent wrote the spec without saying it. The record could not find its tokens, which were counted by pointing the same script at the other folder | Agent, when the count failed |
| 2026-12-24 15:35 | #16 | Each issue is built with a new context | The agent did not open a clean context, neither a new agent nor a new conversation. It built it in the one of #2 | User |
| 2026-12-24 15:35 | #16 | The times of the record are never written by hand | The start of its spec was put in the notes afterwards, from the time of the session | Agent |
| 2026-12-24 15:30 | #3 | Each issue is built with a new context | The same: the agent did not open a clean context, and built it in the one of #2 | Agent, once the user had noticed it in #16 |
| 2026-12-24 15:30 | #3 | The times of the record are never written by hand | The start of its spec was put in the notes afterwards, from the time of the session. The record did not exist when it was written | Agent |
| 2026-12-24 15:27 | #16 | The record starts when the card is taken | The spec was written without starting it, although `record.py` had just reached `main` | Agent, at 15:36 |
| 2026-12-24 15:07 | #3, #13, #14, #15, #16 | The start date is filled in each time the board is opened | Five cards had none | User |
