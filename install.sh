#!/usr/bin/env bash
# Installs the skills listed in skills.txt into a project and writes matching
# rules into that editor's instruction file.
#
# Run from inside your project with one command (no clone needed):
#   curl -fsSL https://raw.githubusercontent.com/Harmish001/agent-skills-kit/main/install.sh | bash
#
# Options (add after "bash -s --" when piping):
#   --editor claude|cursor|codex|antigravity|other   skip the question
#   --project DIR                                    install into another folder
#
# Example:
#   curl -fsSL https://raw.githubusercontent.com/Harmish001/agent-skills-kit/main/install.sh | bash -s -- --editor claude
set -euo pipefail

KIT_RAW="${KIT_RAW:-https://raw.githubusercontent.com/Harmish001/agent-skills-kit/main}"
PROJECT_DIR="$(pwd)"
EDITOR_CHOICE=""

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# If this script sits next to skills.txt and rules.md (a local clone), use those.
# Otherwise, download them from the kit's GitHub repo.
SRC_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

fetch_kit_file() {
  if [ -n "$SRC_DIR" ] && [ -f "$SRC_DIR/$1" ]; then
    cp "$SRC_DIR/$1" "$WORK/$1"
  else
    curl -fsSL "$KIT_RAW/$1" -o "$WORK/$1" || {
      echo "Could not download $1 from $KIT_RAW" >&2
      exit 1
    }
  fi
}

fetch_kit_file skills.txt
fetch_kit_file rules.md
MANIFEST="$WORK/skills.txt"
PREAMBLE="$WORK/rules.md"

while [ $# -gt 0 ]; do
  case "$1" in
    --editor)  EDITOR_CHOICE="${2:?--editor needs a value}"; shift 2 ;;
    --project) PROJECT_DIR="$(cd "${2:?--project needs a folder}" && pwd)"; shift 2 ;;
    -h|--help) sed -n '2,12p' "${BASH_SOURCE[0]:-/dev/null}" 2>/dev/null || true; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

# Where each tool looks for skills and project rules.
# If a tool stops picking up skills, check its current docs for these paths.
resolve_editor() {
  case "$1" in
    claude)                  SKILL_DIR=".claude/skills"; RULES_FILE="CLAUDE.md" ;;
    cursor)                  SKILL_DIR=".cursor/skills"; RULES_FILE="AGENTS.md" ;;
    codex|antigravity|other) SKILL_DIR=".agents/skills"; RULES_FILE="AGENTS.md" ;;
    *) echo "Unknown editor '$1'. Use: claude, cursor, codex, antigravity, other" >&2; exit 1 ;;
  esac
}

ask_editor() {
  # Read the answer from the terminal, not stdin: with "curl | bash", stdin is the script.
  if ! ( : < /dev/tty ) 2>/dev/null; then
    echo "No terminal to ask on. Run again with --editor claude|cursor|codex|antigravity|other" >&2
    exit 1
  fi
  echo "Which editor/agent do you use in this project?"
  select _ in "Claude Code" "Cursor" "Codex" "Antigravity" "Other"; do
    case "$REPLY" in
      1) EDITOR_CHOICE=claude; break ;;
      2) EDITOR_CHOICE=cursor; break ;;
      3) EDITOR_CHOICE=codex; break ;;
      4) EDITOR_CHOICE=antigravity; break ;;
      5) EDITOR_CHOICE=other; break ;;
      *) echo "Pick a number from 1 to 5." ;;
    esac
  done < /dev/tty
}

trim() {
  local v="$1"
  v="${v#"${v%%[![:space:]]*}"}"
  v="${v%"${v##*[![:space:]]}"}"
  printf '%s' "$v"
}

if [ -z "$EDITOR_CHOICE" ]; then
  ask_editor
fi
resolve_editor "$EDITOR_CHOICE"

DEST="$PROJECT_DIR/$SKILL_DIR"
mkdir -p "$DEST"
RULE_LINES=""

# Install each skill from skills.txt
# Format: name | git URL | subfolder (blank = repo root) | when to use it
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in ''|\#*) continue ;; esac

  IFS='|' read -r f_name f_src f_sub f_when <<< "$line"
  name="$(trim "${f_name:-}")"
  src="$(trim "${f_src:-}")"
  sub="$(trim "${f_sub:-}")"
  when="$(trim "${f_when:-}")"

  if [ -z "$name" ] || [ -z "$src" ]; then
    echo "Skipping bad line in skills.txt: $line" >&2
    continue
  fi

  tmp="$(mktemp -d)"
  echo "Fetching $name from $src ..."
  git clone --depth 1 --quiet "$src" "$tmp/repo"

  from="$tmp/repo"
  if [ -n "$sub" ]; then
    from="$tmp/repo/$sub"
  fi
  if [ ! -f "$from/SKILL.md" ]; then
    echo "Warning: $name has no SKILL.md at ${sub:-repo root}. Agents may not load it." >&2
  fi

  rm -rf "$DEST/$name"
  mkdir -p "$DEST/$name"
  cp -R "$from/." "$DEST/$name/"
  rm -rf "$DEST/$name/.git" "$tmp"

  RULE_LINES+="- Use the \`$name\` skill: ${when:-when relevant}."$'\n'
  echo "Installed $name into $SKILL_DIR/$name"
done < "$MANIFEST"

# Write the rules block into the editor's instruction file.
# The block is wrapped in markers, so re-running replaces it instead of duplicating it.
BEGIN="<!-- BEGIN agent-skills-kit -->"
END="<!-- END agent-skills-kit -->"
BLOCK="$BEGIN"$'\n'"$(cat "$PREAMBLE")"$'\n\n## Installed skills\n'"$RULE_LINES""$END"

RULES_PATH="$PROJECT_DIR/$RULES_FILE"
touch "$RULES_PATH"
if grep -qF "$BEGIN" "$RULES_PATH"; then
  sed "/$BEGIN/,/$END/d" "$RULES_PATH" > "$RULES_PATH.tmp"
  mv "$RULES_PATH.tmp" "$RULES_PATH"
fi
printf '\n%s\n' "$BLOCK" >> "$RULES_PATH"

echo ""
echo "Done. Skills are in $SKILL_DIR, rules are in $RULES_FILE."
echo "Commit both so teammates get the same setup."
