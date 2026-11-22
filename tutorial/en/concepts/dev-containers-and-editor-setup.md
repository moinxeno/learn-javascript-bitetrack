# Dev containers and editor setup

> Used in: [Step 01](../build/01-manual-setup-and-primitives.md)

## The question

"It works on my machine" is the oldest bug in software. How do we make sure that every learner
runs BiteTrack with the same Node version and the same tools, no matter whether they use macOS,
Windows or Linux, and no matter which flavour of VS Code they prefer?

## Mental model

A **Dev Container** is a normal Docker container plus one JSON file that answers three questions:

1. **Which image?** The operating system and tools inside the container (for us: Debian 13,
   Node 26, npm, Git).
2. **How is my project connected?** Your project folder on the host is mounted into the
   container, so you edit the same files from both sides.
3. **What should the editor do?** Which ports to forward, which extensions to install, which
   command to run after creation.

The format is an open specification ([containers.dev](https://containers.dev)). Microsoft VS Code,
GitHub Codespaces, JetBrains IDEs, DevPod and the official command-line tool can all read it.

```mermaid
flowchart LR
  subgraph Host["Your machine"]
    Editor["Editor UI"]
    Folder["Project folder"]
  end
  subgraph Container["Dev Container (Debian 13, Node 26)"]
    Node["node / npm / vite"]
    Workspace["/workspaces/bitetrack"]
    Volume[("node_modules volume")]
  end
  Folder <-- bind mount --> Workspace
  Workspace --- Volume
  Editor -- "runs commands in" --> Node
  Node -- "port 5173 forwarded" --> Editor
```

## Minimal example

The smallest useful `devcontainer.json` is just an image:

```json
{
  "image": "mcr.microsoft.com/devcontainers/javascript-node:5-26-trixie"
}
```

## How BiteTrack uses it

BiteTrack's file adds a few deliberate settings. Every key is explained in
[Step 01, Step 4](../build/01-manual-setup-and-primitives.md#step-4-the-development-environment).
The two that deserve a closer look:

### Reading the image tag

`mcr.microsoft.com/devcontainers/javascript-node:5-26-trixie`

| Part | Meaning |
|---|---|
| `mcr.microsoft.com/devcontainers/javascript-node` | Microsoft's maintained Node.js Dev Container image. |
| `5` | Major version of the **image** (not of Node). Within `5` you get security updates but no breaking changes. |
| `26` | Node.js 26, the current LTS release. |
| `trixie` | Debian 13 as the base system. |

A tag like `5.2.7-26-trixie` would pin the image completely. That is more reproducible, but you no
longer get security fixes automatically. For a learning project we prefer `5-26-trixie`.

### Why `node_modules` lives in a volume

Your project folder is shared between host and container. If `node_modules/` were shared too,
installing in the container would put **Linux** binaries there, and the host (macOS or Windows)
could not run them anymore. Vite 8 depends on such native packages
(`@rolldown/binding-linux-arm64-gnu` vs. `@rolldown/binding-darwin-arm64`).
The `mounts` entry gives the container its own `node_modules/` on a Docker volume:

- host and container each keep a working install,
- on macOS and Windows the volume is also much faster than the shared folder.

The price: a new volume belongs to `root`, which is why `postCreateCommand` starts with
`sudo chown node:node node_modules`.

## Extensions

We only recommend extensions that exist on **both** marketplaces: Microsoft's Visual Studio
Marketplace and [Open VSX](https://open-vsx.org), which VSCodium and Code - OSS use.
Availability on Open VSX was checked on 22 November 2026.

| Extension | Why BiteTrack recommends it | Open VSX |
|---|---|---|
| `EditorConfig.EditorConfig` | Applies `.editorconfig` (2 spaces, LF, UTF-8). | yes |
| `usernamehw.errorlens` | Shows type errors from our JSDoc comments right in the line. | yes |
| `DavidAnson.vscode-markdownlint` | Keeps the tutorial Markdown consistent. | yes |
| `streetsidesoftware.code-spell-checker` | Catches typos in code comments and docs. | yes |
| `bierner.markdown-mermaid` | Renders diagrams like the one above in the Markdown preview. | yes |
| JavaScript language features, JavaScript debugger | IntelliSense from JSDoc, breakpoints. | built into all editors |

**Microsoft-only:** the *Dev Containers* extension (`ms-vscode-remote.remote-containers`) is
proprietary. Its license only allows it in Microsoft's VS Code, and it is not on Open VSX.
The same applies to Microsoft's other *Remote* extensions.

Deliberately **not** recommended: ESLint and Prettier extensions (the project has no linter or
formatter configuration yet, and we do not add tools we have not explained) and *Live Server*
(Vite already is our dev server).

## VSCodium and Code - OSS on Linux

VSCodium, Code - OSS (for example the `code` package on Arch Linux) and other open-source builds
cannot use the *Dev Containers* extension. You have three options:

### 1. Local Node.js, no container (simplest, fully supported)

Install Node.js 26 with your package manager or a version manager such as `fnm` or `nvm`.
Open the folder in VSCodium. It reads `.vscode/extensions.json` and suggests all five
extensions from Open VSX.

### 2. The official Dev Container CLI

The command-line tool builds and starts the **same** container from the same file:

```bash
npx @devcontainers/cli up --workspace-folder .
npx @devcontainers/cli exec --workspace-folder . npm run inspect:menu
```

We verified this route: Node 26, npm, `npm run inspect:menu` and `npm run build` all work inside
the container. Two limitations:

- The CLI does **not** install editor extensions. Your editor stays on the host and uses the
  extensions from `.vscode/extensions.json`.
- The CLI does **not** implement `forwardPorts`
  ([devcontainers/cli#22](https://github.com/devcontainers/cli/issues/22)). To open the dev server
  in your browser, Vite must listen on all interfaces inside the container:

  ```bash
  npx @devcontainers/cli exec --workspace-folder . npm run dev -- --host 0.0.0.0
  ```

  On Linux with native Docker, the container's IP address is reachable from the host
  (find it with `docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' <container-id>`),
  so you can open `http://<container-ip>:5173`. We tested the CLI on macOS, where container IPs are
  not reachable, so this last part is **not verified** by us. The supported alternative is the
  `appPort` property, which publishes ports like `docker run -p`; we do not use it because it
  conflicts with the port forwarding of Microsoft VS Code.

### 3. DevPod with a community extension

[DevPod](https://devpod.sh) is an open-source tool that reads `devcontainer.json`. It officially
integrates with VS Code and JetBrains IDEs and connects other editors via SSH. For VSCodium there is
a community extension, *DevPod Containers* (`3timeslazy.vscodium-devpodcontainers`) on Open VSX.
Its last release (0.0.18) dates from May 2025, so treat it as experimental. We have **not** tested
this route.

## Common pitfalls

- **Installing on host and in the container with a shared `node_modules`.** The cause of
  "cannot find module @rolldown/binding-…" errors. The volume in our `mounts` prevents it; if you
  ever remove it, run `npm ci` again on the side where things broke.
- **"Port 5173 is already in use"** inside or outside the container. Our `strictPort: true` makes
  Vite fail instead of silently moving to 5174. Stop the other process or pass `-- --port 5174`.
- **Vite unreachable through a published port.** Inside a container, `localhost` means the
  container itself. Published ports (`appPort`, `docker run -p`) need `--host 0.0.0.0`; editor port
  forwarding (Microsoft VS Code) does not.
- **Files owned by root.** Happens when you work as `root` in the container. `remoteUser: "node"`
  prevents it.
