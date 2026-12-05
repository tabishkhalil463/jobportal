"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import "flag-icons/css/flag-icons.min.css";
import type { Field } from "./workflow-types";
import currencies from "../currencies.json";

const regions = new Intl.DisplayNames(["en"], { type: "region" });

const searchable = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const territoryFlags: Record<string, string> = { AC: "sh-ac", TA: "sh-ta" };

function CountryFlag({ region }: { region: string }) {
  return <span className={`fi fi-${territoryFlags[region] ?? region.toLowerCase()}`} aria-hidden="true" />;
}

export default function CountryCodePicker({ field }: { field: Field }) {
  const currency = field.name === "currency";
  const category = field.name === "category";
  const prefix = category ? "category" : currency ? "currency" : "country-code";
  const label = category ? field.label : currency ? "Currency" : "Country code";
  const [selected, setSelected] = useState(String(field.value ?? ""));
  const [selectedCountry, setSelectedCountry] = useState("");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const activeOption = useRef<HTMLLIElement>(null);
  const baseOptions = (field.options ?? []).filter(option => option.value).map(option => ({
    ...option,
    name: category ? option.label : currency ? currencies.find(item => item.code === option.value)?.name ?? option.label
      : option.value === "existing" ? option.label : regions.of(option.value) ?? option.value,
    symbol: currency ? currencies.find(item => item.code === option.value)?.symbol ?? option.value : "",
    countries: currency ? currencies.find(item => item.code === option.value)?.countries ?? [] : [],
  }));
  const options = baseOptions.flatMap(option => currency ? option.countries.map(country => ({
    ...option, name: country.name, countries: [country], key: option.value + "-" + country.code,
  })) : [{ ...option, key: option.value }]).sort((left, right) => left.name.localeCompare(right.name, "en"));
  const filtered = options.filter(option => searchable(`${option.name} ${option.value} ${option.label} ${option.countries.map(country => country.name).join(" ")}`).includes(searchable(query.trim())));
  const current = options.find(option => option.value === selected && option.countries[0]?.code === selectedCountry)
    ?? options.find(option => option.value === selected);
  const currentOption = filtered[active];
  const errorId = field.errors.length ? prefix + "-error" : undefined;
  const flags = (option: typeof options[number]) => category ? null : currency
    ? <span className="currency-flags">{option.countries.slice(0, 3).map(country => <CountryFlag key={country.code} region={country.code} />)}</span>
    : option.value !== "existing" ? <CountryFlag region={option.value} /> : null;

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

  function choose(key: string) {
    const option = options.find(option => option.key === key);
    if (!option) return;
    setSelected(option.value);
    setSelectedCountry(option.countries[0]?.code ?? "");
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
      if (currentOption) choose(currentOption.key);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (filtered.length) setActive((active + (event.key === "ArrowDown" ? 1 : -1) + filtered.length) % filtered.length);
    }
  }

  return <div className="workflow-field country-code-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <label htmlFor={prefix + "-trigger"}>{label}{field.required && <span aria-hidden="true"> *</span>}</label>
    <input type="hidden" name={field.name} value={selected} />
    <button id={prefix + "-trigger"} className="country-code-trigger" type="button" ref={trigger}
      aria-expanded={open} aria-controls={prefix + "-popup"} aria-describedby={errorId}
      aria-invalid={!!errorId} onClick={open ? close : show} onKeyDown={event => {
        if (event.key === "ArrowDown" && !open) {
          event.preventDefault();
          show();
        }
      }}>
      {current && flags(current)}
      <span>{category ? current?.name ?? "Select job category" : current?.value === "existing" ? current.name : current ? currency ? `${current.name} (${current.symbol}) · ${current.value}` : `${current.name} ${current.label}` : currency ? "Select currency" : "Select a country"}</span>
      <span aria-hidden="true">▾</span>
    </button>
    {open && <div className="country-code-popup" id={prefix + "-popup"}>
      <input ref={search} role="combobox" type="search" aria-label={category ? "Search job categories" : currency ? "Search currencies or countries" : "Search countries or calling codes"}
        aria-controls={prefix + "-options"} aria-expanded="true" aria-autocomplete="list"
        aria-activedescendant={currentOption ? `${prefix}-${currentOption.key}` : undefined}
        placeholder={category ? "Search categories" : currency ? "Search name, code or country" : "Search country or code"} value={query} onKeyDown={keys}
        onChange={event => { setQuery(event.target.value); setActive(0); }} />
      <ul role="listbox" id={prefix + "-options"} aria-label={category ? "Job categories" : currency ? "Currencies" : "Country codes"}>
        {filtered.map((option, index) => <li role="option" key={option.key} id={`${prefix}-${option.key}`}
          ref={index === active ? activeOption : undefined} aria-selected={option.key === current?.key}
          className={index === active ? "country-code-active" : undefined}
          onMouseDown={event => event.preventDefault()} onClick={() => choose(option.key)}>
          {flags(option)}
          <span>{currency ? `${option.name} (${option.symbol})` : option.name}</span>{!category && option.value !== "existing" && <span>{currency ? option.value : option.label}</span>}
        </li>)}
      </ul>
      {!filtered.length && <p role="status">{category ? "No matching categories." : currency ? "No matching currencies." : "No matching countries."}</p>}
    </div>}
    {errorId && <p className="workflow-error-text" id={errorId}>{field.errors.join(" ")}</p>}
  </div>;
}
