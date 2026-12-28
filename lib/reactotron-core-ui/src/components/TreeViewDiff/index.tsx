import React, { ReactElement, type ReactNode } from "react"
import { JSONTree, type ValueRenderer } from "react-json-tree"
import styled from "styled-components"

import useColorScheme from "../../hooks/useColorScheme"
import { getTreeTheme, themes } from "../../themes"
import type { Difference } from "reactotron-core-contract"

const RemovedValue = styled.span`
  color: ${(props) => props.theme.delete};
  text-decoration: line-through;
  margin-right: 4px;
`
const NewValue = styled.span`
  color: ${(props) => props.theme.string};
`

interface Props {
  value?: Difference[]
  level?: number
}

export default function TreeViewDiff({ value, level = 1 }: Props): ReactElement | null {
  const colorScheme = useColorScheme()
  if (value == null || value.length === 0) return null

  const mappedValues: Record<string, ReactNode> = value.reduce((acc, diff) => {
    if (diff.type === "CHANGE") {
      acc[diff.path.join(".")] = (
        <span>
          <RemovedValue>{JSON.stringify(diff.oldValue)}</RemovedValue>
          <NewValue>{JSON.stringify(diff.value)}</NewValue>
        </span>
      )
      return acc
    }
    if (diff.type === "CREATE") {
      acc[diff.path.join(".")] = <NewValue>{JSON.stringify(diff.value)}</NewValue>

      return acc
    }
    if (diff.type === "REMOVE") {
      acc[diff.path.join(".")] = <RemovedValue>{JSON.stringify(diff.oldValue)}</RemovedValue>
      return acc
    }
    return acc
  }, {})

  const treeData: Record<string, string> = value.reduce((acc, diff) => {
    acc[diff.path.join(".")] = diff.path.join(".")
    return acc
  }, {})

  const valueRenderer: ValueRenderer = (_, untransformed) => {
    const mappedValue = mappedValues[untransformed as string]
    return mappedValue
  }

  return (
    <JSONTree
      data={treeData}
      hideRoot
      shouldExpandNodeInitially={(_keyName, _data, minLevel) => minLevel <= level}
      theme={getTreeTheme(themes[colorScheme])}
      valueRenderer={valueRenderer}
    />
  )
}
