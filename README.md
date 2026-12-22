# agent-skills-kit

Install the same agent skills into any project, and write rules so agents actually use them. The skills and rules are added to the editor's project files, so they load at the start of each session instead of depending on a global skill being picked.

## Quick install (any terminal)

Needs Node.js and git. From inside your project:

```bash
npx github:Harmish001/agent-skills-kit
```

Skip the editor question:

```bash
npx github:Harmish001/agent-skills-kit --editor claude
```

Editors: `claude`, `cursor`, `codex`, `antigravity`, `other`. This works the same in PowerShell, cmd, and bash.

## Use it in a project

```bash
cd ~/my-project
bash ~/agent-skills-kit/install.sh          # asks which editor you use
```

No prompt (for scripts or CI):

```bash
bash ~/agent-skills-kit/install.sh --editor claude
bash ~/agent-skills-kit/install.sh --editor cursor --project ~/other-project
```

Then commit the project's skill folder and instruction file so teammates get the same setup.

## Add or remove a skill

Edit `skills.txt`, one skill per line:

```
name | git repo URL | subfolder (blank = repo root) | when the agent should use it
```

Run `install.sh` again. It replaces the skill folders and rewrites the rules block. The "when" text becomes the instruction the agent sees, so write it as a trigger ("before editing unfamiliar code"), not a description.

To remove a skill, delete its line and its folder in the project's skill directory.

## Rules

`rules.md` holds the general instruction every agent gets. The installer adds an "Installed skills" list under it, built from `skills.txt`. Edit `rules.md` to change the wording. The block is wrapped in `<!-- BEGIN agent-skills-kit -->` markers, so re-running the installer updates it in place. Text you add outside the markers is kept.

## Where each editor reads skills and rules

| Choice | Skills folder | Rules file |
|---|---|---|
| Claude Code | `.claude/skills/` | `CLAUDE.md` |
| Cursor | `.cursor/skills/` | `AGENTS.md` |
| Codex / Antigravity / other | `.agents/skills/` | `AGENTS.md` |

These paths are set in `resolve_editor` in `install.sh`. They change between tool versions, so check them against each tool's docs if a skill stops loading.

## Included skills

`skills.txt` ships with skills from three public repos, each path checked to contain a `SKILL.md`:

- **Token reduction:** `caveman` (short output).
- **Context management:** `context-optimization`, `context-compression`, `filesystem-context` (muratcankoylan/Agent-Skills-for-Context-Engineering), and `context-engineering` (addyosmani/agent-skills).
- **Code quality and workflow:** `code-review-and-quality`, `code-simplification`, `incremental-implementation`, `planning-and-task-breakdown`, `debugging-and-error-recovery` (addyosmani/agent-skills).
- **Readable code:** `clean-code` (davila7/claude-code-templates): short, direct code with no unnecessary comments.
- **Code graph:** `codegraphcontext` (see below).

Remove any line you don't want. Each repo can be used on its own line, so you can mix and match.

## Tools that are not skills

**CodeGraph** (`colbymchenry/codegraph`) is an MCP server that indexes the project, not a skill folder, so the installer doesn't handle it. Install it separately, then run `codegraph init` in each project:

```bash
curl -fsSL https://raw.githubusercontent.com/colbymchenry/codegraph/main/install.sh | sh
codegraph install
cd ~/my-project && codegraph init
```

It can reduce token use a lot on large codebases, because the agent asks for the relevant symbols and call paths instead of reading whole files.

**CodeGraphContext** (`Shashankss1205/CodeGraphContext`) is in `skills.txt` as a skill, but the skill needs the tool installed once on your machine:

```bash
pip install codegraphcontext
```

Use either CodeGraph or CodeGraphContext, not both. They do the same job.

## Notes

- Skill sources are arbitrary code and instructions. Read each skill's `SKILL.md` before you add it to `skills.txt`.
- The installer clones each repo's default branch (`--depth 1`). If you need a fixed version, fork the repo and point `skills.txt` at your fork's stable branch.
- It needs `git` and `bash`. On Windows, run it from Git Bash or WSL.
