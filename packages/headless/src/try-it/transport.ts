import { type HttpRequest, formatResponseBody, isTextMediaType } from "@spectile/core"
import type { FetchLike, ResponseLike, TryItResult } from "./types"

export type Controller = { signal?: unknown; abort: () => void }

const errorMessage = (error: unknown) => {
  if (error instanceof TypeError) {
    return `${error.message.replace(/\.$/, "")}. The server may be unreachable, or may not allow requests from this page (CORS).`
  }
  return error instanceof Error ? error.message : String(error)
}

const BODILESS = ["GET", "HEAD"]

const isValidUrl = (url: string) => {
  const { URL } = globalThis as { URL?: new (url: string, base: string) => unknown }
  if (!URL) return true
  try {
    // Relative URLs are fine: the browser resolves them against the page.
    new URL(url, "http://localhost")
    return true
  } catch {
    return false
  }
}

/** What `fetch` would refuse with a `TypeError`, which would otherwise read as a network failure. */
const requestProblem = ({ url, headers }: HttpRequest) => {
  if (!isValidUrl(url)) return `${url} is not a valid URL`
  const name = Object.keys(headers).find((key) => /[^\t\x20-\x7e\x80-\xff]/.test(headers[key]!))
  return name && `The ${name} header has characters that can't be sent in a header`
}

const readHeaders = (response: ResponseLike) => {
  const headers: Record<string, string> = {}
  response.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value
  })
  return headers
}

const readBody = async (response: ResponseLike, contentType?: string) => {
  if (!isTextMediaType(contentType) && response.blob) {
    const blob = await response.blob()
    return { body: "", blob, size: blob.size }
  }
  const text = await response.text()
  return {
    body: formatResponseBody(text, contentType),
    size: new TextEncoder().encode(text).byteLength,
  }
}

export const createController = (): Controller => {
  const AbortControllerClass = (globalThis as { AbortController?: new () => Controller })
    .AbortController
  return AbortControllerClass ? new AbortControllerClass() : { abort: () => {} }
}

export const globalFetch = () => (globalThis as { fetch?: FetchLike }).fetch

const fetchBody = (body: HttpRequest["body"]) =>
  Array.isArray(body) ? new Blob(body as unknown as Blob[]) : body

/** Sends the request and settles as `done` or `error`; never rejects. */
export const fetchResult = async (
  fetchRequest: FetchLike,
  { url, method, headers, body }: HttpRequest,
  signal?: unknown,
): Promise<TryItResult> => {
  const problem = requestProblem({ url, method, headers })
  if (problem) return { status: "error", error: problem }
  const started = Date.now()
  try {
    const response = await fetchRequest(url, {
      method,
      headers,
      body: BODILESS.includes(method) ? undefined : fetchBody(body),
      signal,
    })
    const received = readHeaders(response)
    const content = await readBody(response, received["content-type"])
    const { status, statusText } = response
    return {
      status: "done",
      response: {
        status,
        statusText,
        headers: received,
        ...content,
        duration: Date.now() - started,
      },
    }
  } catch (error) {
    return {
      status: "error",
      error: errorMessage(error),
      ...(error instanceof TypeError && { network: true as const }),
    }
  }
}
