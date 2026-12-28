---
title: AsyncStorage
---

# AsyncStorage

The `asyncStorage` plugin is part of `reactotron-react-native` which allows you to track [AsyncStorage](https://facebook.github.io/react-native/docs/asyncstorage.html) on React Native.

## Usage

To use the Async Storage plugin, add the additional plugin on the `import` line.

```js
import Reactotron, { asyncStorage } from "reactotron-react-native"
```

Next, add it as a plugin to Reactotron.

```js
Reactotron.configure()
  .use(asyncStorage()) // <--- here we go!
  .connect()
```

And you're done! Now you can see your AsyncStorage in Reactotron.

## Advanced Usage

`asyncStorage()` accepts an `ignore` array of strings and regular expressions. Reactotron skips keys that match any entry in the array.

Strings match whole keys. Use a regular expression for a partial match, such as `/^debug_/` for keys starting with `debug_` or `/temp/` for keys containing `temp`.

```js
asyncStorage({
  ignore: ["secret", /^debug_/, /temp/],
})
```
