import type { Issue, SpecModel } from "@spectile/core"
import type { NavigationSnapshot, TryItOptions } from "@spectile/headless"
import {
  type RenderMarkdown,
  SpectileProvider,
  useComposedRefs,
  useSpectile,
  useStore,
} from "@spectile/react"
import { type ComponentPropsWithRef, type ReactNode, useEffect, useMemo, useRef } from "react"
import { type ThemeSettings, ThemeProvider } from "./context"
import { type Layout, type TryItPreference, resolveLayout } from "./layout"
import { defaultRenderMarkdown } from "./markdown"
import { initialOperationId } from "./hash"
import { PanelTabProvider } from "./operation-state"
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
  /** `false` leaves the URL's hash alone, e.g. when a router owns the URL. */
  deepLinks?: boolean
  /** The operation to show, by id, for a router that gives each operation a URL. Sidebar layout. */
  operationId?: string
  /** Called when the reader picks an operation, or the overview (`undefined`). Sidebar layout. */
  onOperationChange?: (operationId: string | undefined) => void
  /** A layout of your own, built from the exported parts, in place of the built-in one. */
  children?: ReactNode
}

type Source =
  | {
      /** A URL or a parsed document; loaded with `@spectile/core/loader`, imported on demand. */
      spec: SpecInput
      model?: never
    }
  | { model: SpecModel; spec?: never }

export type ApiReferenceProps = Options & Source & Omit<ComponentPropsWithRef<"div">, "children">

type ContentOptions = Pick<
  Options,
  | "tryItOptions"
  | "renderMarkdown"
  | "showWarnings"
  | "operationId"
  | "onOperationChange"
  | "children"
>

const selectActiveId = ({ activeId }: NavigationSnapshot) => activeId

/** Shows `operationId` when it changes, and reports the operations the reader picks. */
const RouterSync = ({
  operationId,
  onOperationChange,
}: Pick<Options, "operationId" | "onOperationChange">) => {
  const { navigation } = useSpectile()
  const activeId = useStore(navigation, selectActiveId)
  const reported = useRef(activeId)
  useEffect(() => {
    if (operationId === undefined) return
    reported.current = operationId
    navigation.setActive(operationId)
  }, [operationId, navigation])
  useEffect(() => {
    if (activeId === reported.current) return
    reported.current = activeId
    onOperationChange?.(activeId)
  }, [activeId, onOperationChange])
  return null
}

type ReadyProps = ContentOptions & { model: SpecModel; warnings?: Issue[] }

/** A deep link is applied after mounting (`useHashNavigation`), so server and browser render the same first. */
const Ready = ({
  model,
  warnings = model.warnings,
  tryItOptions,
  renderMarkdown,
  showWarnings,
  operationId,
  onOperationChange,
  children,
}: ReadyProps) => (
  <SpectileProvider
    model={model}
    defaultActiveId={operationId ?? initialOperationId(model)}
    tryItOptions={tryItOptions}
    renderMarkdown={renderMarkdown}
  >
    <RouterSync operationId={operationId} onOperationChange={onOperationChange} />
    {showWarnings && warnings.length > 0 && <Warnings warnings={warnings} />}
    {model.operations.length + model.webhooks.length > 0 ? (
      <PanelTabProvider>{children ?? <Reference />}</PanelTabProvider>
    ) : (
      <NoOperations />
    )}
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
  deepLinks = true,
  operationId,
  onOperationChange,
  children,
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
      deepLinks,
    }),
    [resolved, tryIt, searchShortcut, logo, headingLevel, mainLandmark, deepLinks],
  )
  const content: ContentOptions = {
    tryItOptions,
    renderMarkdown,
    showWarnings,
    operationId,
    onOperationChange,
    children,
  }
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
