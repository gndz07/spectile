import type { RenderMarkdown } from "@spectile/react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

const plugins = [remarkGfm]

/** Raw HTML is skipped and unsafe link protocols are dropped (react-markdown's defaults). */
export const defaultRenderMarkdown: RenderMarkdown = (markdown) => (
  <ReactMarkdown remarkPlugins={plugins}>{markdown}</ReactMarkdown>
)
