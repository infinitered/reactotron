import React, { FunctionComponent } from "react"
import styled from "styled-components"
import type { BenchmarkReportPayload } from "reactotron-core-contract"

import TimelineCommand from "../../components/TimelineCommand"
import { TimelineCommandProps, buildTimelineCommand } from "../BaseCommand"

const NameContainer = styled.div`
  color: ${(props) => props.theme.bold};
  padding-bottom: 10px;
`

const StepContainer = styled.div`
  position: relative;
  display: flex;
  color: ${(props) => props.theme.foreground};
  margin: 2px 0;
  padding: 4px;
`
const StepTitle = styled.div`
  flex: 1;
  word-break: break-all;
  z-index: 2;
`
const StepDuration = styled.div`
  text-align: right;
  width: 100px;
  z-index: 2;
`
interface StepGrapProps {
  $startPercent: number
  $endPercent: number
}
const StepGraph = styled.div.attrs(() => ({}))<StepGrapProps>`
  background-color: ${(props) => props.theme.backgroundLighter};
  position: absolute;
  top: 0;
  bottom: 0;
  left: ${(props) => props.$startPercent}%;
  right: ${(props) => props.$endPercent}%;
`

interface Props extends TimelineCommandProps<BenchmarkReportPayload> {}

const BenchmarkReportCommand: FunctionComponent<Props> = ({ command, isOpen, setIsOpen }) => {
  const { payload, date, deltaTime } = command

  const steps = Array.isArray(payload.steps) ? payload.steps : []
  const lastStep = steps[steps.length - 1]
  const totalDuration = Number.isFinite(lastStep?.time) && lastStep.time >= 0 ? lastStep.time : null
  const graphDuration = totalDuration || 1
  const preview =
    totalDuration === null
      ? payload.title
      : `${payload.title} in ${(totalDuration / 1000).toFixed(3)}s`

  return (
    <TimelineCommand
      date={date}
      deltaTime={deltaTime}
      title="BENCHMARK"
      preview={preview}
      isOpen={isOpen}
      setIsOpen={setIsOpen}
    >
      <NameContainer>{payload.title}</NameContainer>
      {isOpen &&
        totalDuration !== null &&
        steps.map((step, idx) => {
          if (
            idx === 0 ||
            typeof step?.title !== "string" ||
            !Number.isFinite(step.time) ||
            !Number.isFinite(step.delta) ||
            step.delta < 0 ||
            step.delta > step.time ||
            step.time > totalDuration
          ) {
            return null
          }

          const startPercent = Math.round(((step.time - step.delta) / graphDuration) * 100)
          const endPercent = 100 - Math.round((step.time / graphDuration) * 100)

          return (
            <StepContainer key={idx}>
              <StepGraph $startPercent={startPercent} $endPercent={endPercent} />
              <StepTitle>{step.title}</StepTitle>
              <StepDuration>{(step.delta / 1000).toFixed(3)}s</StepDuration>
            </StepContainer>
          )
        })}
    </TimelineCommand>
  )
}

export default buildTimelineCommand(BenchmarkReportCommand)
export { BenchmarkReportCommand }
