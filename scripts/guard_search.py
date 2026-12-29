#!/usr/bin/env python3
"""Refuses a command that would show a file with credentials, before it runs. `.claude/settings.json` starts it as a hook.

It reads the call of the tool from its input, as Claude Code sends it. If the command would search or print a file with
credentials, it answers with the refusal, and if not, it says nothing. If it fails, Claude Code refuses the command.

It splits the command, follows each `cd`, and expands the variables, the wildcards and the folders of each search or reader that
it knows. It only looks at the names of the files, and never opens them. The names come from the `Read` rules of the settings.

It stops a mistake, and not somebody who looks for a way around it.
"""
import fnmatch
import glob
import itertools
import json
import os
import re
import sys
import time
from pathlib import Path

SETTINGS = Path(__file__).resolve().parent.parent / ".claude" / "settings.json"
SKIP = {"node_modules", ".git", "build", "target", ".gradle", ".venv"}
SECONDS = 10  # What it takes at most to look at the folders of one command.
MOST = 2000  # The most words that one word is expanded into.

GREP = {"grep", "egrep", "fgrep", "ugrep", "zgrep", "rg"}
READERS = {"cat", "head", "tail", "sed", "awk", "gawk", "mawk", "less", "more", "cut", "sort", "uniq", "diff", "cmp", "comm",
           "join", "paste", "nl", "tac", "rev", "od", "xxd", "hexdump", "strings", "base64", "column", "fold", "jq", "yq", "bat"}
SHELLS = {"bash", "sh", "dash", "zsh"}
KEYWORDS = {"do", "then", "if", "elif", "else", "while", "until", "!", "{", "}", "fi", "done"}
# The programs that run the one that comes after them, with their options that take a value apart.
WRAPPERS = {"command": "", "builtin": "", "exec": "a", "nohup": "", "time": "fo", "nice": "n", "stdbuf": "ioe", "timeout": "ks",
            "env": "uC", "sudo": "ugCDhpRrTt", "setsid": "", "ionice": "cnp", "xargs": "adEILnPs"}
GREP_VALUES, RG_VALUES = "efABCmdD", "efABCmdgjtTErM"
LONG_VALUES = {"--regexp", "--file", "--after-context", "--before-context", "--context", "--max-count", "--glob", "--iglob",
               "--type", "--type-not", "--max-depth", "--directories", "--include", "--exclude", "--exclude-dir", "--color",
               "--label", "--exclude-from", "--threads", "--sort", "--replace"}
ADVICE = ("Use `git -C <repo> grep`, which only reads the files that git tracks, or search inside a folder without them, such as "
          "src.")


class Refused(Exception):
    """The command is refused. It says why."""


# What is quoted keeps no special meaning, so those characters are kept as others until the word is used.
SPECIAL = "*?[]{},~$"
MARK = {c: chr(0xE000 + i) for i, c in enumerate(SPECIAL)}
UNMARK = {ord(m): c for c, m in MARK.items()}
QUOTED_VARIABLE = "\ue100"


def quoted(text):
    return "".join(MARK.get(c, c) for c in text)


def plain(word):
    return word.translate(UNMARK).replace(QUOTED_VARIABLE, "$")


class Command:
    def __init__(self):
        self.words, self.inputs, self.inside, self.end = [], [], [], ""


class Splitter:
    """Splits the text of a command as the shell does: quotes, comments, redirections, heredocs and what is inside $( )."""

    def __init__(self, text):
        self.text, self.at, self.heredocs = text, 0, []

    def peek(self, size=1):
        return self.text[self.at:self.at + size]

    def commands(self, close=""):
        done, now = [], Command()

        def finish(end):
            nonlocal now
            now.end = end
            if now.words or now.inputs or now.inside:
                done.append(now)
            now = Command()

        while True:
            c = self.peek()
            if not c:
                if close:
                    raise ValueError("not closed")
                finish("")
                return done
            if c in " \t":
                self.at += 1
            elif self.peek(2) == "\\\n":
                self.at += 2
            elif c == "#":
                while self.peek() not in ("", "\n"):
                    self.at += 1
            elif c == "\n":
                self.at += 1
                self.bodies()
                finish("\n")
            elif c == ")":
                self.at += 1
                finish(")")
                if close:
                    return done
            elif c == "(":
                self.at += 1
                now.inside.append(self.commands(")"))
            elif c in "<>" or self.peek(2) == "&>":
                self.redirection(now)
            elif c in ";|&":
                end = self.peek(2) if self.peek(2) in ("&&", "||", ";;", "|&") else c
                self.at += len(end)
                finish(end)
            else:
                word = self.word(now)
                if not (word.isdigit() and self.peek() and self.peek() in "<>"):
                    now.words.append(word)

    def redirection(self, now):
        sign = re.match(r"&>>?|<<<|<<-?|<>|<&|<|>>|>&|>\||>", self.text[self.at:])[0]
        self.at += len(sign)
        if sign in ("<", ">") and self.peek() == "(":
            self.at += 1
            now.inside.append(self.commands(")"))
            return
        while self.peek() and self.peek() in " \t":
            self.at += 1
        word = self.word(now)
        if sign in ("<<", "<<-"):
            self.heredocs.append((plain(word), sign == "<<-", now))
        elif sign in ("<", "<>"):
            now.inputs.append(word)

    def bodies(self):
        for name, tabs, command in self.heredocs:
            body = []
            while self.at < len(self.text):
                end = self.text.find("\n", self.at)
                line = self.text[self.at:end if end >= 0 else len(self.text)]
                self.at += len(line) + 1
                if (line.lstrip("\t") if tabs else line) == name:
                    break
                body.append(line)
            if command.words and os.path.basename(plain(command.words[0])) in SHELLS:
                command.inside.append(split("\n".join(body)))
        self.heredocs = []

    def word(self, now):
        out = []
        while self.peek() and self.peek() not in " \t\n;|&()<>":
            c = self.peek()
            if c == "\\":
                if self.peek(2) != "\\\n":
                    out.append(quoted(self.peek(2)[1:]))
                self.at += 2
            elif c == "'" or self.peek(2) == "$'":
                self.at += 1 if c == "'" else 2
                end = self.text.index("'", self.at)
                out.append(quoted(self.text[self.at:end]))
                self.at = end + 1
            elif c == '"':
                self.at += 1
                while self.peek() != '"':
                    if not self.peek():
                        raise ValueError("not closed")
                    if self.peek() == "\\" and self.peek(2)[1:] in ('"', "\\", "$", "`", "\n"):
                        out.append(quoted(self.peek(2)[1:].replace("\n", "")))
                        self.at += 2
                    elif found := re.compile(r"\$(\{\w+\})").match(self.text, self.at):
                        out.append(QUOTED_VARIABLE + found[1])
                        self.at = found.end()
                    elif not self.substitution(now, out):
                        c = self.peek()
                        out.append(QUOTED_VARIABLE if c == "$" else quoted(c))
                        self.at += 1
                self.at += 1
            elif not self.substitution(now, out):
                out.append(c)
                self.at += 1
        return "".join(out)

    def substitution(self, now, out):
        if self.peek(2) == "$(":
            self.at += 2
            now.inside.append(self.commands(")"))
        elif self.peek() == "`":
            end = self.at + 1
            while self.text[end:end + 1] != "`":
                if end >= len(self.text):
                    raise ValueError("not closed")
                end += 2 if self.text[end] == "\\" else 1
            now.inside.append(split(self.text[self.at + 1:end].replace("\\`", "`")))
            self.at = end + 1
        else:
            return False
        out.append("$()")  # What it gives is not known.
        return True


def split(text):
    return Splitter(text).commands()


def braces(word):
    """The words that a word with {a,b} stands for."""
    found = re.search(r"(?<!\$)(?<!%s)\{([^{}]*,[^{}]*)\}" % QUOTED_VARIABLE, word)
    if not found:
        return [word]
    return [w for part in found[1].split(",") for w in braces(word[:found.start()] + part + word[found.end():])][:MOST]


class Names:
    """What the names of the files with credentials look like, from the `Read` rules of the settings."""

    def __init__(self, rules):
        reads = [m[1] for m in (re.fullmatch(r"Read\((.+)\)", r) for r in rules) if m]
        if not reads:
            raise ValueError("the settings have no Read rules")
        self.folders = [r[:-3] for r in reads if r.endswith("/**")]
        self.files = [r for r in reads if not r.endswith("/**") and not r.startswith("!")]
        self.good = [r[1:] for r in reads if r.startswith("!")]

    def folder(self, path):
        return any(like(part, self.folders) for part in path.split(os.sep))

    def file(self, path):
        return self.name(os.path.basename(path)) or self.folder(os.path.dirname(path))

    def name(self, name):
        return like(name, self.files) and not like(name, self.good)


def like(name, patterns):
    return any(fnmatch.fnmatchcase(name, p) for p in patterns)


class Guard:
    def __init__(self, names, home=None):
        self.names, self.home = names, home or os.path.expanduser("~")
        self.until = time.monotonic() + SECONDS

    def check(self, text, cwd):
        """Raises Refused if the command would show a file with credentials."""
        try:
            commands = split(text)
        except (ValueError, RecursionError):
            return
        self.run(commands, cwd, {})

    # The words

    def expand(self, word, known, files=False):
        """What a word stands for. With `files`, the wildcards too. None stands for what is not known."""
        words = [word]
        for _ in range(20):
            found = re.search(r"([$%s])(?:\{(\w+)\}|(\w+))" % QUOTED_VARIABLE, words[0]) if words else None
            if not found:
                break
            name = found[2] or found[3]
            values = known.get(name) or ([quoted(os.environ[name])] if name in os.environ else None)
            if values is None:
                return [None]
            if found[1] == "$":
                values = [v for value in values for v in value.split()]
            words = [w.replace(found[0], v, 1) for w, v in itertools.islice(itertools.product(words, values), MOST)]
        out = []
        for word in (b for w in words for b in braces(w)):
            if "$" in word or QUOTED_VARIABLE in word:
                out.append(None)
                continue
            if word == "~" or word.startswith("~/"):
                word = quoted(self.home) + word[1:]
            out.append(word)
        return out if files else [None if w is None else plain(w) for w in out]

    def paths(self, word, known, cwd):
        """The paths that exist, of the ones that a word stands for."""
        found = []
        for w in self.expand(word, known, files=True):
            if w is None or cwd is None and not plain(w).startswith("/"):
                continue
            if re.search(r"[*?\[]", w):
                pattern = "".join("[%s]" % UNMARK[ord(c)] if ord(c) in UNMARK and UNMARK[ord(c)] in "*?[" else c for c in w)
                found += glob.glob(os.path.join(glob.escape(cwd or "/"), pattern.translate(UNMARK)))
            else:
                found.append(os.path.join(cwd or "/", plain(w)))
        return [p for p in found if os.path.exists(p)]

    # The files

    def refuse(self, path):
        raise Refused("This command would read a file with credentials (%s). %s" % (os.path.basename(path), ADVICE))

    def look(self, path, shown=lambda path: True, folders=lambda path: True, depth=None):
        """Refuses if a file with credentials is in the path, which can be the file itself."""
        path = os.path.normpath(path)
        if not os.path.isdir(path):
            if self.names.file(path) and shown(path):
                self.refuse(path)
            return
        for folder, inside, files in os.walk(path):
            if time.monotonic() > self.until:
                raise Refused("There are too many folders to check that this command reads no file with credentials. Search in a "
                              "smaller one.")
            whole = self.names.folder(folder)
            for f in files:
                if (whole or self.names.name(f)) and shown(os.path.join(folder, f)):
                    self.refuse(f)
            level = 0 if folder == path else os.path.relpath(folder, path).count(os.sep) + 1
            inside[:] = [d for d in inside if d not in SKIP and folders(os.path.join(folder, d))
                         and (depth is None or level + 1 < depth)]

    # The commands

    def run(self, commands, cwd, known):
        known, before = dict(known), None
        for command in commands:
            for inside in command.inside:
                self.run(inside, cwd, known)
            for word in command.inputs:
                for path in self.paths(word, known, cwd):
                    self.look(path, depth=1)
            words, piped = list(command.words), False
            while words and plain(words[0]) in KEYWORDS:
                words.pop(0)
            if words and plain(words[0]) == "for" and len(words) > 2 and plain(words[2]) == "in":
                values = [p for w in words[3:] for p in self.values(w, known, cwd)]
                known[plain(words[1])] = values[:MOST] or None
                before = None
                continue
            if words and plain(words[0]) in ("export", "local", "declare", "readonly"):
                words.pop(0)
            while words and (found := re.match(r"(\w+)=(.*)", words[0], re.S)):
                values = self.expand(found[2], known, files=True)
                known[found[1]] = None if None in values else values
                words.pop(0)
            # A variable can hold several words, such as the options of a search. What is not known is left as it is.
            words = [w if v is None else v for w in words for v in (self.expand(w, known, files=True) if "$" in w else [w])]
            words, piped, cwd_now = self.unwrap(words, known, cwd)
            find = None
            if words:
                name = os.path.basename(plain(words[0]))
                if name in ("cd", "pushd"):
                    cwd = self.move([w for w in words[1:] if not plain(w).startswith("-") and plain(w) != "--"], known, cwd,
                                    command.end)
                else:
                    find = self.program(name, words[1:], known, cwd_now, piped, before)
            before = find if command.end in ("|", "|&") else None

    def values(self, word, known, cwd):
        """What a `for` gives to its variable. The wildcards become the names that they stand for."""
        out = []
        for w in self.expand(word, known, files=True):
            if w is None:
                continue
            if re.search(r"[*?\[]", w) and cwd:
                out += [quoted(os.path.relpath(p, cwd)) for p in self.paths(w, known, cwd)]
            else:
                out.append(w)
        return out

    def move(self, words, known, cwd, end):
        target = self.expand(words[0], known)[0] if words else self.home
        if target is None or cwd is None and not target.startswith("/"):
            return None
        target = os.path.normpath(os.path.join(cwd or "/", target))
        # If the folder does not exist, a `cd` that fails stays where it was, but after `&&` nothing runs.
        return target if os.path.isdir(target) else None if end == "&&" else cwd

    def unwrap(self, words, known, cwd):
        """Takes out what goes before the real program: variables, and the programs that run another one."""
        piped = False
        while words:
            name = os.path.basename(plain(words[0]))
            if re.match(r"\w+=", words[0]) or name in KEYWORDS:
                words = words[1:]
                continue
            if name not in WRAPPERS:
                break
            piped, words = piped or name == "xargs", words[1:]
            while words and plain(words[0]).startswith("-"):
                option, words = plain(words[0]), words[1:]
                if name == "command" and option in ("-v", "-V"):
                    return [], False, cwd
                if len(option) == 2 and option[1] in WRAPPERS[name] and words:
                    if name == "env" and option == "-C":
                        cwd = self.move(words[:1], known, cwd, "&&")
                    words = words[1:]
            if name == "timeout":
                words = words[1:]
        return words, piped, cwd

    def program(self, name, words, known, cwd, piped, before):
        """Checks one program. If it is a `find`, returns what gives the files that it finds to the next one."""
        if name in SHELLS or name == "eval":
            text = self.script(name, words, known)
            if text is not None:
                try:
                    self.run(split(text), cwd, known)
                except ValueError:
                    return None
                if piped and before and self.shows(text):
                    before()
        elif name == "find":
            return self.find(words, known, cwd)
        elif name in GREP:
            self.grep(name, words, known, cwd, piped, before)
            if before and not piped:
                return self.filtered(words, before)
        elif name == "git":
            self.git(words, known, cwd)
        elif name in READERS:
            if piped and before:
                before()
            self.read(name, words, known, cwd)
            return None if piped else before
        return None

    def filtered(self, words, before):
        """The files of a `find` that go through a `grep` before they reach the next program."""
        texts = [plain(w) for w in words]
        options, rest = [t for t in texts if t.startswith("-")], [t for t in texts if not t.startswith("-")]
        if len(rest) != 1 or any(re.fullmatch(r"-[viE]+", o) is None for o in options):
            return before
        try:
            pattern = re.compile(rest[0].replace("\\|", "|"), re.I if "i" in "".join(options) else 0)
        except re.error:
            return before
        no = "v" in "".join(options)
        return lambda shown=lambda path: True: before(lambda path: bool(pattern.search(path)) != no and shown(path))

    def script(self, name, words, known):
        if name == "eval":
            return " ".join(w or "" for word in words for w in self.expand(word, known))
        for i, word in enumerate(words[:-1]):
            if re.fullmatch(r"-[a-z]*c[a-z]*", plain(word)):
                return plain(words[i + 1])
            if not plain(word).startswith("-"):
                break
        return None

    def shows(self, text):
        """If a script given in the command has a search or a reader."""
        try:
            return any(os.path.basename(plain(w)) in GREP | READERS for c in split(text) for w in c.words)
        except ValueError:
            return False

    def read(self, name, words, known, cwd):
        texts, out = [plain(w) for w in words], []
        folders = name == "diff" and any(re.fullmatch(r"-[a-zA-Z]*r[a-zA-Z]*|--recursive", t) for t in texts)
        if name == "diff" and any(re.fullmatch(r"-[a-zA-Z]*q[a-zA-Z]*|--brief", t) for t in texts):
            return
        if name == "diff":
            out = [t[10:] for t in texts if t.startswith("--exclude=")] + [b for a, b in zip(texts, texts[1:]) if a == "-x"]
        for word in words:
            for path in self.paths(word, known, cwd):
                if folders or not os.path.isdir(path):
                    self.look(path, lambda p: not like(os.path.basename(p), out), lambda p: not like(os.path.basename(p), out))

    def grep(self, name, words, known, cwd, piped, before):
        rg = name == "rg"
        folders, hidden, pattern, places = rg, not rg, False, []
        only, out, out_folders, depth = [], [], [], None
        words, i = [b for w in words for b in braces(w)], 0
        while i < len(words):
            word, text = words[i], plain(words[i])
            i += 1
            if text == "--":
                places += words[i:]
                break
            option, value = text, None
            if text.startswith("--"):
                option, sign, value = text.partition("=")
                if not sign:
                    value = None
                    if option in LONG_VALUES and option != "--color" and i < len(words):
                        value, i = plain(words[i]), i + 1
            elif text.startswith("-") and len(text) > 1:
                for j, letter in enumerate(text[1:], 1):
                    option = "-" + letter
                    if letter in (RG_VALUES if rg else GREP_VALUES):
                        value = text[j + 1:]
                        if not value and i < len(words):
                            value, i = plain(words[i]), i + 1
                        break
                    folders |= not rg and letter in "rR"
                    hidden |= rg and letter in "u."
            else:
                places.append(word)
                continue
            pattern |= option in ("-e", "-f", "--regexp", "--file", "--files")
            folders |= option in ("--recursive", "--dereference-recursive")
            folders |= option in ("-d", "--directories") and value == "recurse"
            hidden |= option in ("--hidden", "--no-ignore", "--unrestricted", "--no-ignore-vcs")
            if option == "--include":
                only.append(value or "")
            elif option == "--exclude":
                out.append(value or "")
            elif option == "--exclude-dir":
                out_folders.append((value or "").rstrip("/"))
            elif option in ("-g", "--glob", "--iglob") and rg:
                (out if (value or "").startswith("!") else only).append((value or "").lstrip("!").split("/")[-1] or "*")
            elif option in ("--max-depth", "-d") and (value or "").isdigit():
                depth = int(value)
        if not pattern:
            places = places[1:]

        def shown(path):
            base = os.path.basename(path)
            return (not only or like(base, only)) and not like(base, out)

        def enters(path):
            return not like(os.path.basename(path), out_folders)

        if piped and before:
            before(shown)
        if not places and folders and (not piped or not before) and cwd:
            places = [quoted(cwd)]
        for word in places:
            for path in self.paths(word, known, cwd):
                if not os.path.isdir(path):
                    self.look(path)
                elif hidden or only:
                    # In the shell of Claude Code, a folder without -r is searched too, but not the ones inside it.
                    self.look(path, shown, enters, depth if folders else 1)

    def git(self, words, known, cwd):
        """`git grep` only reads what git tracks, unless it is told not to."""
        while words and plain(words[0]).startswith("-"):
            if plain(words[0]) == "-C" and len(words) > 1:
                cwd = self.move(words[1:2], known, cwd, "&&")
            words = words[2 if plain(words[0]) in ("-C", "-c") else 1:]
        if words and plain(words[0]) == "grep" and {"--no-index", "--no-exclude-standard"} & {plain(w) for w in words}:
            self.grep("grep", ["-r"] + words[1:], known, cwd, False, None)

    def left_out(self, tests):
        """Where the tests of a `find` that leave files out are: the ones with a `!` before, or with a `-prune` after."""
        out, opened = set(), []
        for i, test in enumerate(tests):
            if test == "(":
                opened.append(i)
            elif test == ")" and opened:
                start = opened.pop()
                if tests[start - 1:start] in (["!"], ["-not"]) or tests[i + 1:i + 2] == ["-prune"]:
                    out |= set(range(start, i))
            elif tests[i - 1:i] in (["!"], ["-not"]):
                out.add(i)
            elif test == "-prune":
                for j in range(i - 1, -1, -1):
                    if tests[j] in ("-o", "-or", ",", "(", ")"):
                        break
                    out.add(j)
        return out

    def find(self, words, known, cwd):
        """Refuses a `find` that shows what it finds. If it does not, returns the check for the program that is given its files."""
        texts, places = [plain(w) for w in words], []
        while len(places) < len(words) and not re.match(r"-|!$|\($", texts[len(places)]):
            places.append(words[len(places)])
        tests, names, paths, not_names, not_paths, depth = texts[len(places):], [], [], [], [], None
        left_out = self.left_out(tests)
        for i, (test, value) in enumerate(zip(tests, tests[1:])):
            no = i in left_out
            if test in ("-name", "-iname"):
                (not_names if no else names).append(value)
            elif test in ("-path", "-ipath", "-wholename"):
                (not_paths if no else paths).append(value)
            elif test == "-maxdepth" and value.isdigit():
                depth = int(value)

        def files(shown=lambda path: True):
            for word in places or [quoted(".")]:
                for place in self.paths(word, known, cwd):
                    # The paths of a `find` start as its folder was written.
                    written, whole = plain(word), os.path.normpath(place)

                    def path(p):
                        return p.replace(whole, written.rstrip("/") or "/", 1)

                    def wanted(p):
                        base = os.path.basename(p)
                        found = [like(base, names)] * bool(names) + [like(path(p), paths)] * bool(paths)
                        if found and not (any if "-o" in tests else all)(found):
                            return False
                        return not like(base, not_names) and not like(path(p), not_paths) and shown(path(p))

                    def enters(p):
                        return not like(os.path.basename(p), not_names) and not like(path(p), not_paths)

                    self.look(place, wanted, enters, depth)

        for i, test in enumerate(tests):
            if test in ("-exec", "-execdir", "-ok", "-okdir"):
                run, _, _ = self.unwrap(words[len(places) + i + 1:], known, cwd)
                name = os.path.basename(plain(run[0])) if run else ""
                text = self.script(name, run[1:], known) if name in SHELLS else None
                if name in GREP | READERS or text and self.shows(text):
                    files()
        return files


def main():
    call = json.load(sys.stdin)
    rules = json.loads(SETTINGS.read_text())["permissions"]["deny"]
    try:
        Guard(Names(rules)).check(call["tool_input"].get("command") or "", call["cwd"])
    except Refused as why:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                                 "permissionDecisionReason": str(why)}}))


if __name__ == "__main__":
    main()
