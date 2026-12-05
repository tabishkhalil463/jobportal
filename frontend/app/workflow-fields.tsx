"use client";

import { useState } from "react";
import { AccountField } from "./account-form";
import type { Field, Formset } from "./workflow-types";
import CountryCodePicker from "./country-code-picker";

function TextHelp({ text }: { text: string }) {
  if (!text) return null;
  return <small>{text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()}</small>;
}

export function WorkflowField({ field }: { field: Field }) {
  const value = field.value == null ? "" : String(field.value);
  const [selected, setSelected] = useState(value);
  const errorId = field.errors.length ? `${field.name}-errors` : undefined;
  const validity = { "aria-invalid": errorId ? true : undefined, "aria-describedby": errorId };
  if (field.name === "country_code") return <CountryCodePicker field={field} />;
  if (field.kind === "hidden") return <input type="hidden" name={field.name} value={value} />;
  if (field.kind === "password") return <AccountField name={field.name} label={field.label} type="password"
    autoComplete={String(field.attrs.autocomplete ?? "new-password")} required={field.required}
    errors={{ [field.name]: field.errors }} />;
  if (field.kind === "checkbox" && field.name === "is_active") return (
    <div className="workflow-field">
      <input type="hidden" name={field.name} value="false" />
      <label className="job-status-control">
        <input type="checkbox" className="job-status-switch" role="switch" name={field.name} value="true"
          defaultChecked={field.value === true || value === "true"} {...validity} />
        {field.label}
      </label>
      <TextHelp text={field.help} />
      {errorId && <p className="workflow-error-text" id={errorId}>{field.errors.join(" ")}</p>}
    </div>
  );
  if (field.kind === "checkbox") return (
    <div>
      <label className="workflow-check">
        <input type="checkbox" name={field.name} required={field.required} {...validity}
          defaultChecked={field.value === true || value === "on" || value === "True"} />
        {field.label}
      </label>
      {errorId && <p className="workflow-error-text" id={errorId}>{field.errors.join(" ")}</p>}
    </div>
  );

  return (
    <div className="workflow-field">
      <label htmlFor={field.name}>{field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
      {field.kind === "textarea" ? (
        <textarea id={field.name} name={field.name} defaultValue={value} required={field.required} rows={4}
          maxLength={field.attrs.maxlength ? Number(field.attrs.maxlength) : undefined} {...validity} />
      ) : field.options ? (
        <select id={field.name} name={field.name} required={field.required} {...validity}
          multiple={field.kind === "multiple"}
          defaultValue={field.kind === "multiple" ? (Array.isArray(field.value) ? field.value : []) : value}
          onChange={field.other ? (event) => setSelected(event.target.value) : undefined}>
          {field.options.map((option, index) => <option key={index} value={option.value}>{option.label}</option>)}
        </select>
      ) : (
        <input id={field.name} name={field.name} type={field.kind} required={field.required} {...validity}
          placeholder={field.attrs.placeholder ? String(field.attrs.placeholder) : undefined}
          defaultValue={field.kind === "file" ? undefined : value}
          autoComplete={String(field.attrs.autocomplete ?? (field.kind === "password" ? "new-password" : ""))}
          min={field.attrs.min} max={field.attrs.max} step={field.attrs.step}
          accept={field.attrs.accept ? String(field.attrs.accept) : undefined}
          pattern={field.attrs.pattern ? String(field.attrs.pattern) : undefined}
          onChange={event => {
            if (field.name === "phone") {
              const digits = event.target.value.replace(/\D/g, "");
              event.target.setCustomValidity(digits.length < 7 || digits.length > 15 ? "Enter a valid phone number with 7–15 digits." : "");
              return;
            }
            if (field.name !== "resume") return;
            const file = event.target.files?.[0];
            event.target.setCustomValidity(file && (file.size > 5 * 1024 * 1024 || !/\.(pdf|docx?)$/i.test(file.name))
              ? "Upload a PDF, DOC or DOCX résumé of 5 MB or smaller." : "");
          }}
          maxLength={field.attrs.maxlength ? Number(field.attrs.maxlength) : undefined} />
      )}
      {field.other && selected === "Other" && (
        <label className="workflow-other">
          Other {field.label.toLowerCase()}
          <input name={field.other.name} type="text" defaultValue={field.other.value} maxLength={100} />
        </label>
      )}
      <TextHelp text={field.help} />
      {errorId && <p className="workflow-error-text" id={errorId}>{field.errors.join(" ")}</p>}
    </div>
  );
}

export function WorkflowFormset({ group }: { group: Formset }) {
  const [additional, setAdditional] = useState(0);
  const total = group.forms.length + additional;
  const forms = [...group.forms, ...Array.from({ length: additional }, (_, index) => {
    const position = String(group.forms.length + index);
    return {
      ...group.empty,
      fields: group.empty.fields.map((field) => ({
        ...field,
        name: field.name.replace("__prefix__", position),
        other: field.other ? { ...field.other, name: field.other.name.replace("__prefix__", position) } : undefined,
      })),
    };
  })];
  return (
    <section className="workflow-formset">
      <h3>{group.title}</h3>
      {group.management.map((field) => (
        <input type="hidden" key={field.name} name={field.name}
          value={field.name === `${group.prefix}-TOTAL_FORMS` ? total : String(field.value ?? "")} />
      ))}
      {group.errors.map((message) => <p className="workflow-error-text" key={message}>{message}</p>)}
      {forms.map((form, index) => (
        <fieldset className="workflow-repeat" key={index}>
          <legend>Entry {index + 1}</legend>
          <div className="workflow-fields">
            {form.fields.map((field) => <WorkflowField key={field.name} field={field} />)}
          </div>
        </fieldset>
      ))}
      <button className="workflow-secondary" type="button" onClick={() => setAdditional(additional + 1)}>Add entry</button>
    </section>
  );
}
