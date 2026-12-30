import React, { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { ThemeProvider } from "styled-components"
import { CommandType, type Command } from "reactotron-core-contract"
import { ReactotronContext, StateContext } from "reactotron-core-ui"
import { ipcRenderer } from "electron"

import StandaloneContext from "../../contexts/Standalone"
import Subscriptions from "./Subscriptions"

jest.mock("../../contexts/Standalone", () => {
  const React = require("react")
  return {
    __esModule: true,
    default: React.createContext({ selectedConnection: null }),
  }
})

jest.mock("electron", () => ({ ipcRenderer: { send: jest.fn() } }))

// stringify-object ships only ES modules, which this Jest setup does not transform.
jest.mock("stringify-object", () => jest.fn())

jest.mock("reactotron-core-ui", () => {
  const React = require("react")
  return {
    ReactotronContext: React.createContext(null),
    StateContext: React.createContext(null),
    ContentView: jest.requireActual("reactotron-core-ui").ContentView,
    Header: ({ actions }) => (
      <div>
        {actions.map(({ tip, onClick }) => (
          <button key={tip} onClick={onClick}>
            {tip}
          </button>
        ))}
      </div>
    ),
    EmptyState: ({ title }) => <div>{title}</div>,
  }
})

beforeEach(() => jest.clearAllMocks())

jest.mock("react-hotkeys", () => ({ getApplicationKeyMap: () => ({}) }))
jest.mock("../help/components/Keybind", () => ({
  KeybindKeys: () => null,
  getPlatformSequence: () => null,
}))

const commands: Pick<Command<"state.values.change">, "type" | "payload">[] = [
  {
    type: CommandType.StateValuesChange,
    payload: {
      changes: [
        { path: "missing", value: undefined },
        { path: "present", value: 42 },
      ],
    },
  },
]

function TestSubscriptions({
  initialSubscriptions = ["missing", "present"],
  receivedCommands = commands,
  selectedConnection = null,
}: {
  initialSubscriptions?: string[]
  receivedCommands?: typeof commands
  selectedConnection?: { subscribedPaths?: string[] } | null
}) {
  const [subscriptions, setSubscriptions] = useState(initialSubscriptions)

  return (
    <ThemeProvider theme={{ line: "", tag: "", foreground: "" }}>
      <StandaloneContext.Provider
        value={
          {
            selectedConnection,
          } as unknown as React.ContextType<typeof StandaloneContext>
        }
      >
        <ReactotronContext.Provider
          value={
            {
              commands: receivedCommands,
              openSubscriptionModal: jest.fn(),
            } as unknown as React.ContextType<typeof ReactotronContext>
          }
        >
          <StateContext.Provider
            value={
              {
                subscriptions,
                removeSubscription: (path: string) =>
                  setSubscriptions((paths) => paths.filter((p) => p !== path)),
                clearSubscriptions: () => setSubscriptions([]),
              } as React.ContextType<typeof StateContext>
            }
          >
            <Subscriptions />
          </StateContext.Provider>
        </ReactotronContext.Provider>
      </StandaloneContext.Provider>
    </ThemeProvider>
  )
}

function renderChanges(
  changes: Command<"state.values.change">["payload"]["changes"],
  subscriptions: string[]
) {
  return render(
    <TestSubscriptions
      initialSubscriptions={subscriptions}
      receivedCommands={[{ type: CommandType.StateValuesChange, payload: { changes } }]}
    />
  )
}

function renderChange(path: string, value: unknown, subscriptions = [path]) {
  return renderChanges([{ path, value }], subscriptions)
}

it("removes an undefined subscription without waiting for another client update", () => {
  render(<TestSubscriptions />)

  expect(screen.getByText("missing")).toBeTruthy()
  fireEvent.click(screen.getByText("missing").parentElement.querySelector("svg"))

  expect(screen.queryByText("missing")).toBeNull()
  expect(screen.getByText("present")).toBeTruthy()
})

it("clears subscription rows without waiting for another client update", () => {
  render(<TestSubscriptions />)

  fireEvent.click(screen.getByText("Clear"))

  expect(screen.getByText("No Subscriptions")).toBeTruthy()
})

it.each([
  { subscriptions: ["repo.*"], path: "repo.name", value: "Reactotron" },
  { subscriptions: ["*"], path: "", value: "root state" },
  { subscriptions: [], path: "repo.name", value: "MCP subscription" },
])("shows client values for $value", ({ subscriptions, path, value }) => {
  render(
    <TestSubscriptions
      initialSubscriptions={subscriptions}
      receivedCommands={[
        { type: CommandType.StateValuesChange, payload: { changes: [{ path, value }] } },
      ]}
    />
  )

  expect(screen.getByText(value)).toBeTruthy()
})

it("shows fresh subscription values after clearing the previous rows", () => {
  const { rerender } = render(<TestSubscriptions />)
  fireEvent.click(screen.getByText("Clear"))
  expect(screen.getByText("No Subscriptions")).toBeTruthy()

  rerender(
    <TestSubscriptions
      receivedCommands={[
        {
          type: CommandType.StateValuesChange,
          payload: { changes: [{ path: "present", value: 43 }] },
        },
        ...commands,
      ]}
    />
  )

  expect(screen.getByText("43")).toBeTruthy()
})

it("offers the concrete subscription path and value from its header", () => {
  renderChange("repo.name", " Reactotron\n", ["repo.*"])

  fireEvent.contextMenu(screen.getByText("repo.name"))

  expect(ipcRenderer.send).toHaveBeenCalledWith("subscription-copy-menu", {
    path: "repo.name",
    value: " Reactotron\n",
    x: 0,
    y: 0,
  })
})

it("targets a nested array entry without including the display wrapper in its path", () => {
  renderChange("cart", { value: [{ name: "Coffee" }] })

  fireEvent.click(screen.getAllByText("value:")[1])
  fireEvent.click(screen.getByText("0:"))
  fireEvent.contextMenu(screen.getByText("name:"), { clientX: 12, clientY: 34 })

  expect(ipcRenderer.send).toHaveBeenCalledTimes(1)
  expect(ipcRenderer.send).toHaveBeenCalledWith("subscription-copy-menu", {
    path: "cart.value.0.name",
    value: "Coffee",
    x: 12,
    y: 34,
  })
})

it("uses the whole-store wildcard on the header and real keys on child nodes", () => {
  renderChange("", { count: 0 }, ["*"])

  const header = screen.getByLabelText("Whole store")
  header.focus()
  expect(document.activeElement).toBe(header)
  fireEvent.keyDown(header, { key: "F10", shiftKey: true })
  expect(ipcRenderer.send).toHaveBeenLastCalledWith("subscription-copy-menu", {
    path: "*",
    value: '{\n  "count": 0\n}',
    x: 0,
    y: 0,
  })

  const row = screen.getByText("count:").closest("li")
  row.focus()
  expect(document.activeElement).toBe(row)
  fireEvent.keyDown(row, { key: "ContextMenu" })
  expect(ipcRenderer.send).toHaveBeenCalledTimes(2)
  expect(ipcRenderer.send).toHaveBeenLastCalledWith("subscription-copy-menu", {
    path: "count",
    value: "0",
    x: 0,
    y: 0,
  })
})

it("keeps Copy Value available on a literal-dot property and its descendant", () => {
  renderChange("cart", { "items.list": [false] })

  const branch = screen.getByText("items.list:")
  fireEvent.contextMenu(branch)
  expect(ipcRenderer.send).toHaveBeenLastCalledWith("subscription-copy-menu", {
    path: null,
    value: "[\n  false\n]",
    x: 0,
    y: 0,
  })

  fireEvent.click(branch)
  fireEvent.contextMenu(screen.getByText("false"))
  expect(ipcRenderer.send).toHaveBeenCalledTimes(2)
  expect(ipcRenderer.send).toHaveBeenLastCalledWith("subscription-copy-menu", {
    path: null,
    value: "false",
    x: 0,
    y: 0,
  })
})

it("disables Copy Path for a literal-dot key returned by a wildcard subscription", () => {
  renderChange("repo.release.name", "Reactotron", ["repo.*"])

  fireEvent.contextMenu(screen.getByText("repo.release.name"))

  expect(ipcRenderer.send).toHaveBeenCalledWith("subscription-copy-menu", {
    path: null,
    value: "Reactotron",
    x: 0,
    y: 0,
  })
})

it("offers the path for a direct subscription alongside a broader wildcard", () => {
  renderChange("repo.release.name", "Reactotron", ["repo.*", "repo.release.name"])

  fireEvent.contextMenu(screen.getByText("repo.release.name"))

  expect(ipcRenderer.send).toHaveBeenCalledWith("subscription-copy-menu", {
    path: "repo.release.name",
    value: "Reactotron",
    x: 0,
    y: 0,
  })
})

it.each([
  { changes: [{ path: "repo.release", value: { name: "Reactotron" } }], path: "repo.release.name" },
  { changes: [{ path: "repo.release", value: { channel: "stable" } }], path: null },
])("checks nested wildcard results against the parent state ($path)", ({ changes, path }) => {
  render(
    <TestSubscriptions
      initialSubscriptions={["repo.*", "repo.release.*"]}
      receivedCommands={[
        {
          type: CommandType.StateValuesChange,
          payload: { changes: [...changes, { path: "repo.release.name", value: "Reactotron" }] },
        },
      ]}
    />
  )

  fireEvent.contextMenu(screen.getByText("repo.release.name"))
  expect(ipcRenderer.send).toHaveBeenCalledWith("subscription-copy-menu", {
    path,
    value: "Reactotron",
    x: 0,
    y: 0,
  })
})

it("keeps duplicate legacy rows ambiguous when pathSegments is absent (including Set + literal-dot key)", () => {
  render(
    <TestSubscriptions
      initialSubscriptions={["repo.*", "repo.release.*", "repo.release.0"]}
      receivedCommands={[
        {
          type: CommandType.StateValuesChange,
          payload: {
            changes: [
              { path: "repo.release", value: ["value"] },
              { path: "repo.release.0", value: "literal" },
              { path: "repo.release.0", value: undefined },
            ],
          },
        },
      ]}
    />
  )

  const rows = screen.getAllByText("repo.release.0")
  expect(rows).toHaveLength(2)
  expectCopy(rows[0], null, "literal")
  expectCopy(rows[1], null, "undefined")
})

it("handles malformed non-string pathSegments without crashing and disables Copy Path", () => {
  renderChanges(
    [
      {
        path: "cache.~~~ null ~~~",
        pathSegments: ["cache", null as unknown as string],
        value: 1,
      },
    ],
    ["cache.*"]
  )
  expectCopy(screen.getByText("cache.~~~ null ~~~"), null, "1")
})

it("disables Copy Path while keeping Copy Value when isAddressable is false", () => {
  renderChanges(
    [
      {
        path: "repo.release.0",
        pathSegments: ["repo", "release", "0"],
        value: "h",
        isAddressable: false,
      },
    ],
    ["repo.*", "repo.release.*"]
  )
  expectCopy(screen.getByText("repo.release.0"), null, "h")
})

it("recovers a top-level sentinel key from pathSegments when wire repair decodes path to null", () => {
  renderChanges(
    [
      {
        path: null as unknown as string,
        pathSegments: ["~~~ null ~~~"],
        value: 1,
      },
    ],
    ["~~~ null ~~~"]
  )

  expectCopy(screen.getByText("~~~ null ~~~"), "~~~ null ~~~", "1")
})

it("renders a legacy row with a non-string path without crashing and keeps Copy Value", () => {
  renderChanges([{ path: null as unknown as string, value: 42 }], ["~~~ null ~~~"])

  expectCopy(screen.getByText("42"), null, "42")
})

it("disables Copy Path for legacy string wildcard characters when the parent string is reported", () => {
  renderChanges(
    [
      { path: "repo.label", value: "hi" },
      { path: "repo.label.0", value: "h" },
    ],
    ["repo.*", "repo.label.*"]
  )

  expectCopy(screen.getByText("repo.label.0"), null, "h")
})

it("uses connection subscribedPaths from StandaloneContext to disable Copy Path on MCP wildcard literal-dot keys", () => {
  render(
    <TestSubscriptions
      initialSubscriptions={[]}
      selectedConnection={{ subscribedPaths: ["cache.*"] }}
      receivedCommands={[
        {
          type: CommandType.StateValuesChange,
          payload: {
            changes: [
              { path: "cache.example.com", value: "cached" },
              { path: "cache.status", value: "ok" },
            ],
          },
        },
      ]}
    />
  )

  fireEvent.contextMenu(screen.getByText("cache.example.com"))
  expect(ipcRenderer.send).toHaveBeenLastCalledWith("subscription-copy-menu", {
    path: null,
    value: "cached",
    x: 0,
    y: 0,
  })

  fireEvent.contextMenu(screen.getByText("cache.status"))
  expect(ipcRenderer.send).toHaveBeenLastCalledWith("subscription-copy-menu", {
    path: "cache.status",
    value: "ok",
    x: 0,
    y: 0,
  })
})

it("copies a JSON string verbatim when invoked from its preview", () => {
  const { container } = renderChange("response", ' {"status":200}\n')

  expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(2)
  fireEvent.contextMenu(screen.getByText("status"))
  expect(ipcRenderer.send).toHaveBeenCalledWith("subscription-copy-menu", {
    path: "response",
    value: ' {"status":200}\n',
    x: 0,
    y: 0,
  })
})

it.each([
  { value: null, label: "null", text: "null" },
  { value: undefined, label: "undefined", text: "undefined" },
  { value: false, label: "false", text: "false" },
  { value: "", label: "field", text: "" },
])("offers the literal copy text for $text", ({ value, label, text }) => {
  renderChange("field", value)

  fireEvent.contextMenu(screen.getByText(label))
  expect(ipcRenderer.send).toHaveBeenCalledWith("subscription-copy-menu", {
    path: "field",
    value: text,
    x: 0,
    y: 0,
  })
})

function expectCopy(target: HTMLElement, path: string | null, value: string) {
  fireEvent.contextMenu(target)
  expect(ipcRenderer.send).toHaveBeenLastCalledWith("subscription-copy-menu", {
    path,
    value,
    x: 0,
    y: 0,
  })
}

it("rejects a dotted wildcard key even when only MCP subscribed", () => {
  renderChanges(
    [{ path: "cache.example.com", pathSegments: ["cache", "example.com"], value: { status: 200 } }],
    []
  )
  expectCopy(screen.getByText("cache.example.com"), null, JSON.stringify({ status: 200 }, null, 2))
  expectCopy(screen.getByText("status:"), null, "200")
})

it("distinguishes a dotted key from both valid rows with the same label", () => {
  const path = "repo.release.name"
  const valid = { path, pathSegments: ["repo", "release", "name"], value: "Reactotron" }
  renderChanges(
    [
      { path: "repo.release", pathSegments: ["repo", "release"], value: { name: "Reactotron" } },
      { path, pathSegments: ["repo", "release.name"], value: "literal" },
      valid,
      { ...valid },
    ],
    ["repo.*", "repo.release.*", path]
  )
  const rows = screen.getAllByText(path)
  expectCopy(rows[0], null, "literal")
  expectCopy(rows[1], path, "Reactotron")
  expectCopy(rows[2], path, "Reactotron")
})

it("allows copying a Set and real array indexes but excludes synthetic indexes", () => {
  renderChanges(
    [
      {
        path: "cart",
        value: { selected: ["coffee"], items: ["tea"] },
        iterablePaths: [["selected"]],
      },
    ],
    ["cart"]
  )
  const selected = screen.getByText("selected:")
  expectCopy(selected, "cart.selected", JSON.stringify(["coffee"], null, 2))
  fireEvent.click(selected)
  fireEvent.click(screen.getByText("items:"))
  const indexes = screen.getAllByText("0:")
  expectCopy(indexes[0], null, "coffee")
  expectCopy(indexes[1], "cart.items.0", "tea")
})
