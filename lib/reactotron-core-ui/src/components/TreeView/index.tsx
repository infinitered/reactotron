import React from "react"
import { JSONTree, type KeyPath, type StylingValue } from "react-json-tree"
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

export type GetNodeProps = (
  segments: string[],
  value: unknown
) => Pick<React.HTMLAttributes<HTMLElement>, "tabIndex" | "onContextMenu" | "onKeyDown">

interface Props {
  // value: object
  value: any
  level?: number
  copyToClipboard?: (text: string) => void
  getNodeProps?: GetNodeProps
}

export default function TreeView({ value, level = 1, copyToClipboard, getNodeProps }: Props) {
  const colorScheme = useColorScheme()
  const theme = getTreeTheme(themes[colorScheme])

  // react-json-tree passes leaf-first keys and spreads these props onto each row.
  function getRowProps(keyPath: KeyPath) {
    const segments = Array.from(keyPath, String).reverse()
    const nodeValue = segments.reduce((node, key) => node[key], value)
    return getNodeProps?.(segments, nodeValue)
  }

  const branch: StylingValue = (styling, keyPath: KeyPath) => ({
    ...styling,
    ...getRowProps(keyPath),
  })
  const leaf: StylingValue = (styling, _nodeType, keyPath: KeyPath) => branch(styling, keyPath)

  return (
    <JSONTree
      data={value}
      hideRoot
      shouldExpandNodeInitially={(keyName, data, minLevel) => minLevel <= level}
      theme={getNodeProps ? { ...theme, nestedNode: branch, value: leaf } : theme}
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
