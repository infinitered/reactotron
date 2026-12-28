# reactotron-mst

A [Reactotron](https://github.com/infinitered/reactotron) plugin for [mobx-state-tree](https://github.com/mobxjs/mobx-state-tree).

## Installing

```bash
npm i --save-dev reactotron-mst
# or
yarn add -D reactotron-mst
```

## Usage

```ts
import Reactotron from "reactotron-react-native"
import { mst } from "reactotron-mst"

const client = Reactotron.use(mst()).connect()

// after you create your root node
client.trackMstNode(rootStore)
```

See the [plugin docs](https://docs.infinite.red/reactotron/plugins/mst/) for options and caveats.
