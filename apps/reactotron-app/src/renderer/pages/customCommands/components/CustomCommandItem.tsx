import type { CustomCommand } from "reactotron-core-ui"
import React, { useState } from "react"
import styled from "styled-components"

const ButtonContainer = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  margin-bottom: 24px;
  color: ${(props) => props.theme.foreground};
`
const Title = styled.div`
  font-size: 24px;
  margin-bottom: 12px;
`
const Description = styled.div`
  margin-bottom: 12px;
`
const ArgsContainer = styled.div`
  margin-bottom: 24px;
`
const SendButton = styled.button.attrs({ type: "button" })`
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: ${(props) => props.theme.backgroundLighter};
  border: none;
  border-radius: 4px;
  font: inherit;
  width: 200px;
  min-height: 50px;
  margin-bottom: 24px;
  cursor: pointer;
  color: white;
  transition: background-color 0.25s ease-in-out;

  &:hover {
    background-color: #e73435;
  }
`
const ArgContainer = styled.div`
  &:not(:last-child) {
    margin-bottom: 12px;
  }
`
const ArgName = styled.div`
  margin-bottom: 8px;
`
const ArgInput = styled.input`
  padding: 10px 12px;
  outline: none;
  border-radius: 4px;
  width: 90%;
  border: none;
  font-size: 16px;
`

export default function CustomCommandItem({
  customCommand,
  sendCustomCommand,
}: {
  customCommand: CustomCommand
  sendCustomCommand: (command: string, args: Record<string, string>) => void
}) {
  const [argValues, setArgValues] = useState<Record<string, string>>(() =>
    Object.fromEntries((customCommand.args ?? []).map((arg) => [arg.name, ""]))
  )

  return (
    <ButtonContainer>
      <Title>{customCommand.title || customCommand.command}</Title>
      <Description>{customCommand.description || "No Description Provided"}</Description>
      {!!customCommand.args && customCommand.args.length > 0 && (
        <ArgsContainer>
          {customCommand.args.map((arg) => (
            <ArgContainer key={arg.name}>
              <ArgName>{arg.name}</ArgName>
              <ArgInput
                type={arg.sensitive ? "password" : "text"}
                placeholder={arg.placeholder ?? arg.name}
                value={argValues[arg.name]}
                onChange={(event) => {
                  const { value } = event.target
                  setArgValues((values) => ({ ...values, [arg.name]: value }))
                }}
              />
            </ArgContainer>
          ))}
        </ArgsContainer>
      )}
      <SendButton
        onClick={() => {
          sendCustomCommand(customCommand.command, argValues)
        }}
      >
        Send Command
      </SendButton>
    </ButtonContainer>
  )
}
