"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import "flag-icons/css/flag-icons.min.css";
import type { Field } from "./workflow-types";

const regions = new Intl.DisplayNames(["en"], { type: "region" });

const searchable = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const territoryFlags: Record<string, string> = { AC: "sh-ac", TA: "sh-ta" };

function CountryFlag({ region }: { region: string }) {
  return <span className={`fi fi-${territoryFlags[region] ?? region.toLowerCase()}`} aria-hidden="true" />;
}

export default function CountryCodePicker({ field }: { field: Field }) {
  const [selected, setSelected] = useState(String(field.value ?? ""));
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const activeOption = useRef<HTMLLIElement>(null);
  const options = (field.options ?? []).map(option => ({
    ...option,
    name: option.value === "existing" ? option.label : regions.of(option.value) ?? option.value,
  })).sort((left, right) => left.name.localeCompare(right.name, "en"));
  const filtered = options.filter(option => searchable(`${option.name} ${option.value} ${option.label}`).includes(searchable(query.trim())));
  const current = options.find(option => option.value === selected);
  const currentOption = filtered[active];
  const errorId = field.errors.length ? "country-code-error" : undefined;

  useEffect(() => {
    if (open) search.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open) activeOption.current?.scrollIntoView({ block: "nearest" });
  }, [active, open, query]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function choose(region: string) {
    setSelected(region);
    close();
  }

  function show() {
    setQuery("");
    setActive(Math.max(0, options.findIndex(option => option.value === selected)));
    setOpen(true);
  }

  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (currentOption) choose(currentOption.value);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (filtered.length) setActive((active + (event.key === "ArrowDown" ? 1 : -1) + filtered.length) % filtered.length);
    }
  }

  return <div className="workflow-field country-code-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <label htmlFor="country-code-trigger">Country code</label>
    <input type="hidden" name={field.name} value={selected} />
    <button id="country-code-trigger" className="country-code-trigger" type="button" ref={trigger}
      aria-expanded={open} aria-controls="country-code-popup" aria-describedby={errorId}
      aria-invalid={!!errorId} onClick={open ? close : show} onKeyDown={event => {
        if (event.key === "ArrowDown" && !open) {
          event.preventDefault();
          show();
        }
      }}>
      {current && current.value !== "existing" && <CountryFlag region={current.value} />}
      <span>{current?.value === "existing" ? current.name : current ? `${current.name} ${current.label}` : "Select a country"}</span>
      <span aria-hidden="true">▾</span>
    </button>
    {open && <div className="country-code-popup" id="country-code-popup">
      <input ref={search} role="combobox" type="search" aria-label="Search countries or calling codes"
        aria-controls="country-code-options" aria-expanded="true" aria-autocomplete="list"
        aria-activedescendant={currentOption ? `country-${currentOption.value}` : undefined}
        placeholder="Search country or code" value={query} onKeyDown={keys}
        onChange={event => { setQuery(event.target.value); setActive(0); }} />
      <ul role="listbox" id="country-code-options" aria-label="Country codes">
        {filtered.map((option, index) => <li role="option" key={option.value} id={`country-${option.value}`}
          ref={index === active ? activeOption : undefined} aria-selected={option.value === selected}
          className={index === active ? "country-code-active" : undefined}
          onMouseDown={event => event.preventDefault()} onClick={() => choose(option.value)}>
          {option.value !== "existing" && <CountryFlag region={option.value} />}
          <span>{option.name}</span>{option.value !== "existing" && <span>{option.label}</span>}
        </li>)}
      </ul>
      {!filtered.length && <p role="status">No matching countries.</p>}
    </div>}
    {errorId && <p className="workflow-error-text" id={errorId}>{field.errors.join(" ")}</p>}
  </div>;
}
