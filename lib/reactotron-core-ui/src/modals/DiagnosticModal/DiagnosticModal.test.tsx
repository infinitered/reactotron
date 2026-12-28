import React, { useState } from "react"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { ThemeProvider } from "styled-components"

import { setModalAppElement } from "../../components/Modal"
import { themes } from "../../themes"
import DiagnosticModal from "./index"

let appElement: HTMLDivElement

beforeEach(() => {
  appElement = document.body.appendChild(document.createElement("div"))
  setModalAppElement(appElement)
})

it("reloads once when the reload button is clicked or activated with Enter", () => {
  const onRefresh = jest.fn()
  render(
    <ThemeProvider theme={themes.dark}>
      <DiagnosticModal
        isOpen
        onClose={jest.fn()}
        port={9091}
        serverStatusText="Port 9091 unavailable"
        onRefresh={onRefresh}
      />
    </ThemeProvider>,
    { container: appElement }
  )

  const reloadButton = screen.getByRole("button", { name: "Reload Reactotron" })
  fireEvent.click(reloadButton)
  expect(onRefresh).toHaveBeenCalledTimes(1)

  reloadButton.focus()
  expect(fireEvent.keyDown(reloadButton, { key: "Enter" })).toBe(false)
  expect(onRefresh).toHaveBeenCalledTimes(2)
})

it("exposes the dialog while hiding the app and restores focus on close", () => {
  function App() {
    const [isOpen, setIsOpen] = useState(false)

    return (
      <ThemeProvider theme={themes.dark}>
        <button type="button" onClick={() => setIsOpen(true)}>
          Open Diagnostics
        </button>
        <DiagnosticModal
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          port={9091}
          serverStatusText="Running"
          onRefresh={jest.fn()}
        />
      </ThemeProvider>
    )
  }

  render(<App />, { container: appElement })
  const opener = screen.getByRole("button", { name: "Open Diagnostics" })
  opener.focus()
  fireEvent.click(opener)

  const dialog = screen.getByRole("dialog", { name: "Diagnostics" })
  expect(within(dialog).getByRole("button", { name: "Reload Reactotron" })).toBeTruthy()
  expect(appElement.getAttribute("aria-hidden")).toBe("true")
  expect(screen.queryByRole("button", { name: "Open Diagnostics" })).toBeNull()

  fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" })
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(appElement.hasAttribute("aria-hidden")).toBe(false)
  expect(document.activeElement).toBe(opener)
})
