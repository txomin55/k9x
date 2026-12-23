# Decisions

Why K9X is built the way it is. How it works today is in [CLAUDE.md](CLAUDE.md) and [README.md](README.md);
this file keeps the reasons, newest first. An entry is not rewritten: if a decision changes, a new one says so.

## 2026-12-23

**Two agents at most, as forks, and what they share is read once.** In the first issue, the agents took 1.33 of its 1.85 million
tokens: each one read the guides, the filters and the same classes again. Going back the next day to the same long conversation
took another 322,000. The next issues will tell whether this lowers it.

**The agent keeps the conversation on its issue.** The first one was mixed with changes to the way of working: it cost more, and its
tokens had to be told apart by hand. Something else that comes up goes to the Inbox, unless the user insists.

**The tokens of each issue are counted, by phase.** To see where they go and improve the process. What is read again from cache
is shown apart, because it is much cheaper and would hide the rest. Learned: counting is only exact when each issue has its
own conversation.

**A trial runs in a copy, and stops if the copy fails.** A test script went on after its copy could not be made, and deleted work
of the day that had no commit yet. It was recovered from the session. Learned: such a script stops at the first error and checks where it
is, and approved work gets a commit at once.

**The branches are created from the issue, one for each repository it touches.** They all show under "Development", so the
issue leads to the code of every repository. A single branch was discarded, because it would not stand for an issue that touches
several. The agent may create those empty branches, but it still does not push commits.

**Each issue is built with a new context.** What is needed has to be on the issue, where it can be read later, and not in
a conversation. It also keeps what was said about one issue from leaking into the next.

**The way of working is recorded by a rule, not by a task.** A card to document the process would never be
finished. Each change to the process adds its entry here, in the same commit.

**An issue does only what it says.** What is found along the way becomes its own card, linked to where it was
found. The first spec had a list of unrelated problems in it, and they hid what was being approved.

**What could be misused is kept private until it is fixed.** The issues are public. It is told to the user and kept as a draft,
which only they can see.

**The documentation of a use case changes with its code.** It is a must for the agent, and a check asks for it. The guide of
the backend does not say which screen uses each endpoint: that is not its responsibility, and it would go out of date.

## 2026-12-22

**The board is the only place where work starts.** Issues live in this repository, even when they touch another
one, so that there is a single numbering. Discarded: issues in each repository, because a feature that touches
several would have no clear home.

**Inbox, Backlog and Ready are different things.** An idea, something decided, and what comes next. Only the user
moves a card into Backlog or Ready.

**A card is a draft until its work starts.** Turning it into an issue is the first step of building it, so an idea that is never
done is never public.

**Every issue has at least one `repo:` label.** It says what it affects. The other labels are free. Learned: the default labels of
GitHub were removed too soon, and had to be put back.

**Sizes are S, M and L, by the time it takes and not by how hard it is.** Discarded: XS and XL, which added nothing.

**The user decides twice: the spec and the result.** The agent builds between both, one task at a time. It never
publishes.

**What the agent writes starts with a big title.** It uses the user's account, and its first spec went unnoticed.

**Releases are grouped by date, with no version numbers.** Backend and frontend are deployed separately, so a common
version would mean nothing. A tag says which commit a feature is, and the changelog what reached production.

**The contract changes by expand and contract.** The new piece is added, the frontend moves to it, and only then is
the old one removed. Discarded: a contract that only grows, because what is no longer used would stay forever.

**Reads use projections, not aggregates.** Loading whole aggregates for a list once went over the database quota. A
test keeps new reads from doing it.

**User experience comes before anything technical in the frontend.** A lint warning about buttons was first silenced
one by one. The real problem was that the screens did not use the library's button. Learned: fix the cause, and
do not widen a task to do it.

**Playwright for pages, Vitest for the library and for rare cases, smoke tests for the critical path.** Enough to trust a
change, without testing the same thing twice.

**If an existing test has to change, something smells.** The agent stops and explains it.

**Each repository has its own guide, and the work is always done from this one.** The ETL stays private, because it
holds real people's data.
