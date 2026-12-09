import type { Issue, SpecModel } from "@spectile/core"
import type { TryItOptions } from "@spectile/headless"
import { type RenderMarkdown, SpectileProvider, useComposedRefs } from "@spectile/react"
import { type ComponentPropsWithRef, type ReactNode, useMemo, useRef } from "react"
import { type ThemeSettings, ThemeProvider } from "./context"
import { type Layout, type TryItPreference, resolveLayout } from "./layout"
import { defaultRenderMarkdown } from "./markdown"
import { initialOperationId } from "./hash"
import { Reference } from "./reference"
import { LoadFailed, Loading, NoOperations, Warnings } from "./states"
import { type SpecInput, specUrl, useSpec } from "./use-spec"
import { useWidth } from "./use-width"

type Options = {
  /** `sidebar` (default) shows one operation at a time; `stacked` lists them all in one column. */
  layout?: Layout
  /** Where the request form goes; a preference the width can override. `false` hides it. */
  tryIt?: TryItPreference
  tryItOptions?: TryItOptions
  /** `/` focuses search. On by default in the sidebar layout. */
  searchShortcut?: boolean
  /** Defaults to react-markdown, which skips raw HTML. */
  renderMarkdown?: RenderMarkdown
  /** Shown before the API title. */
  logo?: ReactNode
  /** Lists the problems found in the spec above the reference. For its author, so off by default. */
  showWarnings?: boolean
  /** The level of the page's title, 1 by default; the headings under it follow. */
  headingLevel?: 1 | 2 | 3
  /** `false` when the page has a `<main>` of its own around the reference. */
  mainLandmark?: boolean
}

type Source =
  | {
      /** A URL or a parsed document; loaded with `@spectile/core/loader`, imported on demand. */
      spec: SpecInput
      model?: never
    }
  | { model: SpecModel; spec?: never }

export type ApiReferenceProps = Options & Source & Omit<ComponentPropsWithRef<"div">, "children">

type ContentOptions = Pick<Options, "tryItOptions" | "renderMarkdown" | "showWarnings">

type ReadyProps = ContentOptions & { model: SpecModel; warnings?: Issue[] }

/** A deep link is applied after mounting (`useHashNavigation`), so server and browser render the same first. */
const Ready = ({
  model,
  warnings = model.warnings,
  tryItOptions,
  renderMarkdown,
  showWarnings,
}: ReadyProps) => (
  <SpectileProvider
    model={model}
    defaultActiveId={initialOperationId(model)}
    tryItOptions={tryItOptions}
    renderMarkdown={renderMarkdown}
  >
    {showWarnings && warnings.length > 0 && <Warnings warnings={warnings} />}
    {model.operations.length + model.webhooks.length > 0 ? <Reference /> : <NoOperations />}
  </SpectileProvider>
)

/** Relative server URLs resolve against where the spec came from, unless `baseUrl` says otherwise. */
const Loaded = ({ spec, tryItOptions, ...props }: ContentOptions & { spec: SpecInput }) => {
  const state = useSpec(spec)
  if (state.status === "loading") return <Loading />
  if (state.status === "failed") return <LoadFailed error={state.error} retry={state.retry} />
  const baseUrl = tryItOptions?.baseUrl ?? specUrl(spec, globalThis.location?.href)
  return (
    <Ready
      model={state.model}
      warnings={state.warnings}
      tryItOptions={{ ...tryItOptions, baseUrl }}
      {...props}
    />
  )
}

/** A complete, styled API reference. Import `@spectile/theme/styles.css` once alongside it. */
export const ApiReference = ({
  spec,
  model,
  layout = "sidebar",
  tryIt = "panel",
  tryItOptions,
  searchShortcut = layout === "sidebar",
  renderMarkdown = defaultRenderMarkdown,
  logo,
  showWarnings = false,
  headingLevel = 1,
  mainLandmark = true,
  className,
  ref,
  ...props
}: ApiReferenceProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const composedRef = useComposedRefs(ref, rootRef)
  const width = useWidth(rootRef)
  const resolved = useMemo(() => resolveLayout({ layout, tryIt, width }), [layout, tryIt, width])
  const settings = useMemo<ThemeSettings>(
    () => ({
      ...resolved,
      preference: { tryIt },
      searchShortcut,
      logo,
      headingLevel,
      mainLandmark,
    }),
    [resolved, tryIt, searchShortcut, logo, headingLevel, mainLandmark],
  )
  const content: ContentOptions = { tryItOptions, renderMarkdown, showWarnings }
  return (
    <div
      {...props}
      ref={composedRef}
      className={className ? `spectile ${className}` : "spectile"}
      data-layout={resolved.layout}
      data-navigation={resolved.navigation}
      data-try-it={resolved.tryIt || "off"}
    >
      <ThemeProvider value={settings}>
        {model ? (
          <Ready model={model} {...content} />
        ) : (
          spec !== undefined && <Loaded spec={spec} {...content} />
        )}
      </ThemeProvider>
    </div>
  )
}
