import { bundle } from "@scalar/json-magic/bundle"
import { fetchUrls, parseJson, parseYaml } from "@scalar/json-magic/bundle/plugins/browser"
import { upgrade, validate } from "@scalar/openapi-parser"
import { appendPointer } from "../json/pointer"
import { isObject } from "../json/read"
import { issue } from "../json/refs"
import type { Issue, OpenAPIDocument } from "../model"

const pointerOf = (path: string | string[] | undefined) => {
  if (Array.isArray(path)) return appendPointer("#", ...path)
  if (!path) return "#"
  if (path.startsWith("#")) return path
  return path.startsWith("/") ? `#${path}` : `#/${path}`
}

export type FetchOptions = {
  /** Fetches the spec's URL and the URLs it refers to. Pass your own to allow only some hosts. */
  fetch?: typeof globalThis.fetch
  /** `false` fetches nothing: the input has to be text or an object, and refs to URLs stay unresolved. */
  resolveExternal?: boolean
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Text on one line that isn't JSON is taken for a URL, as the bundler does. */
const urlOf = (input: string) => {
  const text = input.trim()
  if (/\s/.test(text) || /^[{[]/.test(text)) return undefined
  try {
    return new URL(text, (globalThis as { location?: { href: string } }).location?.href).href
  } catch {
    return undefined
  }
}

/** The bundler reports every failed input the same way, so the URL is asked again for the reason. */
const loadFailure = async (
  input: string,
  { fetch = globalThis.fetch, resolveExternal }: FetchOptions,
) => {
  const url = urlOf(input)
  if (!url) return undefined
  if (resolveExternal === false) return `${url} is a URL, and resolveExternal is false`
  try {
    const response = await fetch(url)
    return response.ok
      ? `${url} is not JSON or YAML`
      : `Couldn't fetch ${url}: ${response.status} ${response.statusText}`.trim()
  } catch (error) {
    return `Couldn't fetch ${url}: ${messageOf(error)}`
  }
}

export const bundleDocument = async (
  input: string | Record<string, unknown>,
  options: FetchOptions = {},
) => {
  const { fetch, resolveExternal = true } = options
  const issues: Issue[] = []
  try {
    const value = await bundle(typeof input === "string" ? input : structuredClone(input), {
      plugins: [...(resolveExternal ? [fetchUrls({ fetch })] : []), parseJson(), parseYaml()],
      treeShake: false,
      hooks: {
        onResolveError: (node) =>
          issues.push(issue("unresolved-ref", `Cannot load ${String(node.$ref)}`, "#")),
      },
    })
    return { value, issues }
  } catch (error) {
    const reason = typeof input === "string" ? await loadFailure(input, options) : undefined
    throw new Error(reason ?? messageOf(error), { cause: error })
  }
}

export const upgradeDocument = (value: unknown): OpenAPIDocument | undefined => {
  if (!isObject(value)) return undefined
  const { specification } = upgrade(value)
  return isObject(specification) && typeof specification.openapi === "string"
    ? { ...specification, openapi: specification.openapi }
    : undefined
}

export const validateDocument = async (document: OpenAPIDocument): Promise<Issue[]> => {
  const { errors = [] } = await validate(structuredClone(document))
  return errors.map(({ message, path }) => issue("invalid-document", message, pointerOf(path)))
}
