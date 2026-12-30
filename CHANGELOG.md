# Changelog

What reached production, newest first, and what is waiting to go out. Each line links to its issue, or to its commit if it has
none, and names the repositories it touched. Times are Spanish time.

## Ongoing

In `main`, and not released yet.

### Configuration

- Issues that can be grouped are sub-issues of a parent issue. [3b90d9f](https://github.com/txomin55/k9x/commit/3b90d9f40ab0458e3fb9ba1006984ab97fea4a2f) · k9x
- The column of a parent issue comes from the ones of its sub-issues. [43bc6f1](https://github.com/txomin55/k9x/commit/43bc6f14a83104a664ecc1d4c39634cc875e058d) · k9x
- The board says which repositories each card affects, in its `Repos` field and in its labels. [6d6d020](https://github.com/txomin55/k9x/commit/6d6d020f3847ec9a99bf6c0c0175c814ca6b1a16) · k9x
- The status of each issue matches its column on the board. [934aa50](https://github.com/txomin55/k9x/commit/934aa50d87c14d3f5e6e9e9919789bd99d05bada) · k9x
- The milestone `Initial review` also covers the way of working. [75593d2](https://github.com/txomin55/k9x/commit/75593d265a32ecc49db7559bc6ccfb8f4e147069) · k9x
- The parent issues have the label `parent`, and are hidden from the columns of the board. [26d2d65](https://github.com/txomin55/k9x/commit/26d2d6594d6067624c2b80a3b874456c1c8a37ac) · k9x
- What the agent must never do, such as pushing, deploying or reading credentials, is also refused by the settings. [#19](https://github.com/txomin55/k9x/issues/19) · k9x
- An issue has the status In progress from Ready until it is built, and In review only while it waits to be tested. [bf3fb44](https://github.com/txomin55/k9x/commit/bf3fb441d55c627a191788540e9a289061481a6e) · k9x
- The specs start with what has to be decided, with numbered questions and lettered options, and the technical detail is folded. [cd8d57c](https://github.com/txomin55/k9x/commit/cd8d57cb0f01b1a33312f28edb96e9e6a21cb14e) · k9x
- The agent pushes the branch of its issue, after checking that it has no credentials or people's data, and never `main`. [#59](https://github.com/txomin55/k9x/issues/59) · k9x
- The building of an issue does not start in a conversation that has already worked on another one. [#20](https://github.com/txomin55/k9x/issues/20) · k9x
- The record of an issue counts apart the review of its spec, and what is done again after testing it, with its cause. [#22](https://github.com/txomin55/k9x/issues/22) · k9x
- The agent gives the text of each pull request in the chat, ready to copy, when an issue is ready to test. [#64](https://github.com/txomin55/k9x/issues/64) · k9x
- Each spec says which model builds its issue, Sonnet unless there is a reason for Opus, and the board keeps it in its `Model` field. [#57](https://github.com/txomin55/k9x/issues/57) · k9x
- The record of an issue says which models worked in each phase, and what each one read, wrote and read again. [#21](https://github.com/txomin55/k9x/issues/21) · k9x
- Whether the definition of an issue was good comes from what had to be corrected and from what the user says, not from the agent. [#25](https://github.com/txomin55/k9x/issues/25) · k9x
- The tokens that an issue leaves out, and no other issue counts, are kept in one list. [#23](https://github.com/txomin55/k9x/issues/23) · k9x
- The records of all the issues can be printed together, to compare them. [#24](https://github.com/txomin55/k9x/issues/24) · k9x
- A decision that comes from a mistake or from a figure says what would show that it worked, and each release looks at it. [#26](https://github.com/txomin55/k9x/issues/26) · k9x
- A merge no longer closes an issue: it is closed once what it changes is published. [#70](https://github.com/txomin55/k9x/issues/70) · k9x
- What is found in an issue that has a parent goes to that same parent. [01dcd77](https://github.com/txomin55/k9x/commit/01dcd771e6b474329c3513b1213b8ac3834e038c) · k9x
- A search that would show a file with credentials is refused, and so are more ways of publishing and of using production. [#61](https://github.com/txomin55/k9x/issues/61) · k9x
- An issue is not worked on in a conversation started in a child folder, as its tokens cannot be counted: it is refused at the start. [#76](https://github.com/txomin55/k9x/issues/76) · k9x
- The record of an issue says how much its agents took, and the report shows their share of its tokens. [#77](https://github.com/txomin55/k9x/issues/77) · k9x

### Maintenance

- The first plan of the factory is deleted, and what it had left to do is on the board. [#27](https://github.com/txomin55/k9x/issues/27) · k9x

## 2026-12-24 16:44 · release-2026-12-24

**Release:** [#28](https://github.com/txomin55/k9x/issues/28)

**Repositories:** [k9x-backend](https://github.com/txomin55/k9x-backend/releases/tag/release-2026-12-24), [k9x-frontend](https://github.com/txomin55/k9x-frontend/releases/tag/release-2026-12-24), [k9x](https://github.com/txomin55/k9x)

### Features

- The page of a dog that nobody owns offers to claim it. [433d5dd](https://github.com/txomin55/k9x-frontend/commit/433d5dd3fe5bfa4471525c287188d640acf48290) · k9x-backend, k9x-frontend
- "My competitions" hides the finished ones, unless "Show finished" is chosen. [f035692](https://github.com/txomin55/k9x-frontend/commit/f035692b05ee5707a87993e8febbdc55b28f02b5) · k9x-frontend

### Fixes

- Notifications show the logo of K9X only once. [80f0ff5](https://github.com/txomin55/k9x-frontend/commit/80f0ff5558cd0103ea75de446681f8c4cc24e876) · k9x-frontend
- The maintenance screen no longer scrolls sideways on a phone. [82b3302](https://github.com/txomin55/k9x-frontend/commit/82b3302bf80cacbc87700dbdca9a4482b56c4ae4) · k9x-frontend

### Documentation

- An interactive page shows how the repositories of K9X work together. [#2](https://github.com/txomin55/k9x/issues/2) · k9x
- A guide to every endpoint of the API and its use case. [#1](https://github.com/txomin55/k9x/issues/1) · k9x-backend

### Configuration

- Only the pages of K9X can show the app inside them. [#15](https://github.com/txomin55/k9x/issues/15) · k9x-frontend
- The library of components publishes its Storybook in a new project. [#14](https://github.com/txomin55/k9x/issues/14) · k9x-frontend
- Issues are grouped in milestones. [#3](https://github.com/txomin55/k9x/issues/3) · k9x
- Each issue leaves a record of how it went. [#13](https://github.com/txomin55/k9x/issues/13) · k9x
- Python's generated files are not tracked. [#16](https://github.com/txomin55/k9x/issues/16) · k9x

### Maintenance

- The organizer's list of competitions needs fewer reads. [2f0307f](https://github.com/txomin55/k9x-backend/commit/2f0307fed97248f07e2e5e552129ec30977067a7) · k9x-backend
- The import log is kept for an hour, instead of being read each time. [21de0eb](https://github.com/txomin55/k9x-backend/commit/21de0eb7a7dfb8d090f136c953ed0785e5e34c2e) · k9x-backend
