import { app, autoUpdater as nativeUpdater, BrowserWindow, dialog, Notification } from "electron"
import { once } from "events"
import fs from "fs"
import path from "path"
import { format as formatUrl } from "url"
import log from "electron-log"
import { autoUpdater } from "electron-updater"
import windowStateKeeper from "electron-window-state"

import createMenu, { setupSubscriptionCopyMenu } from "./menu"
import { setupAndroidDeviceIPCCommands } from "./utils"

const isDevelopment = process.env.NODE_ENV !== "production"

// MSI installs have no NSIS uninstaller. Updating one would run the NSIS installer over it.
const isMsiInstall = () =>
  process.platform === "win32" &&
  !fs.existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`))

// .deb and .rpm updates install as root from a user-writable cache, so only the AppImage updates.
const isLinuxPackageInstall = () => process.platform === "linux" && !process.env.APPIMAGE

class AppUpdater {
  constructor() {
    log.transports.file.level = "debug"
    autoUpdater.logger = log
    if (isMsiInstall() || isLinuxPackageInstall()) return

    autoUpdater.autoDownload = false

    // Listen before the window can show, so that the prompt never opens on a hidden window
    const firstShow = once(mainWindow!, "show")

    autoUpdater.on("update-available", async ({ version }) => {
      await firstShow
      const window = mainWindow
      if (!window || window.isDestroyed()) return

      const { response } = await dialog.showMessageBox(window, {
        type: "info",
        message: `Reactotron ${version} is available`,
        detail: "It installs when you quit Reactotron.",
        buttons: ["Download", "Later"],
        defaultId: 0,
        cancelId: 1,
      })
      if (response === 0) autoUpdater.downloadUpdate().catch(log.error)
    })

    autoUpdater.on("update-downloaded", ({ version }) => {
      const notify = () =>
        new Notification({
          title: `Reactotron ${version} is ready`,
          body: "Quit Reactotron to install it.",
        }).show()

      // On macOS this fires before Squirrel.Mac stages the update, which can still fail. The native
      // event fires once it is staged, but doesn't include the version.
      if (process.platform === "darwin") nativeUpdater.once("update-downloaded", notify)
      else notify()
    })

    autoUpdater.checkForUpdates().catch(log.error)
  }
}

let mainWindow: BrowserWindow | null

function createMainWindow() {
  const mainWindowState = windowStateKeeper({
    file: "reactotron-window-state.json",
    defaultWidth: 650,
    defaultHeight: 800,
  })

  const window = new BrowserWindow({
    title: "Reactotron",
    x: mainWindowState.x,
    y: mainWindowState.y,
    width: mainWindowState.width,
    height: mainWindowState.height,
    minWidth: 800,
    minHeight: 700,
    titleBarStyle: "hiddenInset",
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webgl: false, // Disable webGL for performance reasons
      spellcheck: false, // Disable spellcheck for performance reasons
    },
    show: false, // We don't show immediately to avoid flickering while the web content is loading.
  })

  // Shows the main window once the web content is loaded.
  window.once("ready-to-show", () => {
    window.show()

    if (isDevelopment) {
      window.webContents.openDevTools()
    }
  })

  window.setBackgroundColor("#1e1e1e") // see reactotron-core-ui for background color

  mainWindowState.manage(window)

  if (isDevelopment) {
    window.loadURL(`http://localhost:${process.env.ELECTRON_WEBPACK_WDS_PORT}`)
  } else {
    window.loadURL(
      formatUrl({
        pathname: path.join(__dirname, "index.html"),
        protocol: "file",
        slashes: true,
      })
    )
  }

  window.on("closed", () => {
    mainWindow = null
  })

  window.webContents.on("devtools-opened", () => {
    window.focus()
    setImmediate(() => {
      window.focus()
    })
  })

  createMenu(window, isDevelopment)

  return window
}

// quit application when all windows are closed
app.on("window-all-closed", app.quit)

app.on("activate", () => {
  // on macOS it is common to re-create a window even after all windows have been closed
  if (mainWindow === null) {
    mainWindow = createMainWindow()
  }
})

// create main BrowserWindow when electron is ready
app.once("ready", () => {
  mainWindow = createMainWindow()
  new AppUpdater() // eslint-disable-line no-new
  setupSubscriptionCopyMenu()

  // Sets up the electron IPC commands for android functionality on the Help screen.
  setupAndroidDeviceIPCCommands(mainWindow)
})
