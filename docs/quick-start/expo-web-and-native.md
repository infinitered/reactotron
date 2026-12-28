---
id: expo-web-and-native
title: Expo Web and Native
---

# Quick Start for Expo Web and Native

Use platform-specific config files to connect both the native and web versions of an Expo Router app to Reactotron. Install the [Reactotron desktop app](./getting-started.md#installing-reactotron) first.

If you only want to connect one platform, install just the client for that platform. Follow the [React Native quick start](./react-native.md) or the [React JS quick start](./react-js.md) for its client configuration, and use the matching config file below.

## Install the clients

To connect both platforms, install both clients as dev dependencies.

```sh
npm i --save-dev reactotron-react-native reactotron-react-js
```

```sh
yarn add reactotron-react-native reactotron-react-js -D
```

## Create the platform configs

Create `ReactotronConfig.native.js` in your project root.

```js
import Reactotron from "reactotron-react-native"

Reactotron.configure().useReactNative().connect()
```

Create `ReactotronConfig.web.js` alongside it. Check for `window` before connecting so Reactotron only starts in the browser.

```js
import Reactotron from "reactotron-react-js"

if (typeof window !== "undefined") {
  Reactotron.configure().connect()
}
```

If you only connect one platform, leave the other platform's config file empty so Expo can still resolve the import.

## Load the config from the root layout

Add this after the imports in your root layout, such as `app/_layout.tsx`.

```js
if (__DEV__) {
  require("../ReactotronConfig")
}
```

Use `../../ReactotronConfig` if your root layout is in `src/app`. Expo resolves the config for the current platform.

Start Expo with `npx expo start` and open your app on the platforms you configured. Look for a `CONNECTION` entry in Reactotron. See the [React Native quick start](./react-native.md#troubleshooting) if Android can't connect.
