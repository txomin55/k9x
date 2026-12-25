#!/usr/bin/env python3
"""Pushes the branch of the issue that is being built, and nothing else. It is the only way in which the agent pushes.

    scripts/push.py

It has no options. It takes the repositories that are on a feat/<issue>-<slug> branch and checks them all before pushing any:
the branch, the card, the labels, and that nothing of what goes out looks like a credential or like data of real people. If
something is not right, it says what, pushes nothing and ends with an error. Then the agent stops and tells the user.

What it finds is told by its kind and its place, never by its value. It does not recognise the names of people, microchips, what
an image shows, or a password with nothing around it that says so: the agent reads the whole difference before running it.
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GITHUB = "https://github.com/txomin55/"
REPOS = {"k9x": "repo:k9x", "k9x-oas-definition": "repo:contract", "k9x-backend": "repo:backend",
         "k9x-frontend": "repo:frontend", "k9x-etl": "repo:etl", "k9x-oas-generator-archetype": "repo:archetype"}
CONTRACT = "k9x-oas-definition"
WORKFLOWS = ".github/workflows/"
COLUMNS = ("In progress", "To test")
CARD = """query($issue: Int!) { repository(owner: "txomin55", name: "k9x") { issue(number: $issue) {
  labels(first: 50) { nodes { name } }
  projectItems(first: 10) { nodes {
    project { number }
    column: fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
    branch: fieldValueByName(name: "Branch") { ... on ProjectV2ItemFieldTextValue { text } } } }
} } }"""
# What is checked is what is pushed: the variables of git could point to another repository, or show other content.
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")} | {"GIT_NO_REPLACE_OBJECTS": "1",
                                                                          "GIT_TERMINAL_PROMPT": "0"}

CREDENTIALS = [
    ("private key", re.compile(r"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY|PuTTY-User-Key-File-\d")),
    ("token", re.compile(
        r"\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{22,}|\bglpat-[\w-]{20,}|\bnpm_[A-Za-z0-9]{36}"
        r"|\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bAIza[\w-]{35}|\bGOCSPX-[\w-]{20,}|\bya29\.[\w-]{20,}"
        r"|\bxox[a-z]-[\w-]{10,}|\bhooks\.slack\.com/services/\w+/\w+/\w+|\bsk-[\w-]{20,}|\b[srp]k_live_\w{16,}"
        r"|\bsb[a-z]?_(?:secret_)?[\w-]{30,}|\bFlyV1 \S{20,}|\bfm\d_[\w+/=-]{20,}|\bfo1_[\w-]{20,}|\bchpt_[a-z0-9]{12,}"
        r"|\bSG\.[\w-]{16,}\.[\w-]{16,}|\bhf_[A-Za-z0-9]{30,}|\bpypi-[\w-]{40,}|\bdop_v1_[0-9a-f]{40,}"
        r"|\b\d{8,10}:AA[\w-]{33}\b|\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}")),
    ("authorization header", re.compile(r"(?i)\bauthorization\b.{0,5}\b(?:bearer|basic)\s+[\w.~+/-]{16,}")),
]
URL = re.compile(r"(?i)\b[a-z][a-z0-9+.-]*://[^\s:/@\"'`]*:([^\s/@\"'`]+)@")
NAME = r"(?i:(?P<name>pass(?:word|wd|phrase|code)|(?<=[_-])pass|pwd|secret|token|(?<![a-z])key|(?<=[a-z])[_-]?key|credentials?))"
# name = "value", name: 'value', "name": "value", name("value"), name "value"
QUOTED = re.compile(NAME + r"""\\?["'`]?\]?\s*(?::=|=>|={1,3}|:|\(|,|\s)\s*\\?(?P<q>["'`])(?P<value>[^"'`\s]{4,}?)\\?(?P=q)""")
# NAME=value and name: value, up to a space, or to the & of an address; and "name value" or "name is value" in a sentence
PLAIN = re.compile(NAME + r"""["']?\s*[:=]\s*(?P<value>[^\s"'`,;&)}\]]{4,})""")
SPOKEN = re.compile(NAME + r"""\s+(?:is\s+)?(?P<value>[^\s"'`,;&()\[\]{}<>:=]{6,})""")
OPTION = re.compile(r"--[\w-]*" + NAME + r"""[= ]+["']?(?P<value>[^\s"'`-][^\s"'`]{3,})""")
PLACEHOLDER = re.compile(r"(?i)[$%#]?[{\[(].*|<[\w-]+>?|%\w+%?|\$\w+|[*x.•_-]+|\.[\w./-]+\*?|null|none|true|false|undefined"
                         r"|string|number|boolean|str|bytes|\w*(?:password|passwd|secret|token|key)")
CODE = re.compile(r"[(\[<>]|^[A-Za-z_$][\w$]*(?:\.[\w$]+)+$")
SETTINGS = re.compile(r"(?i)(^|/)[^/]*(\.env[^/]*|\.(ya?ml|properties|toml|ini|conf|cfg|sh|sql|tf|tfvars)|Dockerfile[^/]*|Makefile)$")

EMAIL = re.compile(r"(?<![\w.+-])([\w.+-]*\w)@((?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,})(?![\w-])")
EXAMPLE = re.compile(r"(?i)(?:.+\.)?example\.(?:com|org|net)|.+\.(?:example|test|invalid|localhost)")
NOT_A_DOMAIN = re.compile(r"(?i)\d.*\.\d.*|.+\.(?:png|jpe?g|svg|webp|gif|ico|avif)")
NOBODY = ("noreply", "no-reply", "git")
PHONE = re.compile(r"(?<![\w.])(?:(?:\+|00)34[ .-]?)?[6-9]\d{2}(?:\d{6}|([ .-])\d{3}\1\d{3}|([ .-])\d{2}\2\d{2}\2\d{2})(?!\w|\.\d)")
DNI = re.compile(r"(?<![\w.])([XYZxyz]-?\d{7}|\d{8}|\d{1,2}\.\d{3}\.\d{3})(?:[- ]?([A-Z])|-?([a-z]))(?!\w)")


def looks_secret(name, value, settings):
    """A value that is written as such, and not the name of a variable, a type or a text of the app."""
    if PLACEHOLDER.fullmatch(value):
        return False
    mixed = re.search(r"\d", value) and re.search(r"[A-Za-z]", value)
    if name.lower().endswith("key"):
        return len(value) >= 16 and bool(mixed) and not re.search(r"[/ ]", value.strip("/"))
    if name.lower() == "token":
        return len(value) >= 8 and bool(mixed) or len(value) >= 24 and value.isalnum()
    return settings or bool(mixed) or bool(re.search(r"[^\w.-]", value))


def credentials(line, path):
    kinds = [kind for kind, pattern in CREDENTIALS if pattern.search(line)]
    if any(not PLACEHOLDER.fullmatch(m[1]) for m in URL.finditer(line)):
        kinds.append("address with a password")
    settings = bool(SETTINGS.search(path))
    # A quoted value is always a value. Without quotes, outside a settings file, it is code unless it looks like nothing else.
    found = any(looks_secret(m["name"], m["value"], m["name"].lower() != "token") for m in QUOTED.finditer(line))
    found = found or any(looks_secret(m["name"], m["value"], True) for m in OPTION.finditer(line))
    found = found or any(looks_secret(m["name"], m["value"], settings) and (settings or not CODE.search(m["value"]))
                         for m in PLAIN.finditer(line))
    found = found or any(looks_secret(m["name"], m["value"], False) and re.search(r"\d", m["value"])
                         for m in SPOKEN.finditer(line))
    return kinds + ["password, secret, token or key"] * found


def people(line):
    kinds = []
    for local, domain in EMAIL.findall(line):
        if local.lower() not in NOBODY and not EXAMPLE.fullmatch(domain) and not NOT_A_DOMAIN.fullmatch(domain):
            kinds.append("email address")
            break
    if PHONE.search(line):
        kinds.append("phone number")
    for number, upper, lower in DNI.findall(line):
        digits = re.sub(r"\D", "", number.upper().translate(str.maketrans("XYZ", "012")))
        if "TRWAGMYFPDXBNJZSQVHLCKE"[int(digits) % 23] == (upper or lower).upper():
            kinds.append("DNI or NIE")
            break
    return kinds


def look(line, path, public):
    return credentials(line, path) + (people(line) if public else [])


def look_name(path, public):
    """Each part of a path, with and without its extension."""
    parts = [path] + [name for part in Path(path).parts for name in (part, Path(part).stem)]
    return sorted({kind for part in parts for kind in look(part, "", public)})


def run(*command, binary=False):
    done = subprocess.run(command, capture_output=True, env=ENV)
    if done.returncode:
        name = command[3] if command[0] == "git" else command[1]
        raise RuntimeError(f"{command[0]} {name} failed: {done.stderr.decode(errors='replace').strip()}")
    return done.stdout if binary else done.stdout.decode(errors="replace").strip()


def text(content):
    """None if it cannot be read as text."""
    if b"\0" in content:
        return None
    try:
        return content.decode()
    except UnicodeDecodeError:
        return None


def scan(git, commits, main, public):
    """What must not go out in those commits: each version of each file, the names and the messages. Never the values."""
    problems, done, known = [], set(), {}
    in_main = {}
    for entry in filter(None, git("ls-tree", "-r", "-z", main, binary=True).split(b"\0")):
        meta, path = entry.split(b"\t", 1)
        in_main[path] = meta.split()[2]
    for commit in commits:
        short = commit[:8]
        for number, line in enumerate(git("log", "-1", "--format=%B", commit).splitlines(), 1):
            problems += [f"{short}: {kind} in the message, line {number}" for kind in look(line, "", public)]
        fields = git("diff-tree", "-r", "-m", "--root", "--no-commit-id", "--no-renames", "-z", commit, binary=True).split(b"\0")
        for meta, raw in zip(fields[::2], fields[1::2]):
            _, mode, _, blob, status = meta.split()
            path = raw.decode(errors="replace")
            named = look_name(path, public)
            place = "a file whose name is not shown" if named else path
            if path.startswith(WORKFLOWS):
                problems.append(f"{short}: it touches a workflow, {place}, and the user pushes those")
            if status == b"D" or (raw, blob) in done:
                continue
            done.add((raw, blob))
            if raw not in in_main:
                problems += [f"{short}: {kind} in the name of a file" for kind in named]
            if in_main.get(raw) == blob:
                continue
            content = None if mode == b"160000" else git("cat-file", "blob", blob.decode(), binary=True)
            lines = None if content is None else text(content)
            if lines is None:
                if public:
                    problems.append(f"{short}: it cannot be read as text, {place}")
                    continue
                lines = (content or b"").replace(b"\0", b"").decode("latin-1")
            if raw not in known:
                known[raw] = set()
                if raw in in_main:
                    before = git("cat-file", "blob", in_main[raw].decode(), binary=True)
                    known[raw] = set((text(before) or "").splitlines())
            for number, line in enumerate(lines.splitlines(), 1):
                if line not in known[raw]:
                    problems += [f"{short}: {kind} in {place}, line {number}" for kind in look(line, path, public)]
    return problems


def folder(repo):
    return ROOT if repo == "k9x" else ROOT / repo


def git_in(repo):
    return lambda *command, binary=False: run("git", "-C", str(folder(repo)), *command, binary=binary)


def branches():
    """The repositories that are on the branch of an issue."""
    found = {}
    for repo in REPOS:
        # Without its own .git, git would answer for the folder above.
        if (folder(repo) / ".git").exists():
            name = git_in(repo)("rev-parse", "--abbrev-ref", "HEAD")
            if name.startswith("feat/"):
                found[repo] = name
    return found


def check_card(branch, repos):
    issue = re.fullmatch(r"feat/(\d+)-[a-z0-9]+(?:-[a-z0-9]+)*", branch)
    if not issue:
        return ["the branch is not named feat/<issue>-<slug>"]
    answer = run("gh", "api", "graphql", "-f", f"query={CARD}", "-F", f"issue={issue[1]}")
    found = json.loads(answer)["data"]["repository"]["issue"]
    labels = {label["name"] for label in found["labels"]["nodes"]}
    cards = [card for card in found["projectItems"]["nodes"] if card["project"]["number"] == 2]
    if len(cards) != 1:
        return [f"#{issue[1]} is not on the board"]
    problems = []
    column, field = ((cards[0][name] or {}) for name in ("column", "branch"))
    if column.get("name") not in COLUMNS:
        problems.append(f"the card of #{issue[1]} is in {column.get('name')}, and not in {' or '.join(COLUMNS)}")
    if field.get("text") != branch:
        problems.append(f"the Branch field of #{issue[1]} is not {branch}")
    problems += [f"{repo}: #{issue[1]} does not have the label {REPOS[repo]}" for repo in repos if REPOS[repo] not in labels]
    return problems


def is_public(repo):
    """Only an answer that says that it is private counts."""
    try:
        answer = run("gh", "repo", "view", f"txomin55/{repo}", "--json", "visibility")
        return json.loads(answer).get("visibility") != "PRIVATE"
    except (RuntimeError, ValueError, AttributeError):
        return True


def check_repo(repo, branch):
    """What is wrong, and the commit to push, or None if GitHub has it already."""
    git = git_in(repo)
    if repo == CONTRACT:
        return ["the user always pushes the contract, because a push can publish it"], None
    if git("status", "--porcelain"):
        return ["there is something without a commit"], None
    for option in ([], ["--push"]):
        # The address is not shown, as it could have a credential.
        if git("remote", "get-url", "--all", *option, "origin") not in (f"{GITHUB}{repo}.git", f"{GITHUB}{repo}"):
            return [f"origin is not {GITHUB}{repo}"], None
    git("fetch", "--quiet", "--no-tags", "origin")
    there = dict(reversed(line.split()) for line in git("ls-remote", "--heads", "origin").splitlines())
    remote, main = there.get(f"refs/heads/{branch}"), there.get("refs/heads/main")
    if not remote or not main:
        return [f"{branch if main else 'main'} does not exist on GitHub, and this never creates a branch"], None
    commit = git("rev-parse", f"refs/heads/{branch}")
    if commit == remote:
        return [], None
    if git("merge-base", remote, commit) != remote:
        return ["GitHub has commits that this branch does not have, and nothing is ever forced"], None
    commits = git("rev-list", "--reverse", commit, "--not", *there.values()).split()
    return scan(git, commits, main, is_public(repo)), commit


def stop(problems):
    sys.exit("NOTHING WAS PUSHED:\n- " + "\n- ".join(problems) + "\nStop here and tell the user.")


def main():
    if len(sys.argv) > 1:
        stop(["this script has no options"])
    os.chdir(ROOT)
    try:
        found = branches()
        if not found:
            stop(["no repository is on the branch of an issue"])
        if len(set(found.values())) > 1:
            stop(["the repositories are not on the same branch: " + ", ".join(f"{r} on {b}" for r, b in found.items())])
        branch = next(iter(found.values()))
        problems, commits = check_card(branch, found), {}
        for repo in found:
            wrong, commit = check_repo(repo, branch)
            problems += [f"{repo}: {problem}" for problem in wrong]
            commits[repo] = commit
    except (RuntimeError, ValueError, KeyError, TypeError) as error:
        stop([f"it could not be checked: {error}"])
    if problems:
        stop(problems)

    failed = False
    for repo, commit in commits.items():
        link = f"{GITHUB}{repo}/compare/main...{branch}"
        if not commit:
            print(f"{repo}: GitHub already had everything. {link}")
            continue
        try:
            git_in(repo)("push", "--quiet", "--no-follow-tags", "--no-recurse-submodules", "origin",
                         f"{commit}:refs/heads/{branch}")
            print(f"{repo}: pushed {commit[:8]}. {link}")
        except RuntimeError as error:
            failed = True
            print(f"{repo}: NOT PUSHED. {error}", file=sys.stderr)
    if failed:
        sys.exit("Stop here and tell the user.")


if __name__ == "__main__":
    main()
