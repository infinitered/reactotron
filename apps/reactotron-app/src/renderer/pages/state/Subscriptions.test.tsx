import React, { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { ThemeProvider } from "styled-components"
import { CommandType } from "reactotron-core-contract"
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

const commands = [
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

function TestSubscriptions() {
  const [subscriptions, setSubscriptions] = useState(["missing", "present"])

  return (
    <ThemeProvider theme={{ line: "", tag: "", foreground: "" }}>
      <ReactotronContext.Provider
        value={{ commands, openSubscriptionModal: jest.fn() } as unknown as React.ContextType<
          typeof ReactotronContext
        >}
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
