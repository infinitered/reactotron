import React, { useMemo, useState, FunctionComponent } from "react"
import styled from "styled-components"
import { MdCallReceived, MdCallMade, MdReceipt, MdContentCopy } from "react-icons/md"
import type { ApiResponsePayload } from "reactotron-core-contract"

import TimelineCommand from "../../components/TimelineCommand"
import TimelineCommandTabButton from "../../components/TimelineCommandTabButton"
import ContentView from "../../components/ContentView"
import { apiToMarkdown } from "../../utils/api-to-markdown"
import { apiRequestToCurl } from "../../utils/api-to-curl"
import { isObject } from "../../utils/isObject"
import { TimelineCommandProps, buildTimelineCommand } from "../BaseCommand"

// TODO: Consider if this is a component that should be built into the TimelineCommand...
const NameContainer = styled.div`
  color: ${(props) => props.theme.bold};
  padding-bottom: 10px;
  user-select: text;
  cursor: text;
`

const TabsContainer = styled.div`
  display: flex;
  padding-top: 10px;
  padding-bottom: 10px;
`

export enum Tab {
  None = "none",
  RequestHeaders = "requestHeaders",
  RequestBody = "requestBody",
  RequestParams = "requestParams",
  ResponseHeaders = "responseHeaders",
  ResponseBody = "responseBody",
}

interface Props extends TimelineCommandProps<ApiResponsePayload> {
  initialTab?: Tab
}

type ApiRequest = Partial<ApiResponsePayload["request"]>
type ApiResponse = Partial<ApiResponsePayload["response"]>
type SafeApiResponsePayload = Pick<ApiResponsePayload, "duration"> & {
  request: ApiRequest
  response: ApiResponse
}

function createTabBuilder(onTab: Tab, setOnTab: (tab: Tab) => void) {
  const tabBuilder = (currentTab: Tab, text: string) => {
    return (
      <TimelineCommandTabButton
        isActive={onTab === currentTab}
        text={text}
        onClick={() => {
          if (onTab === currentTab) {
            setOnTab(Tab.None)
          } else {
            setOnTab(currentTab)
          }
        }}
      />
    )
  }

  return tabBuilder
}

function buildToolbar(
  commandPayload: SafeApiResponsePayload,
  copyToClipboard: (text: string) => void
) {
  if (!copyToClipboard) return []

  const toolbarItems = []

  const { method, url } = commandPayload.request
  const { body } = commandPayload.response
  if (body !== undefined) {
    toolbarItems.push({
      icon: MdCallReceived,
      onClick: () => copyToClipboard(JSON.stringify(body, null, 2)),
      tip: "Copy JSON response to clipboard",
    })
  }

  if (commandPayload.request.data) {
    // Is requestBody not empty
    toolbarItems.push({
      icon: MdCallMade,
      onClick: () => {
        let { data } = commandPayload.request
        if (typeof data === "string") {
          try {
            data = JSON.parse(data)
          } catch {
            return copyToClipboard(data)
          }
        }
        copyToClipboard(JSON.stringify(data, null, 2))
      },
      tip: "Copy JSON request to clipboard",
    })
  }

  toolbarItems.push({
    icon: MdReceipt,
    onClick: () => copyToClipboard(apiToMarkdown(commandPayload)),
    tip: "Copy as markdown to clipboard",
  })

  if (typeof method === "string" && method.trim() && typeof url === "string" && url.trim()) {
    toolbarItems.push({
      icon: MdContentCopy,
      onClick: () => copyToClipboard(apiRequestToCurl(commandPayload)),
      tip: "Copy JSON request as cURL",
    })
  }

  return toolbarItems
}

export function formatOperationName(requestData: string): string {
  try {
    const parsedData = JSON.parse(requestData)
    return parsedData?.operationName?.toString() || ""
  } catch (_err) {
    return ""
  }
}

const ApiResponseCommand: FunctionComponent<Props> = ({
  command,
  copyToClipboard,
  isOpen,
  setIsOpen,
  initialTab,
}) => {
  const [onTab, setOnTab] = useState<Tab>(initialTab || null)

  const { payload, date, deltaTime } = command
  const { duration } = payload
  const request: ApiRequest = isObject(payload.request) ? payload.request : {}
  const response: ApiResponse = isObject(payload.response) ? payload.response : {}
  const url = typeof request.url === "string" ? request.url : ""
  const requestData = !isOpen && typeof request.data === "string" ? request.data : undefined
  const operationName = useMemo(
    () => (requestData === undefined ? "" : formatOperationName(requestData)),
    [requestData]
  )
  let preview = ""
  if (!isOpen) {
    const cleanedUrl = url.replace(/^http(s):\/\/[^/]+/i, "").replace(/\?.*$/i, "")
    preview = [
      typeof request.method === "string" ? request.method.toUpperCase() : "",
      cleanedUrl,
      operationName,
    ]
      .filter(Boolean)
      .join(" ")
  }

  const summary = {
    "Status Code": response.status,
    Method: request.method,
    "Duration (ms)": duration,
  }

  const tabBuilder = createTabBuilder(onTab, setOnTab)

  const toolbar = isOpen
    ? buildToolbar({ duration, request, response }, copyToClipboard)
    : undefined

  return (
    <TimelineCommand
      date={date}
      deltaTime={deltaTime}
      title="API RESPONSE"
      preview={preview}
      toolbar={toolbar}
      isOpen={isOpen}
      setIsOpen={setIsOpen}
      responseStatusCode={response.status}
    >
      <NameContainer>{url}</NameContainer>
      <ContentView value={summary} />
      <TabsContainer>
        {tabBuilder(Tab.ResponseBody, "Response")}
        {tabBuilder(Tab.ResponseHeaders, "Response Headers")}
        {!!request.data && tabBuilder(Tab.RequestBody, "Request")}
        {!!request.params && tabBuilder(Tab.RequestParams, "Request Params")}
        {tabBuilder(Tab.RequestHeaders, "Request Headers")}
      </TabsContainer>
      {onTab === Tab.ResponseBody && (
        <ContentView value={response.body} copyToClipboard={copyToClipboard} />
      )}
      {onTab === Tab.ResponseHeaders && <ContentView value={response.headers} />}
      {onTab === Tab.RequestBody && <ContentView value={request.data} treeLevel={1} />}
      {onTab === Tab.RequestParams && <ContentView value={request.params} />}
      {onTab === Tab.RequestHeaders && <ContentView value={request.headers} />}
    </TimelineCommand>
  )
}

export default buildTimelineCommand(ApiResponseCommand)

export { ApiResponseCommand }
