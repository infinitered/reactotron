import React from "react"
import { ScrollView, TextStyle, View, ViewStyle } from "react-native"
import { Button, Text } from "app/components"
import { AppStackScreenProps } from "app/navigators"
import { colors, spacing } from "app/theme"
import { useSafeAreaInsetsStyle } from "app/utils/useSafeAreaInsetsStyle"

const fixtureBaseUrl = process.env.EXPO_PUBLIC_NETWORK_URL
const queries = [
  { name: "valid", label: "query params", query: "greeting=hello+world%21" },
  // Truncated UTF-8 survives URL normalization but makes `decodeURIComponent` throw.
  { name: "malformed", label: "malformed query", query: "broken=%E0%A4" },
]
const transports = [
  { name: "fetch", label: "fetch" },
  { name: "xhr", label: "XHR" },
] as const

// `fetch` is expo/fetch here and bypasses XHR, so each transport needs its own trigger.
const sendRequest = async (
  transport: (typeof transports)[number]["name"],
  id: string,
  query: string
) => {
  const endpoint = fixtureBaseUrl
    ? `${fixtureBaseUrl}/${id}`
    : "https://jsonplaceholder.typicode.com/todos/1"
  const url = `${endpoint}?${query}`
  if (transport === "fetch") {
    const response = await fetch(
      url,
      fixtureBaseUrl ? { headers: { "x-request-id": id } } : undefined
    )
    if (fixtureBaseUrl) console.log(`fetch ${response.status}: ${await response.text()}`)
    return
  }
  const xhr = new XMLHttpRequest()
  xhr.open("GET", url)
  if (fixtureBaseUrl) {
    xhr.setRequestHeader("x-request-id", id)
    xhr.onload = () => console.log(`xhr ${xhr.status}: ${xhr.responseText}`)
  }
  xhr.send()
}

interface NetworkingScreenProps extends AppStackScreenProps<"Networking"> {}

export const NetworkingScreen: React.FC<NetworkingScreenProps> = function NetworkingScreen() {
  const $bottomContainerInsets = useSafeAreaInsetsStyle(["bottom"])
  return (
    <ScrollView style={$container} contentContainerStyle={$bottomContainerInsets}>
      <View style={$topContainer}>
        <Text style={$text} tx="networkingScreen.title" />
      </View>
      <View style={{ marginTop: spacing.lg }}>
        <Button
          tx="networkingScreen.makeApiCall"
          textStyle={$darkText}
          style={$button}
          onPress={() => {
            fetch("https://jsonplaceholder.typicode.com/todos/1")
              .then((response) => response.json())
              .then((json) => console.log(json))
          }}
        />
        <Button
          tx="networkingScreen.makeFailingApiCall"
          textStyle={$darkText}
          style={$button}
          onPress={() => {
            try {
              fetch("https://google.com/404")
                .then((response) => response.json())
                .then((json) => console.log(json))
            } catch (error) {
              console.log(error)
            }
          }}
        />
        {queries.flatMap(({ name, label, query }) =>
          transports.map((transport) => {
            const id = `${transport.name}-${name}`
            return (
              <Button
                key={id}
                testID={id}
                text={`${transport.label} with ${label}`}
                textStyle={$darkText}
                style={$button}
                onPress={() => sendRequest(transport.name, id, query)}
              />
            )
          })
        )}
      </View>
    </ScrollView>
  )
}

const $container: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
}
const $topContainer: ViewStyle = {
  paddingHorizontal: spacing.lg,
  paddingTop: spacing.xl,
}
const $text: TextStyle = {
  color: colors.text,
}
const $darkText: TextStyle = {
  color: colors.textDim,
}
const $button: ViewStyle = {
  marginHorizontal: spacing.xxxl,
  marginVertical: spacing.sm,
}
