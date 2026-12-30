# Decisions

Why K9X is built the way it is. How it works today is in [CLAUDE.md](CLAUDE.md) and [README.md](README.md); this file
keeps the reasons, newest first.

Each entry has the time it was decided (Spanish time), what was decided and why and, if there was any, what was discarded or
learned. An entry that comes from a mistake or from a figure also says where it came from, in `From`, and what would show
that it worked, in `Check`. An entry is not rewritten: if a decision changes, a new one says so. The one exception is
`Result`, which is added once under `Check`, when it has been looked at.

## 2026-12-30

### 09:17 · The record of an issue says how much its agents took

**Why:** the records join the tokens of the conversation and the ones of its agents. Each record now says, for each phase, how
many agents there were and what they took, and the report shows it with its share of the total. It changes what was discarded
when `models` was added: separating the conversation and its agents. The older records got it where counting again gave their
figure. In #1 the share was 72%, by the figure written here. Of 19 older records that have it whole, 15 used agents, and in
them it goes from 42% to 100%, so it has not gone down.

**From:** #26. Whether the share of the agents had gone down, which is what "forks, two at most" was decided for, could not be
answered with the records.

**Check:** every record finished from this one on has `agents`. It can be looked at from the fifth issue finished after #77.

**Discarded:** separating `models` too, which would double the longest part of each record. Counting forks apart from new
agents, as only two have been used. Writing by hand the figure of #1, as the figures are never written by hand.

### 08:55 · The record refuses a conversation started in a child folder

**Why:** Claude Code keeps each conversation with the folder where it was started, and only the ones of the workspace are
counted. The record accepted any other, and failed later, when it counted. Now every command that notes the conversation stops
before doing anything, and says where to open a new one. The guide already says to always work from the workspace folder.

**From:** #70. One of its conversations was started in a child folder, and its tokens had to be counted by hand.

**Check:** no new row in `records/skipped-steps.md` about the folder of the workspace. It can be looked at from the fifth issue
finished after #76.

**Discarded:** counting the conversations of the child folders too, which would let that rule be broken without anybody
noticing. Refusing it only in `start`, as an issue that goes on in another conversation could note it with `attempt` or `check`.

## 2026-12-29

### 22:26 · A small program refuses the searches that would show a file with credentials

**Why:** the settings compare the text of a command, so they cannot know that a search of a folder reaches a file that it does
not name. `scripts/guard_search.py` looks at which files each search would read, only by their name, and takes those names from
the settings, so that the list is written once. If it fails, every command is refused, so that it cannot stop protecting without
anybody noticing. The other forms only needed more rules in the settings.

**From:** #19. Five forms of what it refuses were still possible: a search of a whole repository, the other name of `create` in
`gh`, `vercel` through `npx`, `gradlew` from this folder, and the remote database with another variable before it.

**Check:** in `records/`, no credential was shown, and no false alarm stopped an issue. It can be looked at after five more
issues.

**Discarded:** the sandbox of Claude Code, which covers any program, but also hides the file that the backend needs to build.
Refusing every search of a folder, as one of every seven commands is one, and almost all are safe. Changing the search to leave
those files out, which changes what a command does without anybody seeing it.

**Learned:** of 10,216 commands of past sessions, it would have refused 91, and each one had one of those files within its reach.

### 22:07 · What is found in an issue that has a parent goes to that same parent

**Why:** what comes out of an issue is usually part of the same thing, and the parent could be closed without it. A draft
cannot be a sub-issue, so it is written in the parent by its title until it becomes one. Private cards stay out, as the parent
is public.

**From:** #29. Two cards found in #26 and #70, both sub-issues of it, were not in it until the user asked.

**Check:** the records do not show it. On the board, each card that is not private and was found in an issue with a parent is in
that parent. It can be looked at in the next release.

### 13:45 · A merge closes no issue: the agent closes it once what it changes is published

**Why:** the first merge closed the issue, whatever the pull request said, so Published did not mean published. With the
setting of GitHub off in the six repositories, it does not depend on how each branch was created or on what each text says.
This replaces that part of the 21:50 entry of 2026-12-26, the one of #64: "a merge only closes what is already published".

**From:** #64 and #15. #64 was closed by its merge without a `Closes` line, and #15 when the frontend was merged, before it
was deployed.

**Check:** in `records/`, the first issue of a deployed repository goes to Published after its release, and not at its first
merge. It can be looked at once that issue is released.

**Discarded:** not linking the branches of the deployed repositories, which would not show under "Development". The user
closing by hand what has nothing to publish, one more step in each issue. Reopening the issue after each merge, which depends
on somebody noticing, when the card has already moved. Accepting that the first merge closes it.

## 2026-12-28

### 21:37 · A decision that comes from a mistake or from a figure says what would show that it worked

**Why:** the entries keep the reason for each decision, but nothing went back to see whether it worked, so they were a
diary and not a way to learn. The agent goes back to them in each release, as it is the only moment that always comes round,
and writes the result, so that it does not depend on the user remembering.

**From:** #26. "Forks, two at most" was decided because the agents took 1.33 of the 1.85 million tokens of #1, and nothing
has checked since whether that went down.

**Check:** in the second release from now, every entry with a `Check` that could already be looked at has its `Result`.

**Discarded:** going back only when the user asks, or never. A script that looks for the entries without a result, as they
are read in one file and there will be few. A new entry for each result, which would be far from its decision. Adding the
lines to the older entries.

### 21:06 · The records are read together with a command that prints three tables

**Why:** the records exist to be compared, and it was done by eye, file by file. A single table would be over 300 characters
wide, so tokens, corrections and times go apart. The returns from To test and whether the definition was good are also shown,
as they say how an issue went.

**Discarded:** one table. Completing the columns from GitHub first, as the report only reads the files. Writing it to a file,
which would be out of date with the next record. Averages by size, with too few issues of each to say anything. Cutting the
titles.

## 2026-12-27

### 13:52 · The tokens that an issue leaves out are kept in one list, only the ones that no issue counts

**Why:** `--skip` took them out of the record and they were lost, so it was not known what improving the way of working costs.
What one issue leaves out is often the work of another, which already counts it: a third of what had been left out. So only
what nobody counts is added, and once. The issues already closed are added too, while their sessions are on the machine. Each
answer is added or not as a whole, as an answer written while a `--skip` starts or ends is already in a record.

**Discarded:** adding everything that is left out, as the total would be too high. Starting the list from now on. The agent
saying what each `--skip` was about, as the notes already know which issue counts what. Times or a text in the list, which is
public. Counting the conversations that have no issue.

### 13:42 · Whether a definition was good comes from what had to be corrected, and then from the user

**Why:** The agent judged its own spec, so the records said what it thought of itself. A correction because something was not
asked or not understood, in the spec or after a test, now says that it was not good. With none, the user only speaks up if it
was not, and it counts as good once the issue is published, as they have tested it by then. The older records follow the same
rule, so that all are compared with one.

**Discarded:** asking the user when the card moves to To test, before they have tested it. Leaving it unknown when they say
nothing, as many records could stay empty. Counting only the corrections made after the approval. The agent proposing an answer
for the user to confirm. Keeping the older records as they were.

**Learned:** the agent still notes the cause of each correction, so part of the judgement is still its own.

### 13:31 · The record of an issue also says what each model used, with what was written to the cache in two figures

**Why:** Models do not cost the same, and with two in one phase the figure of the phase does not say what each one used. What
is kept for 5 minutes and for 1 hour has a different price, and it cannot be recovered once the sessions are deleted. The
figure of each phase does not change, so that all the records can still be compared.

**Discarded:** one figure for what is written to the cache, which only gives the cost approximately. The four figures of the
phase and a list of models. Replacing the number of each phase with an object, which would leave two formats. The cost in
dollars, as prices change. Separating the conversation and its agents.

**Learned:** the older records could be completed where counting their sessions again gives the same figure: ten of the 13
whole, one only its spec, and two not at all.

## 2026-12-26

### 22:09 · Each issue is built with the model that it needs, Sonnet by default, in a new agent when the conversation is Opus

**Why:** Sonnet costs half as much as Opus, and a new agent does not carry the conversation: a large issue is estimated at about
$1.27 instead of $2.50, and a small one at about the same $0.50. It is not tried yet, as it supposes that Sonnet needs as many
steps as Opus.

**Discarded:** keeping small changes in the conversation, where Opus builds them and the agent judges what is small. Changing the
model of the conversation with `/model`, which reads everything again. `opusplan`, whose plan mode does not let the spec be
written on GitHub. Building always with Opus. The new agent also doing the board and the comments, as the conversation has to
read the difference and write the last message anyway.

### 21:50 · The agent writes the text of each pull request in the chat, and a merge only closes what is already published

**Why:** The user opens the pull requests, and nothing said who writes their text. The agent gives it when the card moves to To
test, with the title and the description in two blocks: in the one of #59, the end of the title was pasted into the description.
A closed issue is in Published, and merging the backend or the frontend publishes nothing. So the pull request only closes the
issue when k9x is its only repository and nothing is left to publish.

**Discarded:** closing it always, as it would happen at the first merge, before deploying. Never closing it, which leaves the user
one more step in each issue. A link with the text already in it, too long to open from a terminal. A template in each repository,
which would be empty text to fill in.

### 21:33 · The review of a spec and the rework are counted apart, and what is visual is agreed before To test

**Why:** The spec was counted until the build started, so the review, and what the agent read before building, were in it. The
review now ends when the user approves, and not when the build starts as #22 asked: in #59, about 5,000 tokens were used until the
approval, and about 78,000 from then until the start. What is done again after a test has its own figure and a cause, because a bad
definition and a bad build are corrected in different ways. Agreeing how something looks is part of the work, so it is done with
drafts in In progress and is not rework.

**Discarded:** adding the rework to the build, as an expensive one and a rejected one would look the same. Moving the card for each
adjustment, which says how many times it moved and not what it cost. Rewriting the older records, as some started late.

### 21:19 · The script checks that an issue is not built in the conversation of another one

**Why:** "Each issue is built with a new context" was skipped twice in one day, and the answer had been another written rule. Now
`record.py start <issue> build` stops in a conversation that has worked on another issue. A new agent can still build from there,
as it starts from zero. The conversation that wrote the spec of the issue can build it too, if it has worked on no other: the guide
could be read both ways, and reading everything again is most of what a small issue costs.

**Discarded:** refusing the agents as well, which is simpler but asks the user to open a conversation for each issue. An option
with which the agent says that it is new, because it would be one more rule that depends on the agent.

**Learned:** An agent has the same session as the conversation that launches it, and the same environment. Only the files of Claude
Code tell them apart. They are internal: if they change, new agents are refused there, and a new conversation still works.

## 2026-12-25

### 21:58 · A spec starts with what the user has to decide, and the rest is folded

**Why:** In the spec of #59 the four decisions were at the end, after all the technical detail, and their options were inside
paragraphs. The user reads a spec to decide, and the agent that builds it needs the detail: each one now has its part. The
decisions are numbered and their options have letters, so that "1A 2B" is a whole answer. The other comments follow the same.

**Discarded:** only asking for shorter specs. The issue is all that the agent that builds it has, so what is cut would be lost.

### 21:57 · The agent pushes the branch of its issue, with a script that checks it

**Why:** What decides whether a change goes in is the merge, and that stays with the user. Until the push, the work was only on
one machine and could not be reviewed on GitHub. `scripts/push.py` decides the destination, and not the agent: it only reaches the
branch of the issue being built. Before that it looks for credentials and people's data in everything that GitHub does not have
yet, also in what a later commit deletes. It does not ask, it pushes when the work is finished, and a false alarm cannot be skipped.

It changes three decisions. The user no longer always pushes (2026-12-25 21:17), and the commits of an issue do not stay local
(2026-12-23 15:52). The line of the changelog goes in the branch when the issue touches k9x, instead of once it is in `main`
(2026-12-24 16:41). The user still pushes `main`, the tags, the contract, because a push can publish it, and the workflows.

**Discarded:** a hook of Claude Code, which would have to understand every way of writing a push. A `pre-push` hook of git, which
is not tracked and would also stop the user. Protecting `main` on GitHub, which cannot tell the agent from the user. `gitleaks`,
which has to be installed and looks for no people's data. A list of accepted cases, which could be filled in by mistake.

**Learned:** It stops a mistake, and it is not a security boundary. It does not recognise the names of people, microchips, images,
or a password that nothing announces, so the agent also reads the difference.

### 21:53 · Ready, Spec review and In progress have the status In progress

**Why:** For the user, an issue is in progress from the moment it is in Ready, and its spec is part of the work. In review is
only for what is built and waits to be tested, in To test. It changes the statuses of Ready and Spec review, decided on
2026-12-25 at 21:10.

### 21:19 · The parent issues are hidden from the columns

**Why:** Nobody has anything to do with a parent, so in the columns it only takes the place of the cards that do need somebody.
The label `parent` lets the views with columns leave it out. Each card still shows its parent, and the Roadmap shows them all.

### 21:17 · What the agent must never do is also refused by the settings

**Why:** A written rule depends on the agent reading it and remembering it, and `records/skipped-steps.md` shows that some are
skipped. `.claude/settings.json` refuses the pushes, merges, pull requests, deployments, commands of production and files with
credentials, and `CLAUDE.md` keeps its rules, because the settings do not cover everything.

**Discarded:** `git * push *`, which also refuses a commit whose message says "push", so each repository is named. And asking
before each push instead of refusing it: a refusal has no exceptions, so now the user always pushes.

**Learned:** The rules compare the text of the command. They stop a mistake, not the same action written in another way.

### 21:17 · The milestone `Initial review` also covers the way of working

**Why:** The issues that enforce and measure the way of working (#29 and its sub-issues) are in it, and its description only
spoke of the documentation of the repositories.

### 21:10 · The status of an issue follows its column

**Why:** GitHub gives each issue a status of its own, which is not joined to the columns of the board. Every open issue said
Backlog, whatever its column was. The column decides, and `scripts/status.py` aligns the rest, as the user moves cards too.

**Learned:** GitHub has fewer statuses than the board has columns. Spec review and To test are both In review, because in both
it is the user's turn. Statuses are a preview of GitHub, so they may change.

### 20:58 · The `Repos` field and the `repo:` labels are both filled in, and match

**Why:** The guide only asked for the labels, so the field was empty in half of the board, and in four issues the two said
different things. A draft cannot have labels, so without the field nothing says which repositories it affects.

**Discarded:** removing the field, because it repeats the labels.

### 20:53 · The column of a parent issue comes from its sub-issues

**Why:** A parent that stays in Inbox while its sub-issues are being built says something that is not true. As its column is
worked out from theirs, the two can never contradict each other, and nobody has to decide it. It changes the parent staying in
Inbox, decided at 20:44.

**Discarded:** the parent going through every column. Ready, Spec review and To test say whose turn it is, and nobody has
anything to do with a parent.

### 20:44 · Issues that can be grouped are sub-issues of a parent

**Why:** The nine issues about the way of working were parts of the same thing, and nothing on the board said so. The parent
shows them together, with how many are left, and each one keeps its own spec, branch and record, so they can still be compared.

**Discarded:** joining them in a single issue. It would be too big, and its record would say nothing about each part.

## 2026-12-24

### 16:44 · A release has one tag, and issues have none

**Why:** The changelog already says which issues each release has, with their links, so a tag for each one only repeats it.
The same tag, `release-<date>`, is in every repository of the release.

### 16:41 · The changelog gathers in `Ongoing` what is not released yet, and a release takes it

**Why:** What is waiting to go out can be seen at any time, and nothing has to be put together again on the day of the release.
Each release has its time, its repositories and its links, always in the same format, because the documentation page will show
them. It changes "tags and the changelog are only made in a release": now that is only for the tags.

### 16:27 · The lint and the tests of the frontend are not run until they are fixed

**Why:** They fail before any change, so they cannot tell whether a change is right. In #15 they took fifteen minutes and said
nothing about nine lines of configuration. The other repositories keep theirs.

**Discarded:** leaving them out only when the change is configuration. The problem is the tests, not the kind of change.

### 15:36 · A skipped step is always written down

**Why:** Two issues were built in the conversation of another one, against the guide, and it was the user who noticed. What is
skipped has to be seen to know which rules do not work, or are too easy to forget. It goes in `records/skipped-steps.md`.

**Learned:** the agent did not open a clean context for them, although it could: neither a new agent nor a new conversation.

### 15:30 · Issues are grouped in milestones, and `Initial review` is the one for documentation

**Why:** It shows how much is left of something that takes many issues. A milestone that takes everything says nothing, so the
issues about tests and about the way of working left it.

### 15:29 · The agent adds the missing `repo:` labels when it takes a card from Ready

**Why:** A card that was a draft becomes an issue with no labels, and asking the user for something that the issue already says
only stops the work. It is done in the same step as the start date.

### 15:21 · Specs can be written while another issue is being built

**Why:** What clashes is two issues changing the code at once. A spec only reads it, and having the next one ready means that
nobody waits. It replaces "one task at a time".

### 15:20 · Each issue leaves a record of how it went

**Why:** To improve the way of working by comparing issues. The first two were rebuilt by hand, and part of it was already
lost. Notes are taken when things happen, by a script, because what depends on memory is not written down. The visual issues
have a label, because they need drafts and cannot be compared with the rest.

The record is committed on the local `main` when the issue does not touch this repository, as the changelog is.

**Discarded:** a branch and a pull request here for every issue, which is more work for the user with nothing to review.

### 15:10 · The start date is written when the agent takes the card from Ready

**Why:** GitHub does not fill in dates on its own, and checking the whole board each time was forgotten: five cards had none.
Taking a card is a step that is never skipped.

**Discarded:** a scheduled task, which needs a token that can write on the board, and a script, which is more than this needs.

### 14:20 · The documentation page is a chain of simple objects

**Why:** What has to be understood is how a change travels through the repositories, and a chain shows just that.

**Discarded:** six drafts with dogs that had a job, on a meadow, on islands, in a town and in a row. The look was liked, but
the metaphor explained nothing and had to be explained itself.

**Learned:** something visual is not defined with text. Examples that the user likes come before the spec, and a rough image of
each idea before building it: the first draft took 31 minutes to be seen, and the one that was approved, 6.

## 2026-12-23

### 21:33 · A change in what a repository does, or in how two are related, updates the documentation page

**Why:** A page that nobody has to update is soon false. Its texts are in one data file, `docs/data.json`, so that doing it
does not mean touching the scene. A script finds what is missing, but not whether a text is right.

### 21:30 · The documentation page is published by hand, with a release

**Why:** It goes out like the backend and the frontend, when the user decides. Merging publishes nothing.

### 21:28 · The documentation page explains the relations between the repositories, not use cases

**Why:** It is a summary of the project, and a use case is too much detail for it. The timelines of features and data releases
are left for later.

### 16:16 · Tags and the changelog are only made in a release

**Why:** They say what reached production. An issue that is merged and deploys nothing, such as a guide, is just closed.

### 16:15 · A branch is deleted when its pull request is merged

**Why:** What is left are the branches of work that is still open. The tag of the issue says where the merged one is.

### 16:11 · Every decision has its time and its reason

**Why:** To learn from them. A date alone does not tell the order in a day with many of them, and a decision
with no reason cannot be judged later.

### 16:10 · The agents of an issue are forks of its conversation, two at most

**Why:** What costs is reading code. In the first issue the agents took 1.33 of its 1.85 million tokens: each
one read the guides, the filters and the same classes again. A fork already has what was read.

**Learned:** a fork also carries the whole conversation on every step, so it only pays off when that
conversation is short and about the issue. To review work, a new agent is better: a fork believes what the
conversation believes.

### 16:06 · The agent keeps the conversation on its issue

**Why:** The first one was mixed with changes to the way of working: it cost more, and its tokens had to be
told apart by hand. Something else that comes up goes to the Inbox, unless the user insists.

### 15:59 · A trial runs in a copy, and stops if the copy fails

**Why:** A test script went on after its copy could not be made, and deleted work of the day that had no
commit yet. It was recovered from the session.

**Learned:** approved work gets a commit at once.

### 15:57 · The tokens of each issue are counted, by phase

**Why:** To see where they go and improve the process. What is read again from cache is shown apart, because
it is much cheaper and would hide the rest.

**Learned:** going back the next day to a long conversation took 322,000 tokens, only to load it.

### 15:54 · The guide of the backend does not say which screen uses each endpoint

**Why:** It is not the responsibility of the backend, and it would go out of date each time the frontend
changes.

### 15:52 · The branches are created from the issue, one for each repository it touches

**Why:** They all show under "Development", so the issue leads to the code of every repository. The agent may
create those empty branches, but it still does not push commits.

**Discarded:** a single branch, because it would not stand for an issue that touches several repositories.

### 15:44 · Each issue is built with a new context

**Why:** What is needed has to be on the issue, where it can be read later, and not in a conversation. It also
keeps what was said about one issue from leaking into the next.

### 15:30 · The way of working is recorded by a rule, not by a task

**Why:** A card to document the process would never be finished. Each change to the process adds its entry
here, in the same commit.

### 15:14 · What could be misused is kept private until it is fixed

**Why:** The issues are public, and would tell anyone how to do it. It is told to the user and kept as a
draft, which only they can see.

### 15:11 · An issue does only what it says

**Why:** The first spec had a list of unrelated problems in it, and they hid what was being approved. What is
found along the way becomes its own card, linked to where it was found.

### 15:08 · The documentation of a use case changes with its code

**Why:** A guide that can be wrong is not used. It is a must for the agent, and a check asks for it.

## 2026-12-22

### 23:09 · What the agent writes starts with a big title

**Why:** It uses the user's account, and its first spec went unnoticed.

### 23:08 · The board says when a card was decided and on which branch it is built

**Why:** To see how long things wait, and to find the code from the board.

### 23:03 · Sizes are S, M and L, by the time it takes

**Why:** What helps to choose the next issue is how long it takes, not how hard it is.

**Discarded:** XS and XL, which added nothing.

### 22:54 · Inbox, Backlog and Ready are different things

**Why:** An idea, something decided, and what comes next. Without Backlog, what was already decided was lost
among the ideas. Only the user moves a card into Backlog or Ready.

### 22:52 · Every issue has at least one `repo:` label

**Why:** To see at a glance what it affects. The other labels are free and can be combined.

**Learned:** the default labels of GitHub were removed too soon, and had to be put back.

### 22:51 · All the issues live in this repository

**Why:** So that there is a single numbering for branches, tags and the changelog, also when they touch
another one.

**Discarded:** issues in each repository, because a feature that touches several would have no clear home.

### 22:49 · A card is a draft until its work starts

**Why:** Turning it into an issue is the first step of building it, so an idea that is never done is never
public.

### 22:36 · If an existing test has to change, something smells

**Why:** It usually means that something that worked is being broken. The agent stops and explains it.

### 22:34 · In the ETL, the usual work is its panel, and correcting data is the exception

**Why:** The panel is what makes the user's work easier. Bringing trials, deciding duplicates and loading into
production are decisions of a person.

### 22:30 · A release has a template, a changelog by date, and a tag for each feature

**Why:** The changelog says what reached production, and the tag which commit it is.

**Discarded:** version numbers. Backend and frontend are deployed separately, so a common version would mean
nothing.

### 22:26 · Each spec says whether the feature is on the critical path

**Why:** What must never break is tested end to end before it is approved. The rest does not need it.

### 22:25 · Playwright for pages, Vitest for the library and for rare cases, smoke tests with no mocks

**Why:** Enough to trust a change, without testing the same thing twice.

### 22:21 · User experience comes first in the frontend, and every write is optimistic

**Why:** A feature that works but is not easy to use is not done.

### 22:17 · Fix the cause, not the warning

**Why:** Lint warnings about buttons were being silenced one by one. The real problem was that the screens did
not use the library's button.

**Learned:** a task is not widened to fix what is found. It goes to the Inbox.

### 22:06 · The contract changes by expand and contract

**Why:** So that it is always backward compatible: the new piece is added, the frontend moves to it, and only
then is the old one removed.

**Discarded:** a contract that only grows, because what is no longer used would stay forever.

### 21:58 · The user is told before a change reads too much from the database

**Why:** Supabase limits how much data leaves it. The line is about 1,000 rows in one request.

### 21:58 · The board has an Inbox

**Why:** Ideas and technical improvements need a place where they do not get in the way of the work.

### 21:16 · The backend is hexagonal and DDD, and its reads use projections, not aggregates

**Why:** Loading whole aggregates for a list once went over the database quota. A test keeps new reads from
doing it.

### 21:10 · Each repository has its own guide, with what a change must meet and how to check it

**Why:** So that the agent works in each one as the user would, and knows when it is done.

### 21:08 · Everything written is in English

**Why:** The project is a portfolio, and anyone should be able to read it. Only the chat follows the user's
language.

### 21:06 · The ETL stays private

**Why:** It holds real people's data. The rest is public.

### 21:01 · The user starts the agent, one task at a time, and decides twice: the spec and the result

**Why:** So that the user always knows what is being done and nothing is published without them.

### 20:54 · Work is requested on a board and always done from this folder

**Why:** A feature usually touches several repositories, and has to be seen whole. Each kind of work has its
template, because not all of them need the same.
