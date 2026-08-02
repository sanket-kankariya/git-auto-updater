#!/usr/bin/env node
/**
 * Git Auto-Updater v1.0
 * Powered by Gemini AI
 *
 * Monitors multiple git project directories for changes,
 * uses Gemini AI to generate commit messages, and auto-commits + pushes.
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import simpleGit from "simple-git";
import inquirer from "inquirer";
import chalk from "chalk";
import ora from "ora";
import boxen from "boxen";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import readline from "readline";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_FILE = path.join(__dirname, "config.json");

// ══════════════════════════════════════════════════════════════════════════════
// CONFIG
// ══════════════════════════════════════════════════════════════════════════════

const DEFAULT_CONFIG = {
  api_key: "",
  projects: [],
  auto_pull: false,
  auto_commit: false,
};

function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) {
    saveConfig(DEFAULT_CONFIG);
    return { ...DEFAULT_CONFIG };
  }
  try {
    const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
    const data = JSON.parse(raw);
    return { ...DEFAULT_CONFIG, ...data };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf-8");
}

// ══════════════════════════════════════════════════════════════════════════════
// UI HELPERS
// ══════════════════════════════════════════════════════════════════════════════

function clearScreen() {
  process.stdout.write("\x1Bc");
}

function printBanner() {
  const banner =
    chalk.bold.hex("#818cf8")("  🚀 Git Auto-Updater ") +
    chalk.bold.hex("#a78bfa")("v1.0\n") +
    chalk.hex("#94a3b8")("     Powered by ") +
    chalk.bold.hex("#34d399")("Gemini AI");

  console.log(
    boxen(banner, {
      padding: { top: 1, bottom: 1, left: 4, right: 4 },
      borderColor: "#3730a3",
      borderStyle: "round",
    })
  );
}

function printSection(title) {
  console.log("\n" + chalk.hex("#3730a3")("─".repeat(50)));
  console.log(chalk.bold.hex("#818cf8")(` ${title}`));
  console.log(chalk.hex("#3730a3")("─".repeat(50)));
}

function printTable(headers, rows) {
  // Calculate column widths
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => String(r[i] || "").replace(/\x1b\[[0-9;]*m/g, "").length))
  );

  const divider = chalk.hex("#3730a3")(
    "┼" + widths.map((w) => "─".repeat(w + 2)).join("┼") + "┼"
  );

  const headerRow =
    chalk.hex("#3730a3")("│") +
    headers
      .map((h, i) => " " + chalk.bold.hex("#818cf8")(h.padEnd(widths[i])) + " ")
      .join(chalk.hex("#3730a3")("│")) +
    chalk.hex("#3730a3")("│");

  console.log(
    chalk.hex("#3730a3")("┌" + widths.map((w) => "─".repeat(w + 2)).join("┬") + "┐")
  );
  console.log(headerRow);
  console.log(divider);

  rows.forEach((row) => {
    const line =
      chalk.hex("#3730a3")("│") +
      row
        .map((cell, i) => {
          const plain = String(cell || "").replace(/\x1b\[[0-9;]*m/g, "");
          const pad = widths[i] - plain.length;
          return " " + String(cell || "") + " ".repeat(pad) + " ";
        })
        .join(chalk.hex("#3730a3")("│")) +
      chalk.hex("#3730a3")("│");
    console.log(line);
  });

  console.log(
    chalk.hex("#3730a3")("└" + widths.map((w) => "─".repeat(w + 2)).join("┴") + "┘")
  );
}

function prompt(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(chalk.bold.hex("#818cf8")(question), (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

// ══════════════════════════════════════════════════════════════════════════════
// GEMINI AI
// ══════════════════════════════════════════════════════════════════════════════

function initGemini(apiKey) {
  if (!apiKey) return null;
  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    // gemini-2.0-flash-lite: 30 RPM free tier (vs 15 RPM for flash)
    return genAI.getGenerativeModel({ model: "gemini-2.0-flash-lite" });
  } catch {
    return null;
  }
}

async function generateCommitMessage(model, diffText, projectName) {
  const promptText = `You are a git commit message expert.
Analyse the following git diff for the project "${projectName}" and write ONE concise,
meaningful commit message following the Conventional Commits spec
(e.g. feat:, fix:, chore:, refactor:, docs:, style:, test:).

Rules:
- Output ONLY the commit message — no explanation, no markdown, no quotes.
- Keep it under 72 characters.
- Use lowercase for the type prefix.
- Be specific about what changed.

Git diff:
${diffText.substring(0, 6000)}
`;
  try {
    const result = await model.generateContent(promptText);
    return result.response.text().trim().replace(/^["']|["']$/g, "");
  } catch (e) {
    // Return null on rate-limit (429) or any API error so caller can handle it
    const isRateLimit = e.message?.includes("429") || e.message?.includes("quota") || e.message?.includes("Too Many Requests");
    if (isRateLimit) return { error: "rate_limit", retryAfter: e.message };
    return { error: "api_error", message: e.message };
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// GIT OPERATIONS
// ══════════════════════════════════════════════════════════════════════════════

async function checkProject(projectPath, autoPull) {
  const result = {
    path: projectPath,
    name: path.basename(projectPath),
    ok: false,
    changedFiles: [],
    diff: "",
    error: "",
  };

  if (!fs.existsSync(projectPath)) {
    result.error = "path does not exist";
    return result;
  }

  const git = simpleGit(projectPath);

  try {
    const isRepo = await git.checkIsRepo();
    if (!isRepo) {
      result.error = "not a git repository";
      return result;
    }
  } catch (e) {
    result.error = `git error: ${e.message}`;
    return result;
  }

  try {
    if (autoPull) {
      try {
        await git.pull();
      } catch (e) {
        result.error = `pull failed: ${e.message}`;
      }
    }

    const status = await git.status();
    result.ok = true;

    const changed = [
      ...status.modified,
      ...status.not_added,
      ...status.created,
      ...status.deleted,
      ...status.renamed.map((r) => r.to),
      ...status.conflicted,
    ];

    result.changedFiles = [...new Set(changed)];

    if (result.changedFiles.length > 0) {
      try {
        result.diff = await git.diff(["HEAD"]);
        if (!result.diff) result.diff = await git.diff();
        if (!result.diff) {
          // For untracked files, show status instead
          result.diff = result.changedFiles.join("\n");
        }
      } catch {
        result.diff = result.changedFiles.join("\n");
      }
    }
  } catch (e) {
    result.error = e.message;
  }

  return result;
}

async function commitAndPush(projectPath, message) {
  const git = simpleGit(projectPath);
  try {
    await git.add("-A");
    await git.commit(message);
    try {
      await git.push();
      return { success: true, log: "Committed and pushed ✓" };
    } catch (pushErr) {
      return { success: true, log: `Committed ✓ but push failed: ${pushErr.message}` };
    }
  } catch (e) {
    return { success: false, log: `Commit failed: ${e.message}` };
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// MENU ACTIONS
// ══════════════════════════════════════════════════════════════════════════════

async function actionAddProject(cfg) {
  printSection("Add Project");
  const raw = await prompt("Enter the full project path: ");
  const projectPath = raw.replace(/^"|"$/g, "").trim();

  if (!projectPath) {
    console.log(chalk.yellow("No path entered."));
    return;
  }

  const resolved = path.resolve(projectPath);

  if (cfg.projects.includes(resolved)) {
    console.log(chalk.yellow(`⚠  Already in list: ${resolved}`));
    return;
  }

  if (!fs.existsSync(resolved)) {
    console.log(chalk.red(`✗ Path does not exist: ${resolved}`));
    const { addAnyway } = await inquirer.prompt([
      { type: "confirm", name: "addAnyway", message: "Add anyway?", default: false },
    ]);
    if (!addAnyway) return;
  } else {
    const git = simpleGit(resolved);
    try {
      const isRepo = await git.checkIsRepo();
      if (isRepo) {
        console.log(chalk.green("✓ Valid git repository detected"));
      } else {
        console.log(chalk.yellow("⚠  Not a git repo — adding anyway"));
      }
    } catch {
      console.log(chalk.yellow("⚠  Could not verify — adding anyway"));
    }
  }

  cfg.projects.push(resolved);
  saveConfig(cfg);
  console.log(chalk.green(`✓ Added: ${resolved}`));
}

async function actionRemoveProject(cfg) {
  printSection("Remove Project");
  if (cfg.projects.length === 0) {
    console.log(chalk.yellow("No projects configured yet."));
    return;
  }

  const { chosen } = await inquirer.prompt([
    {
      type: "list",
      name: "chosen",
      message: "Select project to remove:",
      choices: [...cfg.projects, new inquirer.Separator(), "↩  Cancel"],
    },
  ]);

  if (!chosen || chosen === "↩  Cancel") return;

  cfg.projects = cfg.projects.filter((p) => p !== chosen);
  saveConfig(cfg);
  console.log(chalk.green(`✓ Removed: ${chosen}`));
}

async function actionListProjects(cfg) {
  printSection("Configured Projects");
  if (cfg.projects.length === 0) {
    console.log(chalk.yellow("No projects added yet. Use 'Add a project' first."));
    return;
  }

  const spinner = ora({ text: "Checking project status...", color: "magenta" }).start();
  const rows = [];

  for (const p of cfg.projects) {
    const name = path.basename(p);
    let statusText = "";

    if (!fs.existsSync(p)) {
      statusText = chalk.red("✗ path missing");
    } else {
      const git = simpleGit(p);
      try {
        const isRepo = await git.checkIsRepo();
        statusText = isRepo ? chalk.green("✓ git repo") : chalk.yellow("⚠ not a repo");
      } catch {
        statusText = chalk.dim("? unknown");
      }
    }
    rows.push([chalk.bold.hex("#e2e8f0")(name), chalk.hex("#94a3b8")(p), statusText]);
  }

  spinner.stop();
  printTable(["Project Name", "Path", "Status"], rows);
}

async function actionSetApiKey(cfg) {
  printSection("Set Gemini API Key");
  console.log(chalk.dim("Get your free key at: https://aistudio.google.com/"));

  if (cfg.api_key) {
    const masked = cfg.api_key.slice(0, 6) + "••••••" + cfg.api_key.slice(-4);
    console.log(chalk.dim(`Current key: ${masked}`));
  }

  const { newKey } = await inquirer.prompt([
    {
      type: "password",
      name: "newKey",
      message: chalk.bold.hex("#818cf8")("Enter Gemini API Key:"),
      mask: "●",
    },
  ]);

  if (!newKey.trim()) {
    console.log(chalk.yellow("No key entered — keeping existing."));
    return;
  }

  // Validate key format locally — no API call needed (avoids burning quota)
  // Google API keys start with "AIza" and are typically 39 characters
  const key = newKey.trim();
  const spinner = ora({ text: "Validating key format...", color: "cyan" }).start();
  if (key.startsWith("AIza") && key.length >= 35) {
    spinner.succeed(chalk.green("✓ API key format looks valid!"));
  } else {
    spinner.warn(chalk.yellow("⚠  Key format looks unusual (expected to start with 'AIza')"));
    const { saveAnyway } = await inquirer.prompt([
      { type: "confirm", name: "saveAnyway", message: "Save anyway?", default: true },
    ]);
    if (!saveAnyway) return;
  }

  cfg.api_key = key;
  saveConfig(cfg);
  console.log(chalk.green("✓ API key saved."));
}

async function actionSettings(cfg) {
  printSection("Settings");

  const pullState = cfg.auto_pull ? chalk.green("ON") : chalk.red("OFF");
  const commitState = cfg.auto_commit
    ? chalk.green("ON (silent)")
    : chalk.yellow("OFF (asks you)");

  printTable(
    ["Setting", "Current Value"],
    [
      ["Auto-pull before check", pullState],
      ["Auto-commit (no confirmation)", commitState],
    ]
  );

  const { choice } = await inquirer.prompt([
    {
      type: "list",
      name: "choice",
      message: "Toggle which setting?",
      choices: [
        "Auto-pull before checking",
        "Auto-commit (skip confirmation prompt)",
        new inquirer.Separator(),
        "↩  Back",
      ],
    },
  ]);

  if (!choice || choice === "↩  Back") return;

  if (choice.includes("pull")) {
    cfg.auto_pull = !cfg.auto_pull;
    console.log(chalk.green(`Auto-pull is now ${cfg.auto_pull ? "ON" : "OFF"}`));
  } else if (choice.includes("commit")) {
    cfg.auto_commit = !cfg.auto_commit;
    console.log(chalk.green(`Auto-commit is now ${cfg.auto_commit ? "ON" : "OFF"}`));
  }

  saveConfig(cfg);
}

async function runUpdate(cfg, projectPaths, model) {
  if (projectPaths.length === 0) {
    console.log(chalk.yellow("No projects to check."));
    return;
  }
  if (!model) {
    console.log(
      chalk.red('✗ Gemini API key not set. Go to "Set / change Gemini API Key" first.')
    );
    return;
  }

  printSection("Checking Projects");

  const spinner = ora({ text: "Scanning repositories...", color: "magenta" }).start();
  const results = [];

  for (const p of projectPaths) {
    spinner.text = `Scanning ${chalk.bold(path.basename(p))}...`;
    const result = await checkProject(p, cfg.auto_pull);
    results.push(result);
  }
  spinner.stop();

  // ── Summary Table ──────────────────────────────────────────────────────────
  console.log();
  const tableRows = results.map((r) => {
    const name = chalk.bold.hex("#e2e8f0")(r.name);
    if (r.error && !r.ok) {
      return [name, "—", chalk.red(`✗ ${r.error}`)];
    } else if (r.changedFiles.length === 0) {
      return [name, "0", chalk.dim.green("✓ up to date")];
    } else {
      return [
        name,
        String(r.changedFiles.length),
        chalk.yellow(`⚡ ${r.changedFiles.length} change(s)`),
      ];
    }
  });

  printTable(["Project", "Changed Files", "Status"], tableRows);

  // ── Process projects with changes ──────────────────────────────────────────
  const dirty = results.filter((r) => r.ok && r.changedFiles.length > 0);

  if (dirty.length === 0) {
    console.log(chalk.green("\n✓ All projects are up to date — nothing to commit!\n"));
    return;
  }

  for (const r of dirty) {
    console.log("\n" + boxen(
      chalk.bold.hex("#e2e8f0")(r.name) + "\n" + chalk.dim(r.path),
      { padding: { top: 0, bottom: 0, left: 1, right: 1 }, borderColor: "#3730a3", title: chalk.bold.hex("#818cf8")("Processing"), titleAlignment: "left" }
    ));

    // Show changed files
    const maxFiles = 10;
    r.changedFiles.slice(0, maxFiles).forEach((f) => {
      console.log(`  ${chalk.dim("·")} ${chalk.hex("#94a3b8")(f)}`);
    });
    if (r.changedFiles.length > maxFiles) {
      console.log(chalk.dim(`  ... and ${r.changedFiles.length - maxFiles} more`));
    }
    console.log();

    // Generate AI commit message
    const aiSpinner = ora({
      text: chalk.hex("#34d399")("Asking Gemini AI for a commit message..."),
      color: "green",
    }).start();

    const aiResult = await generateCommitMessage(model, r.diff, r.name);
    aiSpinner.stop();

    let commitMsg = "";

    if (typeof aiResult === "string") {
      // ✅ AI succeeded — show the message
      commitMsg = aiResult;
      console.log(
        boxen(chalk.bold.hex("#34d399")(commitMsg), {
          padding: { top: 0, bottom: 0, left: 1, right: 1 },
          borderColor: "#065f46",
          title: chalk.bold.hex("#34d399")("🤖 AI Commit Message"),
          titleAlignment: "left",
        })
      );
    } else if (aiResult?.error === "rate_limit") {
      // ⚠️ Rate limit hit — don't use error as message, ask user instead
      console.log(
        boxen(
          chalk.yellow("⚠  Gemini API rate limit reached (free tier).\n") +
          chalk.dim("Tip: Wait a moment and try again, or type your own message below."),
          { padding: { top: 0, bottom: 0, left: 1, right: 1 }, borderColor: "#b45309",
            title: chalk.yellow("⚠  Rate Limit"), titleAlignment: "left" }
        )
      );
    } else {
      // ❌ Other API error
      console.log(chalk.red(`✗ AI error: ${aiResult?.message ?? "unknown error"}`));
    }

    // Prompt for manual message if AI failed or user wants to edit
    const placeholder = commitMsg || "chore: update files";
    const edited = await prompt(
      commitMsg
        ? `Press Enter to use AI message, or type a new one [${commitMsg}]: `
        : `${chalk.yellow("Enter commit message manually:") } [${placeholder}]: `
    );
    commitMsg = edited.trim() || placeholder;

    // Confirm (unless auto_commit)
    if (!cfg.auto_commit) {
      const { doCommit } = await inquirer.prompt([
        {
          type: "confirm",
          name: "doCommit",
          message: `Commit and push ${chalk.bold(r.name)}?`,
          default: true,
        },
      ]);
      if (!doCommit) {
        console.log(chalk.dim("  Skipped."));
        continue;
      }
    }

    // Commit & push
    const pushSpinner = ora({
      text: `Committing ${chalk.bold(r.name)}...`,
      color: "magenta",
    }).start();

    const { success, log } = await commitAndPush(r.path, commitMsg);

    if (success) {
      pushSpinner.succeed(chalk.green(`  ✓ ${log}`));
    } else {
      pushSpinner.fail(chalk.red(`  ✗ ${log}`));
    }
  }

  console.log("\n" + chalk.hex("#3730a3")("─".repeat(50)));
  console.log(chalk.dim(`Done at ${new Date().toLocaleTimeString()}`));
}

async function actionRunAll(cfg, model) {
  await runUpdate(cfg, cfg.projects, model);
}

async function actionRunOne(cfg, model) {
  printSection("Run Update — Single Project");
  if (cfg.projects.length === 0) {
    console.log(chalk.yellow("No projects configured yet."));
    return;
  }

  const { chosen } = await inquirer.prompt([
    {
      type: "list",
      name: "chosen",
      message: "Which project?",
      choices: [
        ...cfg.projects.map((p) => ({ name: `${path.basename(p)}  ${chalk.dim(p)}`, value: p })),
        new inquirer.Separator(),
        { name: "↩  Cancel", value: null },
      ],
    },
  ]);

  if (!chosen) return;
  await runUpdate(cfg, [chosen], model);
}

// ══════════════════════════════════════════════════════════════════════════════
// FIRST-RUN WIZARD
// ══════════════════════════════════════════════════════════════════════════════

async function firstRunWizard(cfg) {
  console.log(
    boxen(
      chalk.bold.hex("#e2e8f0")("Welcome! Let's do a quick setup.\n\n") +
        chalk.hex("#94a3b8")("You'll need a ") +
        chalk.bold.hex("#34d399")("free Gemini API key") +
        chalk.hex("#94a3b8")(" from:\n") +
        chalk.bold.hex("#818cf8")("https://aistudio.google.com/\n\n") +
        chalk.dim("You can skip this and set the key later from the menu."),
      {
        padding: 1,
        borderColor: "#3730a3",
        title: chalk.bold.hex("#818cf8")("First Run Setup"),
        titleAlignment: "left",
      }
    )
  );

  const { doKey } = await inquirer.prompt([
    { type: "confirm", name: "doKey", message: "Set your Gemini API key now?", default: true },
  ]);
  if (doKey) await actionSetApiKey(cfg);

  cfg = loadConfig();

  const { doProject } = await inquirer.prompt([
    { type: "confirm", name: "doProject", message: "Add your first project path?", default: true },
  ]);
  if (doProject) await actionAddProject(cfg);
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN LOOP
// ══════════════════════════════════════════════════════════════════════════════

const MENU = [
  { name: "🔄  Run update — all projects", value: "run_all" },
  { name: "▶️   Run update — single project", value: "run_one" },
  new inquirer.Separator(chalk.hex("#3730a3")("──────────────────────────")),
  { name: "📁  Add a project path", value: "add" },
  { name: "🗑️   Remove a project path", value: "remove" },
  { name: "📋  List all projects", value: "list" },
  new inquirer.Separator(chalk.hex("#3730a3")("──────────────────────────")),
  { name: "⚙️   Settings  (auto-pull / auto-commit)", value: "settings" },
  { name: "🔑  Set / change Gemini API Key", value: "apikey" },
  new inquirer.Separator(chalk.hex("#3730a3")("──────────────────────────")),
  { name: "🚪  Exit", value: "exit" },
];

async function main() {
  clearScreen();
  printBanner();

  let cfg = loadConfig();

  // First-run wizard
  if (!cfg.api_key) {
    await firstRunWizard(cfg);
    cfg = loadConfig();
    clearScreen();
    printBanner();
  }

  let model = initGemini(cfg.api_key);

  // eslint-disable-next-line no-constant-condition
  while (true) {
    cfg = loadConfig();

    if (cfg.api_key && !model) {
      model = initGemini(cfg.api_key);
    }

    console.log();

    const { action } = await inquirer.prompt([
      {
        type: "list",
        name: "action",
        message: chalk.bold("What would you like to do?"),
        choices: MENU,
        pageSize: 12,
      },
    ]);

    console.log();

    switch (action) {
      case "run_all":
        await actionRunAll(cfg, model);
        break;
      case "run_one":
        await actionRunOne(cfg, model);
        break;
      case "add":
        await actionAddProject(cfg);
        break;
      case "remove":
        await actionRemoveProject(cfg);
        break;
      case "list":
        await actionListProjects(cfg);
        break;
      case "settings":
        await actionSettings(cfg);
        break;
      case "apikey":
        await actionSetApiKey(cfg);
        model = null; // Force re-init on next loop
        break;
      case "exit":
        console.log(chalk.dim("\nGoodbye! 👋\n"));
        process.exit(0);
    }

    cfg = loadConfig();
  }
}

main().catch((err) => {
  if (err.isTtyError) {
    console.error(chalk.red("TTY error: Run this in a proper terminal."));
  } else if (err.message?.includes("force closed")) {
    console.log(chalk.dim("\nGoodbye! 👋\n"));
  } else {
    console.error(chalk.red(`\nError: ${err.message}`));
  }
  process.exit(0);
});
