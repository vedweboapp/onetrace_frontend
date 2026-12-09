"use client";
import { useEffect, useRef, useState } from "react";
import useResize from "../components/Resize";
import Inspector, { Field, Select, readFile } from "../components/Inspector";
import {
  block,
  cell,
  fieldNames,
  fonts,
  icons,
  template,
  uid,
  token,
} from "../lib/model";
import { emailHTML, merge, rowHTML } from "../lib/render";
import { importProject, validRecord } from "../lib/import";
import * as db from "../lib/storage";
const starters = [
  "Studio letter",
  "Welcome email",
  "Project update",
  "Blank template",
];
const presets = {
  "Image pair": ["Image", "Image"],
  "Image trio": ["Image", "Image", "Image"],
  "Image + text": ["Image", "Text"],
  "Text + image": ["Text", "Image"],
  "Text / image / text": ["Text", "Image", "Text"],
  "Image / text / image": ["Image", "Text", "Image"],
};
function download(name, data, type) {
  const u = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button aria-label="Close dialog" onClick={close}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
export default function Studio() {
  const [d, D] = useState(null),
    [sel, S] = useState(""),
    [tab, T] = useState("Blocks"),
    [modal, M] = useState(""),
    [mobile, Mobile] = useState(false),
    [status, Status] = useState(""),
    [error, E] = useState(""),
    [items, Items] = useState([]),
    [filter, F] = useState(""),
    [moduleFilter, MF] = useState("All modules"),
    [folder, Folder] = useState("All folders"),
    [fav, Fav] = useState(false),
    [record, R] = useState(""),
    [testStatus, Test] = useState(""),
    [sending, Send] = useState(false);
  const undo = useRef([]),
    redo = useRef([]),
    subject = useRef(null),
    last = useRef(null),
    stamp = useRef(0);
  useEffect(() => {
    let live = true;
    db.all()
      .then((list) => {
        if (!live) return;
        const id = localStorage.getItem("mail-studio-active");
        D(
          list.find((v) => v.id === id) ||
            list.sort((a, b) => b.updated - a.updated)[0] ||
            template(),
        );
      })
      .catch(() => {
        if (live) {
          D(template());
          E("Browser storage is unavailable. Export JSON to keep your work.");
        }
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!d) return;
    last.current = d;
    const seq = ++stamp.current;
    Status("Saving…");
    db.save(d)
      .then(() => {
        if (seq === stamp.current) {
          Status("Saved locally");
          localStorage.setItem("mail-studio-active", d.id);
        }
      })
      .catch(() => {
        if (seq === stamp.current) {
          Status("Save failed");
          E("Local save failed. Export JSON to keep a copy.");
        }
      });
  }, [d]);
  function edit(next) {
    undo.current.push(d);
    if (undo.current.length > 70) undo.current.shift();
    redo.current = [];
    D({ ...next, updated: Date.now() });
  }
  const set = (o) => edit({ ...d, ...o });
  function history(forward) {
    const from = forward ? redo : undo,
      to = forward ? undo : redo;
    if (from.current.length) {
      to.current.push(d);
      D({ ...from.current.pop(), updated: Date.now() });
    }
  }
  function open(v) {
    undo.current = [];
    redo.current = [];
    S("");
    D(v);
    M("");
    T("Blocks");
    E("");
  }
  const b = d?.blocks.find((v) => v.id === sel);
  function patch(o) {
    set({ blocks: d.blocks.map((v) => (v.id === sel ? { ...v, ...o } : v)) });
  }
  const resize = useResize(b, patch);
  function choose(id) {
    S(id);
    T("Properties");
  }
  function add(type, at = d.blocks.length) {
    if (
      type === "Subform" &&
      d.blocks.filter((v) => v.type === "Subform").length >= 5
    ) {
      E("A template supports five subforms.");
      return;
    }
    const n = block(presets[type] ? "Columns" : type);
    if (presets[type]) {
      n.cells = presets[type].map((t) => cell(t));
      n.layout = n.cells.length === 2 ? "Two equal" : "Three equal";
    }
    const a = [...d.blocks];
    a.splice(at, 0, n);
    set({ blocks: a });
    choose(n.id);
  }
  function move(id, at) {
    const a = [...d.blocks],
      i = a.findIndex((v) => v.id === id);
    if (i < 0) return;
    const [v] = a.splice(i, 1);
    a.splice(Math.max(0, Math.min(a.length, at)), 0, v);
    set({ blocks: a });
  }
  function drop(e, at) {
    e.preventDefault();
    e.stopPropagation();
    const id = e.dataTransfer.getData("block-id"),
      type = e.dataTransfer.getData("block-type");
    if (id) {
      const from = d.blocks.findIndex((v) => v.id === id);
      move(id, from < at ? at - 1 : at);
    } else if (Object.hasOwn(icons, type) || Object.hasOwn(presets, type))
      add(type, at);
  }
  async function library() {
    try {
      await db.save(d);
      Items(await db.all());
      M("Templates");
    } catch {
      E("Unable to read saved templates.");
    }
  }
  if (!d) return <main className="loading">Opening Mail Studio…</main>;
  const fields = fieldNames(d),
    activeText = JSON.stringify([
      d.subject,
      d.preheader,
      ...d.blocks.map((v) => [
        v.html,
        v.href,
        v.src,
        v.label,
        v.alt,
        v.grid,
        v.cells,
      ]),
    ]);
  const unknown = [
    ...new Set(
      [...activeText.matchAll(/\$\{([^}]+)\}/g)]
        .map((m) => m[1])
        .filter((k) => !fields.includes(k)),
    ),
  ];
  function replaceField(key, replacement) {
    const old = token(key);
    const replace = (value) => value.replaceAll(old, () => replacement);
    const blocks = d.blocks.map((block) => ({
      ...block,
      ...Object.fromEntries(
        ["html", "href", "src", "label", "alt"].map((key) => [
          key,
          replace(block[key]),
        ]),
      ),
      cells: block.cells.map((cell) => ({
        ...cell,
        ...Object.fromEntries(
          ["html", "href", "src", "alt"].map((key) => [
            key,
            replace(cell[key]),
          ]),
        ),
      })),
      grid: block.grid.map((row) => row.map(replace)),
    }));
    set({
      subject: replace(d.subject),
      preheader: replace(d.preheader),
      blocks,
    });
  }
  const base = d.name.replace(/[^\w.-]+/g, "-") || "template";
  const filtered = items
    .filter(
      (v) =>
        (!fav || v.favorite) &&
        (moduleFilter === "All modules" || v.module === moduleFilter) &&
        (folder === "All folders" || v.folder === folder) &&
        v.name.toLowerCase().includes(filter.toLowerCase()),
    )
    .sort((a, b) => b.updated - a.updated);
  const preview = () => {
    M("Preview");
    Test("");
  };
  async function sendTest() {
    Send(true);
    Test("Sending…");
    try {
      const res = await fetch("/api/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: merge(d.subject, d.record),
          html: emailHTML(d, true),
          attachments: d.attachments,
        }),
      });
      const result = await res.json();
      Test(result.message);
    } catch {
      Test("Could not reach the mail server.");
    } finally {
      Send(false);
    }
  }
  async function attach(e) {
    const files = [...e.target.files];
    e.target.value = "";
    if (
      d.attachments.length + files.length > 10 ||
      [...d.attachments, ...files].reduce((sum, f) => sum + f.size, 0) >
        3 * 1024 * 1024
    ) {
      E("Choose up to ten attachments, totalling 3 MB.");
      return;
    }
    try {
      const extra = await Promise.all(
        files.map(async (f) => ({
          name: f.name,
          size: f.size,
          data: await readFile(f),
        })),
      );
      if (last.current !== d) {
        E("Template changed during upload. Select the files again.");
        return;
      }
      set({ attachments: [...d.attachments, ...extra] });
    } catch {
      E("Upload failed. Please retry.");
    }
  }
  return (
    <>
      <header className="top">
        <div className="brand">
          <i>✉</i> Mail Studio
        </div>
        <button className="quiet" onClick={library}>
          Templates
        </button>
        <span className="grow" />
        <span className="status" role="status">
          ● {status}
        </span>
        <button onClick={preview}>Preview</button>
        <button className="dark" onClick={() => M("Export template")}>
          Export ↗
        </button>
      </header>
      <div className="titlebar">
        <div>
          <span className="eyebrow">
            {d.folder || "General"} &nbsp; / &nbsp; {d.module}
          </span>
          <h1>{d.name || "Untitled template"}</h1>
        </div>
        <button
          onClick={() => {
            if (!d.name.trim() || !d.subject.trim() || unknown.length) {
              E(
                "Add a name, subject, and resolve unsupported fields before marking ready.",
              );
              T("Settings");
              return;
            }
            set({ status: d.status === "Draft" ? "Ready" : "Draft" });
          }}
        >
          {d.status === "Draft" ? "Mark ready" : "Return to draft"}
        </button>
        <span className="badge">{d.status}</span>
      </div>
      {error && (
        <div className="alert" role="alert">
          {error}
          <button onClick={() => E("")}>Dismiss</button>
        </div>
      )}
      <main className="workspace">
        <aside>
          <nav>
            {["Blocks", "Properties", "Settings"].map((t) => (
              <button
                className={tab === t ? "active" : ""}
                key={t}
                onClick={() => T(t)}
              >
                {t}
              </button>
            ))}
          </nav>
          <section className="panel">
            {tab === "Blocks" && (
              <>
                <h2>Content blocks</h2>
                <p className="muted">Drag onto the email or click to add.</p>
                <div className="tiles">
                  {Object.entries(icons).map(([t, i]) => (
                    <button
                      key={t}
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("block-type", t)
                      }
                      onClick={() => add(t)}
                    >
                      <strong>{i}</strong>
                      {t}
                    </button>
                  ))}
                </div>
                <h3>Image layouts</h3>
                <div className="presets">
                  {Object.keys(presets).map((t) => (
                    <button
                      key={t}
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("block-type", t)
                      }
                      onClick={() => add(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </>
            )}
            {tab === "Properties" &&
              (b ? (
                <Inspector key={b.id} b={b} d={d} patch={patch} />
              ) : (
                <p>
                  Select a block on the canvas to edit its content and
                  appearance.
                </p>
              ))}
            {tab === "Settings" && (
              <>
                <h2>Template settings</h2>
                {[
                  ["name", "Template name", 75],
                  ["folder", "Folder", 80],
                  ["subject", "Subject", 150],
                  ["preheader", "Preview text", 180],
                ].map(([k, t, max]) => (
                  <Field title={t} key={k}>
                    <input
                      ref={k === "subject" ? subject : null}
                      value={d[k]}
                      maxLength={max}
                      onChange={(e) => set({ [k]: e.target.value })}
                    />
                  </Field>
                ))}
                <select
                  aria-label="Add subject field"
                  value=""
                  onChange={(e) => {
                    const input = subject.current;
                    const val =
                      d.subject.slice(0, input.selectionStart) +
                      token(e.target.value) +
                      d.subject.slice(input.selectionEnd);
                    if (val.length <= 150) set({ subject: val });
                    else E("Subject exceeds 150 characters.");
                  }}
                >
                  <option value="">Insert subject merge field…</option>
                  {fields.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <Select
                  title="CRM module"
                  value={d.module}
                  options={Object.keys(d.record).filter(
                    (k) =>
                      !["User", "Organization"].includes(k) &&
                      d.record[k] &&
                      typeof d.record[k] === "object" &&
                      !Array.isArray(d.record[k]),
                  )}
                  onChange={(module) => set({ module })}
                />
                {unknown.length > 0 && (
                  <div className="warn">
                    <strong>Unsupported fields</strong>
                    {unknown.map((key) => (
                      <div key={key}>
                        <p>{key}</p>
                        <select
                          aria-label={"Replace " + key}
                          value=""
                          onChange={(e) =>
                            replaceField(key, token(e.target.value))
                          }
                        >
                          <option value="">Replace with…</option>
                          {fields.map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                        <button onClick={() => replaceField(key, "")}>
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => {
                    R(JSON.stringify(d.record, null, 2));
                    M("Record data");
                  }}
                >
                  Edit fields & sample record
                </button>
                <h3>Email style</h3>
                <Select
                  title="Default typeface"
                  options={fonts}
                  value={d.font}
                  onChange={(font) => set({ font })}
                />
                <button
                  onClick={() => {
                    localStorage.setItem("mail-studio-font", d.font);
                    Status("Default font saved");
                  }}
                >
                  Use for new blank templates
                </button>
                <Field title="Email width (px)">
                  <input
                    type="number"
                    min="320"
                    max="900"
                    value={d.width}
                    onChange={(e) => set({ width: Number(e.target.value) })}
                  />
                </Field>
                <div className="pair">
                  {["inner", "outer"].map((k) => (
                    <Field key={k} title={k + " color"}>
                      <input
                        type="color"
                        value={d[k]}
                        onChange={(e) => set({ [k]: e.target.value })}
                      />
                    </Field>
                  ))}
                </div>
                <Field title="Background theme">
                  <select
                    value=""
                    onChange={(e) => {
                      const [outer, inner] = e.target.value.split("/");
                      set({ outer, inner });
                    }}
                  >
                    <option value="">Choose theme…</option>
                    <option value="#e6eae3/#fffdf7">Botanical</option>
                    <option value="#e3eafa/#ffffff">Coastal</option>
                    <option value="#f1dfd5/#fff7ec">Terracotta</option>
                  </select>
                </Field>
                <h3>Attachments</h3>
                <input
                  aria-label="Attach files"
                  type="file"
                  multiple
                  onChange={attach}
                />
                {d.attachments.map((a, i) => (
                  <p key={i}>
                    {a.name}{" "}
                    <button
                      onClick={() =>
                        set({
                          attachments: d.attachments.filter((_, j) => i !== j),
                        })
                      }
                    >
                      Remove
                    </button>
                  </p>
                ))}
              </>
            )}
          </section>
        </aside>
        <section className="board">
          <div className="boardbar">
            <span>Design canvas</span>
            <div className="group">
              <button
                disabled={!undo.current.length}
                onClick={() => history(false)}
              >
                ↶ Undo
              </button>
              <button
                disabled={!redo.current.length}
                onClick={() => history(true)}
              >
                ↷ Redo
              </button>
              <button onClick={() => Mobile(!mobile)}>
                {mobile ? "Mobile" : "Desktop"} ▾
              </button>
            </div>
          </div>
          <div
            className="mat"
            style={{ background: d.outer }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => drop(e, d.blocks.length)}
          >
            <div
              className={"paper " + (mobile ? "narrow" : "")}
              style={{ maxWidth: mobile ? 375 : d.width, background: d.inner }}
            >
              {d.blocks.map((v, i) => (
                <article
                  key={v.id}
                  className={sel === v.id ? "selected" : ""}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const box = e.currentTarget.getBoundingClientRect();
                    drop(e, i + (e.clientY > box.top + box.height / 2 ? 1 : 0));
                  }}
                >
                  <div className="blockTools">
                    <button
                      draggable
                      title="Drag block"
                      aria-label="Drag block"
                      onDragStart={(e) =>
                        e.dataTransfer.setData("block-id", v.id)
                      }
                    >
                      ⠿
                    </button>
                    <button
                      title="Move up"
                      disabled={!i}
                      onClick={() => move(v.id, i - 1)}
                    >
                      ↑
                    </button>
                    <button
                      title="Move down"
                      disabled={i === d.blocks.length - 1}
                      onClick={() => move(v.id, i + 1)}
                    >
                      ↓
                    </button>
                    {v.type !== "Subform" && (
                      <button
                        onClick={() => {
                          const a = [...d.blocks],
                            copy = { ...structuredClone(v), id: uid() };
                          a.splice(i + 1, 0, copy);
                          set({ blocks: a });
                          choose(copy.id);
                        }}
                      >
                        Clone
                      </button>
                    )}
                    <button
                      onClick={() =>
                        set({ blocks: d.blocks.filter((x) => x.id !== v.id) })
                      }
                    >
                      Delete
                    </button>
                  </div>
                  <div
                    {...(sel === v.id ? resize : {})}
                    tabIndex={0}
                    role="button"
                    aria-label={"Edit " + v.type + " block " + (i + 1)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") choose(v.id);
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      choose(v.id);
                    }}
                    dangerouslySetInnerHTML={{ __html: rowHTML(v, d) }}
                  />
                </article>
              ))}
              <button className="add" onClick={() => T("Blocks")}>
                ＋ Add a content block
              </button>
            </div>
          </div>
        </section>
      </main>
      {modal === "Preview" && (
        <Modal title="Preview" close={() => M("")}>
          <div className="previewbar">
            <b>{merge(d.subject, d.record) || "(No subject)"}</b>
            <button onClick={() => Mobile(!mobile)}>
              {mobile ? "Mobile" : "Desktop"} ▾
            </button>
            <button disabled={sending} onClick={sendTest}>
              Send test email
            </button>
          </div>
          {testStatus && <p role="status">{testStatus}</p>}
          <iframe
            className="preview"
            title="Rendered email"
            sandbox=""
            style={{ width: mobile ? "375px" : "100%" }}
            srcDoc={emailHTML(d, true)}
          />
        </Modal>
      )}
      {modal === "Export template" && (
        <Modal title="Export template" close={() => M("")}>
          <div className="dialogbody">
            <p>
              Keep an editable project or download HTML for your email platform.
            </p>
            {[
              ["Editable project (.json)", "json"],
              ["HTML with merge fields", "html"],
              ["HTML with sample data", "sample"],
              ["Plain text with sample data", "txt"],
            ].map(([t, k]) => (
              <button
                className="export"
                key={k}
                onClick={() => {
                  const html = emailHTML(d, k !== "html");
                  const plain = new DOMParser().parseFromString(
                    html.replace(/<\/(div|p|tr)>/gi, "\n</$1>"),
                    "text/html",
                  ).body.textContent;
                  download(
                    base + (k === "sample" ? "-preview.html" : "." + k),
                    k === "json"
                      ? JSON.stringify(d, null, 2)
                      : k === "txt"
                        ? plain
                        : html,
                    k === "json"
                      ? "application/json"
                      : k === "txt"
                        ? "text/plain"
                        : "text/html",
                  );
                }}
              >
                {t} ↓
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal === "Record data" && (
        <Modal title="Record data" close={() => M("")}>
          <div className="dialogbody">
            <p>
              Edit module fields and sample values. Use top-level arrays for
              subforms.
            </p>
            <textarea
              rows="17"
              value={record}
              onChange={(e) => R(e.target.value)}
            />
            <button
              className="dark"
              onClick={() => {
                try {
                  const r = JSON.parse(record);
                  if (!validRecord(r, d.module)) throw Error();
                  set({ record: r });
                  M("");
                } catch {
                  alert(
                    "Provide valid module objects and arrays of row objects with simple field values.",
                  );
                }
              }}
            >
              Apply record
            </button>
          </div>
        </Modal>
      )}
      {modal === "Templates" && (
        <Modal title="Templates" close={() => M("")}>
          <div className="dialogbody">
            <h3>Start a template</h3>
            <div className="starters">
              {starters.map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    const v = template(k);
                    if (k === "Blank template")
                      v.font =
                        localStorage.getItem("mail-studio-font") || v.font;
                    open(v);
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
            <label className="field">
              <span>Import HTML, plain text or project JSON</span>
              <input
                type="file"
                accept=".html,.htm,.txt,.json"
                onChange={async (e) => {
                  const f = e.target.files[0];
                  if (!f) return;
                  try {
                    const s = await f.text();
                    let v = template("Blank template");
                    if (/\.json$/i.test(f.name)) {
                      v = importProject(s);
                    } else {
                      const html = /\.html?$/i.test(f.name);
                      v.name = f.name;
                      v.blocks = [
                        {
                          ...block(html ? "HTML" : "Text"),
                          html: html
                            ? s
                            : s
                                .replaceAll("&", "&amp;")
                                .replaceAll("<", "&lt;")
                                .replaceAll("\n", "<br>"),
                        },
                      ];
                    }
                    open(v);
                  } catch {
                    alert(
                      "Could not import this file. Choose an exported project, HTML or text file.",
                    );
                  }
                }}
              />
            </label>
            <h3>Saved templates</h3>
            <input
              placeholder="Search templates"
              value={filter}
              onChange={(e) => F(e.target.value)}
            />
            <div className="pair">
              <Select
                title="Module"
                value={moduleFilter}
                options={[
                  "All modules",
                  ...new Set(items.map((x) => x.module)),
                ]}
                onChange={MF}
              />
              <Select
                title="Folder"
                value={folder}
                options={[
                  "All folders",
                  ...new Set(items.map((x) => x.folder)),
                ]}
                onChange={Folder}
              />
            </div>
            <label>
              <input
                type="checkbox"
                checked={fav}
                onChange={(e) => Fav(e.target.checked)}
              />{" "}
              Favorites only
            </label>
            {filtered.map((v) => (
              <div className="saved" key={v.id}>
                <button
                  aria-label="Toggle favorite"
                  onClick={async () => {
                    const a = { ...v, favorite: !v.favorite };
                    await db.save(a);
                    Items(await db.all());
                    if (d.id === v.id) D(a);
                  }}
                >
                  {v.favorite ? "★" : "☆"}
                </button>
                <button className="savedname" onClick={() => open(v)}>
                  {v.name}
                  <small>
                    {v.folder} · {v.module} · {v.status}
                  </small>
                </button>
                <button
                  onClick={() =>
                    open({
                      ...structuredClone(v),
                      id: uid(),
                      name: v.name + " copy",
                      status: "Draft",
                    })
                  }
                >
                  Clone
                </button>
                <button
                  onClick={async () => {
                    if (!confirm("Delete " + v.name + "?")) return;
                    await db.remove(v.id);
                    const list = await db.all();
                    Items(list);
                    if (d.id === v.id)
                      open(list[0] || template("Blank template"));
                  }}
                >
                  Delete
                </button>
              </div>
            ))}
            {!filtered.length && <p>No matching templates.</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
