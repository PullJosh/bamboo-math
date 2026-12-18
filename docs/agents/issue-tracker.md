# Issue tracker: Tangled

Issues and specs for this repo live as issues on Tangled, at <https://tangled.org/pulljosh.com/bamboo-math>. Use the `tangled` CLI for all operations. GitHub (`PullJosh/bamboo-math`) is only a read-only mirror that runs CI: its issues and pull requests are turned off, so never use `gh` for issues.

Issues 1–244 were copied from GitHub with the same numbers, so a `#N` in a commit, comment or doc means Tangled issue N. The numbers GitHub gave to pull requests are closed placeholder issues titled `[GitHub pull request] …`.

## Before you start

Run `tangled skill show` once and follow it: it is the CLI's own guide for agents, matched to the installed version. In short:

- Set these in the environment of every `tangled` command, so it never waits on an editor, pager or prompt:

  ```sh
  export NO_COLOR=1 TANGLED_INTERACTIVE=never TANGLED_HYPERLINKS=never TANGLED_PAGER=cat TANGLED_DIFF_PAGER=cat GIT_TERMINAL_PROMPT=0
  ```

- Pass `--repo pulljosh.com/bamboo-math` to every command, and use long flags (`--title`, `--body`, `--template`), never `-t` or `-R`.
- Pass long bodies on stdin with `--body -` (for example `--body - < body.md`).
- Pass `--template json` when you need to parse the output. An issue's number is the last part of its `uri` or `url`; its title, body, labels and assignees are under `value` (`.value.title.text`, `.value.body.text`, `.value.tangledLabels[].key`, `.value.assignees`).

If `tangled` says you aren't logged in, stop and ask the user to run `tangled auth login pulljosh.com`. It signs in through the browser; never sign in for them.

## Conventions

The examples leave out `--repo pulljosh.com/bamboo-math`; always add it.

- **Create an issue**: `tangled issue create --title "..." --body - < body.md`, with `--label <key>` for each label. Read its number from the `url` in `--template json` output.
- **Read an issue**: `tangled issue view <number> --comments`, or with `--template json` to parse it.
- **List issues**: `tangled issue list --state open --limit 1000 --template json`, then filter with `jq`. There is no label filter, so filter on the label keys:

  ```sh
  tangled issue list --repo pulljosh.com/bamboo-math --state open --limit 1000 --template json \
    | jq '[.[] | {number: (.uri | split("/") | last | tonumber), title: .value.title.text, labels: [.value.tangledLabels[]?.key]}
           | select(.labels | index("needs-triage"))]'
  ```

- **Comment on an issue**: `tangled comment create <number> --body - < comment.md`
- **Apply / remove labels**: `tangled issue label <number> <key>...` / `tangled issue label <number> --remove <key>`
- **Edit an issue**: `tangled issue edit <number> --title "..." --body - < body.md`
- **Assign / unassign**: `tangled issue assign <number> me` / `tangled issue assign <number> --clear`
- **Close**: post the closing comment with `tangled comment create`, then `tangled issue close <number>`. Reopen with `tangled issue reopen <number>`.

Labels are given by **key**: the name in lowercase with a dash for each run of other characters. So the label `wayfinder:map` has the key `wayfinder-map`. `tangled label list` shows both. Create a missing label with `tangled label create "<name>" --background <hex>`.

## Creating several issues at once: use bash, not zsh

The agent's shell is zsh, and bulk issue creation run there has repeatedly come out off by one: tickets numbered or linked to the wrong blockers. zsh arrays start at 1, unlike bash's, and a script written for bash silently picks the neighbouring element.

When publishing more than one issue (as `/to-tickets` does):

- Write the work as a script file and run it with `/bin/bash script.sh`, never inline in the shell. macOS's `/bin/bash` is 3.2, so use indexed arrays only, no `declare -A`.
- Write each body to its own file and pass it with `--body - < file`.
- Record each new issue's number from `tangled issue create --template json`'s `url` as it's created, then refer to blockers by those recorded numbers, never by counting from a first number.
- Afterwards, check every issue's title, `Part of` line and `Blocked by` line with `tangled issue view` before reporting them.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `tangled pull` equivalents:

- **Read a PR**: `tangled pull view <number> --template json`, which includes the diff under `diff.text`. Add comments with `tangled comment create <number>`.
- **List PRs for triage**: `tangled pull list --state open --template json`, then drop the ones opened by the owner (`pulljosh.com`) or a collaborator (`tangled repo collaborator list`).
- **Label / close**: `tangled pull label`, `tangled pull close`.

Issues and pull requests are both tickets on Tangled, so a bare `#42` may be either: try `tangled issue view 42` and fall back to `tangled pull view 42`.

## When a skill says "publish to the issue tracker"

Create a Tangled issue.

## When a skill says "fetch the relevant ticket"

Run `tangled issue view <number> --comments`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets. Tangled has no sub-issues or issue dependencies, so both live as text in the issue bodies.

- **Map**: a single issue labelled `wayfinder-map`, holding the Notes / Decisions-so-far / Fog body, plus a task list of its children (`- [ ] #<n> <title>`, in map order). `tangled issue create --label wayfinder-map`.
- **Child ticket**: an issue whose body starts with `Part of #<map>`, listed in the map's task list. Labels: `wayfinder-<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: a `Blocked by: #<n>, #<n>` line right under the `Part of` line. A ticket is unblocked when every issue it names is closed.
- **Frontier query**: list the open issues (`tangled issue list --state open --limit 1000 --template json`), keep the map's children (the issues in its task list), drop any with an open issue in its `Blocked by` line or with anyone in `.value.assignees`; first in map order wins.
- **Claim**: `tangled issue assign <n> me`, the session's first write.
- **Resolve**: `tangled comment create <n> --body "<answer>"`, then `tangled issue close <n>`, then tick the child in the map's task list and append a context pointer (gist + link) to the map's Decisions-so-far with `tangled issue edit <map> --body -`.
