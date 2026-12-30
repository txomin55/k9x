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
| `rework` | What was not right each time that the card came back from To test, and its `cause`. Without the field, it is not known |
| `tokens` | The tokens of each phase, without what was read again from cache. See below |
| `models` | The same phases, by the model that answered, and what was read again from cache. See below |
| `agents` | For each phase, how many agents answered in it, `number`, and their `tokens`, which are part of the ones of the phase. See below |
| `definition.enough` | Whether the spec was right without having to correct it. See below |
| `definition.helped` | What would have helped, as the agent proposes it |

**Phases**

- `spec`: until the card moves to Spec review.
- `review`: until it moves to In progress, which approves the spec. It is `null` if the card was not seen moving to Spec review.
  With no questions it is not 0, as the closing message of the agent falls in it.
- `build`: until the record is closed or, if the card came back, until its first move to To test.
- `rework`: from that move on, all the returns together. It is 0 if the card never came back.

The records without `review` are older, and have only two phases: their `spec` goes until the agent started the build. To compare
them, add `spec` and `review` in the new ones. What the agent read between the approval and the start of the build was in the
`spec`, and now is in the `build`.

**Models**

In `models`, each phase has one entry for each model that answered in it, by its whole name, with the conversations and their
agents together. Each attempt has its own `models` too, with the entries directly by model.

| Figure | What it is | In `tokens` |
|---|---|---|
| `first_read` | Read for the first time, and not written to the cache | Yes |
| `cache_5m` | Read for the first time and written to the cache, to be kept for 5 minutes | Yes |
| `cache_1h` | The same, to be kept for 1 hour | Yes |
| `output` | Written by the model | Yes |
| `read_again` | Read again from the cache | No |

So in each phase, the first four figures of all its models add up to the one of `tokens`. They do not cost the same: each model
has its price, and for each one, writing to the cache for 1 hour costs more than for 5 minutes, and reading again much less
than the first time.

A phase that is `null` in `tokens` is `null` in `models`, and a phase in which nobody answered is `{}`.

The older records got `models` afterwards, only where counting again gave exactly the figure that they had:

- #1 and #2 have no notes of when their phases started: `models` is `null`, also in the attempts of #2.
- The `build` of #16 is `null`, as counting again did not give its figure.

**Agents**

`agents` has the same phases as `tokens`, such as `{"number": 1, "tokens": 500}`. The conversations of the issue are not in it,
and a fork counts as an agent. A phase that is `null` in `tokens` is `null` in `agents`, and a phase with no agents has two
zeros. An agent that works in two phases is in the `number` of both, so the numbers are not added up.

The older records got `agents` afterwards, with the same rule as `models`:

- #1 and #2 have no notes of when their phases started, so they do not have the field.
- The `build` of #16 is `null`.

**Causes of a change in the spec, or of a return from To test**

- `not-asked`: the agent had to ask it before writing the spec, and did not.
- `not-understood`: it was said, and the agent understood something else.
- `new-idea`: nobody could know it when the spec was written.
- `fault`: it was well defined, and it does not work. Only for a return.

**The definition**

The first row that is true gives `definition.enough`:

1. `false` if a change of the spec or a return from To test has the cause `not-asked` or `not-understood`. `new-idea` and
   `fault` do not count.
2. What the user said, if they said something.
3. `true` if the issue is published. Until then it is `null`: not known yet.

**What was left out**

`process.json` is not the record of an issue. It is the list of the tokens that an issue left out of its record because they
were about something else, such as the way of working, and that no other issue counts. Each issue has one entry at most, which
is written again if the record is, and the list is ordered by day.

| Field | What it means |
|---|---|
| `day` | The day, in UTC, on which what was left out began |
| `issue` | The issue that left it out |
| `tokens`, `models` | As in a record: by model, and `tokens` is the sum of its figures without `read_again` |

- What another issue counts in the same conversation is not added, and what two issues leave out is added once. So when an
  issue leaves out the work of another that is still open, nothing is added.
- It has no times and no text.
- It is not the whole cost of the way of working: the conversations that have no issue are not in it, nor anything of the
  agents, which `--skip` does not touch.

**The report**

`python3 scripts/record.py report` prints all the records together, in three tables with a row for each issue: the tokens of
each phase, the corrections and the time in each column. It only reads the files, so an issue that is still open appears as it
was when its record was last written.

- An empty cell is what is not known, and 0 is none. An asterisk after the number marks a recovered record.
- `Total` is the sum of the phases that are known. The older records have no `Review`, as it is inside their `Spec`.
- `Agents` is the tokens of the agents in all the phases, and their share of `Total`. It is empty when it is not known for a
  phase that has tokens: in #1, #2 and #16.
- `not-asked`, `not-understood` and `new-idea` count the changes of the spec. `Returns` counts the entries of `rework`,
  whatever their cause.
- `Failed checks` is how many runs failed, of all the ones that were made, also before changing anything.
- The times are from the clock, with nights and weekends, so they are not hours of work. The column from which the first move
  leaves and the one in which the card is are empty, as only a part would be known.

**Recovered records**

- They come from GitHub, the comments of the issue and the session. The causes were judged afterwards.
- The tokens of their attempts are only the ones of their agents. `tokens_include` says which attempts were counted together,
  by their order, starting at 1. The others of the group have `null`.
