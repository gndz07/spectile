import {
  type NormalizedOperation,
  type Parameter,
  type ParameterLocation,
  type SpecModel,
  parameterKey,
} from "../model"
import { type Credential, applySecurity } from "./auth"
import {
  type BodyChunk,
  type FormPart,
  type RequestBodyValue,
  encodeBody,
  isFileLike,
} from "./body"
import { isJsonMediaType } from "./media-type"
import {
  isEmptyValue,
  serializeFormParameter,
  serializeHeaderParameter,
  serializePathParameter,
  toText,
} from "./parameters"
import { fillTemplate } from "./template"

export type RequestInput = {
  /** The base URL, e.g. from `resolveServerUrl`. */
  serverUrl?: string
  /** Values by `parameterKey(parameter)`. Arrays and objects are serialized with the parameter's style. */
  parameters?: Record<string, unknown>
  /** Text, a file sent as it is, or for form and multipart bodies, values by property name (files included). */
  body?: RequestBodyValue
  mediaType?: string
  /** Credentials by security scheme name. */
  credentials?: Record<string, Credential>
}

export type HttpRequest = {
  method: string
  url: string
  headers: Record<string, string>
  /** Chunks of text and files when a multipart body holds files; send `new Blob(body)`. */
  body?: string | BodyChunk[]
  /** The parts of a `multipart/form-data` body, also encoded in `body`. */
  form?: FormPart[]
  /** `{name}` stand-ins written where required parameters have no value yet. */
  placeholders?: string[]
}

const placeholder = ({ name }: Parameter) => `{${name}}`

const UNFILLED = /\{[^}]+\}/g

const hasBody = (body?: RequestBodyValue): body is RequestBodyValue =>
  typeof body === "string"
    ? body !== ""
    : body !== undefined && (isFileLike(body) || Object.keys(body).length > 0)

/** A parameter with `content` is sent as one value in that media type, whatever its style. */
const contentText = ({ content }: Parameter, value: unknown) => {
  const [media] = content
  if (!media) return undefined
  return isJsonMediaType(media.mediaType) && typeof value !== "string"
    ? JSON.stringify(value)
    : toText(value)
}

const pathValue = (parameter: Parameter, value: unknown) => {
  const text = contentText(parameter, value)
  return text === undefined ? serializePathParameter(parameter, value) : encodeURIComponent(text)
}

const formPairs = (parameter: Parameter, value: unknown) => {
  const text = contentText(parameter, value)
  return text === undefined
    ? serializeFormParameter(parameter, value)
    : [`${encodeURIComponent(parameter.name)}=${encodeURIComponent(text)}`]
}

const headerValue = (parameter: Parameter, value: unknown) =>
  contentText(parameter, value) ?? serializeHeaderParameter(parameter, value)

export const missingParameters = (
  operation: NormalizedOperation,
  values: Record<string, unknown> = {},
): Parameter[] =>
  operation.parameters.filter(
    (parameter) => parameter.required && isEmptyValue(values[parameterKey(parameter)]),
  )

export const buildRequest = (
  model: Pick<SpecModel, "securitySchemes">,
  operation: NormalizedOperation,
  { serverUrl = "", parameters = {}, body, mediaType, credentials = {} }: RequestInput = {},
): HttpRequest => {
  const provided = operation.parameters.flatMap((parameter) => {
    const value = parameters[parameterKey(parameter)]
    return isEmptyValue(value) ? [] : [{ parameter, value }]
  })
  const located = (location: ParameterLocation) =>
    provided.filter(({ parameter }) => parameter.in === location)
  const missing = missingParameters(operation, parameters)
  const absent = (location: ParameterLocation) =>
    missing.filter((parameter) => parameter.in === location)
  const auth = applySecurity(model.securitySchemes, operation.security, credentials)

  const path = fillTemplate(operation.path, (name) => {
    const found = located("path").find(({ parameter }) => parameter.name === name)
    return found && pathValue(found.parameter, found.value)
  })
  const query = [
    ...located("query").flatMap(({ parameter, value }) => formPairs(parameter, value)),
    ...absent("query").map(
      (parameter) => `${encodeURIComponent(parameter.name)}=${placeholder(parameter)}`,
    ),
    ...auth.query,
  ].join("&")
  const cookie = [
    ...located("cookie").flatMap(({ parameter, value }) => formPairs(parameter, value)),
    ...absent("cookie").map((parameter) => `${parameter.name}=${placeholder(parameter)}`),
    ...auth.cookies,
  ].join("; ")
  const content = operation.requestBody?.content ?? []
  const media =
    content.find((candidate) => candidate.mediaType === mediaType) ??
    (mediaType === undefined ? content[0] : undefined)
  const encoded =
    operation.requestBody && hasBody(body)
      ? encodeBody(body, mediaType ?? media?.mediaType, media?.encoding)
      : undefined

  const headers = Object.fromEntries([
    ...located("header").map(({ parameter, value }) => [
      parameter.name,
      headerValue(parameter, value),
    ]),
    ...absent("header").map((parameter) => [parameter.name, placeholder(parameter)]),
    ...auth.headers,
    ...(cookie ? [["Cookie", cookie]] : []),
    ...(encoded?.contentType ? [["Content-Type", encoded.contentType]] : []),
  ])
  const placeholders = [
    ...new Set([
      ...(path.match(UNFILLED) ?? []),
      ...(["query", "header", "cookie"] as const).flatMap((location) =>
        absent(location).map(placeholder),
      ),
    ]),
  ]

  return {
    method: operation.method.toUpperCase(),
    url: `${serverUrl.replace(/\/+$/, "")}${path}${query ? `?${query}` : ""}`,
    headers,
    ...(encoded && { body: encoded.body }),
    ...(encoded?.form && { form: encoded.form }),
    ...(placeholders.length > 0 && { placeholders }),
  }
}
