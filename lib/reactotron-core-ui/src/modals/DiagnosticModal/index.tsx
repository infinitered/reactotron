import React, { FunctionComponent, useEffect } from "react"
import styled from "styled-components"

import Modal, { Keystroke, KeystrokeContainer } from "../../components/Modal"

const Heading = styled.div`
  font-size: 18px;
  margin: 18px 0 10px;
  padding-bottom: 2px;
  border-bottom: 1px solid ${(props) => props.theme.highlight};
  color: ${(props) => props.theme.foregroundLight};
`

const Content = styled.div`
  margin-top: 10px;
  color: ${(props) => props.theme.string};
`

const ReloadButton = styled.button`
  margin-top: 18px;
  padding: 6px 12px;
  border: 1px solid ${(props) => props.theme.highlight};
  border-radius: 4px;
  background-color: ${(props) => props.theme.backgroundHighlight};
  color: ${(props) => props.theme.foregroundLight};
  font: inherit;
  cursor: pointer;
`

interface Props {
  isOpen: boolean
  onClose: () => void
  port: number
  serverStatusText: string
  onRefresh: () => void
}

const DiagnosticModal: FunctionComponent<Props> = ({
  isOpen,
  onClose,
  port,
  serverStatusText,
  onRefresh,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Enter" && !e.defaultPrevented) {
        e.preventDefault()
        onRefresh()
      }
    }

    window.addEventListener("keydown", onKeyDown)

    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [isOpen, onRefresh])

  return (
    <Modal
      title="Diagnostics"
      isOpen={isOpen}
      onClose={onClose}
      additionalKeystrokes={
        <KeystrokeContainer>
          <Keystroke>ENTER</Keystroke> Reload Reactotron
        </KeystrokeContainer>
      }
    >
      <Heading>Port</Heading>
      <Content>{port || "n/a"}</Content>

      <Heading>Server Status</Heading>
      <Content>{serverStatusText}</Content>

      <ReloadButton type="button" onClick={onRefresh}>
        Reload Reactotron
      </ReloadButton>
    </Modal>
  )
}

export default DiagnosticModal
