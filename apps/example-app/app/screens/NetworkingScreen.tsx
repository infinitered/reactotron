import React from "react"
import { ScrollView, TextStyle, View, ViewStyle } from "react-native"
import { Button, Text } from "app/components"
import { AppStackScreenProps } from "app/navigators"
import { colors, spacing } from "app/theme"
import { useSafeAreaInsetsStyle } from "app/utils/useSafeAreaInsetsStyle"

const QUERY_URL = "https://jsonplaceholder.typicode.com/todos/1?greeting=hello+world%21"
// Truncated UTF-8 survives URL normalization but makes `decodeURIComponent` throw.
const MALFORMED_QUERY_URL = "https://jsonplaceholder.typicode.com/todos/1?broken=%E0%A4"

// `fetch` is expo/fetch here and bypasses XHR, so each transport needs its own trigger.
const sendXhr = (url: string) => {
  const xhr = new XMLHttpRequest()
  xhr.open("GET", url)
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
        {[
          { text: "fetch with query params", onPress: () => fetch(QUERY_URL) },
          { text: "XHR with query params", onPress: () => sendXhr(QUERY_URL) },
          { text: "fetch with malformed query", onPress: () => fetch(MALFORMED_QUERY_URL) },
          { text: "XHR with malformed query", onPress: () => sendXhr(MALFORMED_QUERY_URL) },
        ].map(({ text, onPress }) => (
          <Button key={text} text={text} textStyle={$darkText} style={$button} onPress={onPress} />
        ))}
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
