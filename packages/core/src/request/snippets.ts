import type { FormPart } from "./body"
import type { HttpRequest } from "./build"

const isContentType = (name: string) => name.toLowerCase() === "content-type"

const contentTypeOf = (headers: Record<string, string>) =>
  Object.entries(headers).find(([name]) => isContentType(name))?.[1]

const without = (headers: Record<string, string>, drop: boolean) =>
  drop
    ? Object.fromEntries(Object.entries(headers).filter(([name]) => !isContentType(name)))
    : headers

const isPlainJson = (contentType = "") => /^application\/json\s*(;|$)/i.test(contentType)

/** The body as a value when it is JSON that can be written as a literal. */
const jsonBody = ({ headers, body }: HttpRequest): { value: unknown } | undefined => {
  if (typeof body !== "string" || !isPlainJson(contentTypeOf(headers))) return undefined
  try {
    return { value: JSON.parse(body) }
  } catch {
    return undefined
  }
}

const fileOf = (body: HttpRequest["body"]) =>
  typeof body === "string" ? undefined : body?.find((chunk) => typeof chunk !== "string")

const indented = (text: string, spaces: number) => text.replaceAll("\n", `\n${" ".repeat(spaces)}`)

const string = (value: string) => JSON.stringify(value)

const fetchPart = ({ name, value, contentType }: FormPart) => {
  if (typeof value !== "string") return `form.append(${string(name)}, file) // ${value.name}`
  return contentType
    ? `form.append(${string(name)}, new Blob([${string(value)}], { type: ${string(contentType)} }))`
    : `form.append(${string(name)}, ${string(value)})`
}

type FetchOption = { text: string; comment?: string }

const fetchBody = (request: HttpRequest): FetchOption | undefined => {
  if (request.form) return { text: "form" }
  const json = jsonBody(request)
  if (json) return { text: `JSON.stringify(${indented(JSON.stringify(json.value, null, 2), 2)})` }
  if (typeof request.body === "string") return { text: string(request.body) }
  const file = fileOf(request.body)
  return file && { text: "file", comment: file.name }
}

/** JavaScript for `fetch`. Chosen files appear as a `file` variable, named in a comment. */
export const toFetch = (request: HttpRequest) => {
  const { method, url, form } = request
  const headers = without(request.headers, form !== undefined)
  const body = fetchBody(request)
  const options = [
    ...(method === "GET" ? [] : [{ text: `method: ${string(method)}` }]),
    ...(Object.keys(headers).length > 0
      ? [{ text: `headers: ${indented(JSON.stringify(headers, null, 2), 2)}` }]
      : []),
    ...(body ? [{ ...body, text: `body: ${body.text}` }] : []),
  ].map(({ text, comment }: FetchOption) => `${text},${comment ? ` // ${comment}` : ""}`)
  const call =
    options.length > 0
      ? `const response = await fetch(${string(url)}, {\n  ${options.join("\n  ")}\n})`
      : `const response = await fetch(${string(url)})`
  const setup = form ? `const form = new FormData()\n${form.map(fetchPart).join("\n")}\n\n` : ""
  return `${setup}${call}`
}

const pythonLiteral = (value: unknown, depth: number): string => {
  const pad = " ".repeat(depth + 4)
  const close = " ".repeat(depth)
  if (value === null) return "None"
  if (typeof value === "boolean") return value ? "True" : "False"
  if (typeof value === "string") return string(value)
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]"
    return `[\n${value.map((item) => `${pad}${pythonLiteral(item, depth + 4)},\n`).join("")}${close}]`
  }
  if (typeof value === "object") {
    const pairs = Object.entries(value)
    if (pairs.length === 0) return "{}"
    return `{\n${pairs.map(([key, item]) => `${pad}${string(key)}: ${pythonLiteral(item, depth + 4)},\n`).join("")}${close}}`
  }
  return String(value)
}

const pythonPart = ({ name, value, contentType }: FormPart) => {
  const type = contentType ? `, ${string(contentType)}` : ""
  const content =
    typeof value === "string"
      ? `(None, ${string(value)}${type})`
      : `(${string(value.name)}, open(${string(value.name)}, "rb")${type})`
  return `        (${string(name)}, ${content}),\n`
}

const pythonBody = (request: HttpRequest) => {
  if (request.form) return `files=[\n${request.form.map(pythonPart).join("")}    ]`
  const json = jsonBody(request)
  if (json) return `json=${pythonLiteral(json.value, 4)}`
  if (typeof request.body === "string") return `data=${string(request.body)}`
  const file = fileOf(request.body)
  return file && `data=open(${string(file.name)}, "rb")`
}

const PYTHON_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"]

/** Python for the `requests` library. Chosen files are opened by name from the working directory. */
export const toPython = (request: HttpRequest) => {
  const method = request.method.toLowerCase()
  const known = PYTHON_METHODS.includes(method)
  const headers = without(
    request.headers,
    request.form !== undefined || jsonBody(request) !== undefined,
  )
  const body = pythonBody(request)
  const args = [
    ...(known ? [] : [string(request.method)]),
    string(request.url),
    ...(Object.keys(headers).length > 0 ? [`headers=${pythonLiteral(headers, 4)}`] : []),
    ...(body ? [body] : []),
  ]
  const call = `requests.${known ? method : "request"}`
  return `import requests\n\nresponse = ${call}(\n${args.map((arg) => `    ${arg},\n`).join("")})`
}
