import React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { CustomCommandsContext } from "reactotron-core-ui"
import type { CustomCommand } from "reactotron-core-ui"
import { ThemeProvider } from "styled-components"

import StandaloneContext from "../../contexts/Standalone"
import CustomCommands from "."

jest.mock("reactotron-core-ui", () => {
  const ReactActual = jest.requireActual<typeof import("react")>("react")

  return {
    CustomCommandsContext: ReactActual.createContext({
      customCommands: [],
      sendCustomCommand: null,
    }),
    EmptyState: ({ title, children }) => (
      <div>
        <span>{title}</span>
        {children}
      </div>
    ),
    Header: ({ title, actions, children }) => (
      <div>
        {title}
        {actions.map(({ tip, onClick }) => (
          <button key={tip} onClick={onClick} type="button">
            {tip}
          </button>
        ))}
        {children}
      </div>
    ),
  }
})

jest.mock("../../contexts/Standalone", () => {
  const ReactActual = jest.requireActual<typeof import("react")>("react")

  return {
    __esModule: true,
    default: ReactActual.createContext(null),
  }
})

const theme = {
  backgroundLighter: "#333",
  backgroundSubtleDark: "#111",
  foreground: "#aaa",
  foregroundDark: "#888",
}

const connections = {
  ios: {
    id: 1,
    clientId: "ios-client",
    platform: "ios" as const,
    commands: [],
    connected: true,
  },
  android: {
    id: 2,
    clientId: "android-client",
    platform: "android" as const,
    commands: [],
    connected: true,
  },
}

const commands: CustomCommand[] = [
  {
    clientId: connections.ios.clientId,
    id: "ios-command",
    command: "reload-ios",
    title: "Reload iOS",
    description: "Reload the selected iOS app",
  },
  {
    clientId: connections.android.clientId,
    id: "android-command",
    command: "clear-android-cache",
    title: "Clear Android Cache",
    description: "Only available on the Android app",
  },
]

interface PageProps {
  customCommands?: CustomCommand[]
  selectedClientId: keyof typeof connections
  sendCustomCommand?: jest.Mock
}

function page({
  customCommands = commands,
  selectedClientId,
  sendCustomCommand = jest.fn(),
}: PageProps) {
  return (
    <ThemeProvider theme={theme}>
      <StandaloneContext.Provider
        value={{
          serverStatus: "started",
          connections: Object.values(connections),
          selectedConnection: connections[selectedClientId],
          selectConnection: jest.fn(),
          mcpStatus: "stopped",
          mcpPort: null,
          toggleMcp: jest.fn(),
          mcpRedactionEnforced: true,
          openMcpSettings: jest.fn(),
          closeMcpSettings: jest.fn(),
          mcpSettingsOpen: false,
          updateMcpRedactionConfig: jest.fn(),
          mcpRedactionConfig: {
            defaults: {
              sensitiveKeys: [],
              statePathPatterns: [],
              valuePatterns: [],
            },
            allowClientDisable: false,
            allowClientRemoveRules: false,
          },
        }}
      >
        <CustomCommandsContext.Provider value={{ customCommands, sendCustomCommand }}>
          <CustomCommands />
        </CustomCommandsContext.Provider>
      </StandaloneContext.Provider>
    </ThemeProvider>
  )
}

describe("CustomCommands", () => {
  it("shows and sends only commands from the selected connection", () => {
    const sendCustomCommand = jest.fn()

    render(page({ selectedClientId: "ios", sendCustomCommand }))

    expect(screen.getByText("Reload iOS")).toBeTruthy()
    expect(screen.queryByText("Clear Android Cache")).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Send Command" }))

    expect(sendCustomCommand).toHaveBeenCalledWith("reload-ios", {})
  })

  it("updates the command list when the selected connection changes", () => {
    const view = render(page({ selectedClientId: "ios" }))

    expect(screen.getByText("Reload iOS")).toBeTruthy()
    expect(screen.queryByText("Clear Android Cache")).toBeNull()

    view.rerender(page({ selectedClientId: "android" }))

    expect(screen.queryByText("Reload iOS")).toBeNull()
    expect(screen.getByText("Clear Android Cache")).toBeTruthy()
  })

  it("shows the empty state when only another connection has commands", () => {
    render(page({ selectedClientId: "android", customCommands: [commands[0]] }))

    expect(screen.getByText("No Custom Commands")).toBeTruthy()
    expect(screen.queryByText("Reload iOS")).toBeNull()
  })

  it("does not reveal another connection's commands through search", () => {
    render(page({ selectedClientId: "ios" }))

    fireEvent.click(screen.getByRole("button", { name: "Search" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "android" } })

    expect(screen.queryByText("Clear Android Cache")).toBeNull()
    expect(screen.queryByText("Reload iOS")).toBeNull()
  })

  it("keeps single-connection search results working", () => {
    render(page({ selectedClientId: "ios", customCommands: [commands[0]] }))

    fireEvent.click(screen.getByRole("button", { name: "Search" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "reload" } })

    expect(screen.getByText("Reload iOS")).toBeTruthy()
    expect(screen.queryByText("No Custom Commands")).toBeNull()
  })

  it("masks sensitive args and sends their values", () => {
    const sendCustomCommand = jest.fn()
    const customCommands: CustomCommand[] = [
      {
        clientId: connections.ios.clientId,
        id: "token-command",
        command: "set-token",
        args: [{ name: "token", placeholder: "Paste a token", sensitive: true }, { name: "label" }],
      },
    ]

    render(page({ selectedClientId: "ios", customCommands, sendCustomCommand }))

    const token = screen.getByPlaceholderText("Paste a token")
    expect(token.getAttribute("type")).toBe("password")
    expect(screen.getByPlaceholderText("label").getAttribute("type")).toBe("text")

    fireEvent.change(token, { target: { value: "abc123" } })
    fireEvent.click(screen.getByText("Send Command"))

    expect(sendCustomCommand).toHaveBeenCalledWith("set-token", { token: "abc123", label: "" })
  })
})
