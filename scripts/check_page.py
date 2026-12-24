#!/usr/bin/env python3
"""Checks the data of the documentation page: docs/data.json, against README.md and the files of the page.

    python3 scripts/check_page.py

It finds what is missing or does not match. Whether a text is right, only a person can tell.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
PRIVATE = {"k9x-etl"}
TEXTS = {
    "repository": ("responsible", "notFor", "goesTo", "builtWith", "goodToKnow"),
    "other": ("kind", "lead", "goodToKnow"),
}


def empty_texts(value, path):
    """Where there is an empty text, list or object, at any depth."""
    if isinstance(value, str) and not value.strip() or value in ([], {}, None):
        yield path
    elif isinstance(value, dict):
        for key, inner in value.items():
            yield from empty_texts(inner, f"{path}.{key}" if path else key)
    elif isinstance(value, list):
        for i, inner in enumerate(value):
            yield from empty_texts(inner, f"{path}[{i}]")


def links(value):
    """Every address in a value, at any depth."""
    if isinstance(value, str):
        yield from re.findall(r"https?://\S+", value)
    elif isinstance(value, (dict, list)):
        for inner in value.values() if isinstance(value, dict) else value:
            yield from links(inner)


def problems():
    data = json.loads((DOCS / "data.json").read_text())
    app = (DOCS / "app.js").read_text()
    html = (DOCS / "index.html").read_text()
    pieces = {p["id"]: p for p in data["pieces"]}

    for path in empty_texts(data, ""):
        yield f"{path} is empty"
    for name in sorted(set(re.findall(r"\bsay\.(\w+)", app) + re.findall(r'data-text="(\w+)"', html))):
        if name not in data["page"]:
            yield f"page.{name} is used by the page and is missing"

    # The repositories of the table of the README, each with its own piece
    table = set(re.findall(r"^\| \[?(k9x-[\w-]+)", (ROOT / "README.md").read_text(), re.M))
    if not table:
        yield "README.md has no table of repositories"
    shown = {p["repository"] for p in pieces.values() if "repository" in p}
    for name in sorted(table - shown):
        yield f"{name} is in README.md and not in the page"
    for name in sorted(shown - table):
        yield f"{name} is in the page and not in README.md"

    for piece in pieces.values():
        name = piece["id"]
        for text in TEXTS["repository" if "repository" in piece else "other"]:
            if text not in piece:
                yield f"{name} has no {text}"
        if piece.get("repository") in PRIVATE:
            if not piece.get("private"):
                yield f"{name} is not marked as private"
            for link in links(piece):
                yield f"{name} is private and has a link: {link}"
        elif "repository" in piece and piece.get("link") != f"https://github.com/txomin55/{piece['repository']}":
            yield f"{name} does not link to its repository"
        for tool in piece.get("builtWith", []):
            if "icon" in tool and not (DOCS / f"vendor/icons/{tool['icon']}.svg").is_file():
                yield f"{name} uses an icon that does not exist: {tool['icon']}"

    for private in PRIVATE:
        for link in links(data):
            if private in link:
                yield f"there is a link to {private}, which is private: {link}"

    for connection in data["connections"]:
        for text in ("what", "text"):
            if text not in connection:
                yield f"the connection {connection['id']} has no {text}"
        for end in ("from", "to"):
            if connection.get(end) not in pieces:
                yield f"the connection {connection['id']} names a piece that does not exist: {connection.get(end)}"


if __name__ == "__main__":
    found = list(problems())
    for problem in found:
        print(f"- {problem}")
    if found:
        sys.exit(f"{len(found)} problem(s) in the page")
    print("The page is right")
