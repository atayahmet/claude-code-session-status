# session-status

A Claude Code mod that keeps the state of your session on screen.

- Above the prompt: model, effort, context use, estimated cost, rate limits and their reset times.
- Below the hint line: directory, branch, and whether you are in the main checkout or a worktree.
  On `main` or `master` it warns you to create a branch first.

## Install

At the prompt of a terminal session:

```
/plugin install session-status --marketplace atayahmet/claude-code-session-status
```

From a shell:

```
claude plugin install session-status --marketplace atayahmet/claude-code-session-status
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with
`atayahmet/claude-code-session-status`, then Add plugin.

This repository is private. You need an invitation on GitHub and a git credential for github.com
on your computer (an SSH key, or `gh auth login` then `gh auth setup-git`).
