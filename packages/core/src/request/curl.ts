import type { FormPart } from "./body"
import type { HttpRequest } from "./build"

const quote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`

/** curl's own quoting inside `-F` values, so `;` and `@` stay literal. */
const formQuote = (value: string) => `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`

const isContentType = (name: string) => name.toLowerCase() === "content-type"

/** Plain text uses `--form-string`, so curl never reads files for it; files are read from the working directory. */
const formArgument = ({ name, value, contentType }: FormPart) => {
  const type = contentType ? `;type=${contentType}` : ""
  if (typeof value !== "string") return `-F ${quote(`${name}=@${formQuote(value.name)}${type}`)}`
  return contentType
    ? `-F ${quote(`${name}=${formQuote(value)}${type}`)}`
    : `--form-string ${quote(`${name}=${value}`)}`
}

/** A run of curl text; `missing` marks a placeholder for a required value not filled in yet. */
export type CurlToken = { text: string; missing?: true }

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export const toCurlTokens = (request: HttpRequest): CurlToken[] => {
  const text = toCurl(request)
  const placeholders = request.placeholders ?? []
  if (placeholders.length === 0) return [{ text }]
  const pattern = new RegExp(`(${placeholders.map(escapeRegExp).join("|")})`)
  return text
    .split(pattern)
    .filter(Boolean)
    .map((part) => (placeholders.includes(part) ? { text: part, missing: true } : { text: part }))
}

/**
 * curl sends GET without a body and POST with one, so `-X` is only needed for anything else.
 * `-X HEAD` would wait for a body that never comes, so HEAD gets `--head`.
 */
const methodFlag = (method: string, hasBody: boolean) => {
  const name = method.toUpperCase()
  if (name === "HEAD") return "--head "
  return name === (hasBody ? "POST" : "GET") ? "" : `-X ${method} `
}

const GLOB_CHARACTERS = /[[\]{}]/

/** curl reads `[]` and `{}` in a URL as ranges and sets; placeholders are not real URL text yet. */
const globFlag = (url: string, placeholders: string[] = []) =>
  GLOB_CHARACTERS.test(
    placeholders.reduce((rest, placeholder) => rest.replaceAll(placeholder, ""), url),
  )
    ? "--globoff "
    : ""

/** Multipart bodies are passed as form parts, so curl writes its own boundary. */
export const toCurl = ({ method, url, headers, body = [], form, placeholders }: HttpRequest) =>
  [
    `curl ${globFlag(url, placeholders)}${methodFlag(method, form !== undefined || body.length > 0)}${quote(url)}`,
    ...Object.entries(headers)
      .filter(([name]) => !form || !isContentType(name))
      .map(([name, value]) => `-H ${quote(`${name}: ${value}`)}`),
    ...(form
      ? form.map(formArgument)
      : typeof body === "string"
        ? [`--data-raw ${quote(body)}`]
        : body.flatMap((chunk) =>
            typeof chunk === "string" ? [] : [`--data-binary ${quote(`@${chunk.name}`)}`],
          )),
  ].join(" \\\n  ")
