"use client";
import { useEffect, useRef, useState } from "react";
import { fieldNames, fonts, layouts, cell, token } from "../lib/model";
import { clean } from "../lib/render";
export function Field({ title, children }) {
  return (
    <label className="field">
      <span>{title}</span>
      {children}
    </label>
  );
}
export function Select({ title, value, options, onChange }) {
  return (
    <Field title={title}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((v) => (
          <option key={v} value={v}>
            {v || "Template default"}
          </option>
        ))}
      </select>
    </Field>
  );
}
function Rich({ value, onChange, fields }) {
  const el = useRef(null),
    range = useRef(null);
  const [query, Q] = useState(null);
  useEffect(() => {
    if (el.current.innerHTML !== value) el.current.innerHTML = clean(value);
  }, [value]);
  function remember() {
    const s = getSelection();
    if (s.rangeCount && el.current.contains(s.anchorNode))
      range.current = s.getRangeAt(0).cloneRange();
  }
  function run(cmd, arg) {
    el.current.focus();
    const s = getSelection();
    if (
      range.current &&
      el.current.contains(range.current.commonAncestorContainer)
    ) {
      s.removeAllRanges();
      s.addRange(range.current);
    }
    document.execCommand(cmd, false, arg);
    remember();
    onChange(clean(el.current.innerHTML));
  }
  function insert(k) {
    if (query !== null && range.current?.startContainer.nodeType === 3)
      range.current.setStart(
        range.current.startContainer,
        Math.max(0, range.current.startOffset - query.length - 1),
      );
    run("insertText", token(k));
    Q(null);
  }
  return (
    <div className="rich">
      <div className="format">
        {[
          ["B", "bold"],
          ["I", "italic"],
          ["U", "underline"],
          ["• List", "insertUnorderedList"],
          ["1. List", "insertOrderedList"],
          ["Clear", "removeFormat"],
        ].map(([t, c]) => (
          <button
            key={c}
            title={c}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(c)}
          >
            {t}
          </button>
        ))}
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const u = prompt("Link URL");
            if (/^(https?:\/\/|mailto:|tel:)/i.test(u || ""))
              run("createLink", u);
          }}
        >
          Link
        </button>
      </div>
      <div
        ref={el}
        className="editable"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label="Rich text"
        onMouseUp={remember}
        onKeyUp={remember}
        onPaste={(e) => {
          e.preventDefault();
          run("insertText", e.clipboardData.getData("text/plain"));
        }}
        onInput={() => {
          remember();
          const r = range.current;
          const m = r?.startContainer.textContent
            .slice(0, r.startOffset)
            .match(/#([\w .]*)$/);
          Q(m ? m[1] : null);
          onChange(clean(el.current.innerHTML));
        }}
      />
      {query !== null && (
        <div className="suggest">
          {fields
            .filter((k) => k.toLowerCase().includes(query.toLowerCase()))
            .map((k) => (
              <button
                key={k}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert(k)}
              >
                {k}
              </button>
            ))}
        </div>
      )}
      <select
        aria-label="Insert merge field"
        value=""
        onChange={(e) => insert(e.target.value)}
      >
        <option value="">Insert merge field…</option>
        {fields.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
    </div>
  );
}
export function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Could not read the file"));
    r.readAsDataURL(file);
  });
}
function ImageFields({ item, patch }) {
  return (
    <>
      <Field title="Image URL">
        <input
          value={item.src.startsWith("data:") ? "" : item.src}
          placeholder={item.src ? "Uploaded image" : "https://…"}
          onChange={(e) => patch({ src: e.target.value })}
        />
      </Field>
      <Field title="Upload image">
        <input
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          onChange={async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            if (
              f.size > 3 * 1024 * 1024 ||
              !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(
                f.type,
              )
            )
              return alert("Choose a PNG, JPEG, GIF or WebP under 3 MB.");
            patch({ src: await readFile(f) });
          }}
        />
      </Field>
      {["alt", "href"].map((k, i) => (
        <Field title={["Alternative text", "Image link"][i]} key={k}>
          <input
            value={item[k]}
            onChange={(e) => patch({ [k]: e.target.value })}
          />
        </Field>
      ))}
      <Field title="Image width (%)">
        <input
          type="number"
          min="1"
          max="100"
          value={item.width}
          onChange={(e) => patch({ width: e.target.value })}
        />
      </Field>
    </>
  );
}
function Grid({ b, patch }) {
  const [pos, P] = useState([0, 0]);
  const row = Math.min(pos[0], b.grid.length - 1),
    col = Math.min(pos[1], b.grid[0].length - 1);
  function change(axis, action) {
    const g = b.grid.map((r) => [...r]),
      widths = [...b.colWidths];
    if (axis === "row") {
      if (action === "remove" && g.length === 1) return;
      g.splice(
        row + (action === "after" ? 1 : 0),
        action === "remove" ? 1 : 0,
        ...(action === "remove" ? [] : [g[0].map(() => "")]),
      );
    } else {
      if (action === "remove" && g[0].length === 1) return;
      for (const r of g)
        r.splice(
          col + (action === "after" ? 1 : 0),
          action === "remove" ? 1 : 0,
          ...(action === "remove" ? [] : [""]),
        );
      widths.splice(
        col + (action === "after" ? 1 : 0),
        action === "remove" ? 1 : 0,
        ...(action === "remove" ? [] : [0]),
      );
    }
    patch({ grid: g, colWidths: widths });
  }
  return (
    <>
      <div className="gridEdit">
        {b.grid.map((r, i) => (
          <div key={i}>
            {r.map((v, j) => (
              <input
                key={j}
                aria-label={"Row " + (i + 1) + " column " + (j + 1)}
                value={v}
                onFocus={() => P([i, j])}
                onChange={(e) =>
                  patch({
                    grid: b.grid.map((a, n) =>
                      n === i
                        ? a.map((c, m) => (m === j ? e.target.value : c))
                        : a,
                    ),
                  })
                }
              />
            ))}
          </div>
        ))}
      </div>
      {["row", "column"].map((a) => (
        <Field
          key={a}
          title={"Selected " + a + " " + ((a === "row" ? row : col) + 1)}
        >
          <span className="group">
            {["before", "after", "remove"].map((k) => (
              <button key={k} onClick={() => change(a, k)}>
                {k}
              </button>
            ))}
          </span>
        </Field>
      ))}
    </>
  );
}
export default function Inspector({ b, d, patch }) {
  const fields = fieldNames(d),
    txt = (k, title) => (
      <Field title={title}>
        <input value={b[k]} onChange={(e) => patch({ [k]: e.target.value })} />
      </Field>
    );
  const num = (k, title, min, max) => (
    <Field title={title}>
      <input
        type="number"
        min={min}
        max={max}
        value={b[k]}
        onChange={(e) => patch({ [k]: e.target.value })}
      />
    </Field>
  );
  const swatch = (k, title) => (
    <Field title={title}>
      <input
        type="color"
        value={b[k] || d.inner}
        onChange={(e) => patch({ [k]: e.target.value })}
      />
    </Field>
  );
  return (
    <>
      <h2>{b.type} properties</h2>
      {["Heading", "Subheading", "Text"].includes(b.type) && (
        <Rich
          value={b.html}
          onChange={(html) => patch({ html })}
          fields={fields}
        />
      )}
      {b.type === "HTML" && (
        <Field title="HTML source">
          <textarea
            rows="10"
            value={b.html}
            onChange={(e) => patch({ html: e.target.value })}
          />
        </Field>
      )}
      {b.type === "Image" && <ImageFields item={b} patch={patch} />}
      {b.type === "Button" && (
        <>
          <Select
            title="Button shape"
            options={["Square", "Rounded", "Pill", "Custom"]}
            value={
              { 0: "Square", 6: "Rounded", 50: "Pill" }[b.radius] || "Custom"
            }
            onChange={(v) =>
              patch({
                radius: { Square: 0, Rounded: 6, Pill: 50, Custom: 12 }[v],
              })
            }
          />
          {txt("label", "Button text")}
          {txt("href", "Destination URL")}
          <div className="pair">
            {swatch("button", "Button color")}
            {swatch("ink", "Label color")}
          </div>
          {num("radius", "Corner radius", 0, 50)}
        </>
      )}
      {b.type === "Spacer" && (
        <>
          <div className="group">
            {[12, 24, 48].map((n) => (
              <button key={n} onClick={() => patch({ height: n })}>
                {n} px
              </button>
            ))}
          </div>
          {num("height", "Height (px)", 1, 300)}
          <small>
            Drag the bottom edge of the selected spacer to resize it.
          </small>
        </>
      )}
      {b.type === "Divider" && (
        <>
          {num("line", "Thickness", 1, 10)}
          {swatch("border", "Line color")}
        </>
      )}
      {b.type === "Columns" && (
        <>
          <Select
            title="Column layout"
            value={b.layout}
            options={Object.keys(layouts)}
            onChange={(layout) =>
              patch({
                layout,
                cells: Array.from(
                  { length: Math.max(b.cells.length, layouts[layout].length) },
                  (_, i) => b.cells[i] || cell(),
                ),
              })
            }
          />
          {b.cells.slice(0, layouts[b.layout].length).map((c, i) => {
            const up = (o) =>
              patch({
                cells: b.cells.map((v, j) => (i === j ? { ...v, ...o } : v)),
              });
            return (
              <details key={i} open>
                <summary>Column {i + 1}</summary>
                <Select
                  title="Content"
                  value={c.type}
                  options={["Text", "Image"]}
                  onChange={(type) => up({ type })}
                />
                {c.type === "Image" ? (
                  <ImageFields item={c} patch={up} />
                ) : (
                  <Rich
                    value={c.html}
                    fields={fields}
                    onChange={(html) => up({ html })}
                  />
                )}
              </details>
            );
          })}
        </>
      )}
      {b.type === "Table" && <Grid b={b} patch={patch} />}
      {b.type === "Subform" && (
        <>
          {txt("subform", "Record array name")}
          <Field title="Fields in display order (comma-separated)">
            <input
              value={b.keys.join(",")}
              onChange={(e) =>
                patch({
                  keys: e.target.value.split(",").map((x) => x.trimStart()),
                })
              }
            />
          </Field>
        </>
      )}
      {["Table", "Subform"].includes(b.type) && (
        <>
          <small>
            Drag the right edge of a table cell on the selected block to resize
            adjacent columns.
          </small>
          <label>
            <input
              type="checkbox"
              checked={b.head}
              onChange={(e) => patch({ head: e.target.checked })}
            />{" "}
            Header styling
          </label>
          <div className="pair">
            {swatch("headColor", "Header")}
            {swatch("rowColor", "Rows")}
          </div>
          {swatch("border", "Border")}
          {num("line", "Border thickness", 0, 6)}
          {num("width", "Table width (%)", 1, 100)}
          <details>
            <summary>Column widths</summary>
            {(b.type === "Table" ? b.grid[0] : b.keys).map((_, i) => (
              <Field key={i} title={"Column " + (i + 1) + " (%)"}>
                <input
                  type="range"
                  min="1"
                  max="100"
                  value={
                    b.colWidths[i] ||
                    Math.round(
                      100 / (b.type === "Table" ? b.grid[0] : b.keys).length,
                    )
                  }
                  onChange={(e) => {
                    const a = [...b.colWidths];
                    a[i] = +e.target.value;
                    patch({ colWidths: a });
                  }}
                />
              </Field>
            ))}
          </details>
        </>
      )}
      <h3>Appearance</h3>
      <Select
        title="Alignment"
        value={b.align}
        options={["left", "center", "right", "justify"]}
        onChange={(align) => patch({ align })}
      />
      <Select
        title="Typeface"
        value={b.font}
        options={["", ...fonts]}
        onChange={(font) => patch({ font })}
      />
      {num("size", "Font size (px)", 8, 96)}
      <div className="pair">
        {swatch("color", "Text")}
        {swatch("bg", "Background")}
      </div>
      <button onClick={() => patch({ bg: "" })}>Clear background</button>
      <div className="pair">
        {num("pad", "Vertical padding", 0, 100)}
        {num("inset", "Side padding", 0, 100)}
      </div>
    </>
  );
}
