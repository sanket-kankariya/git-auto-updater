# 🚀 Git Auto-Updater — Powered by Gemini AI

<div align="center">

![Version](https://img.shields.io/badge/version-1.0.0-818cf8?style=for-the-badge)
![Node](https://img.shields.io/badge/Node.js-18%2B-34d399?style=for-the-badge&logo=node.js)
![License](https://img.shields.io/badge/license-MIT-a78bfa?style=for-the-badge)
![Gemini](https://img.shields.io/badge/Gemini-AI-4285F4?style=for-the-badge&logo=google)

**A beautiful CLI tool that watches your Git projects for changes and uses Google Gemini AI to auto-generate meaningful commit messages — then commits and pushes for you.**

</div>

---

## ✨ Features

- 🤖 **AI-powered commit messages** — Gemini AI reads your `git diff` and writes a proper [Conventional Commit](https://www.conventionalcommits.org/) message
- 📁 **Multi-project support** — Add as many Git repos as you want, all managed from one place
- 🎨 **Beautiful terminal UI** — Colored panels, interactive arrow-key menus, spinners
- ⚡ **Smart change detection** — Skips repos with no changes automatically
- ✏️ **Editable messages** — Review and edit the AI message before committing
- 🔄 **Auto-pull support** — Optionally pull latest changes before checking
- 🔇 **Silent mode** — Enable auto-commit to skip confirmation prompts
- 💾 **Persistent config** — Projects and settings saved between sessions

---

## 📸 Preview

```
╭─────────────────────────────────────────╮
│   🚀 Git Auto-Updater v1.0              │
│      Powered by Gemini AI               │
╰─────────────────────────────────────────╯

? What would you like to do?
  ❯ 🔄  Run update — all projects
    ▶️   Run update — single project
    ──────────────────────────
    📁  Add a project path
    🗑️   Remove a project path
    📋  List all projects
    ──────────────────────────
    ⚙️   Settings  (auto-pull / auto-commit)
    🔑  Set / change Gemini API Key
    ──────────────────────────
    🚪  Exit

──────────────────────────────────────────
Checking Projects
──────────────────────────────────────────

┌──────────────────┬───────────────┬──────────────────┐
│ Project          │ Changed Files │ Status           │
┼──────────────────┼───────────────┼──────────────────┼
│ digital_wallet   │ 4             │ ⚡ 4 change(s)   │
│ my_portfolio     │ 0             │ ✓ up to date     │
│ backend_api      │ 1             │ ⚡ 1 change(s)   │
└──────────────────┴───────────────┴──────────────────┘

╭─ 🤖 AI Commit Message ────────────────────╮
│  feat: add wallet transaction history UI  │
╰───────────────────────────────────────────╯
```

---

## 🛠️ Requirements

- [Node.js](https://nodejs.org/) v18 or higher
- A **free** [Google Gemini API key](https://aistudio.google.com/) (takes 30 seconds)
- Git installed and repos already configured with push access (SSH or credential manager)

---

## 📦 Installation

```bash
# 1. Clone the repo
git clone https://github.com/YOUR_USERNAME/git-auto-updater.git
cd git-auto-updater

# 2. Install dependencies
npm install

# 3. Run the app
node git_updater.js
```

> **Windows users**: You can also double-click **`run.bat`** to launch directly.

On first launch, a setup wizard will guide you through:
1. Entering your Gemini API key
2. Adding your first project path

---

## ⚙️ Configuration

Settings are saved automatically to `config.json` in the project root.

> ⚠️ **`config.json` is in `.gitignore`** — your API key will never be committed.

| Key | Description | Default |
|-----|-------------|---------|
| `api_key` | Your Gemini API key | `""` |
| `projects` | Array of absolute project paths | `[]` |
| `auto_pull` | Pull before checking for changes | `false` |
| `auto_commit` | Skip confirmation prompt | `false` |

**Example `config.json`:**
```json
{
  "api_key": "AIza...",
  "projects": [
    "C:\\Users\\You\\Projects\\my-app",
    "D:\\Work\\backend-api"
  ],
  "auto_pull": false,
  "auto_commit": false
}
```

---

## 🧭 Menu Reference

| Option | Description |
|--------|-------------|
| 🔄 Run update — all projects | Checks all projects and commits changed ones |
| ▶️ Run update — single project | Pick one project to update |
| 📁 Add a project path | Add a new Git repo to the watchlist |
| 🗑️ Remove a project path | Remove a project from the list |
| 📋 List all projects | View all projects and their git status |
| ⚙️ Settings | Toggle auto-pull and auto-commit |
| 🔑 Set Gemini API Key | Update your API key |

---

## 🤝 Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) first.

1. Fork the repo
2. Create your feature branch: `git checkout -b feat/my-feature`
3. Commit your changes: `git commit -m 'feat: add my feature'`
4. Push to the branch: `git push origin feat/my-feature`
5. Open a Pull Request

---

## 📄 License

MIT © 2026 — See [LICENSE](./LICENSE) for details.
