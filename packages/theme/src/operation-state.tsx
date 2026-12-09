import type { NormalizedOperation } from "@spectile/core"
import { defaultExampleResponse } from "@spectile/headless"
import { type ReactNode, createContext, useContext, useState } from "react"

export type OperationUi = {
  /** The response the panel's Example tab shows. */
  exampleStatus?: string
  showExample: (status: string) => void
  /** The drawer, sheet or inline form is open. */
  tryItOpen: boolean
  setTryItOpen: (open: boolean) => void
}

export type PanelTab = "example" | "try-it"

const PanelTabContext = createContext<[PanelTab, (tab: PanelTab) => void] | undefined>(undefined)

const CodeLanguageContext = createContext<[string, (language: string) => void] | undefined>(
  undefined,
)

/** The panel's tab and code language, kept above the operations so they stay as picked from one to the next. */
export const PanelTabProvider = ({ children }: { children: ReactNode }) => (
  <PanelTabContext value={useState<PanelTab>("example")}>
    <CodeLanguageContext value={useState("cURL")}>{children}</CodeLanguageContext>
  </PanelTabContext>
)

export const usePanelTab = () => {
  const tab = useContext(PanelTabContext)
  if (!tab) throw new Error("Missing <PanelTabProvider>")
  return tab
}

export const useCodeLanguage = () => {
  const language = useContext(CodeLanguageContext)
  if (!language) throw new Error("Missing <PanelTabProvider>")
  return language
}

const OperationUiContext = createContext<OperationUi | undefined>(undefined)

/** UI state for one operation; remount it with a `key` per operation to start fresh. */
export const OperationUiProvider = ({
  operation,
  children,
}: {
  operation: NormalizedOperation
  children: ReactNode
}) => {
  const [exampleStatus, showExample] = useState(() => defaultExampleResponse(operation)?.status)
  const [tryItOpen, setTryItOpen] = useState(false)
  return (
    <OperationUiContext value={{ exampleStatus, showExample, tryItOpen, setTryItOpen }}>
      {children}
    </OperationUiContext>
  )
}

export const useOperationUi = () => {
  const ui = useContext(OperationUiContext)
  if (!ui) throw new Error("Missing <OperationUiProvider>")
  return ui
}
