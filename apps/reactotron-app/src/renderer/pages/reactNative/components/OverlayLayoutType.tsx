import React from "react"

import { OverlayChoices } from "./OverlayButton"

export enum Layout {
  Image = "Image",
  Screen = "Screen",
}

interface OverlayLayoutTypeProps {
  layoutType?: Layout
  onChange: (layoutType: Layout) => void
}

export function OverlayLayoutType(props: OverlayLayoutTypeProps) {
  const { layoutType, onChange } = props

  return (
    <OverlayChoices
      title="Layout"
      value={layoutType}
      choices={[
        ["Image", Layout.Image],
        ["Screen", Layout.Screen],
      ]}
      onChange={onChange}
    />
  )
}
