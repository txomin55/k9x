# K9X

K9X runs dog obedience competitions: organizers publish competitions and stages, judges and
competitors take part, and anyone can follow the classification from a phone.

This repository is the project's front door. It holds no application code: it explains how the
pieces fit together, and it is where every change is requested, whichever piece it touches.

## The pieces

**[See them working together](https://txomin55.github.io/k9x/)**, in an interactive page.

| Repository | What it does | Built with |
|---|---|---|
| [k9x-oas-definition](https://github.com/txomin55/k9x-oas-definition) | The API contract, shared by backend and frontend | OpenAPI 3.1 |
| [k9x-oas-generator-archetype](https://github.com/txomin55/k9x-oas-generator-archetype) | Turns the contract into Java stubs | Maven |
| [k9x-backend](https://github.com/txomin55/k9x-backend) | The API, with a hexagonal architecture | Java 25, Spring Boot, jOOQ, PostgreSQL |
| [k9x-frontend](https://github.com/txomin55/k9x-frontend) | The installable web app, designed to work offline | SolidJS, TanStack, Vite |
| k9x-etl (private) | Loads historical results published by the federations | Python |

```mermaid
flowchart LR
    contract[k9x-oas-definition] -->|openapi.yaml| archetype[k9x-oas-generator-archetype]
    archetype -->|Java stubs| backend[k9x-backend]
    contract -->|API types| frontend[k9x-frontend]
    frontend -->|HTTP| backend
    backend -->|reads and writes| db[(PostgreSQL)]
    etl[k9x-etl] -->|loads history| db
```

## How work gets done

Changes are developed with an AI agent, one at a time, and a person decides at each key point.

```mermaid
flowchart LR
    inbox[Inbox] -->|person decides to do it| backlog[Backlog]
    backlog -->|person picks what is next| ready[Ready]
    ready -->|agent writes the spec| review[Spec review]
    review -->|person approves| progress[In progress]
    progress -->|agent builds and checks| test[To test]
    test -->|person finds something wrong| progress
    test -->|person tests and publishes| done[Published]
```

1. An issue is opened here with one of eight templates: full feature, frontend only, backend only,
   data, ETL panel, bug, maintenance or release.
2. The agent writes a spec as a comment on the issue, after reading the code.
3. Once the spec is approved, the agent changes each repository in order: contract, backend,
   frontend, and the ETL when the database schema changes.
4. The agent pushes the branch of the issue, and a person reviews it on GitHub. The agent never pushes to `main`, and a person
   always pushes the contract.
5. A person tests the result, merges it and publishes it, following a release issue. The agent never merges or deploys.
6. What was published is written in the [changelog](CHANGELOG.md), and tagged in each repository.

The rules the agent follows are in [CLAUDE.md](CLAUDE.md), and the reasons behind them in
[DECISIONS.md](DECISIONS.md).

## Working locally

Clone the repositories inside this one. Git ignores them here, so each keeps its own history:

```bash
git clone https://github.com/txomin55/k9x.git && cd k9x
for repo in k9x-oas-definition k9x-oas-generator-archetype k9x-backend k9x-frontend; do
  git clone "https://github.com/txomin55/$repo.git"
done
```

Each repository's README explains how to run it.
