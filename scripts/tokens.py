#!/usr/bin/env python3
"""Tokens that an issue took, counted from the session files of Claude Code on this machine.

    python3 scripts/tokens.py                                    the last session of this folder
    python3 scripts/tokens.py --since 2027-01-10T09:00           only from then on (local time), to count one phase
    python3 scripts/tokens.py --since ... --until ... <session>  another session, by its id
    python3 scripts/tokens.py --skip 2027-01-10T09:20/2027-01-10T09:35   leaves out what was about something else;
                                                                 it can be repeated, and does not touch the agents

It counts the conversation and the agents that it started. It prints figures only, never what was said.
"""
import argparse
import json
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SESSIONS = Path.home() / ".claude/projects" / str(ROOT).replace("/", "-")


def when(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00")).astimezone()


def usage(file, since, until, skip=()):
    """One entry per answer: a session file repeats it on several lines, and the last one is complete."""
    answers = {}
    for line in file.open():
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        message = entry.get("message")
        if not isinstance(message, dict) or not message.get("usage") or not entry.get("timestamp"):
            continue
        at = when(entry["timestamp"])
        if any(start <= at < end for start, end in skip):
            continue
        if (since is None or at >= since) and (until is None or at < until):
            answers[message.get("id")] = message["usage"]
    keys = ("input_tokens", "cache_creation_input_tokens", "output_tokens", "cache_read_input_tokens")
    fresh, written, output, reread = (sum(u.get(k) or 0 for u in answers.values()) for k in keys)
    return len(answers), fresh + written, output, reread


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("session", nargs="?")
    parser.add_argument("--since", type=when)
    parser.add_argument("--until", type=when)
    parser.add_argument("--skip", type=lambda t: tuple(when(x) for x in t.split("/")), action="append", default=[])
    args = parser.parse_args()

    files = [SESSIONS / f"{args.session}.jsonl"] if args.session else \
        sorted(SESSIONS.glob("*.jsonl"), key=lambda f: f.stat().st_mtime)[-1:]
    if not files or not files[0].exists():
        raise SystemExit(f"no session found in {SESSIONS}")
    main_file = files[0]
    agents = [usage(f, args.since, args.until)
              for f in sorted((main_file.with_suffix("") / "subagents").glob("agent-*.jsonl"))]
    agents = [a for a in agents if a[0]]
    rows = [("Conversation", usage(main_file, args.since, args.until, args.skip))]
    rows.append((f"Agents ({len(agents)})", tuple(sum(c) for c in zip(*agents)) if agents else (0, 0, 0, 0)))
    rows.append(("**Total**", tuple(a + b for a, b in zip(rows[0][1], rows[1][1]))))

    print("| | Answers | Read for the first time | Written | **Tokens** | Read again from cache |")
    print("|---|---|---|---|---|---|")
    for name, (answers, fresh, output, reread) in rows:
        print(f"| {name} | {answers} | {fresh:,} | {output:,} | **{fresh + output:,}** | {reread:,} |")


if __name__ == "__main__":
    main()
