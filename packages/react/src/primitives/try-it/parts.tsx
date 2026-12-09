import {
  type BodyField,
  type FileLike,
  type Parameter as ParameterModel,
  toCurlTokens,
} from "@spectile/core"
import { formatBytes, formatDuration } from "@spectile/headless"
import { useLayoutEffect, useMemo, useRef } from "react"
import { useTryIt, useTryItSettings } from "../../hooks"
import { type DescriptionProps, Markdown } from "../../markdown"
import { useSpectile } from "../../provider"
import {
  Primitive,
  type PrimitiveProps,
  Text,
  type TextProps,
  mergeProps,
  useComposedRefs,
} from "../../primitive"
import { useOperationContext } from "../operation/context"
import { TryItProvider, useTryItContext } from "./context"

export type RootProps = PrimitiveProps<"form">

/** A form for the surrounding `Operation.Root`. Submitting it sends the request. */
export const Root = (props: RootProps) => {
  const tryIt = useTryIt(useOperationContext().id)
  return (
    <TryItProvider value={tryIt}>
      <Primitive as="form" {...mergeProps(tryIt.getFormProps(), props)} />
    </TryItProvider>
  )
}

export type ParameterProps = PrimitiveProps<"input"> & { parameter: ParameterModel }

export const Parameter = ({ parameter, ...props }: ParameterProps) => (
  <Primitive as="input" {...mergeProps(useTryItContext().getParameterProps(parameter), props)} />
)

export type BodyProps = PrimitiveProps<"textarea">

/** Renders nothing when the operation takes no request body, or when it's filled in with `Field`s or a `BodyFile`. */
export const Body = (props: BodyProps) => {
  const { requestBody } = useOperationContext()
  const tryIt = useTryItContext()
  if (!requestBody || tryIt.bodyFields.length > 0 || tryIt.fileBody) return null
  return <Primitive as="textarea" {...mergeProps(tryIt.getBodyProps(), props)} />
}

export type FieldProps = PrimitiveProps<"input"> & { field: BodyField }

export type BodyFileProps = PrimitiveProps<"input">

/** Browsers keep showing chosen files, so clear the input when the draft's files are cleared, e.g. by `reset`. */
const useClearedFiles = (files: FileLike[] | undefined) => {
  const ref = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    const input = ref.current
    if (input?.type === "file" && !files?.length && input.files?.length) input.value = ""
  }, [files])
  return ref
}

/** A file input for a body sent as one file, e.g. `application/octet-stream`. Renders nothing for any other body. */
export const BodyFile = ({ ref, ...props }: BodyFileProps) => {
  const tryIt = useTryItContext()
  const { file } = tryIt.draft
  const composedRef = useComposedRefs(ref, useClearedFiles(useMemo(() => file && [file], [file])))
  if (!tryIt.fileBody) return null
  return <Primitive as="input" {...mergeProps(tryIt.getBodyFileProps(), props)} ref={composedRef} />
}

/** One property of a form or multipart body: a file input for files, else a text input. */
export const Field = ({ field, ref, ...props }: FieldProps) => {
  const tryIt = useTryItContext()
  const composedRef = useComposedRefs(ref, useClearedFiles(tryIt.draft.files[field.name]))
  return (
    <Primitive as="input" {...mergeProps(tryIt.getFieldProps(field), props)} ref={composedRef} />
  )
}

export type SendProps = PrimitiveProps<"button">

export const Send = (props: SendProps) => (
  <Primitive as="button" {...mergeProps(useTryItContext().getSendProps(), props)} />
)

const useResponse = () => {
  const { result } = useTryItContext()
  return result.status === "done" ? result.response : undefined
}

export const Status = (props: TextProps) => {
  const response = useResponse()
  return (
    <Text
      value={response && `${response.status} ${response.statusText}`.trim()}
      data-status={response?.status}
      data-ok={response && response.status >= 200 && response.status < 300 ? "" : undefined}
      {...props}
    />
  )
}

/** How long the response took, e.g. `85 ms`. */
export const Duration = (props: TextProps) => {
  const response = useResponse()
  return <Text value={response && formatDuration(response.duration)} {...props} />
}

/** The size of the response body, e.g. `1.5 KB`. */
export const Size = (props: TextProps) => {
  const response = useResponse()
  return <Text value={response && formatBytes(response.size)} {...props} />
}

export const ResponseBody = (props: TextProps) => <Text value={useResponse()?.body} {...props} />

/** `data-network` when no response came back, e.g. the browser blocked the request. */
export const Error = (props: TextProps) => {
  const { result } = useTryItContext()
  const error = result.status === "error" ? result : undefined
  return (
    <Text
      value={error?.error}
      role="alert"
      data-network={error?.network ? "" : undefined}
      {...props}
    />
  )
}

/** The request as curl. Placeholders for missing required values are `<span data-missing>`s. */
export const Curl = (props: TextProps) => {
  const tokens = toCurlTokens(useTryItContext().request)
  return (
    <Text
      value={tokens.map((token, index) =>
        token.missing ? (
          <span key={index} data-missing="">
            {token.text}
          </span>
        ) : (
          token.text
        ),
      )}
      {...props}
    />
  )
}

export type CancelProps = PrimitiveProps<"button">

/** Stops the pending request. Renders only while one is pending. */
export const Cancel = (props: CancelProps) => {
  const { result, cancel } = useTryItContext()
  if (result.status !== "pending") return null
  return (
    <Primitive as="button" {...mergeProps({ type: "button" as const, onClick: cancel }, props)} />
  )
}

export type ServerProps = PrimitiveProps<"input">

/** The base URL of the request. Typing here wins over `ServerSelect` and `ServerVariable`. */
export const Server = (props: ServerProps) => (
  <Primitive as="input" {...mergeProps(useTryItContext().getServerProps(), props)} />
)

export type ServerSelectProps = PrimitiveProps<"select">

/** Renders nothing when the operation has a single server. Defaults to one option per server. */
export const ServerSelect = ({ children, ...props }: ServerSelectProps) => {
  const { servers } = useOperationContext()
  const tryIt = useTryItContext()
  if (servers.length < 2) return null
  return (
    <Primitive as="select" {...mergeProps(tryIt.getServerSelectProps(), props)}>
      {children ??
        servers.map((server, index) => (
          <option key={index} value={index}>
            {server.description ?? server.url}
          </option>
        ))}
    </Primitive>
  )
}

export type ServerVariableProps = Omit<PrimitiveProps<"input">, "name"> & { name: string }

/**
 * A `<select>` when the variable lists its values, otherwise an `<input>`.
 * Renders nothing when the chosen server has no such variable.
 */
export const ServerVariable = ({ name, children, ...props }: ServerVariableProps) => {
  const { servers } = useOperationContext()
  const tryIt = useTryItContext()
  const variable = servers[tryIt.serverIndex]?.variables[name]
  if (!variable) return null
  const merged = mergeProps(tryIt.getServerVariableProps(name), props)
  if (!variable.enum) return <Primitive as="input" {...merged} />
  return (
    <Primitive as="select" {...(merged as PrimitiveProps<"select">)}>
      {children ??
        variable.enum.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
    </Primitive>
  )
}

export type CredentialProps = PrimitiveProps<"input"> & {
  /** The security scheme's name. */
  scheme: string
  /** For HTTP Basic: which half of the credential this input edits. */
  field?: "username" | "password"
}

export type CredentialDescriptionProps = DescriptionProps & { scheme: string }

/** The security scheme's description, shown under its credential field. */
export const CredentialDescription = ({ scheme, ...props }: CredentialDescriptionProps) => {
  const { securitySchemes } = useSpectile().model
  const { description } = securitySchemes.find(({ name }) => name === scheme) ?? {}
  return <Markdown source={description} {...props} />
}

/** A token, API key, username or password. Works anywhere inside `SpectileProvider`. */
export const Credential = ({ scheme, field, ...props }: CredentialProps) => (
  <Primitive
    as="input"
    {...mergeProps(useTryItSettings().getCredentialProps(scheme, field), props)}
  />
)
