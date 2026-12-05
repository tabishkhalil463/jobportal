"use client";

import { useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, AlignLeft, AlignCenter, AlignRight, IndentIncrease, IndentDecrease, Link, Unlink, Undo2, Redo2, RemoveFormatting, type LucideIcon } from "lucide-react";
import type { Field } from "./workflow-types";

const Blocks = Extension.create({
  name: "blockClasses",
  addGlobalAttributes() {
    return [{ types: ["paragraph", "heading"], attributes: {
      textAlign: {
        default: "left",
        parseHTML: element => ["center", "right"].find(value => element.classList.contains("align-" + value)) ?? element.style.textAlign ?? "left",
        renderHTML: () => ({}),
      },
      indent: {
        default: 0,
        parseHTML: element => Number(element.className.match(/indent-([1-4])/)?.[1] ?? 0),
        renderHTML: attributes => ({ class: ["align-" + attributes.textAlign, attributes.indent ? "indent-" + attributes.indent : ""].filter(Boolean).join(" ") }),
      },
    } }];
  },
});

export default function RichTextEditor({ field }: { field: Field }) {
  const [html, setHtml] = useState(String(field.value ?? ""));
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState("");
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, blockquote: false, codeBlock: false, code: false,
        horizontalRule: false, link: { openOnClick: false, protocols: ["https", "http", "mailto"] } }),
      TextAlign.configure({ types: ["heading", "paragraph"] }), Blocks,
      Placeholder.configure({ placeholder: String(field.attrs.placeholder ?? "Write here…") }),
    ],
    content: html,
    editorProps: { attributes: { id: field.name, role: "textbox", "aria-multiline": "true",
      "aria-label": field.label, "aria-required": String(field.required) } },
    onUpdate: ({ editor }) => setHtml(editor.getHTML()),
  });
  const state = useEditorState({ editor, selector: ({ editor }) => editor ? {
    count: editor.getText().length,
    bold: editor.isActive("bold"), italic: editor.isActive("italic"), underline: editor.isActive("underline"),
    strike: editor.isActive("strike"), bullet: editor.isActive("bulletList"), ordered: editor.isActive("orderedList"),
    heading: editor.isActive("heading", { level: 2 }) ? "2" : editor.isActive("heading", { level: 3 }) ? "3" : "0",
    left: editor.isActive({ textAlign: "left" }), center: editor.isActive({ textAlign: "center" }), right: editor.isActive({ textAlign: "right" }),
    link: editor.isActive("link"),
  } : null });
  const tools: { label: string; Icon: LucideIcon; active?: boolean; group?: boolean; run: () => unknown }[] = [
    { label: "Bold (Ctrl+B)", Icon: Bold, active: state?.bold, run: () => editor?.chain().focus().toggleBold().run() },
    { label: "Italic (Ctrl+I)", Icon: Italic, active: state?.italic, run: () => editor?.chain().focus().toggleItalic().run() },
    { label: "Underline (Ctrl+U)", Icon: Underline, active: state?.underline, run: () => editor?.chain().focus().toggleUnderline().run() },
    { label: "Strikethrough", Icon: Strikethrough, active: state?.strike, run: () => editor?.chain().focus().toggleStrike().run() },
    { label: "Bullet list", Icon: List, active: state?.bullet, group: true, run: () => editor?.chain().focus().toggleBulletList().run() },
    { label: "Numbered list", Icon: ListOrdered, active: state?.ordered, run: () => editor?.chain().focus().toggleOrderedList().run() },
    ...(["left", "center", "right"] as const).map((alignment, index) => ({
      label: "Align " + alignment, Icon: [AlignLeft, AlignCenter, AlignRight][index], active: state?.[alignment], group: index === 0,
      run: () => editor?.chain().focus().setTextAlign(alignment).run(),
    })),
    ...[false, true].map(increase => ({
      label: increase ? "Increase indent" : "Decrease indent", Icon: increase ? IndentIncrease : IndentDecrease,
      run: () => {
        if (!editor) return;
        if (editor.isActive("listItem")) {
          if (increase) editor.chain().focus().sinkListItem("listItem").run();
          else editor.chain().focus().liftListItem("listItem").run();
        } else {
          const node = editor.isActive("heading") ? "heading" : "paragraph";
          const indent = Math.max(0, Math.min(4, Number(editor.getAttributes(node).indent ?? 0) + (increase ? 1 : -1)));
          editor.chain().focus().updateAttributes(node, { indent }).run();
        }
      },
    })),
    { label: "Insert link", Icon: Link, active: state?.link, group: true, run: () => { setUrl(String(editor?.getAttributes("link").href ?? "")); setLinkOpen(true); } },
    { label: "Remove link", Icon: Unlink, run: () => editor?.chain().focus().unsetLink().run() },
    { label: "Undo", Icon: Undo2, group: true, run: () => editor?.chain().focus().undo().run() },
    { label: "Redo", Icon: Redo2, run: () => editor?.chain().focus().redo().run() },
    { label: "Clear formatting", Icon: RemoveFormatting, run: () => editor?.chain().focus().unsetAllMarks().clearNodes().run() },
  ];
  return <div className="workflow-field rich-editor-field">
    <label htmlFor={field.name}>{field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
    <input type="hidden" name={field.name} value={html} />
    <div className="rich-editor">
      <div className="rich-toolbar" role="group" aria-label={field.label + " formatting"}>
        <select aria-label={field.label + " paragraph style"} title="Paragraph style" value={state?.heading ?? "0"}
          onChange={event => event.target.value === "0" ? editor?.chain().focus().setParagraph().run()
            : editor?.chain().focus().setHeading({ level: Number(event.target.value) as 2 | 3 }).run()}>
          <option value="0">Normal</option><option value="2">Heading 2</option><option value="3">Heading 3</option>
        </select>
        {tools.map(({ label, Icon, active, group, run }) => <button key={label} type="button" title={label}
          aria-label={label} aria-pressed={active === undefined ? undefined : active} className={group ? "rich-tool-divider" : undefined}
          onMouseDown={event => event.preventDefault()} onClick={run}><Icon size={17} /></button>)}
      </div>
      {linkOpen && <div className="rich-link-controls">
        <input type="url" aria-label="Link URL" placeholder="https://example.com" value={url} onChange={event => setUrl(event.target.value)} />
        <button type="button" className="workflow-secondary" onClick={() => {
          if (!/^(https?:\/\/|mailto:)/i.test(url)) return;
          editor?.chain().focus().extendMarkRange("link").setLink({ href: url }).run(); setLinkOpen(false);
        }}>Apply link</button>
        <button type="button" onClick={() => setLinkOpen(false)}>Cancel</button>
      </div>}
      <EditorContent editor={editor} />
    </div>
    <small>{state?.count ?? 0} / 20,000 characters</small>
    {!!field.errors.length && <p className="workflow-error-text" role="alert">{field.errors.join(" ")}</p>}
  </div>;
}
