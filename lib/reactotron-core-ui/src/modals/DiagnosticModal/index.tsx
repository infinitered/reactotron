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
      if (e.key === "Enter") {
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
          <Keystroke>ENTER</Keystroke> Refresh Connection
        </KeystrokeContainer>
      }
    >
      <Heading>Port</Heading>
      <Content>{port || "n/a"}</Content>

      <Heading>Server Status</Heading>
      <Content>{serverStatusText}</Content>
    </Modal>
  )
}

export default DiagnosticModal
