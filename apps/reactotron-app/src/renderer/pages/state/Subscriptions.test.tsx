import React, { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { ThemeProvider } from "styled-components"
import { CommandType, type Command } from "reactotron-core-contract"
import { ReactotronContext, StateContext } from "reactotron-core-ui"

import Subscriptions from "./Subscriptions"

jest.mock("reactotron-core-contract", () => ({
  CommandType: { StateValuesChange: "state.values.change" },
}))

jest.mock("reactotron-core-ui", () => {
  const React = require("react")
  return {
    ReactotronContext: React.createContext(null),
    StateContext: React.createContext(null),
    ContentView: ({ value }) => <span>{String(value)}</span>,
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
}: {
  initialSubscriptions?: string[]
  receivedCommands?: typeof commands
}) {
  const [subscriptions, setSubscriptions] = useState(initialSubscriptions)

  return (
    <ThemeProvider theme={{ line: "", tag: "", foreground: "" }}>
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
    </ThemeProvider>
  )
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
