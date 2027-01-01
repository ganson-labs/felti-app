# Install Felti for a person

Felti is an app with AI agents that live on the person's own computer. Run one line, wait, and the window opens by itself. There is never a second Felti: if one is here already, the same line updates an older one, repairs a damaged one, and only opens the same or a newer one. Agents and conversations in `~/.felti` stay as they are.

Run it on the computer where the person sits, as that person. It needs no administrator, so no `sudo`.

A Linux server takes the same line. Without a screen it installs Felti without the window, as a service that starts with the computer, before anyone signs in. Then `~/.local/bin/felti up` on the server shows how to connect the person's own Felti to it. It needs a system with systemd. If the line says that lingering is off, an administrator runs `sudo loginctl enable-linger <that person>` once, and the line is run again. Agents there have a browser of their own: for it to start, run `sudo ~/.local/bin/felti browser setup` once, as that person. If an agent later says that something is still missing, run the command it names.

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

The command succeeds and its last words are that Felti is open: `Felti is open`, `already installed and open`, `It stays, and it is open`. In Russian on a Russian system: `открыта`. On a server they are that Felti `works in the background`, `работает в фоне`. With a window, ask the person whether they see it. Any other end is an error with one sentence about what happened and whether something changed. Pass that sentence on.

The makers of Felti do not learn of such an end by themselves. Below the sentence there is one more line that tells them, and what exactly it sends: the step, the version and the system. Show it to the person and run it only if they say yes. A person who ran the install in their own terminal is asked there.

## Only the person can

- choose who will live with them, and sign in to Claude, ChatGPT or Google in the window
- answer a question of the system, if it asks one
- decide what to do when Smart App Control on Windows did not let Felti in. Felti has no paid signature yet, and that protection stops such programs whatever they are. Offer another computer first, a Mac, Linux or a Windows without it, or to wait until Felti is signed. Turning it off is the person’s own decision: it goes off for every program at once

## T3 Code on the same computer

Felti is a fork of T3 Code and lives beside it. Each has its own window, folder, port, links and command, so both can be open, and removing one takes nothing from the other. Conversations do not move between them. They share what belongs to neither: the sign-in to Claude and ChatGPT in `~/.claude` and `~/.codex`. Signing out in one signs out in the other.

## Removing Felti

Quit Felti first. Agents and conversations stay in `~/.felti` until the person deletes that folder too, so ask before you touch it. The workshop, the programs that agents make films and pictures with, stays too, in `%USERPROFILE%\AppData\Local\Felti\media` on Windows, `~/Library/Application Support/Felti/media` on Mac and `~/.local/share/felti/media` on Linux. Its Python goes with it, so check that no project of the person uses it before you remove that folder.

- **Windows:** Settings, Apps, Felti, Uninstall.
- **Mac:** move `Felti.app` from Applications to the Trash, then `rm ~/.local/bin/felti`.
- **Linux:** `rm -r ~/.felti/app ~/.local/share/app.felti.Felti ~/.local/share/applications/app.felti.Felti.desktop ~/.config/autostart/app.felti.Felti.desktop ~/.local/share/icons/app.felti.Felti.desktop.png ~/.local/share/icons/hicolor/256x256/apps/app.felti.*.png ~/.local/bin/felti`
- **A server:** `~/.local/bin/felti service uninstall`, then `rm -r ~/.felti/runtime`.

To permanently erase the agents and conversations after uninstalling, use `Remove-Item -LiteralPath "$HOME\.felti" -Recurse -Force` in PowerShell 7 on Windows or `rm -r ~/.felti` on Mac and Linux. These remove links inside the folder without following them into `~/.codex`.

There is no Felti yet for a Mac with an Intel processor or for Windows on ARM. Without a screen it runs on Linux only.
