import React from "react"
import styled from "styled-components"
import makeTable, { RowContainer, KeyContainer, ValueContainer } from "../../utils/makeTable"
import isShallow from "../../utils/isShallow"
import TreeView, { type GetNodeProps } from "../TreeView"

const NullContainer = styled.div`
  color: ${(props) => props.theme.tag};
`
const UndefinedContainer = styled.div`
  color: ${(props) => props.theme.tag};
`
const StringContainer = styled.div`
  color: ${(props) => props.theme.foreground};
  user-select: text;
  cursor: text;
`
const StringLineSpan = styled.span``

interface Props {
  // value: object | string | number | boolean | null | undefined
  value: any
  treeLevel?: number
  copyToClipboard?: (text: string) => void
  getNodeProps?: GetNodeProps
}

export default function ContentView({ value, treeLevel, copyToClipboard, getNodeProps }: Props) {
  const rootProps = getNodeProps?.([], value)
  if (value === null) return <NullContainer {...rootProps}>null</NullContainer>
  if (value === undefined) return <UndefinedContainer {...rootProps}>undefined</UndefinedContainer>

  let checkValue
  try {
    checkValue = JSON.parse(value)
  } catch {
    checkValue = value
  }

  if (typeof checkValue === "string") {
    return (
      <StringContainer {...rootProps}>
        {value
          .trim()
          .split("\\n")
          .map((part, idx) => (
            <StringLineSpan key={`span-${idx}`}>
              {part}
              <br />
            </StringLineSpan>
          ))}
      </StringContainer>
    )
  }

  if (checkValue !== null && typeof checkValue === "object") {
    const childNodeProps = typeof value === "string" ? undefined : getNodeProps
    const content = isShallow(checkValue) ? (
      makeTable(checkValue, childNodeProps)
    ) : (
      <TreeView
        value={checkValue}
        level={treeLevel}
        copyToClipboard={copyToClipboard}
        getNodeProps={childNodeProps}
      />
    )
    return getNodeProps && !childNodeProps ? <div {...rootProps}>{content}</div> : content
  }

  return <StringContainer {...rootProps}>{String(checkValue)}</StringContainer>
}

export const makeTableWithContentView = (obj: unknown) => {
  const input = obj !== null && typeof obj === "object" ? obj : {}
  const keys = Object.keys(input) ?? []

  return (
    <div>
      {keys.map((key) => {
        const value = input[key]

        return (
          <RowContainer key={key}>
            <KeyContainer>{key}</KeyContainer>
            <ValueContainer $value={value}>
              <ContentView value={value} />
            </ValueContainer>
          </RowContainer>
        )
      })}
    </div>
  )
}
