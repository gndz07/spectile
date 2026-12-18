import { type Link, type Response as ResponseModel, findOperation } from "@spectile/core"
import { operationHash } from "@spectile/headless"
import { Markdown, Response, useSpectile } from "@spectile/react"
import { useId, useState } from "react"
import { SectionTitle, mediaTypeLabel, statusCodeLabel, statusReason, statusTone } from "./bits"
import { useTheme } from "./context"
import { CollapsibleExample } from "./examples"
import { ChevronIcon } from "./icons"
import { useOperationUi } from "./operation-state"
import { ParameterRow } from "./parameters"
import { Collapse } from "./presence"
import { SchemaView } from "./schema"

const ResponseBody = ({ response }: { response: ResponseModel }) => {
  const { tryIt } = useTheme()
  if (response.content.length === 0) return <p className="spectile-muted">No content</p>
  return response.content.map((media) => (
    <div key={media.mediaType} className="spectile-media">
      {media.schema && (
        <SchemaView
          schema={media.schema}
          label={`${response.status} ${media.mediaType} schema`}
          header={<span className="spectile-media-type">{mediaTypeLabel(media.mediaType)}</span>}
          usage="response"
        />
      )}
      {tryIt !== "panel" && <CollapsibleExample media={media} usage="response" />}
    </div>
  ))
}

/** Where the link leads: the operation's page when the spec has it and deep links are on. */
const LinkTarget = ({ link }: { link: Link }) => {
  const { model } = useSpectile()
  const { deepLinks } = useTheme()
  const target = findOperation(model, link.operationId)
  const label = target?.summary ?? link.operationId ?? link.operationRef
  if (label === undefined) return null
  return target && deepLinks ? (
    <a href={operationHash(target.id)} className="spectile-link">
      {label}
    </a>
  ) : (
    <span className="spectile-type">{label}</span>
  )
}

const expressionText = (value: unknown) =>
  typeof value === "string" ? value : JSON.stringify(value)

/** What can be called next with values from this response. */
const Links = ({ links }: { links: Link[] }) =>
  links.length === 0 ? null : (
    <div role="list" className="spectile-rows" aria-label="Links">
      {links.map((link) => (
        <div key={link.name} role="listitem" className="spectile-row">
          <div className="spectile-row-line">
            <span className="spectile-name">{link.name}</span>
            <LinkTarget link={link} />
          </div>
          <Markdown source={link.description} className="spectile-description spectile-prose" />
          {Object.entries(link.parameters).map(([name, value]) => (
            <p key={name} className="spectile-constraints">
              {name} = <code className="spectile-value">{expressionText(value)}</code>
            </p>
          ))}
        </div>
      ))}
    </div>
  )

const sameWords = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The reason phrase unless the description says the same; `default` falls back to "Unexpected error". */
const Reason = ({ response }: { response: ResponseModel }) => {
  const reason = statusReason(response.status)
  if (response.status === "default" && !response.description)
    return <span className="spectile-status-reason">Unexpected error</span>
  if (!reason || (response.description && sameWords(reason, response.description))) return null
  return <span className="spectile-status-reason">{reason}</span>
}

const ResponseItem = ({ response }: { response: ResponseModel }) => {
  const [open, setOpen] = useState(false)
  const { tryIt } = useTheme()
  const { showExample } = useOperationUi()
  const id = useId()
  const toggle = () => {
    if (!open && tryIt === "panel") showExample(response.status)
    setOpen(!open)
  }
  return (
    <Response.Root
      response={response}
      className="spectile-response"
      data-state={open ? "open" : "closed"}
      data-tone={statusTone(response.status)}
      role="listitem"
    >
      <div
        className="spectile-response-header"
        onClick={(event) => {
          if (!(event.target as Element).closest("a")) toggle()
        }}
      >
        <button
          type="button"
          className="spectile-disclosure"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-describedby={`${id}-description`}
          onClick={(event) => {
            event.stopPropagation()
            toggle()
          }}
        >
          <ChevronIcon />
          <span className="spectile-status-code">{statusCodeLabel(response.status)}</span>{" "}
          <Reason response={response} />
        </button>
        <Response.Description id={`${id}-description`} className="spectile-prose" />
      </div>
      <Collapse open={open}>
        <div id={id} className="spectile-response-body">
          {response.headers.length > 0 && (
            <div role="list" className="spectile-rows" aria-label="Headers">
              {response.headers.map((header) => (
                <ParameterRow key={header.name} parameter={header} />
              ))}
            </div>
          )}
          <ResponseBody response={response} />
          <Links links={response.links} />
        </div>
      </Collapse>
    </Response.Root>
  )
}

export const Responses = ({ responses }: { responses: ResponseModel[] }) =>
  responses.length === 0 ? null : (
    <section className="spectile-section">
      <SectionTitle>Responses</SectionTitle>
      <div role="list" className="spectile-responses">
        {responses.map((response) => (
          <ResponseItem key={response.status} response={response} />
        ))}
      </div>
    </section>
  )
