import type { Callback } from "@spectile/core"
import {
  Markdown,
  Operation,
  RequestBody,
  useOperation,
  useOperationContext,
  useRequestBody,
  useRequestBodyMedia,
} from "@spectile/react"
import { Fragment } from "react"
import { DocsLink, Heading, SectionTitle, Tag, mediaTypeLabel, statusLabel } from "./bits"
import { useTheme } from "./context"
import { LockIcon } from "./icons"
import { OperationUiProvider } from "./operation-state"
import { Overview } from "./overview"
import { Parameters } from "./parameters"
import { Panel, TryItButton, TryItPlacement } from "./placements"
import { Responses } from "./responses"
import { SchemaView } from "./schema"

const PLACEHOLDER = /(\{[^}]+\})/

/** The path with `{placeholders}` marked, so they can take the accent color. */
export const OperationPath = () => (
  <code className="spectile-path">
    {useOperationContext()
      .path.split(PLACEHOLDER)
      .map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="spectile-placeholder">
            {part}
          </span>
        ) : (
          part
        ),
      )}
  </code>
)

const OperationHeader = () => {
  const { summary, path, deprecated, kind, externalDocs } = useOperationContext()
  return (
    <header className="spectile-operation-header">
      <div className="spectile-title-row">
        <Heading className="spectile-operation-title">{summary ?? path}</Heading>
        {deprecated && <Tag tone="deprecated">deprecated</Tag>}
      </div>
      <TryItButton />
      <div className="spectile-operation-line">
        {kind === "webhook" && <Tag tone="webhook">Webhook</Tag>}
        <Operation.Method className="spectile-method" />
        <OperationPath />
      </div>
      <Operation.Description className="spectile-operation-description spectile-prose" />
      <DocsLink externalDocs={externalDocs} />
    </header>
  )
}

/** "Request body · JSON · required". */
const RequestBodyHeading = () => {
  const { required, content } = useRequestBody()
  const [single] = content
  return (
    <div className="spectile-section-heading">
      <SectionTitle>Request body</SectionTitle>
      {content.length > 1 ? (
        <RequestBody.MediaSelect
          className="spectile-select"
          data-size="small"
          aria-label="Content type"
        />
      ) : (
        single && <span className="spectile-media-type">{mediaTypeLabel(single.mediaType)}</span>
      )}
      {required && <Tag tone="required">required</Tag>}
    </div>
  )
}

/** The heading, then the body's description, then its fields. */
const RequestBodyContent = () => {
  const media = useRequestBodyMedia()
  const description = <RequestBody.Description className="spectile-description spectile-prose" />
  return media?.schema ? (
    <SchemaView
      key={media.mediaType}
      schema={media.schema}
      label="Request body schema"
      header={<RequestBodyHeading />}
      intro={description}
      usage="request"
    />
  ) : (
    <>
      <RequestBodyHeading />
      {description}
    </>
  )
}

const RequestBodySection = () => (
  <RequestBody.Root asChild>
    <section className="spectile-section">
      <RequestBodyContent />
    </section>
  </RequestBody.Root>
)

/** "Authorization: apiKey, or oauth (read:pets) and tenant". An empty requirement means it also works without. */
const Authorization = () => {
  const { security } = useOperationContext()
  const alternatives = security.filter(({ schemes }) => schemes.length > 0)
  if (alternatives.length === 0) return null
  return (
    <p className="spectile-authorization">
      <LockIcon /> Authorization:{" "}
      {alternatives.map(({ schemes }, index) => (
        <Fragment key={index}>
          {index > 0 && ", or "}
          {schemes.map(({ name, scopes }, position) => (
            <Fragment key={name}>
              {position > 0 && " and "}
              <span className="spectile-name">{name}</span>
              {scopes.map((scope) => (
                <code key={scope} className="spectile-value">
                  {scope}
                </code>
              ))}
            </Fragment>
          ))}
        </Fragment>
      ))}
      {alternatives.length < security.length && ", or none"}
    </p>
  )
}

export const RequestDetails = () => {
  const { parameters } = useOperationContext()
  return (
    <>
      <Authorization />
      <Parameters parameters={parameters} />
      <RequestBodySection />
    </>
  )
}

const CallbackItem = ({ callback }: { callback: Callback }) => (
  <div role="listitem" className="spectile-row">
    <div className="spectile-row-line">
      <span className="spectile-method" data-method={callback.method}>
        {callback.method.toUpperCase()}
      </span>
      <code className="spectile-path">{callback.expression}</code>
      <span className="spectile-type">{callback.name}</span>
      {callback.deprecated && <Tag tone="deprecated">deprecated</Tag>}
    </div>
    <Markdown
      source={callback.description ?? callback.summary}
      className="spectile-description spectile-prose"
    />
    {callback.requestBody?.content.map(
      (media) =>
        media.schema && (
          <SchemaView
            key={media.mediaType}
            schema={media.schema}
            label={`${callback.name} ${media.mediaType} schema`}
            header={<span className="spectile-media-type">{mediaTypeLabel(media.mediaType)}</span>}
            usage="response"
          />
        ),
    )}
    {callback.responses.length > 0 && (
      <p className="spectile-constraints">
        Respond with {callback.responses.map(({ status }) => statusLabel(status)).join(", ")}
      </p>
    )}
  </div>
)

/** Requests the API sends back later, to a URL the original request gave it. */
export const Callbacks = () => {
  const { callbacks } = useOperationContext()
  if (callbacks.length === 0) return null
  return (
    <section className="spectile-section">
      <SectionTitle>Callbacks</SectionTitle>
      <div role="list" className="spectile-rows">
        {callbacks.map((callback) => (
          <CallbackItem
            key={`${callback.name} ${callback.expression} ${callback.method}`}
            callback={callback}
          />
        ))}
      </div>
    </section>
  )
}

const OperationDetails = () => {
  const { responses } = useOperationContext()
  return (
    <>
      <TryItPlacement />
      <RequestDetails />
      <Responses responses={responses} />
      <Callbacks />
    </>
  )
}

/** The active operation as a page, with the panel beside it when there is room. */
export const OperationPage = () => {
  const operation = useOperation()
  const { tryIt, mainLandmark } = useTheme()
  const Content = mainLandmark ? "main" : "div"
  if (!operation) return <Overview />
  return (
    <OperationUiProvider key={operation.id} operation={operation}>
      <Operation.Root operation={operation} className="spectile-operation-page">
        <Content className="spectile-content">
          <OperationHeader />
          <OperationDetails />
        </Content>
        {tryIt === "panel" && <Panel />}
      </Operation.Root>
    </OperationUiProvider>
  )
}
