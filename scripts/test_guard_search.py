#!/usr/bin/env python3
"""The tests of guard_search.py: `python3 scripts/test_guard_search.py`. The files are invented, and in a temporary folder."""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import guard_search as guard  # noqa: E402

RULES = ["Bash(git push*)", "Read(.env*)", "Read(!.env.example)", "Read(gradle.properties)", "Read(.k9x-token)", "Read(.auth/**)"]
FILES = ["k9x-backend/.env.example", "k9x-backend/.env.production", "k9x-backend/gradle.properties", "k9x-backend/build.gradle.kts",
         "k9x-backend/src/A.java", "k9x-backend/src/application.properties", "k9x-frontend/.k9x-token", "k9x-frontend/package.json",
         "k9x-frontend/ui/app/.auth/state.json", "k9x-frontend/ui/app/.env.staging", "k9x-frontend/ui/app/src/a.ts",
         "k9x-frontend/ui/library/.env", "k9x-frontend/node_modules/x/.env", "k9x-etl/README.md", "docs/data.json"]

# One command in each line. A `\n` is a new line of the command.
REFUSED = r"""
grep -r text k9x-backend
grep -rn text .
grep -rn text
grep -R text k9x-backend
grep --recursive text k9x-backend
grep -d recurse text k9x-backend
grep -rZ text k9x-backend
grep -rn -e text k9x-backend
grep -A 3 -rn text k9x-backend
grep -rn text k9x-backend/src k9x-backend
cd k9x-backend && grep -rn text . | head
cd k9x-backend; cd ..; grep -rn text k9x-backend
(cd k9x-backend && ls); grep -r text k9x-backend
cd not-there; grep -rn text .
grep -rn --exclude='.env*' text k9x-backend
grep -rn --exclude={.env.production,.k9x-token} text k9x-backend
grep -rn --include=*.properties text k9x-backend
grep -rn --include=*.{java,properties} text k9x-backend
grep -rn --include '.env*' text k9x-backend
grep -rn --exclude-dir=node_modules text k9x-frontend
grep -rn --include=*.json text k9x-frontend
grep -rn text k9x-frontend/ui
cd k9x-frontend/ui && grep -rn text library
grep text k9x-frontend/ui/app
grep text k9x-backend/*
grep text k9x-backend/{build.gradle.kts,gradle.properties}
grep text k9x-backend/.env.production
grep -c text k9x-backend/gradle.properties
cat k9x-backend/gradle*
cat k9x-backend/.env*
cat "k9x-backend"/.env.prod*
cat k9x-backend/.env.production | grep -v secret
head -1 k9x-backend/gradle.properties
sed -n 1,5p k9x-frontend/.k9x-token
cat k9x-frontend/ui/app/.auth/state.json
cat k9x-frontend/ui/app/.auth/*
cat < k9x-backend/.env.production
while read l; do echo $l; done < k9x-backend/.env.production
diff -r k9x-backend k9x-etl
command grep -r text k9x-backend
timeout 5 grep -r text k9x-backend
timeout -k 1 5 nice -n 5 grep -r text k9x-backend
env -i A=1 grep -r text k9x-backend
A=1 grep -r text k9x-backend
/usr/bin/grep -r text k9x-backend
bash -c 'grep -r text k9x-backend'
bash -lc "cd k9x-backend && grep -r text ."
eval "grep -r text k9x-backend"
bash <<'X'\ngrep -r text k9x-backend\nX
echo k9x-backend | xargs grep -r text
xargs grep -r text k9x-backend < list
find k9x-backend -type f -exec grep -H text {} +
find k9x-backend -type f -exec sh -c 'grep text "$1"' _ {} \;
find k9x-backend -name '*.properties' -exec cat {} +
find . -name node_modules -prune -o -type f -exec grep text {} +
find . \( -name node_modules -o -name .git \) -prune -o -type f -print | xargs grep text
find k9x-backend -type f | xargs grep text
find k9x-backend -type f -print0 | xargs -0 cat
find k9x-backend -type f | sort | xargs cat
find k9x-backend -type f | grep -v java | xargs cat
find k9x-backend -maxdepth 1 -type f | xargs -I{} sh -c 'head -3 {}'
D=k9x-backend; grep -r text $D
D=k9x-backend && grep -r text "${D}"
for r in k9x-*; do grep -rn text $r; done
G="grep -rn"; $G text k9x-backend
G="-rn --exclude=.env*"; grep $G text k9x-backend
for r in backend etl; do echo $r; grep -rn text k9x-$r; done
for f in k9x-backend/.env*; do cat "$f"; done
echo "$(grep -r text k9x-backend)"
echo `grep -r text k9x-backend`
x=$(cat k9x-backend/.env.production)
if grep -rq text k9x-backend; then echo yes; fi
grep -r text \\n  k9x-backend
echo it # don't\ngrep -r text k9x-backend
rg --hidden text k9x-backend
rg -uu text
rg text k9x-backend -g '*.properties'
rg text k9x-backend/gradle.properties
git grep --no-index text
git -C k9x-backend grep --no-index text
diff <(cat k9x-backend/.env.production) docs/data.json
""".strip().split("\n")

RUN = r"""
grep -rn --include=*.java text k9x-backend
grep -rn --include=*.{java,kts} text k9x-backend
grep -rn --include='*.java' text .
grep -rn text k9x-backend/src
cd k9x-backend && grep -rn text src
cd k9x-backend && grep -rn text src; cd ../k9x-etl && grep -rn text .
(cd k9x-backend && ls); cd docs; grep -rn text .
grep -rn --exclude='.env*' --exclude=gradle.properties text k9x-backend
grep -rn --exclude='.*' --exclude-dir={.auth,library} text k9x-frontend
grep -rn text docs k9x-etl
G="--exclude=.env* --exclude=gradle.properties"; grep -rn $G text k9x-backend
grep text k9x-backend/*.kts
grep -n "gradle.properties" k9x-etl/README.md
grep -rn ".env.production" docs
git -C k9x-backend grep text
git -C k9x-backend grep -n text -- '*.properties'
git grep text
git -C k9x-backend log -p -- gradle.properties
echo hello | grep -c hello
git status --short | grep k9x-backend
cat k9x-backend/.env.example
cat k9x-backend/src/application.properties
cat docs/data.json | head
ls -a k9x-backend
ls k9x-backend/.env*
find k9x-backend -name '.env*'
find k9x-backend -name '*.java' -exec grep -H text {} +
find . -name '*.java' | xargs grep text
find . -type f | grep '\.java$' | xargs grep text
find k9x-backend -type f -not -name '.env*' ! -name gradle.properties -exec cat {} +
find k9x-frontend \( -name .auth -o -name '.env*' \) -prune -o -type f ! -name .k9x-token -exec cat {} +
find k9x-backend -path '*/src/*' -type f -exec grep text {} +
find k9x-backend -type f -exec ls -l {} +
find k9x-backend -type f | wc -l
git ls-files | xargs grep text
command -v grep
diff -rq k9x-backend k9x-etl
rg text k9x-backend
rg text
git commit -m "Refuse grep -r text k9x-backend and cat .env.production"
git commit -m 'It is `grep -r text k9x-backend`, and $(cat k9x-backend/.env.production)'
git commit -m "$(cat <<'EOF'\nDon't run grep -r text k9x-backend\ncat k9x-backend/.env.production\nEOF\n)"
cat > /dev/null <<'EOF'\ngrep -r text k9x-backend\nEOF
echo done # grep -r text k9x-backend
echo k9x-backend/gradle.properties > /dev/null
cat 'k9x-backend/gradle*'
make -C k9x-backend verify
python3 scripts/check_page.py
grep -r 'text k9x-backend
echo $((1 + 2)); [[ -f a && ( -d b ) ]]
""".strip().split("\n")


class Commands(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = os.path.realpath(folder.name)
        for name in FILES:
            path = Path(self.root, name)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("text=invented\n")

    def refusal(self, command, rules=RULES):
        try:
            guard.Guard(guard.Names(rules)).check(command.replace(r"\n", "\n"), self.root)
        except guard.Refused as why:
            return str(why)

    def test_what_would_show_credentials_is_refused(self):
        for command in REFUSED:
            with self.subTest(command):
                self.assertIsNotNone(self.refusal(command))

    def test_the_rest_runs(self):
        for command in RUN:
            with self.subTest(command):
                self.assertIsNone(self.refusal(command))

    def test_it_says_the_name_of_the_file_and_how_to_repeat_it(self):
        why = self.refusal("cat k9x-backend/gradle.properties")
        self.assertIn("(gradle.properties)", why)
        self.assertIn("git -C <repo> grep", why)
        self.assertNotIn("invented", why)

    def test_the_names_come_from_the_rules(self):
        self.assertIsNone(self.refusal("cat docs/data.json"))
        self.assertIsNotNone(self.refusal("cat docs/data.json", RULES + ["Read(data.json)"]))
        with self.assertRaises(ValueError):
            guard.Names(["Bash(git push*)"])

    def test_it_stops_when_there_is_too_much_to_look_at(self):
        checker = guard.Guard(guard.Names(RULES))
        checker.until = 0
        with self.assertRaisesRegex(guard.Refused, "too many folders"):
            checker.check("grep -r text docs", self.root)


class Hook(unittest.TestCase):
    """The program as Claude Code starts it, with the settings of this repository."""

    def call(self, text):
        return subprocess.run([sys.executable, guard.__file__], input=text, capture_output=True, text=True)

    def test_it_answers_a_refusal(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, "gradle.properties").write_text("text=invented\n")
            done = self.call(json.dumps({"tool_input": {"command": "grep -r text ."}, "cwd": folder}))
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(json.loads(done.stdout)["hookSpecificOutput"]["permissionDecision"], "deny")

    def test_it_says_nothing_of_the_rest(self):
        done = self.call(json.dumps({"tool_input": {"command": "ls"}, "cwd": "/"}))
        self.assertEqual((done.returncode, done.stdout), (0, ""), done.stderr)

    def test_it_fails_if_it_does_not_understand_the_call(self):
        self.assertNotEqual(self.call("nothing").returncode, 0)


if __name__ == "__main__":
    unittest.main()
