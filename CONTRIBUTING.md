# Contributing to Git Auto-Updater

Thank you for considering contributing! 🎉

## Getting Started

1. **Fork** the repository on GitHub
2. **Clone** your fork locally:
   ```bash
   git clone https://github.com/YOUR_USERNAME/git-auto-updater.git
   cd git-auto-updater
   ```
3. **Install** dependencies:
   ```bash
   npm install
   ```
4. **Set up** your config by copying the example:
   ```bash
   cp config.example.json config.json
   # Then edit config.json and add your Gemini API key
   ```

## ⚠️ Security — Keep Your Keys Safe

- **Never commit `config.json`** — it's in `.gitignore` for a reason
- If you accidentally commit a real API key, revoke it immediately at [Google AI Studio](https://aistudio.google.com/)
- Only ever commit `config.example.json` with placeholder values

## Development Workflow

```bash
# Run the app
node git_updater.js
```

## Submitting Changes

1. Create a feature branch:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Make your changes and commit using [Conventional Commits](https://www.conventionalcommits.org/):
   ```
   feat: add support for SSH key auth
   fix: handle repos with no remote
   docs: update README install steps
   ```
3. Push and open a Pull Request against `main`

## Reporting Bugs

Open an issue and include:
- Your Node.js version (`node --version`)
- The error message / screenshot
- Steps to reproduce

## Ideas for Contributions

- [ ] Schedule automatic runs (cron-style)
- [ ] Support for `.env` file instead of `config.json`
- [ ] GitHub Actions integration
- [ ] Per-project custom commit message style
- [ ] Notification on successful push (desktop toast)
