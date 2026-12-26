# Records

How each issue went, in the same format, to compare them and improve the way of working. `scripts/record.py` writes them;
they are not edited by hand. When each thing is noted is in [CLAUDE.md](../CLAUDE.md).

Times are in UTC. An empty list means that there was none, and `null` that it is not known.

| Field | What it means |
|---|---|
| `issue`, `title`, `repos`, `size` | As they are on the issue and on the board. `size` is S, M or L |
| `visual` | It has the `visual` label: it has to be seen to be judged. It needs examples and drafts, so it is not compared with the rest |
| `recovered` | It was rebuilt afterwards. See below |
| `columns` | Each change of column on the board. The one to Published is added by a later record, or by `record.py sync` |
| `built_in` | Each time that the building started, or went on in another place: `where` it was (`conversation`, `agent` or `unknown`), and the `others`, the issues that its conversation had already worked on. A new agent can build in a conversation that has others. Without the field, or with `null`, it is not known |
| `spec.edits` | Each time the comment of the spec was edited after it was written, for any reason |
| `spec.changes` | The edits that changed what was going to be done, and their `cause` |
| `attempts` | Each draft or attempt: when it started, when the user had it in front (`seen`), when it ended, its `result` (`kept` or `dropped`) and why. `tokens` counts everything between its start and its end |
| `checks` | Each run of a check, with whether it passed and its seconds. The attempts that a check took are its runs until it passes. In k9x-etl, `check` is always `null`, because it is private |
| `tokens` | The tokens of each phase, without what was read again from cache. The spec ends when the build starts |
| `definition.enough` | Whether the definition was good enough when the building started |
| `definition.helped` | What would have helped |

**Causes of a change in the spec**

- `not-asked`: the agent had to ask it before writing the spec, and did not.
- `not-understood`: it was said, and the agent understood something else.
- `new-idea`: nobody could know it when the spec was written.

**Recovered records**

- They come from GitHub, the comments of the issue and the session. The causes were judged afterwards.
- The tokens of their attempts are only the ones of their agents. `tokens_include` says which attempts were counted together,
  by their order, starting at 1. The others of the group have `null`.
