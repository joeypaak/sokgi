# Bun is the monorepo's package manager

The Terminal app needs Bun to run, test and compile (`bun build --compile`, the OpenTUI Solid preload), so the whole monorepo uses Bun workspaces and a single `bun.lock` instead of npm and `package-lock.json`. Expo supports Bun workspaces, and EAS Build switches to Bun when it finds `bun.lock`. We pin Bun's **hoisted** linker (`[install] linker = "hoisted"` in `bunfig.toml`) because Metro and React Native tooling expect a flat `node_modules` and are fragile with Bun's default isolated installs for new workspaces.

## Considered Options

- **Keep npm workspaces and use Bun only inside the Terminal app**: less churn for the Mobile app, but two package managers and two lockfiles to keep consistent.

**Update (1.2):** The Mobile app was removed, so nothing in the repository needs a flat `node_modules` any more. The hoisted linker stays for now to avoid reshuffling installs; switching to the isolated linker is a separate change.
