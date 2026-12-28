import React from "react"

import { OverlayChoices } from "./OverlayButton"

export type ResizeMode = "cover" | "stretch" | "contain"

interface OverlayResizeModeProps {
  resizeMode?: ResizeMode
  onChange: (resizeMode: ResizeMode) => void
}

export function OverlayResizeMode(props: OverlayResizeModeProps) {
  const { resizeMode, onChange } = props

  return (
    <OverlayChoices
      title="Resize Mode"
      value={resizeMode}
      choices={[
        ["Stretch", "stretch"],
        ["Cover", "cover"],
        ["Contain", "contain"],
      ]}
      onChange={onChange}
    />
  )
}
