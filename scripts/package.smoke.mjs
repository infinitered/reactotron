#!/usr/bin/env zx
// @ts-check
/**
 * Packs every published library the way it's released, installs the tarballs into an empty folder,
 * and uses them from there. `package.validate.mjs` only checks that the files exist.
 *
 * Run `yarn build` first.
 */
import "zx/globals"
import { fileURLToPath } from "url"
import { build } from "esbuild"
import { getPort } from "get-port-please"
import ts from "typescript"
import { getWorkspaceList } from "./tools/workspace.mjs"
$.verbose = false

const ROOT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
// Inside the repo, so that third-party dependencies still resolve from the root node_modules
const SMOKE_DIR = path.join(ROOT_DIR, "node_modules", ".cache", "package-smoke")
const MODULES_DIR = path.join(SMOKE_DIR, "node_modules")

// React Native only ships Flow source, so Node can't load these
const NOT_LOADABLE = ["reactotron-react-native"]
// Only ever bundled. It imports directories from react-icons, which bundlers allow and Node doesn't.
const BUNDLER_ONLY_ESM = ["reactotron-core-ui"]

await fs.remove(SMOKE_DIR)
await fs.mkdirp(MODULES_DIR)
await fs.writeJson(path.join(SMOKE_DIR, "package.json"), { name: "smoke", private: true })

const packages = []
for (const { name, location } of await getWorkspaceList()) {
  const workspacePath = path.join(ROOT_DIR, location)
  const packageJson = await fs.readJson(path.join(workspacePath, "package.json"))
  if (!location.startsWith("lib/") || packageJson.private) continue

  const tarball = path.join(SMOKE_DIR, `${name}.tgz`)
  const installPath = path.join(MODULES_DIR, name)
  await within(async () => {
    cd(workspacePath)
    await $`yarn pack --out ${tarball}`
  })
  await fs.mkdirp(installPath)
  await $`tar -xzf ${tarball} -C ${installPath} --strip-components=1`

  packages.push({ name, workspacePath, installPath, packageJson })
}

// Borrow the dependencies that aren't hoisted to the root. Every package must be extracted first,
// or a tarball could be extracted through a link to its workspace and overwrite the checkout.
for (const { workspacePath, packageJson } of packages) {
  const { dependencies, peerDependencies } = packageJson
  for (const dependency of Object.keys({ ...dependencies, ...peerDependencies })) {
    const installed = path.join(workspacePath, "node_modules", dependency)
    const link = path.join(MODULES_DIR, dependency)
    if ((await fs.pathExists(installed)) && !(await fs.pathExists(link))) {
      await fs.ensureSymlink(installed, link)
    }
  }
}

const failures = []

async function check(description, run) {
  try {
    await within(async () => {
      cd(SMOKE_DIR)
      await run()
    })
    console.log(`✅ ${description}`)
  } catch (error) {
    console.log(`❌ ${description}`)
    failures.push(`${description}\n${error.stderr || error.stdout || error.message}`)
  }
}

for (const { name, installPath, packageJson } of packages) {
  await check(`${name} has no unreplaced version placeholder`, async () => {
    const placeholder = `${name.toUpperCase().replaceAll("-", "_")}_VERSION`
    const files = await glob("dist/**/*.js", { cwd: installPath })
    for (const file of files) {
      const content = await fs.readFile(path.join(installPath, file), "utf-8")
      if (content.includes(`"${placeholder}"`)) throw new Error(`${file} contains ${placeholder}`)
    }
  })

  if (NOT_LOADABLE.includes(name)) continue

  await check(`${name} loads with require()`, () => $`node -e ${`require("${name}")`}`)

  const entry = packageJson.module && path.join(installPath, packageJson.module)
  if (BUNDLER_ONLY_ESM.includes(name)) {
    // Node can't import these directly, so resolve every import the way an app's bundler would
    await check(`${name} bundles from its ES module build`, () => {
      return build({
        entryPoints: [entry],
        bundle: true,
        write: false,
        format: "esm",
        platform: "browser",
        logLevel: "silent",
        // TypeScript builds leave these out of the output, but esbuild would look for them
        loader: { ".png": "empty", ".svg": "empty" },
      })
    })
  } else if (entry) {
    await check(`${name} loads its ES module build`, () => {
      return $`node --input-type=module -e ${`await import(${JSON.stringify(entry)})`}`
    })
  }
}

// What an app reports about itself has to match the packages that were actually installed
const reportedVersions = `
const assert = require("assert")
const { createServer } = require("reactotron-core-server")

Object.assign(globalThis, {
  window: {},
  screen: {},
  localStorage: { getItem: () => null, setItem: () => {} },
})
const reactotron = require("reactotron-react-js").default

const port = Number(process.env.PORT)
const server = createServer({ port })
server.on("connectionEstablished", (connection) => {
  assert.equal(connection.reactotronCoreClientVersion, require("reactotron-core-client/package.json").version)
  assert.equal(connection.reactotronLibraryVersion, require("reactotron-react-js/package.json").version)
  process.exit(0)
})
server.start()
server.wss.on("listening", () => {
  const WebSocket = require("ws")
  reactotron.configure({ port, createSocket: (url) => new WebSocket(url) }).connect()
})
setTimeout(() => assert.fail("The app never connected"), 5000)
`
await check("a packed app reports its versions to a packed server", async () => {
  return $`PORT=${await getPort({ random: true })} node -e ${reportedVersions}`
})

await check("the reactotron-core-server command runs", () => {
  const { bin } = packages.find(({ name }) => name === "reactotron-core-server").packageJson
  return $`node ${path.join(MODULES_DIR, "reactotron-core-server", bin)} --help`
})

await check("the published types compile in a consuming project", async () => {
  const typedPackages = packages.filter(({ packageJson }) => packageJson.types)
  const imports = typedPackages.map(
    ({ name }, index) => `import * as package${index} from "${name}"`
  )
  const uses = imports.map((_, index) => `export const use${index} = package${index}`)
  // TypeScript reports real paths, so compare against those
  const smokeDir = await fs.realpath(SMOKE_DIR)
  const consumer = path.join(smokeDir, "consumer.ts")
  await fs.writeFile(consumer, [...imports, ...uses].join("\n"))
  const declarations = await glob(
    packages.map(({ name }) => path.join(smokeDir, "node_modules", name, "dist/**/*.d.ts")),
    { dot: true, followSymbolicLinks: false }
  )
  const program = ts.createProgram([consumer, ...declarations], {
    module: ts.ModuleKind.ES2020,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2020,
    strict: true,
    noEmit: true,
    esModuleInterop: true,
  })

  // Third-party types have errors of their own, so only check the consumer and our packages.
  // Filtering the output of `tsc` isn't safe: one syntax error anywhere makes it skip type errors.
  const installPaths = packages.map(({ name }) => path.join(smokeDir, "node_modules", name, "/"))
  const ownFiles = program
    .getSourceFiles()
    .filter(({ fileName }) => [consumer, ...installPaths].some((own) => fileName.startsWith(own)))
  for (const { name, packageJson } of typedPackages) {
    const entry = path.join(smokeDir, "node_modules", name, packageJson.types)
    if (!ownFiles.some(({ fileName }) => fileName === entry)) {
      throw new Error(`${entry} was not checked`)
    }
  }

  const diagnostics = [
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
    ...ownFiles.flatMap((file) => [
      ...program.getSyntacticDiagnostics(file),
      ...program.getSemanticDiagnostics(file),
    ]),
  ]
  if (diagnostics.length > 0) {
    throw new Error(
      ts.formatDiagnostics(diagnostics, {
        getCanonicalFileName: (fileName) => fileName,
        getCurrentDirectory: () => smokeDir,
        getNewLine: () => "\n",
      })
    )
  }
})

if (failures.length > 0) {
  console.error(`\n${failures.length} package smoke check(s) failed:\n\n${failures.join("\n\n")}`)
  process.exit(1)
}
