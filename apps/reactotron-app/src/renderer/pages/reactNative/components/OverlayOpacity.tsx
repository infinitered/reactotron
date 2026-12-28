import React from "react"

import { OverlayChoices } from "./OverlayButton"

interface OverlayOpacityProps {
  opacity?: number
  onChange: (opacity: number) => void
}

export function OverlayOpacity(props: OverlayOpacityProps) {
  const { opacity, onChange } = props

  return (
    <OverlayChoices
      title="Opacity"
      value={opacity}
      choices={[
        ["0", 0],
        ["0.1", 0.1],
        ["0.25", 0.25],
        ["0.5", 0.5],
        ["0.75", 0.75],
        ["0.9", 0.9],
        ["1", 1],
      ]}
      onChange={onChange}
    />
  )
}
