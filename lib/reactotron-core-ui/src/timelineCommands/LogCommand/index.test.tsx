import React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { ThemeProvider } from "styled-components"

import { themes } from "../../themes"
import LogCommand from "."

// stringify-object ships only ES modules, which this Jest setup does not transform.
jest.mock("stringify-object", () => jest.fn())

const fileLines = Array.from({ length: 10 }, (_, index) => `source ${index + 1}`)

async function renderExcerpt(source: string, lineNumber: number) {
  render(
    <ThemeProvider theme={themes.dark}>
      <LogCommand
        command={{
          connectionId: 1,
          date: new Date("2026-08-18T00:00:00.000Z"),
          deltaTime: 0,
          important: false,
          messageId: 1,
          payload: {
            level: "error",
            message: "Boom",
            stack: [
              { fileName: "/app/src/Home.js", functionName: "Home", lineNumber, columnNumber: 1 },
            ],
          },
          type: "log",
        }}
        readFile={() => Promise.resolve(source)}
      />
    </ThemeProvider>
  )
  fireEvent.click(screen.getByText("ERROR"))

  const fileName = await screen.findByText("app/src/Home.js")
  const [, ...rows] = Array.from(fileName.parentElement.children)
  return rows.map((row) => Array.from(row.children).map((cell) => cell.textContent))
}

describe("LogCommand source excerpt", () => {
  test.each([
    ["without a trailing newline", fileLines.join("\n")],
    ["with a trailing newline", `${fileLines.join("\n")}\n`],
  ])("shows an error on the last line of a file %s", async (_label, source) => {
    expect(await renderExcerpt(source, 10)).toEqual([
      ["7", "source 7"],
      ["8", "source 8"],
      ["9", "source 9"],
      ["10", "source 10"],
    ])
  })

  test("shows three lines on each side of an error in the middle of a file", async () => {
    const excerpt = await renderExcerpt(fileLines.join("\n"), 5)

    expect(excerpt.map(([lineNumber]) => lineNumber)).toEqual(["2", "3", "4", "5", "6", "7", "8"])
  })
})
