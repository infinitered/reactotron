import React, { useContext, useState } from "react"
import {
  ReactotronContext,
  ContentView,
  StateContext,
  Header,
  EmptyState,
} from "reactotron-core-ui"
import { CommandType, type Command } from "reactotron-core-contract"
import { MdDelete, MdAdd, MdDeleteSweep, MdNotificationsNone, MdImportExport } from "react-icons/md"
import styled from "styled-components"
import { getApplicationKeyMap } from "react-hotkeys"
import { ipcRenderer } from "electron"

import type { SubscriptionCopyMenuOptions } from "../../../main/menu"
import StandaloneContext from "../../contexts/Standalone"

// Move this out of this page. We are just hacking around this for now
import { KeybindKeys, getPlatformSequence } from "../help/components/Keybind"

const Container = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`

const SubscriptionsContainer = styled.div`
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
`

const SubscriptionContainer = styled.div`
  display: flex;
  padding: 15px 20px;
  justify-content: space-between;
  border-bottom: 1px solid ${(props) => props.theme.line};
`
const SubscriptionPath = styled.div`
  flex: 0.3;
  word-break: break-all;
  cursor: text;
  user-select: text;
  color: ${(props) => props.theme.tag};
`
const SubscriptionValue = styled.div`
  flex: 0.7;
  word-break: break-all;
  user-select: text;
`
const SubscriptionRemove = styled.div`
  cursor: pointer;
  padding-left: 10px;
  color: ${(props) => props.theme.foreground};
`

function hasReportedChild(
  changes: Command<"state.values.change">["payload"]["changes"],
  wildcardPrefix: string,
  path: string
) {
  const [key, ...segments] = path.slice(wildcardPrefix.length).split(".")
  let value: unknown = changes.find((change) => change.path === wildcardPrefix + key)?.value
  for (const segment of segments) {
    if (
      value === null ||
      typeof value !== "object" ||
      !Object.prototype.hasOwnProperty.call(value, segment)
    ) {
      return false
    }
    value = value[segment]
  }
  return true
}

function subscriptionCopyPath(prefix: string | null, segments: string[] = []) {
  if (prefix === null || segments.some((segment) => segment.includes("."))) return null
  if (!prefix && segments.length === 0) return "*"

  const path = [...(prefix ? [prefix] : []), ...segments].join(".")
  return !path || path.endsWith("*") || /[\r\n]/.test(path) ? null : path
}

function copyMenuProps(path: string | null, value: unknown) {
  function openMenu(event: React.SyntheticEvent, x: number, y: number) {
    event.preventDefault()
    event.stopPropagation()
    ipcRenderer.send("subscription-copy-menu", {
      path,
      value:
        value !== null && typeof value === "object"
          ? JSON.stringify(value, null, 2)
          : String(value),
      x,
      y,
    } satisfies SubscriptionCopyMenuOptions)
  }

  return {
    tabIndex: 0,
    onContextMenu: (event: React.MouseEvent) => openMenu(event, event.clientX, event.clientY),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return
      const { left, top } = event.currentTarget.getBoundingClientRect()
      openMenu(event, Math.round(left), Math.round(top))
    },
  }
}

function Subscriptions() {
  const { commands, openSubscriptionModal } = useContext(ReactotronContext)
  const { subscriptions, removeSubscription, clearSubscriptions } = useContext(StateContext)
  const { selectedConnection } = useContext(StandaloneContext)
  const [dismissed, setDismissed] = useState<{ command: Command | undefined; paths: string[] }>()

  // Get setup to show the right keybind!
  const subscriptionModalKeybind = getApplicationKeyMap().OpenSubscriptionModal
  const subscriptionModalSequence = subscriptionModalKeybind
    ? getPlatformSequence(subscriptionModalKeybind)
    : null

  const latestChange = commands.find(
    (command): command is Command<"state.values.change"> =>
      command.type === CommandType.StateValuesChange
  )
  const changes = latestChange?.payload.changes ?? []
  const dismissedPaths = dismissed && dismissed.command === latestChange ? dismissed.paths : []
  const subscriptionValues = changes.filter(({ path }) => !dismissedPaths.includes(path))
  const activeSubscriptions = selectedConnection?.subscribedPaths ?? subscriptions
  const wildcardPrefixes = activeSubscriptions
    .filter((path) => path.endsWith(".*"))
    .map((path) => path.slice(0, -1))
    .sort((a, b) => a.length - b.length)

  return (
    <Container>
      <Header
        isDraggable
        tabs={[
          {
            text: "Subscriptions",
            icon: MdNotificationsNone,
            isActive: true,
            // eslint-disable-next-line @typescript-eslint/no-empty-function
            onClick: () => {},
          },
          {
            text: "Snapshots",
            icon: MdImportExport,
            isActive: false,
            onClick: () => {
              // TODO: Couldn't get react-router-dom to do it for me so I forced it.
              window.location.hash = "#/state/snapshots"
            },
          },
        ]}
        actions={[
          {
            tip: "Add",
            icon: MdAdd,
            onClick: () => {
              openSubscriptionModal()
            },
          },
          {
            tip: "Clear",
            icon: MdDeleteSweep,
            onClick: () => {
              setDismissed({ command: latestChange, paths: changes.map(({ path }) => path) })
              clearSubscriptions()
            },
          },
        ]}
      />
      <SubscriptionsContainer>
        {subscriptionValues.length === 0 ? (
          <EmptyState icon={MdNotificationsNone} title="No Subscriptions">
            You can subscribe to state changes in your redux or mobx-state-tree store by pressing{" "}
            {subscriptionModalSequence && (
              <KeybindKeys
                keybind={subscriptionModalKeybind}
                sequence={subscriptionModalSequence}
                addWidth={false}
              />
            )}
          </EmptyState>
        ) : (
          subscriptionValues.map((subscription, index) => {
            const validSegments =
              Array.isArray(subscription.pathSegments) &&
              subscription.pathSegments.every((key) => typeof key === "string")
                ? subscription.pathSegments
                : null
            const rawPath =
              typeof subscription.path === "string"
                ? subscription.path
                : validSegments
                ? validSegments.join(".")
                : null
            const path = rawPath ?? ""
            const lastDot = path.lastIndexOf(".")
            const parentPath = lastDot === -1 ? null : path.slice(0, lastDot)
            const wildcardForParent = parentPath === null ? null : `${parentPath}.*`
            // Wildcard results flatten the matched child key into the reported path.
            const broadWildcard =
              !subscription.pathSegments &&
              wildcardPrefixes.find(
                (prefix) => path.startsWith(prefix) && path.indexOf(".", prefix.length) !== -1
              )
            const parentIsString =
              !subscription.pathSegments &&
              parentPath !== null &&
              wildcardForParent !== null &&
              activeSubscriptions.includes(wildcardForParent) &&
              !activeSubscriptions.includes(path) &&
              changes.some(
                (change) => change.path === parentPath && typeof change.value === "string"
              )
            const ambiguousPrefix =
              (broadWildcard &&
                (changes.some((change) => change !== subscription && change.path === path) ||
                  (!activeSubscriptions.includes(path) &&
                    !(
                      wildcardForParent !== null &&
                      activeSubscriptions.includes(wildcardForParent) &&
                      hasReportedChild(changes, broadWildcard, path)
                    )))) ||
              parentIsString
            const hasInvalidSegment =
              Array.isArray(subscription.pathSegments) &&
              subscription.pathSegments.some((key) => typeof key !== "string" || key.includes("."))
            const prefix =
              rawPath === null ||
              subscription.isAddressable === false ||
              ambiguousPrefix ||
              hasInvalidSegment
                ? null
                : path
            const wrapped = typeof subscription.value === "object"
            const value = wrapped ? { value: subscription.value } : subscription.value

            return (
              <SubscriptionContainer key={`subscription-${path}-${index}`}>
                <SubscriptionPath
                  aria-label={rawPath === "" ? "Whole store" : undefined}
                  {...copyMenuProps(subscriptionCopyPath(prefix), subscription.value)}
                >
                  {path}
                </SubscriptionPath>
                <SubscriptionValue>
                  <ContentView
                    value={value}
                    getNodeProps={(displaySegments, nodeValue) => {
                      const segments = wrapped ? displaySegments.slice(1) : displaySegments
                      const synthetic =
                        Array.isArray(subscription.iterablePaths) &&
                        subscription.iterablePaths.some(
                          (root) =>
                            Array.isArray(root) &&
                            segments.length > root.length &&
                            root.every((key, i) => typeof key === "string" && segments[i] === key)
                        )
                      return copyMenuProps(
                        synthetic ? null : subscriptionCopyPath(prefix, segments),
                        nodeValue
                      )
                    }}
                  />
                </SubscriptionValue>
                <SubscriptionRemove>
                  <MdDelete
                    size={24}
                    onClick={() => {
                      if (rawPath === null || !subscriptions.includes(rawPath)) return

                      setDismissed({
                        command: latestChange,
                        paths: [...dismissedPaths, subscription.path],
                      })
                      removeSubscription(rawPath)
                    }}
                  />
                </SubscriptionRemove>
              </SubscriptionContainer>
            )
          })
        )}
      </SubscriptionsContainer>
    </Container>
  )
}

export default Subscriptions
