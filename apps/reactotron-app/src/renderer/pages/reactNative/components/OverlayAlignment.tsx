import React from "react"

import { OverlayAlignmentButton } from "./OverlayAlignmentButton"
import { Container, Row, Title } from "./Shared"

export type JustifyContent =
  | "flex-start"
  | "flex-end"
  | "center"
  | "space-between"
  | "space-around"
  | "space-evenly"
export type AlignItems = "flex-start" | "flex-end" | "center" | "stretch" | "baseline"

interface OverlayAlignmentProps {
  selectedJustifyContent?: JustifyContent
  selectedAlignItems?: AlignItems
  onChange: (justifyContent: JustifyContent, alignItems: AlignItems) => void
}

const positions = ["flex-start", "center", "flex-end"] as const

export function OverlayAlignment({
  selectedJustifyContent,
  selectedAlignItems,
  onChange,
}: OverlayAlignmentProps) {
  return (
    // a 3x3 grid of 32px square buttons using styled-components
    <div>
      <Title>Alignment</Title>
      <Container>
        {positions.map((justifyContent) => (
          <Row key={justifyContent}>
            {positions.map((alignItems) => (
              <OverlayAlignmentButton
                key={alignItems}
                justifyContent={justifyContent}
                alignItems={alignItems}
                selectedJustifyContent={selectedJustifyContent}
                selectedAlignItems={selectedAlignItems}
                onClick={onChange}
              />
            ))}
          </Row>
        ))}
      </Container>
    </div>
  )
}
