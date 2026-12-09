import {
  type Header,
  type Parameter as ParameterModel,
  getMergedSchema,
  parameterKey,
} from "@spectile/core"
import { groupParameters, schemaConstraintsLabel, schemaDefaultLabel } from "@spectile/headless"
import { Parameter, useParameter, useSpectile } from "@spectile/react"
import { SectionTitle, Tag, TypeWithValues } from "./bits"
import { typeLabel } from "./labels"

const LOCATION_LABELS = { path: "Path", query: "Query", header: "Header", cookie: "Cookie" }

const useParameterSchema = () => {
  const { model } = useSpectile()
  const { schema, content } = useParameter()
  const ref = schema ?? content[0]?.schema
  return ref && getMergedSchema(model, ref)
}

const Details = () => {
  const node = useParameterSchema()
  const constraints = node && schemaConstraintsLabel(node)
  return constraints ? <p className="spectile-constraints">{constraints}</p> : null
}

const TypeLine = () => {
  const { model } = useSpectile()
  const node = useParameterSchema()
  const defaultLabel = node && schemaDefaultLabel(node)
  return (
    <>
      <TypeWithValues type={node && typeLabel(model, node)} node={node} />
      {defaultLabel && <span className="spectile-type">{defaultLabel}</span>}
    </>
  )
}

export const ParameterRow = ({ parameter }: { parameter: ParameterModel | Header }) => (
  <Parameter.Root parameter={parameter} className="spectile-row" role="listitem">
    <div className="spectile-row-line">
      <Parameter.Name className="spectile-name" />
      <TypeLine />
      {parameter.required && <Tag tone="required">required</Tag>}
      {parameter.deprecated && <Tag tone="deprecated">deprecated</Tag>}
    </div>
    <Parameter.Description className="spectile-description spectile-prose" />
    <Details />
  </Parameter.Root>
)

/** One section per location: path, query, header, cookie. */
export const Parameters = ({ parameters }: { parameters: ParameterModel[] }) =>
  groupParameters(parameters).map(({ location, parameters: located }) => (
    <section key={location} className="spectile-section">
      <SectionTitle>{LOCATION_LABELS[location]} parameters</SectionTitle>
      <div role="list" className="spectile-rows">
        {located.map((parameter) => (
          <ParameterRow key={parameterKey(parameter)} parameter={parameter} />
        ))}
      </div>
    </section>
  ))
