#!/usr/bin/env python3
"""The record of how an issue went. What each field means is in records/README.md.

    python3 scripts/record.py start 13 spec                          the card is taken; later, "start 13 build"
    python3 scripts/record.py spec 13 new-idea "What changed"        the spec has changed, and what caused it
    python3 scripts/record.py rework 13 fault "What failed"          the card has come back from To test, and what caused it
    python3 scripts/record.py attempt 13 start "What is tried"       a draft or an attempt starts
    python3 scripts/record.py attempt 13 seen                        the user has it in front
    python3 scripts/record.py attempt 13 kept "Why"                  it ends; or: dropped "Why"
    python3 scripts/record.py check 13 k9x-backend -- make verify    runs a check there, and notes how it went
    python3 scripts/record.py tokens 13                              the table of each phase, so far
    python3 scripts/record.py finish 13 --helped "What would have helped"
                                                                     writes records/13.json, and prints the tables
    python3 scripts/record.py definition 13 not-good                 what the user has said of the definition; or: good
    python3 scripts/record.py sync                                   completes the columns of the older records
    python3 scripts/record.py report                                 all the records together, a row for each issue

The review and the rework are never started by hand: they come from the moves of the card on the board. After a rework, "finish"
is run again.

"start 13 build" stops in a conversation that has already worked on another issue. A new agent can go on from there, if it is
not a fork and has not started another issue.

--skip START/END (local time), in "tokens" and "finish", leaves out what was about something else. It can be repeated.
Until "finish", the notes are in .records/, which git ignores. The records are public: figures and causes, never what was
said in the chat.

"finish" also adds what --skip leaves out, and no other issue counts, to records/process.json.
"""
import argparse
import json
import os
import re
import shlex
import subprocess
import sys
import time
from datetime import datetime, timezone

sys.dont_write_bytecode = True
import tokens  # noqa: E402

ROOT = tokens.ROOT
NOTES = ROOT / ".records"
RECORDS = ROOT / "records"
OWNER = "txomin55"
PHASES = ("spec", "build")  # the ones that are started by hand; phases() gives the four that are counted
WAIT = 15  # seconds, for Claude Code to write in its files the call that is running
CAUSES = ("not-asked", "not-understood", "new-idea")
NOT_DEFINED = ("not-asked", "not-understood")  # the causes that say that the definition was not good
BEFORE_TEST = ("Inbox", "Backlog", "Ready", "Spec review", "In progress")
TIMED = (*BEFORE_TEST, "To test")  # the columns whose time is reported
REPOS = {"repo:k9x": "k9x", "repo:contract": "k9x-oas-definition", "repo:archetype": "k9x-oas-generator-archetype",
         "repo:backend": "k9x-backend", "repo:frontend": "k9x-frontend", "repo:etl": "k9x-etl"}
QUERY = """query($issue: Int!) { repository(owner: "txomin55", name: "k9x") { issue(number: $issue) {
  title
  labels(first: 50) { nodes { name } }
  projectItems(first: 10) { nodes {
    project { number }
    size: fieldValueByName(name: "Size") { ... on ProjectV2ItemFieldSingleSelectValue { name } } } }
  timelineItems(last: 100, itemTypes: [PROJECT_V2_ITEM_STATUS_CHANGED_EVENT]) { nodes {
    ... on ProjectV2ItemStatusChangedEvent { createdAt previousStatus status project { number } } } }
  comments(first: 100) { nodes { author { login } body createdAt
    userContentEdits(first: 100) { totalCount nodes { editedAt } } } }
} } }"""


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def save(file, data):
    file.parent.mkdir(exist_ok=True)
    file.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def load_notes(issue):
    file = NOTES / f"{issue}.json"
    if not file.exists():
        raise SystemExit(f"issue {issue} has no notes: run \"start {issue} spec\" first")
    return json.loads(file.read_text())


def save_notes(issue, notes):
    """Each command also notes its session, so that an issue that goes on in another conversation is counted whole."""
    session = os.environ.get("CLAUDE_CODE_SESSION_ID")
    if session and session not in notes["sessions"]:
        notes["sessions"].append(session)
    save(NOTES / f"{issue}.json", notes)


def refuse_uncounted():
    """Stops in a conversation that is not kept with the ones of this folder, as its tokens could not be counted."""
    session = os.environ.get("CLAUDE_CODE_SESSION_ID")
    if not session:
        return
    file = tokens.SESSIONS / f"{session}.jsonl"
    until = time.monotonic() + WAIT
    while not file.exists():
        elsewhere = any(found != file for found in tokens.SESSIONS.parent.glob(f"*/{file.name}"))
        if elsewhere or time.monotonic() >= until:
            why = "was started in another folder" if elsewhere else "is not kept on this machine"
            raise SystemExit(f"This conversation {why}, so its tokens cannot be counted. Launching an agent does not help, "
                             f"as its files go with the ones of its conversation.\n"
                             f"Open a new conversation in {ROOT}, and run there:\n"
                             f"    python3 scripts/record.py {shlex.join(sys.argv[1:])}")
        time.sleep(1)


def calls_open(file, asked):
    """Whether the session file has a Bash call with that command and no result yet: the one that is running now."""
    is_open = set()
    for line in file.open():
        try:
            message = json.loads(line).get("message")
        except (ValueError, AttributeError):
            continue
        content = message.get("content") if isinstance(message, dict) else None
        for part in content if isinstance(content, list) else []:
            if not isinstance(part, dict):
                continue
            if part.get("type") == "tool_use" and part.get("name") == "Bash" \
                    and asked.search(str((part.get("input") or {}).get("command"))):
                is_open.add(part.get("id"))
            elif part.get("type") == "tool_result":
                is_open.discard(part.get("tool_use_id"))
    return bool(is_open)


def who(session, issue, phase):
    """Where this command runs, and the id of the agent if it is a new one. The environment is the same for a conversation
    and its agents, so it is read from their files. A fork carries the conversation, so it counts as it."""
    asked = re.compile(rf"record\.py\s+start\s+{issue}\s+{phase}\b")
    conversation = tokens.SESSIONS / f"{session}.jsonl"
    until = time.monotonic() + WAIT
    while True:
        files = [conversation, *(conversation.with_suffix("") / "subagents").glob("agent-*.jsonl")]
        found = [file for file in files if file.exists() and calls_open(file, asked)]
        if found or time.monotonic() >= until:
            break
        time.sleep(1)
    if len(found) != 1:
        return "unknown", None
    if found[0] == conversation:
        return "conversation", None
    try:
        kind = json.loads(found[0].with_suffix(".meta.json").read_text()).get("agentType")
    except (OSError, ValueError, AttributeError):
        kind = None
    if not kind:
        return "unknown", None
    return ("conversation", None) if kind == "fork" else ("agent", found[0].stem)


def worked_on(issue, key, value):
    """The other issues that have that session, or that agent, in their notes. The notes stay there after "finish"."""
    others = [int(file.stem) for file in NOTES.glob("*.json") if file.stem.isdigit() and int(file.stem) != issue
              and value in json.loads(file.read_text()).get(key, [])]
    return sorted(others)


def github(issue):
    """What GitHub knows of the issue: its labels, its size, its columns and the edits of its spec."""
    answer = subprocess.run(["gh", "api", "graphql", "-f", f"query={QUERY}", "-F", f"issue={issue}"],
                            capture_output=True, text=True)
    if answer.returncode:
        raise SystemExit(f"GitHub does not answer for issue {issue}: {answer.stderr.strip()}")
    found = json.loads(answer.stdout)["data"]["repository"]["issue"]
    labels = [label["name"] for label in found["labels"]["nodes"]]
    sizes = [item["size"]["name"] for item in found["projectItems"]["nodes"]
             if item["project"]["number"] == 2 and item["size"]]
    edits = []
    for comment in found["comments"]["nodes"]:
        if comment["author"] and comment["author"]["login"] == OWNER and comment["body"].startswith("# 🤖 AGENT · SPEC"):
            history = comment["userContentEdits"]
            if history["totalCount"] > len(history["nodes"]):
                raise SystemExit(f"the spec of issue {issue} has more edits than the ones that were read")
            # The first entry of the history is the comment as it was written.
            edits += [e["editedAt"] for e in history["nodes"] if e["editedAt"] != comment["createdAt"]]
    return {
        "title": found["title"],
        "repos": [REPOS[name] for name in labels if name in REPOS],
        "size": sizes[0] if sizes else None,
        "visual": "visual" in labels,
        "columns": [{"at": e["createdAt"], "from": e["previousStatus"] or None, "to": e["status"]}
                    for e in found["timelineItems"]["nodes"] if e and e["project"]["number"] == 2],
        "edits": sorted(edits),
    }


def session_files(sessions):
    """The file of each conversation, with the ones of its agents."""
    for session in sessions:
        file = tokens.SESSIONS / f"{session}.jsonl"
        if not file.exists():
            raise SystemExit(f"the session {session} is not on this machine, and its tokens cannot be counted")
        yield file, list((file.with_suffix("") / "subagents").glob("agent-*.jsonl"))


def count(sessions, since, until, skip):
    """Two rows, the conversations and their agents, as tokens.py counts them, and how many agents there were."""
    conversations, agents = [], []
    for file, of_agents in session_files(sessions):
        conversations.append(tokens.usage(file, since, until, skip))
        agents += [tokens.usage(f, since, until) for f in of_agents]
    agents = [a for a in agents if a[0]]
    add = lambda rows: tuple(sum(column) for column in zip(*rows)) if rows else (0, 0, 0, 0)
    return add(conversations), add(agents), len(agents)


def models(sessions, since, until, skip=()):
    """The figures of each model between those limits, of the conversations and their agents together."""
    since, until = tokens.when(since), tokens.when(until)
    found = []
    for file, of_agents in session_files(sessions):
        found += tokens.answers(file, since, until, skip)
        for f in of_agents:
            found += tokens.answers(f, since, until)
    return tokens.by_model(found)


def agents_of(sessions, since, until, skip=()):
    """How many agents answered between those limits, and their tokens, told apart as in the tables of the comments."""
    _, (_, fresh, output, _), number = count(sessions, tokens.when(since), tokens.when(until), skip)
    return {"number": number, "tokens": fresh + output}


def total(by_model):
    """The figure of "tokens" for what models() gives: everything except what was read again."""
    return sum(value for figures in by_model.values() for name, value in figures.items() if name != "read_again")


def join(intervals):
    """The same time, in order and without overlaps. An interval is [start, end)."""
    joined = []
    for start, end in sorted(intervals):
        if joined and start <= joined[-1][1]:
            joined[-1] = (joined[-1][0], max(joined[-1][1], end))
        else:
            joined.append((start, end))
    return joined


def limits_of(counted):
    """The limits and the --skip that "finish" noted."""
    skip = [(tokens.when(start), tokens.when(end)) for start, end in counted["skip"]]
    return tokens.when(counted["since"]), tokens.when(counted["until"]), skip


def counted_by(issue, notes, session):
    """The answers of a conversation that another issue counts, or has added to the list. If it has not finished, it counts
    all of them until now."""
    file = tokens.SESSIONS / f"{session}.jsonl"
    counted = notes.get("counted")
    if counted:
        return set(tokens.by_id(file, *limits_of(counted))) | set(counted["added"].get(session, []))
    # An issue that was finished before its limits were noted: what it counted is not known.
    if (RECORDS / f"{issue}.json").exists() or "spec" not in notes["phases"]:
        return set()
    return set(tokens.by_id(file, tokens.when(notes["phases"]["spec"]), tokens.when(now())))


def add_to_list(issue, notes):
    """Puts in records/process.json what --skip left out of this issue, and no issue counts or has already added. The notes
    get the answers that are added, for the issues that finish later."""
    since, until, skip = limits_of(notes["counted"])
    left_out = [(max(start, since), min(end, until)) for start, end in join(skip)]
    left_out = [(start, end) for start, end in left_out if start < end]
    others = {int(file.stem): json.loads(file.read_text()) for file in NOTES.glob("*.json")
              if file.stem.isdigit() and int(file.stem) != issue}
    added, found = {}, []
    for session in notes["sessions"]:
        file = tokens.SESSIONS / f"{session}.jsonl"
        free = {}
        for start, end in left_out:
            free.update(tokens.by_id(file, start, end))
        # An answer that starts before a --skip and ends inside it is counted by this issue.
        taken = set(tokens.by_id(file, since, until, skip))
        for number, other in others.items():
            if session in other["sessions"]:
                taken |= counted_by(number, other, session)
        free = {key: answer for key, answer in free.items() if key not in taken}
        if free:
            added[session] = list(free)
            found += free.values()
    notes["counted"]["added"] = added

    file = RECORDS / "process.json"
    before = json.loads(file.read_text()) if file.exists() else []
    entries = [entry for entry in before if entry["issue"] != issue]
    by_model = tokens.by_model(found)
    if total(by_model):
        day = left_out[0][0].astimezone(timezone.utc).strftime("%Y-%m-%d")
        entries.append({"day": day, "issue": issue, "tokens": total(by_model), "models": by_model})
    entries.sort(key=lambda entry: (entry["day"], entry["issue"]))
    if entries != before:
        save(file, entries)


def returns(notes, columns):
    """When the card came back from To test, once the building had started."""
    build = notes["phases"].get("build")
    return [move["at"] for move in columns if build and move["at"] >= build
            and move["from"] == "To test" and move["to"] in BEFORE_TEST]


def phases(notes, columns):
    """The phases that have begun, with their limits and no gaps between them. The columns of the board tell where the review
    starts and ends, and where the rework starts. Without a move to Spec review after the start, there is no review."""
    spec, build, end = notes["phases"]["spec"], notes["phases"].get("build"), now()
    until = build or end
    moves = lambda to: [move["at"] for move in columns if move["to"] == to and spec <= move["at"] <= until]
    reviews, approvals = moves("Spec review"), moves("In progress")
    # Going back to Spec review takes the approval back.
    approved = approvals[-1] if approvals and (not reviews or approvals[-1] >= reviews[-1]) else build
    starts = [("spec", spec)]
    if reviews:
        starts.append(("review", reviews[0]))
    if approved:
        starts.append(("build", approved))
    came_back = returns(notes, columns)
    if came_back:
        tested = [move["at"] for move in columns if move["to"] == "To test" and move["at"] >= build]
        starts.append(("rework", min(tested + came_back)))
    ends = [since for _, since in starts[1:]] + [end]
    return [(phase, since, until) for (phase, since), until in zip(starts, ends)]


def without_cause(notes, columns):
    """The returns that have no cause noted before the next one."""
    came_back = returns(notes, columns)
    causes = [entry["at"] for entry in notes.get("rework", [])]
    return [since for since, until in zip(came_back, came_back[1:] + ["9999"]) if not any(since <= at < until for at in causes)]


def enough(changes, rework, said, columns):
    """definition.enough: whether the spec was right without having to correct it. "said" is what the user said, or None."""
    if any(entry["cause"] in NOT_DEFINED for entry in [*changes, *rework]):
        return False
    if said is not None:
        return said
    return True if columns and columns[-1]["to"] == "Published" else None


def causes_of(record):
    """The changes of the spec and the returns of a written record. The older ones may not have them."""
    return (record.get("spec") or {}).get("changes") or [], record.get("rework") or []


def print_tables(notes, limits, skip):
    if not notes["sessions"]:
        raise SystemExit("no session was noted, so there is nothing to count")
    everything = 0
    for phase, since, until in limits:
        conversation, agents, number = count(notes["sessions"], tokens.when(since), tokens.when(until), skip)
        both = tuple(a + b for a, b in zip(conversation, agents))
        everything += both[1] + both[2]
        print(f"**{phase.capitalize()}**\n")
        print("| | Answers | Read for the first time | Written | **Tokens** | Read again from cache |")
        print("|---|---|---|---|---|---|")
        for name, (answers, fresh, output, reread) in (
                ("Conversation", conversation), (f"Agents ({number})", agents), ("**Total**", both)):
            print(f"| {name} | {answers} | {fresh:,} | {output:,} | **{fresh + output:,}** | {reread:,} |")
        print()
    print(f"**Total: {everything:,}**")


def refusal(issue, where, used):
    place = {"conversation": "this conversation", "agent": "this agent",
             "unknown": "it is not known who runs this, and its conversation"}[where]
    return (f"The building of #{issue} does not start here: {place} has already worked on "
            f"{', '.join(f'#{number}' for number in used)}.\n"
            f"Open a new conversation, or launch a new agent that is not a fork, and run there:\n"
            f"    python3 scripts/record.py start {issue} build")


def start(args):
    file = NOTES / f"{args.issue}.json"
    if args.phase == "spec" and not file.exists():
        notes = {"sessions": [], "phases": {}, "changes": [], "attempts": [], "checks": []}
    else:
        notes = load_notes(args.issue)
    session = os.environ.get("CLAUDE_CODE_SESSION_ID")
    if session:
        where, agent = who(session, args.issue, args.phase)
        others = worked_on(args.issue, "sessions", session)
        if args.phase == "build":
            used = worked_on(args.issue, "agents", agent) if where == "agent" else others
            if used:
                raise SystemExit(refusal(args.issue, where, used))
            notes.setdefault("built_in", []).append({"at": now(), "where": where, "others": others})
        if agent and agent not in notes.setdefault("agents", []):
            notes["agents"].append(agent)
    if args.phase in notes["phases"]:
        print(f"the {args.phase} had already started, at {notes['phases'][args.phase]}")
    else:
        notes["phases"][args.phase] = now()
    save_notes(args.issue, notes)


def spec(args):
    notes = load_notes(args.issue)
    notes["changes"].append({"at": now(), "cause": args.cause, "what": args.what})
    save_notes(args.issue, notes)


def rework(args):
    notes = load_notes(args.issue)
    columns = github(args.issue)["columns"]
    if not returns(notes, columns) or columns[-1]["to"] not in BEFORE_TEST:
        raise SystemExit("the card has not come back from To test: move it first, and then note the cause")
    notes.setdefault("rework", []).append({"at": now(), "cause": args.cause, "what": args.what})
    save_notes(args.issue, notes)


def attempt(args):
    notes = load_notes(args.issue)
    is_open = [a for a in notes["attempts"] if not a["ended"]]
    if args.step != "seen" and not args.text:
        raise SystemExit("say what is tried, or why it was kept or dropped")
    if args.step == "start":
        if is_open:
            raise SystemExit(f"another attempt is open: {is_open[0]['what']}")
        notes["attempts"].append({"what": args.text, "started": now(), "seen": None, "ended": None,
                                  "result": None, "why": None})
    elif not is_open:
        raise SystemExit("no attempt is open")
    elif args.step == "seen":
        is_open[0]["seen"] = is_open[0]["seen"] or now()
    else:
        is_open[0].update(ended=now(), result=args.step, why=args.text)
    save_notes(args.issue, notes)


def check(args):
    notes = load_notes(args.issue)
    command = args.command[1:] if args.command[:1] == ["--"] else args.command
    if not command:
        raise SystemExit("say which check to run, after --")
    at, begun = now(), time.monotonic()
    code = subprocess.run(command, cwd=ROOT if args.repo == "k9x" else ROOT / args.repo).returncode
    notes = load_notes(args.issue)
    # k9x-etl is private: only whether its check passed is kept.
    notes["checks"].append({"at": at, "repo": args.repo, "check": None if args.repo == "k9x-etl" else " ".join(command),
                            "passed": code == 0, "seconds": round(time.monotonic() - begun)})
    save_notes(args.issue, notes)
    raise SystemExit(code)


def show_tokens(args):
    notes = load_notes(args.issue)
    print_tables(notes, phases(notes, github(args.issue)["columns"]), args.skip)


def finish(args):
    notes = load_notes(args.issue)
    save_notes(args.issue, notes)
    known = github(args.issue)
    missing = [f"the {phase} was not started" for phase in PHASES if phase not in notes["phases"]]
    missing += [f"an attempt is still open: {a['what']}" for a in notes["attempts"] if not a["ended"]]
    missing += [f"the return from To test of {at} has no cause: run \"rework {args.issue} <cause> <what>\""
                for at in without_cause(notes, known["columns"])]
    if not args.helped:
        missing.append("say what would have helped: --helped")
    if not notes["sessions"]:
        missing.append("no session was noted, so its tokens cannot be counted")
    if missing:
        raise SystemExit("The record is not written:\n- " + "\n- ".join(missing))
    sessions = notes["sessions"]
    limits = phases(notes, known["columns"])
    counted = {phase: models(sessions, since, until, args.skip) for phase, since, until in limits}
    by_phase = {"spec": counted["spec"], "review": counted.get("review"), "build": counted["build"],
                "rework": counted.get("rework", {})}
    used = {phase: agents_of(sessions, since, until, args.skip) for phase, since, until in limits}
    agents = {"spec": used["spec"], "review": used.get("review"), "build": used["build"],
              "rework": used.get("rework", {"number": 0, "tokens": 0})}
    attempts = []
    for a in notes["attempts"]:
        of_it = models(sessions, a["started"], a["ended"], args.skip)
        attempts.append({**a, "tokens": total(of_it), "models": of_it})
    save(RECORDS / f"{args.issue}.json", {
        "issue": args.issue, "title": known["title"], "repos": known["repos"], "size": known["size"],
        "visual": known["visual"], "recovered": False,
        "columns": known["columns"],
        "built_in": notes.get("built_in"),
        "spec": {"edits": known["edits"], "changes": notes["changes"]},
        "attempts": attempts,
        "checks": notes["checks"],
        "rework": notes.get("rework", []),
        "tokens": {phase: None if found is None else total(found) for phase, found in by_phase.items()},
        "models": by_phase,
        "agents": agents,
        "definition": {"enough": enough(notes["changes"], notes.get("rework", []), notes.get("said"), known["columns"]),
                       "helped": args.helped},
    })
    notes["counted"] = {"since": limits[0][1], "until": limits[-1][2], "added": {},
                        "skip": [[start.isoformat(), end.isoformat()] for start, end in args.skip]}
    add_to_list(args.issue, notes)
    save_notes(args.issue, notes)
    print_tables(notes, limits, args.skip)
    sync(args)


def definition(args):
    """What the user has said is kept in the notes, for a later "finish", and written in the record if there is one.
    The session is not noted: saying it is not work on the issue."""
    notes_file, record_file = NOTES / f"{args.issue}.json", RECORDS / f"{args.issue}.json"
    notes = json.loads(notes_file.read_text()) if notes_file.exists() else None
    record = json.loads(record_file.read_text()) if record_file.exists() else None
    if notes is None and record is None:
        raise SystemExit(f"issue {args.issue} has no notes and no record: there is nothing to note it in")
    said = args.said == "good"
    changes, returned = causes_of(record or {})
    if notes:
        changes, returned = changes + notes["changes"], returned + notes.get("rework", [])
    corrections = [f"{e['cause']}: {e['what']}" for e in [*changes, *returned] if e["cause"] in NOT_DEFINED]
    if said and corrections:
        raise SystemExit(f"The definition of #{args.issue} cannot be good, as it had to be corrected:\n- "
                         + "\n- ".join(dict.fromkeys(corrections)))
    if notes is not None:
        notes["said"] = said
        save(notes_file, notes)
    if record is None:
        print(f"Noted. The record of #{args.issue} will have it when it is written")
    else:
        record["definition"] = {**(record.get("definition") or {}),
                                "enough": enough(changes, returned, said, record.get("columns"))}
        save(record_file, record)
        print(f"records/{args.issue}.json is corrected: commit it")


def record_files():
    """The files of the records, in order of issue. process.json is not one."""
    return sorted((file for file in RECORDS.glob("*.json") if file.stem.isdigit()), key=lambda f: int(f.stem))


def duration(seconds):
    hours, minutes = divmod(round(seconds / 60), 60)
    return f"{hours}h {minutes:02}m" if hours else f"{minutes}m"


def of_agents(record, everything):
    """What the agents took, and its share of everything. Nothing if it is not known for each phase that has tokens."""
    used, spent = record.get("agents"), record.get("tokens") or {}
    known = [(used or {}).get(phase) for phase, found in spent.items() if found is not None]
    if not known or None in known:
        return None
    taken = sum(phase["tokens"] for phase in known)
    return f"{taken:,} ({round(100 * taken / everything)}%)" if taken else "0"


def times(columns):
    """The time that the card was in each column, between one move and the next. Nothing for the column from which the first
    move leaves, nor for the one in which the card is, as only a part would be known."""
    if not columns:
        return {}
    spent = {}
    for move, after in zip(columns, columns[1:]):
        seconds = (tokens.when(after["at"]) - tokens.when(move["at"])).total_seconds()
        spent[move["to"]] = spent.get(move["to"], 0) + seconds
    partial = (columns[0]["from"], columns[-1]["to"])
    return {column: duration(seconds) for column, seconds in spent.items() if column not in partial}


def print_table(header, rows):
    """A Markdown table with aligned columns. None is an empty cell."""
    cells = [header] + [["" if value is None else str(value).replace("|", "\\|") for value in row] for row in rows]
    widths = [max(len(cell) for cell in column) for column in zip(*cells)]
    line = lambda row: "| " + " | ".join(cell.ljust(width) for cell, width in zip(row, widths)) + " |"
    print(line(cells[0]))
    print("|" + "|".join("-" * (width + 2) for width in widths) + "|")
    for row in cells[1:]:
        print(line(row))
    print()


def report(_):
    """All the records together. It only reads them: what a record does not know is left empty."""
    spent, corrections, waited, recovered = [], [], [], False
    yes_no = lambda value: None if value is None else "yes" if value else "no"
    count_of = lambda entries, wanted: None if entries is None else sum(1 for entry in entries if wanted(entry))
    for file in record_files():
        record = json.loads(file.read_text())
        recovered = recovered or bool(record.get("recovered"))
        issue = f"#{record['issue']}{'*' if record.get('recovered') else ''}"

        by_phase = [(record.get("tokens") or {}).get(phase) for phase in ("spec", "review", "build", "rework")]
        known = [value for value in by_phase if value is not None]
        spent.append([issue, record.get("title"), record.get("size"), yes_no(record.get("visual")),
                      ", ".join(record.get("repos") or []),
                      *(None if value is None else f"{value:,}" for value in (*by_phase, sum(known) if known else None)),
                      of_agents(record, sum(known))])

        changes = (record.get("spec") or {}).get("changes")
        returned, attempts, checks = record.get("rework"), record.get("attempts"), record.get("checks")
        failed = count_of(checks, lambda run: not run["passed"])
        corrections.append([issue,
                            *(count_of(changes, lambda change: change["cause"] == cause) for cause in CAUSES),
                            None if returned is None else len(returned),
                            yes_no((record.get("definition") or {}).get("enough")),
                            *(count_of(attempts, lambda a: a["result"] == result) for result in ("kept", "dropped")),
                            None if checks is None else f"{failed} of {len(checks)}"])

        in_column = times(record.get("columns"))
        waited.append([issue, *(in_column.get(column) for column in TIMED)])

    print_table(["Issue", "Title", "Size", "Visual", "Repos", "Spec", "Review", "Build", "Rework", "Total", "Agents"],
                spent)
    print_table(["Issue", *CAUSES, "Returns", "Good definition", "Kept", "Dropped", "Failed checks"], corrections)
    print_table(["Issue", *TIMED], waited)
    if recovered:
        print("\\* Recovered: the record was rebuilt afterwards.")


def sync(_):
    for file in record_files():
        record = json.loads(file.read_text())
        if record["columns"] and record["columns"][-1]["to"] == "Published":
            continue
        columns = github(record["issue"])["columns"]
        if columns != record["columns"]:
            record["columns"] = columns
            # A value that is already known stays: only what was not known gets one, when the issue is published.
            judged = record.get("definition")
            if judged and judged.get("enough") is None:
                judged["enough"] = enough(*causes_of(record), None, columns)
            save(file, record)
            print(f"\nThe columns of {file.relative_to(ROOT)} are up to date", file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="name", required=True)

    def command(name, action, issue=True):
        sub = commands.add_parser(name)
        sub.set_defaults(action=action)
        if issue:
            sub.add_argument("issue", type=int)
        return sub

    command("start", start).add_argument("phase", choices=PHASES)
    sub = command("spec", spec)
    sub.add_argument("cause", choices=CAUSES)
    sub.add_argument("what")
    sub = command("rework", rework)
    sub.add_argument("cause", choices=(*CAUSES, "fault"))
    sub.add_argument("what")
    sub = command("attempt", attempt)
    sub.add_argument("step", choices=("start", "seen", "kept", "dropped"))
    sub.add_argument("text", nargs="?")
    sub = command("check", check)
    sub.add_argument("repo", choices=sorted(REPOS.values()))
    sub.add_argument("command", nargs=argparse.REMAINDER)
    interval = lambda text: tuple(tokens.when(x) for x in text.split("/"))
    command("tokens", show_tokens).add_argument("--skip", type=interval, action="append", default=[])
    sub = command("finish", finish)
    sub.add_argument("--helped")
    sub.add_argument("--skip", type=interval, action="append", default=[])
    command("definition", definition).add_argument("said", choices=("good", "not-good"))
    command("sync", sync, issue=False)
    command("report", report, issue=False)
    args = parser.parse_args()
    if args.action in (start, spec, rework, attempt, check, finish):  # the ones that note the session
        refuse_uncounted()
    args.action(args)


if __name__ == "__main__":
    main()
