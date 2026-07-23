import React from "react"
import ReactDOM from "react-dom/client"
import { DialRoot } from "dialkit"
import "dialkit/styles.css"
import "@fontsource-variable/inter"
import "@fontsource-variable/space-grotesk"
import "./index.css"
import { App } from "./App"

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <DialRoot position="bottom-right" defaultOpen={false} theme="dark" productionEnabled />
  </React.StrictMode>,
)
