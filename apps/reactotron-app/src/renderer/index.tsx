import "v8-compile-cache"
import React from "react"
import { createRoot } from "react-dom/client"
import { ReactotronAppProvider, setModalAppElement } from "reactotron-core-ui"

import "./global.css"

import App from "./App"

const appElement = document.getElementById("app")
setModalAppElement(appElement)
const root = createRoot(appElement)
root.render(
  <ReactotronAppProvider>
    <App />
  </ReactotronAppProvider>
)

// accept it like it's hot
if ((module as any).hot) {
  ;(module as any).hot.accept()
}
