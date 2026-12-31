export type OperationalPdfCell = string | number | null | undefined;

export interface OperationalPdfSection {
  heading: string;
  keyValues?: Array<{ label: string; value: OperationalPdfCell }>;
  headers?: string[];
  rows?: OperationalPdfCell[][];
  note?: string;
}

function normalize(value: OperationalPdfCell): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function escapeHtml(value: OperationalPdfCell): string {
  return normalize(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Opens a formatted A4 print window for Reethau operational templates (01/02/03/04).
 */
export function printOperationalTemplatePdf(input: {
  templateCode: string;
  title: string;
  subtitle?: string;
  docRef?: string;
  sections: OperationalPdfSection[];
  signatures?: Array<{ role: string; name?: string }>;
}) {
  const win = window.open("", "_blank", "width=1120,height=820");
  if (!win) return;

  const sectionsHtml = input.sections
    .map((section) => {
      const kvHtml = section.keyValues
        ? `<div class="kv-grid">${section.keyValues
            .map(
              (kv) =>
                `<div class="kv"><div class="kv-label">${escapeHtml(kv.label)}</div><div class="kv-val">${escapeHtml(kv.value) || "-"}</div></div>`
            )
            .join("")}</div>`
        : "";
      const tableHtml =
        section.headers && section.rows
          ? `<table><thead><tr>${section.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${
              section.rows.length > 0
                ? section.rows
                    .map(
                      (r) =>
                        `<tr>${r.map((c) => `<td>${escapeHtml(c) || "-"}</td>`).join("")}</tr>`
                    )
                    .join("")
                : `<tr><td colspan="${section.headers.length}" style="text-align:center;color:#5b6b62;">Tidak ada data.</td></tr>`
            }</tbody></table>`
          : "";
      const noteHtml = section.note
        ? `<p class="note">${escapeHtml(section.note)}</p>`
        : "";
      return `<section><h2>${escapeHtml(section.heading)}</h2>${kvHtml}${tableHtml}${noteHtml}</section>`;
    })
    .join("");

  const sigsHtml =
    input.signatures && input.signatures.length > 0
      ? `<section class="sig-section"><div class="sig-grid">${input.signatures
          .map(
            (s) =>
              `<div class="sig-box"><div class="sig-role">${escapeHtml(s.role)}</div><div class="sig-space"></div><div class="sig-name">${escapeHtml(s.name || "______________________")}</div></div>`
          )
          .join("")}</div></section>`
      : "";

  win.document.write(`<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(input.docRef ?? input.templateCode)}</title>
<style>
  * { box-sizing: border-box; }
  @page { size: A4; margin: 14mm; }
  body { font-family: ui-sans-serif, system-ui, "Segoe UI", sans-serif; color: #0b1a12; margin: 0; padding: 12px 16px 40px; }
  .head { border-bottom: 2px solid #0f6b46; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
  .badge { font-size: 11px; font-weight: 700; color: #0f6b46; letter-spacing: .07em; text-transform: uppercase; }
  h1 { font-size: 19px; margin: 4px 0 2px; }
  .sub { font-size: 12px; color: #5b6b62; margin: 0; }
  section { margin-bottom: 16px; page-break-inside: avoid; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: #0f6b46; margin: 0 0 8px; }
  .kv-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 10px; }
  .kv { border: 1px solid #d7e2db; padding: 6px 10px; border-radius: 4px; background: #f8fbf9; }
  .kv-label { font-size: 10px; color: #5b6b62; text-transform: uppercase; font-weight: 600; }
  .kv-val { font-size: 12px; margin-top: 2px; white-space: pre-line; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border: 1px solid #d7e2db; padding: 6px 8px; text-align: left; vertical-align: top; white-space: pre-line; }
  thead th { background: #eef6f1; }
  tbody tr:nth-child(even) td { background: #f8fbf9; }
  .note { font-size: 11px; color: #5b6b62; margin-top: 6px; }
  .sig-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-top: 20px; }
  .sig-box { border: 1px solid #d7e2db; border-radius: 4px; padding: 10px; text-align: center; }
  .sig-role { font-size: 10px; font-weight: 600; color: #5b6b62; text-transform: uppercase; }
  .sig-space { height: 54px; }
  .sig-name { font-size: 11px; font-weight: 600; border-top: 1px solid #d7e2db; padding-top: 4px; }
  .page-foot { margin-top: 18px; font-size: 10px; color: #5b6b62; text-align: right; }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="badge">PT REETHAU CIPTA ENERGI &middot; ${escapeHtml(input.templateCode)}</div>
      <h1>${escapeHtml(input.title)}</h1>
      ${input.subtitle ? `<p class="sub">${escapeHtml(input.subtitle)}</p>` : ""}
    </div>
  </div>
  ${sectionsHtml}
  ${sigsHtml}
  <div class="page-foot">Dicetak ${new Date().toLocaleString("id-ID")}</div>
  <script>window.onload = function () { window.focus(); window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
