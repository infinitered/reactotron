# Architecture

## Publish / Subscribe

Reactotron uses a publish / subscribe model to communicate between clients. This is implemented using WebSockets.

There are three main parties:

1. The web socket server that publishes information
2. The Electron app with Reactotron's UI, which subscribes to app updates
3. The app client that we are debugging, which sends commands with information about the app to the server

![Diagram of the Reactotron Electron app, reactotron-core-server, and the app client.](./images/architecture-app-mobile-diagram.png)

Websockets are used to sends "commands", which are JSON objects with information about the app we are debugging. The payloads are sent to the server, which then publishes them to all subscribers (like the Electron app).

## Workspaces

This repository is broken into different workspaces:

![Diagram of the Reactotron electron app and client, and which workspaces they correspond to.](./images/architecture-workspace-chart.png)

### Reactotron app

These workspaces are used to build the Electron app that runs Reactotron.

- `reactotron-app` - The Electron app that runs Reactotron.
- `reactotron-core-ui` - UI components used by Reactotron. This was created to allow for other types of Reactotron clients to be built.
- `reactotron-core-server` - The server that receives commands from the client and publishes them to subscribers. This server is started when the Reactotron Electron app is started.
- `reactotron-mcp` - The [MCP server](../mcp.md) that lets AI assistants read debug events and send commands. It runs inside the Electron app.

### Shared

- `reactotron-core-contract` - The types for the commands that clients, the server, and the app exchange.

### Reactotron client

Clients are based around a plugin architecture. This allows us to add new features without having to modify the core of Reactotron.

See [reactotron-core-client](https://github.com/infinitered/reactotron/tree/master/lib/reactotron-core-client) for more information about plugins are implemented. In short, plugins are a way to listen to all the commands published by the server and then can do certain actions or publish new commands.

These workspaces are used to build the client that we are debugging.

#### Core Plugins

- `reactotron-core-client` - The base client with functionality for sending commands to the server.
- `reactotron-react-native` - This is the Reactotron client for React Native apps. This contains core plugins specific to React Native apps.
- `reactotron-react-js` - This is the Reactotron client for React web apps. This contains core plugins specific to React web apps.

#### Extra Plugins

Reactotron client is built on a plugin architecture. This allows us to add new features without having to modify the core of Reactotron.

- `reactotron-redux` - This is a plugin that adds Redux support to Reactotron.
- `reactotron-mst` - This is a plugin that adds MobX State Tree support to Reactotron.
- `reactotron-apisauce` - This is a plugin that adds apisauce request tracking to Reactotron.
- `reactotron-react-native-mmkv` - This is a plugin that adds React Native MMKV tracking to Reactotron.

### Tooling

- `eslint-plugin-reactotron` - ESLint rules for projects that use Reactotron.
