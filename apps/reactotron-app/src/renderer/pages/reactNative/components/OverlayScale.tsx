import React from "react"

import { OverlayChoices } from "./OverlayButton"

interface OverlayScaleProps {
  scale?: number
  onChange: (scale: number) => void
}

export function OverlayScale(props: OverlayScaleProps) {
  const { scale, onChange } = props

  return (
    <OverlayChoices
      title="Scale"
      value={scale}
      choices={[
        ["1/3", 0.33],
        ["1/2", 0.5],
        ["1", 1],
        ["2", 2],
        ["3", 3],
      ]}
      onChange={onChange}
    />
  )
}
