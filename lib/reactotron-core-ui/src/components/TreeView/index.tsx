import React from "react"
import { JSONTree } from "react-json-tree"
import styled from "styled-components"

import useColorScheme from "../../hooks/useColorScheme"
import { getTreeTheme, themes } from "../../themes"

const MutedContainer = styled.span`
  color: ${(props) => props.theme.highlight};
  display: inline-flex;
`

const ButtonCopy = styled.button`
  margin-left: 6px;
  padding: 0 6px;
  font-size: 10px;
  border: none;
  border-radius: 3px;
  cursor: pointer;
  color: ${(props) => props.theme.background};
  background-color: ${(props) => props.theme.highlight};

  &:hover {
    opacity: 0.85;
  }
`

interface Props {
  // value: object
  value: any
  level?: number
  copyToClipboard?: (text: string) => void
}

export default function TreeView({ value, level = 1, copyToClipboard }: Props) {
  const colorScheme = useColorScheme()

  return (
    <JSONTree
      data={value}
      hideRoot
      shouldExpandNodeInitially={(keyName, data, minLevel) => minLevel <= level}
      theme={getTreeTheme(themes[colorScheme])}
      getItemString={(type, data, itemType, itemString) => {
        if (type === "Object") {
          const handleCopy = copyToClipboard
            ? (event: React.MouseEvent) => {
                event.stopPropagation()
                copyToClipboard(JSON.stringify(data, null, 2))
              }
            : undefined
          return (
            <MutedContainer>
              {itemType}
              {handleCopy && <ButtonCopy onClick={handleCopy}>Copy</ButtonCopy>}
            </MutedContainer>
          )
        }

        return (
          <MutedContainer>
            {itemType} {itemString}
          </MutedContainer>
        )
      }}
      valueRenderer={(transformed, untransformed) => {
        return <span>{`${untransformed || transformed}`}</span>
      }}
    />
  )
}
