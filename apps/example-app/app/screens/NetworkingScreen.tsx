import React from "react"
import { ScrollView, TextStyle, View, ViewStyle } from "react-native"
import { Button, Text } from "app/components"
import { AppStackScreenProps } from "app/navigators"
import { colors, spacing } from "app/theme"
import { useSafeAreaInsetsStyle } from "app/utils/useSafeAreaInsetsStyle"

const fixture = process.env.EXPO_PUBLIC_NETWORK_URL
const valid = "greeting=hello+world%21"
// Truncated UTF-8 survives URL normalization but makes `decodeURIComponent` throw.
const malformed = "broken=%E0%A4"

// `fetch` is expo/fetch here and bypasses XHR, so each transport needs its own trigger.
const sendRequest = (transport: "fetch" | "xhr", id: string, query: string) => {
  const endpoint = fixture ? `${fixture}/${id}` : "https://jsonplaceholder.typicode.com/todos/1"
  const url = `${endpoint}?${query}`
  if (transport === "fetch") {
    fetch(url, fixture ? { headers: { "x-request-id": id } } : undefined)
    return
  }
  const xhr = new XMLHttpRequest()
  xhr.open("GET", url)
  if (fixture) xhr.setRequestHeader("x-request-id", id)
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
        {[valid, malformed].flatMap((query) =>
          (["fetch", "xhr"] as const).map((transport) => {
            const broken = query === malformed
            const id = `${transport}-${broken ? "malformed" : "valid"}`
            return (
              <Button
                key={id}
                testID={id}
                text={`${transport === "xhr" ? "XHR" : "fetch"} with ${broken ? "malformed query" : "query params"}`}
                textStyle={$darkText}
                style={$button}
                onPress={() => sendRequest(transport, id, query)}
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
