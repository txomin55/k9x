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


def answers(file, since, until, skip=()):
    """The model and the usage of each answer."""
    return list(by_id(file, since, until, skip).values())


def by_id(file, since, until, skip=()):
    """What answers() gives, by the id of each answer: a session file repeats it on several lines, and the last one is complete.
    An answer is between the limits when any of its lines is."""
    found = {}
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
            found[message.get("id")] = (message.get("model"), message["usage"])
    return found


def usage(file, since, until, skip=()):
    found = [u for _, u in answers(file, since, until, skip)]
    keys = ("input_tokens", "cache_creation_input_tokens", "output_tokens", "cache_read_input_tokens")
    fresh, written, output, reread = (sum(u.get(k) or 0 for u in found) for k in keys)
    return len(found), fresh + written, output, reread


def by_model(found):
    """The figures of each model, from what answers() gives. What is written to the cache is split by how long it is kept."""
    models = {}
    for model, u in found:
        split = u.get("cache_creation") or {}
        figures = {
            "first_read": u.get("input_tokens") or 0,
            "cache_5m": split.get("ephemeral_5m_input_tokens") or 0,
            "cache_1h": split.get("ephemeral_1h_input_tokens") or 0,
            "output": u.get("output_tokens") or 0,
            "read_again": u.get("cache_read_input_tokens") or 0,
        }
        written = u.get("cache_creation_input_tokens") or 0
        if figures["cache_5m"] + figures["cache_1h"] != written:
            raise SystemExit(f"an answer of {model} wrote {written} tokens to the cache, and its split does not add up")
        if not any(figures.values()):
            continue
        if not model:
            raise SystemExit("an answer does not say its model")
        total = models.setdefault(model, dict.fromkeys(figures, 0))
        for name, value in figures.items():
            total[name] += value
    return models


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
