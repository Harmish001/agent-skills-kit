#!/usr/bin/env node
// Installs the skills listed in skills.txt into a project and writes matching
// rules into that editor's instruction file. Works in any terminal (PowerShell,
// cmd, bash, zsh) as long as Node.js and git are installed.
//
// Run from inside your project:
//   npx github:Harmish001/agent-skills-kit
//   npx github:Harmish001/agent-skills-kit --editor claude
//
// Options:
//   --editor claude|cursor|codex|antigravity|other   skip the question
//   --project DIR                                    install into another folder

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const readline = require("readline");
const { spawnSync } = require("child_process");

const BEGIN = "<!-- BEGIN agent-skills-kit -->";
const END = "<!-- END agent-skills-kit -->";

// Where each tool looks for skills and project rules.
// If a tool stops picking up skills, check its current docs for these paths.
const EDITORS = {
  claude: { label: "Claude Code", skills: ".claude/skills", rules: "CLAUDE.md" },
  cursor: { label: "Cursor", skills: ".cursor/skills", rules: "AGENTS.md" },
  codex: { label: "Codex", skills: ".agents/skills", rules: "AGENTS.md" },
  antigravity: { label: "Antigravity", skills: ".agents/skills", rules: "AGENTS.md" },
  other: { label: "Other", skills: ".agents/skills", rules: "AGENTS.md" },
};

const USAGE = `Usage: npx github:Harmish001/agent-skills-kit [--editor ${Object.keys(EDITORS).join("|")}] [--project DIR]`;

function parseArgs(argv) {
  const opts = { editor: "", project: process.cwd(), help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--editor") opts.editor = argv[++i] || "";
    else if (a === "--project") opts.project = path.resolve(argv[++i] || "");
    else if (a === "-h" || a === "--help") opts.help = true;
    else throw new Error(`Unknown option: ${a}\n${USAGE}`);
  }
  return opts;
}

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function chooseEditor(opts) {
  if (opts.editor) return opts.editor;
  if (!process.stdin.isTTY) {
    throw new Error(`No terminal to ask on. Add --editor ${Object.keys(EDITORS).join("|")}`);
  }
  const keys = Object.keys(EDITORS);
  console.log("Which editor/agent do you use in this project?");
  keys.forEach((k, i) => console.log(`  ${i + 1}) ${EDITORS[k].label}`));
  while (true) {
    const n = Number(await ask("Enter a number: "));
    if (Number.isInteger(n) && n >= 1 && n <= keys.length) return keys[n - 1];
    console.log(`Pick a number from 1 to ${keys.length}.`);
  }
}

// Format per line: name | git URL | subfolder (blank = repo root) | when to use it
function parseManifest(text) {
  const skills = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [name = "", src = "", sub = "", ...rest] = line.split("|").map((s) => s.trim());
    if (!name || !src) {
      console.warn(`Skipping bad line in skills.txt: ${line}`);
      continue;
    }
    skills.push({ name, src, sub, when: rest.join("|").trim() || "when relevant" });
  }
  return skills;
}

function cloneRepo(src) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agent-skill-"));
  const r = spawnSync("git", ["clone", "--depth", "1", "--quiet", src, path.join(tmp, "repo")], {
    stdio: "inherit",
  });
  if (r.error || r.status !== 0) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw new Error(`git clone failed for ${src}. Is git installed and the URL correct?`);
  }
  return tmp;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const editorKey = await chooseEditor(opts);
  const editor = EDITORS[editorKey];
  if (!editor) {
    throw new Error(`Unknown editor '${editorKey}'. Use: ${Object.keys(EDITORS).join(", ")}`);
  }

  const kitDir = __dirname;
  const skills = parseManifest(fs.readFileSync(path.join(kitDir, "skills.txt"), "utf8"));
  const preamble = fs.readFileSync(path.join(kitDir, "rules.md"), "utf8").trimEnd();

  const destDir = path.join(opts.project, editor.skills);
  fs.mkdirSync(destDir, { recursive: true });

  const ruleLines = [];
  for (const s of skills) {
    console.log(`Fetching ${s.name} from ${s.src} ...`);
    const tmp = cloneRepo(s.src);
    try {
      const from = s.sub ? path.join(tmp, "repo", s.sub) : path.join(tmp, "repo");
      if (!fs.existsSync(path.join(from, "SKILL.md"))) {
        console.warn(`Warning: ${s.name} has no SKILL.md at ${s.sub || "repo root"}. Agents may not load it.`);
      }
      const dest = path.join(destDir, s.name);
      fs.rmSync(dest, { recursive: true, force: true });
      fs.cpSync(from, dest, {
        recursive: true,
        filter: (p) => !p.split(path.sep).includes(".git"),
      });
      ruleLines.push(`- Use the \`${s.name}\` skill: ${s.when}.`);
      console.log(`Installed ${s.name} into ${editor.skills}/${s.name}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  // Write the rules block. It is wrapped in markers, so re-running replaces it
  // instead of duplicating it. Text outside the markers is kept.
  const block = `${BEGIN}\n${preamble}\n\n## Installed skills\n${ruleLines.join("\n")}\n${END}`;
  const rulesPath = path.join(opts.project, editor.rules);
  const existing = fs.existsSync(rulesPath) ? fs.readFileSync(rulesPath, "utf8") : "";
  const cleaned = existing
    .replace(new RegExp(`${escapeRegex(BEGIN)}[\\s\\S]*?${escapeRegex(END)}\\n?`, "g"), "")
    .trimEnd();
  fs.writeFileSync(rulesPath, (cleaned ? cleaned + "\n\n" : "") + block + "\n");

  console.log("");
  console.log(`Done. Skills are in ${editor.skills}, rules are in ${editor.rules}.`);
  console.log("Commit both so teammates get the same setup.");
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
