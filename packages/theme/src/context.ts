import { type ReactNode, createContext, useContext } from "react"
import type { ResolvedLayout, TryItPreference } from "./layout"

export type ThemeSettings = ResolvedLayout & {
  /** What was asked for, before width fallbacks. */
  preference: { tryIt: TryItPreference }
  searchShortcut: boolean
  logo?: ReactNode
  /** The level of the page's title; every other heading counts down from it. */
  headingLevel: 1 | 2 | 3
  /** Whether the reference reads and writes `#operationId` in the URL. */
  deepLinks: boolean
  /** Whether the operation's content is the page's `<main>`. */
  mainLandmark: boolean
}

const ThemeContext = createContext<ThemeSettings | undefined>(undefined)

export const ThemeProvider = ThemeContext.Provider

export const useTheme = () => {
  const settings = useContext(ThemeContext)
  if (!settings) throw new Error("Missing <ApiReference>")
  return settings
}
