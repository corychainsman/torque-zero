import React from "react"
import ReactDOM from "react-dom/client"
import "dialkit/styles.css"
import "@fontsource-variable/inter"
import "@fontsource-variable/space-grotesk"
import "./index.css"
import { App } from "./App"
import { ResponsiveDialRoot } from "@/components/ResponsiveDialRoot"

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <ResponsiveDialRoot />
  </React.StrictMode>,
)
