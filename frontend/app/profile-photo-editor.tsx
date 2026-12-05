"use client";

import { useEffect, useRef, useState } from "react";
import ProfileAvatar from "./profile-avatar";
import SectionIcon from "./section-icon";
import { useTimedFeedback } from "./timed-feedback";

const endpoint = "/api/v1/profile/photo/";
const maximumSize = 5 * 1024 * 1024;
const midpoint = { x: 50, y: 50 };
type Point = { x: number; y: number };
type Dimensions = { width: number; height: number };

function cropRegion({ width, height }: Dimensions, zoom: number, position: Point) {
  const size = Math.min(width, height) / zoom;
  return { size, x: (width - size) * position.x / 100, y: (height - size) * position.y / 100 };
}

const bounded = (number: number) => Math.max(0, Math.min(100, number));

export default function ProfilePhotoEditor({ photo, onChange }: {
  photo?: string | null; onChange: (photo: string | null) => void;
}) {
  const [source, setSource] = useState<{ file: Blob; url: string }>();
  const [dimensions, setDimensions] = useState<Dimensions>();
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState<Point>(midpoint);
  const [busy, setBusy] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [error, setError] = useTimedFeedback("");
  const [notice, setNotice] = useTimedFeedback("");
  const chooser = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const avatarActions = useRef<HTMLDivElement>(null);
  const actionTrigger = useRef<HTMLButtonElement>(null);
  const drag = useRef<(Point & { start: Point }) | null>(null);
  const crop = dimensions ? cropRegion(dimensions, zoom, position) : undefined;

  useEffect(() => {
    if (!source) return;
    dialog.current?.showModal();
    return () => URL.revokeObjectURL(source.url);
  }, [source]);

  useEffect(() => {
    if (!actionsOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !avatarActions.current?.contains(event.target)) setActionsOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [actionsOpen]);

  function closeActions() {
    setActionsOpen(false);
    actionTrigger.current?.focus();
  }

  function pickPhoto() {
    closeActions();
    chooser.current?.click();
  }

  function choose(file: Blob) {
    setError("");
    setNotice("");
    if (file.size > maximumSize || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG or WebP image up to 5 MB.");
      return;
    }
    setZoom(1);
    setPosition(midpoint);
    setDimensions(undefined);
    setSource({ file, url: URL.createObjectURL(file) });
  }

  async function edit() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint + "?original=1", { cache: "no-store" });
      if (!response.ok) throw new Error();
      choose(await response.blob());
    } catch {
      setError("The original photo couldn’t be opened. Choose a new photo to replace it.");
    } finally {
      setBusy(false);
    }
  }

  function close() {
    dialog.current?.close();
    setSource(undefined);
    setError("");
  }

  async function update(remove = false) {
    if (busy || (!remove && (!source || !image.current || !crop))) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      body.set("action", remove ? "remove" : "save");
      if (!remove && source && crop && image.current) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 320;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Your browser couldn’t crop this photo.");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, 320, 320);
        context.drawImage(image.current, crop.x, crop.y, crop.size, crop.size, 0, 0, 320, 320);
        const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.9));
        if (!result) throw new Error("Your browser couldn’t crop this photo.");
        body.set("photo", result, "crop.jpg");
        body.set("original", source.file, "original");
      }
      const csrf = await fetch("/api/v1/auth/csrf/", { cache: "no-store" });
      if (!csrf.ok) throw new Error("Refresh the page and try again.");
      const response = await fetch(endpoint, {
        method: "POST", body, headers: { "X-CSRFToken": (await csrf.json()).csrf_token },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "The photo couldn’t be saved.");
      onChange(result.photo);
      close();
      setNotice(remove ? "Profile photo removed." : "Profile photo updated.");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The photo couldn’t be updated.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="profile-photo-editor">
    <div className="profile-photo-avatar" ref={avatarActions}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setActionsOpen(false); }}
      onKeyDown={event => {
        if (actionsOpen && event.key === "Escape") {
          event.preventDefault();
          closeActions();
        }
      }}>
      <ProfileAvatar src={photo} />
      <button className="profile-photo-trigger" ref={actionTrigger} type="button" aria-label="Photo options"
        aria-expanded={actionsOpen} aria-controls={actionsOpen ? "profile-photo-options" : undefined}
        disabled={busy} onClick={() => setActionsOpen(!actionsOpen)}>
        <span><SectionIcon name={photo ? "camera" : "upload"} /></span>
      </button>
      {actionsOpen && <ul className="profile-photo-options" id="profile-photo-options" aria-label="Photo options">
        {photo && <li><button type="button" onClick={() => { closeActions(); void edit(); }}>
          <SectionIcon name="edit" />Edit</button></li>}
        <li><button type="button" onClick={pickPhoto}><SectionIcon name="upload" />{photo ? "Replace" : "Add photo"}</button></li>
        {photo && <li><button type="button" className="profile-photo-delete" onClick={() => { closeActions(); void update(true); }}>
          <SectionIcon name="delete" />Delete</button></li>}
      </ul>}
    </div>
    <input ref={chooser} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => {
      const file = event.target.files?.[0];
      if (file) choose(file);
      event.target.value = "";
    }} />
    {!source && error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {source && <dialog className="profile-photo-dialog" ref={dialog} aria-labelledby="photo-crop-heading"
      onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
      <h2 id="photo-crop-heading">Crop profile photo</h2>
      <p className="profile-crop-instructions">Drag the photo or use the controls to adjust the crop.</p>
      <div className="profile-crop-preview"
        onPointerDown={event => {
          if (!crop || busy) return;
          drag.current = { x: event.clientX, y: event.clientY, start: position };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (!drag.current || !dimensions || !crop) return;
          const scale = crop.size / event.currentTarget.clientWidth;
          const { x, y, start } = drag.current;
          setPosition({
            x: bounded(start.x - (event.clientX - x) * scale * 100 / (dimensions.width - crop.size || 1)),
            y: bounded(start.y - (event.clientY - y) * scale * 100 / (dimensions.height - crop.size || 1)),
          });
        }}
        onPointerUp={() => { drag.current = null; }}
        onLostPointerCapture={() => { drag.current = null; }}>
        <img ref={image} src={source.url} alt="Crop preview" draggable={false}
          onLoad={event => {
            const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
            if (width * height > 20_000_000) {
              setError("Choose an image smaller than 20 megapixels.");
              return;
            }
            setDimensions({ width, height });
          }}
          onError={() => setError("This image couldn’t be opened. Choose a valid JPEG, PNG or WebP image.")}
          style={crop && dimensions ? {
            width: `${dimensions.width / crop.size * 100}%`,
            height: `${dimensions.height / crop.size * 100}%`,
            left: `${-crop.x / crop.size * 100}%`,
            top: `${-crop.y / crop.size * 100}%`,
          } : { visibility: "hidden" }} />
      </div>
      <div className="profile-crop-controls">
        <label>Zoom <input type="range" min="1" max="3" step=".05" value={zoom}
          onChange={event => setZoom(Number(event.target.value))} disabled={!crop || busy} /></label>
        <label>Horizontal position <input type="range" min="0" max="100" value={position.x}
          onChange={event => setPosition(previous => ({ ...previous, x: Number(event.target.value) }))} disabled={!crop || busy} /></label>
        <label>Vertical position <input type="range" min="0" max="100" value={position.y}
          onChange={event => setPosition(previous => ({ ...previous, y: Number(event.target.value) }))} disabled={!crop || busy} /></label>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="profile-form-actions">
        <button type="button" className="workflow-secondary" onClick={close} disabled={busy}>Cancel</button>
        <button type="button" className="primary" onClick={() => update()} disabled={!dimensions || busy}>{busy ? "Saving…" : "Save photo"}</button>
      </div>
    </dialog>}
  </div>;
}
