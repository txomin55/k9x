#!/usr/bin/env python3
"""Gives each open issue the status of its column on the board. The column decides, and nothing is closed or reopened.

    python3 scripts/status.py            aligns them all
    python3 scripts/status.py <issue>    aligns only that one
    python3 scripts/status.py --check    only says what does not match
"""
import json
import subprocess
import sys

STATUS = {
    "Inbox": "Draft",
    "Backlog": "Backlog",
    "Ready": "In progress",
    "Spec review": "In progress",
    "In progress": "In progress",
    "To test": "In review",
    "Published": "Done",
}

BOARD = """query($endCursor: String) {
  repository(owner: "txomin55", name: "k9x") { planningStatuses(first: 20) { nodes { id name } } }
  user(login: "txomin55") { projectV2(number: 2) { items(first: 100, after: $endCursor) {
    pageInfo { hasNextPage endCursor }
    nodes {
      fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
      content { ... on Issue { id number state status { name } repository { nameWithOwner } } }
    } } } } }"""
SET = "mutation($issue: ID!, $status: ID!) { setIssueStatus(input: {issueId: $issue, statusId: $status}) { clientMutationId } }"


def graphql(query, *options):
    done = subprocess.run(["gh", "api", "graphql", "-f", f"query={query}", *options], capture_output=True, text=True)
    if done.returncode:
        sys.exit(done.stderr.strip() or done.stdout.strip())
    return json.loads(done.stdout)


def main():
    args = sys.argv[1:]
    if len(args) > 1 or (args and args[0] != "--check" and not args[0].isdigit()):
        sys.exit(__doc__)
    check = args == ["--check"]
    only = int(args[0]) if args and not check else None

    pages = graphql(BOARD, "--paginate", "--slurp")
    ids = {status["name"]: status["id"] for status in pages[0]["data"]["repository"]["planningStatuses"]["nodes"]}
    items = [item for page in pages for item in page["data"]["user"]["projectV2"]["items"]["nodes"]]
    wrong = found = 0
    for item in items:
        issue, column = item["content"], (item["fieldValueByName"] or {}).get("name")
        if not issue or issue.get("repository", {}).get("nameWithOwner") != "txomin55/k9x":
            continue
        if only and issue["number"] != only:
            continue
        found += 1
        now, expected = (issue["status"] or {}).get("name"), STATUS.get(column)
        if now == expected:
            continue
        name = f"#{issue['number']} ({column}): {now}"
        # Done closes the issue, and any other status reopens a closed one: that is not decided here.
        if expected not in ids or expected == "Done" or issue["state"] == "CLOSED":
            wrong += 1
            print(f"{name}, to be looked at by hand: the issue is {issue['state'].lower()}")
        elif check:
            wrong += 1
            print(f"{name}, and it should be {expected}")
        else:
            graphql(SET, "-f", f"issue={issue['id']}", "-f", f"status={ids[expected]}")
            print(f"{name} -> {expected}")
    if only and not found:
        sys.exit(f"#{only} is not on the board")
    if wrong:
        sys.exit(1)
    print("The statuses match the columns")


main()
