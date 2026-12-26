# Install Felti for a person

Felti is an app with AI agents that live on the person's own computer. Run one line, wait, and the window opens by itself. The same line updates Felti, and repairs one that is closed. If this version is already open, it only shows the window. Agents and conversations in `~/.felti` stay as they are, and T3 Code on the same computer is left alone.

Run it on the computer where the person sits, as that person. It needs a screen and no administrator, so no `sudo`.

**Mac with Apple silicon and macOS 13 or newer, Linux desktop**

```sh
curl -fsSL https://felti.ganson.io/install.sh | sh
```

Without `curl`, as on a new Ubuntu: `wget -qO- https://felti.ganson.io/install.sh | sh`

**Windows 10 or 11**, in PowerShell

```powershell
irm https://felti.ganson.io/install.ps1 | iex
```

## Before you start it

- **It needs the network and writes outside your project.** If your commands run in a sandbox, as in Codex, ask for permission to run this one outside it.
- **Give it 15 minutes.** It downloads about 250 MB and prints little while it does. A command that stops after two minutes stops the download; then nothing has changed, and you can run the line again.
- **An open Felti of another version closes and opens again.** If you are an agent inside Felti, tell the person first and let them run the line in a terminal: closing Felti ends you too.

## It is done when

The command succeeds and says `Felti is open` or `already installed and open`, in Russian on a Russian system: `Felti открыта`, `уже установлена и открыта`. Ask the person whether they see the window. Any other end is an error with one sentence about what happened and whether something changed. Pass that sentence on.

## Only the person can

- choose who will live with them, and sign in to Claude, ChatGPT or Google in the window
- answer a question of the system, if it asks one
- turn off Smart App Control on Windows, if the line says that it is in the way

There is no Felti yet for a Mac with an Intel processor, for Windows on ARM or for a computer without a screen.
