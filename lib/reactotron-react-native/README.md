# reactotron-react-native

A development tool to explore, inspect, and diagnose your React Native apps.

## Reporting caught errors

`reactotron.reportError` accepts any caught value, so you can pass it straight from a `catch` block:

```ts
try {
  await save()
} catch (error) {
  reactotron.reportError(error)
}
```
