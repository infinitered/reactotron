import React from "react"
import styled from "styled-components"

import { Row, Title } from "./Shared"

const Button = styled.button.attrs<{ selected: boolean }>((props) => ({
  selected: props.selected ? props.selected : false,
}))`
  height: 30px;
  padding: "0 15px";
  font-size: 13px;
  margin-right: 4px;
  background-color: ${(props) => props.theme.subtleLine};
  border-radius: 2px;
  border: 1px solid ${(props) => props.theme.backgroundSubtleDark};
  cursor: pointer;
  color: ${(props) => (props.selected ? props.theme.bold : props.theme.foregroundDark)};
`

interface OverlayButtonProps {
  title: string
  selected?: boolean
  onClick: React.MouseEventHandler<HTMLButtonElement>
}

export function OverlayButton(props: OverlayButtonProps) {
  const { selected, title, onClick } = props
  return (
    <Button selected={selected} onClick={onClick}>
      {title}
    </Button>
  )
}

interface OverlayChoicesProps<T extends string | number> {
  title: string
  value?: T
  choices: [string, T][]
  onChange: (value: T) => void
}

export function OverlayChoices<T extends string | number>({
  title,
  value,
  choices,
  onChange,
}: OverlayChoicesProps<T>) {
  return (
    <div>
      <Title>{title}</Title>
      <div>
        <Row>
          {choices.map(([label, choice]) => (
            <OverlayButton
              key={label}
              title={label}
              selected={value === choice}
              onClick={(event) => {
                event.stopPropagation()
                event.preventDefault()
                onChange(choice)
              }}
            />
          ))}
        </Row>
      </div>
    </div>
  )
}
