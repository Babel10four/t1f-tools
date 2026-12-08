import { jsPDF } from "jspdf";
import type { DelayedPurchaseDocument } from "./delayed-purchase-document";

// Keep borrower details out of filenames and PDF metadata.
export const delayedPurchaseFilename = "T1F-delayed-purchase-term-sheet.pdf";

export function createDelayedPurchasePdf(model: DelayedPurchaseDocument) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  doc.setProperties({ title: model.title, author: "Tier One Funding" });
  const x = 40;
  const right = 572;
  const contentEnd = 742;
  const brand = "#285C2E";
  let y = 42;

  function pageHeader() {
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(brand);
    doc.text("Tier One Funding", x, y);
    y += 24;
    doc.setFontSize(18).setTextColor("#19251B").text(model.title, x, y);
    y += 10;
    doc.setDrawColor(brand).setLineWidth(1).line(x, y, right, y);
    y += 17;
  }
  function ensureSpace(height: number) {
    if (y + height <= contentEnd) return;
    doc.addPage();
    y = 42;
    pageHeader();
  }
  function paragraph(value: string, size: number) {
    doc.setFont("helvetica", "normal").setFontSize(size);
    for (const line of doc.splitTextToSize(value, right - x) as string[]) {
      ensureSpace(12);
      doc.setFont("helvetica", "normal").setFontSize(size).setTextColor("#404941").text(line, x, y);
      y += 12;
    }
  }
  pageHeader();
  for (const section of model.sections) {
    ensureSpace(41);
    doc.setFillColor("#EDF3EE").rect(x, y - 9, right - x, 17, "F");
    doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(brand).text(section.heading, x + 6, y + 3);
    y += 23;
    for (const r of section.rows) {
      doc.setFont("helvetica", "normal").setFontSize(10);
      const labels: string[] = doc.splitTextToSize(r.label, 266);
      doc.setFont("helvetica", "bold");
      const values: string[] = doc.splitTextToSize(r.value, 247);
      const count = Math.max(labels.length, values.length);
      if (count < 40) ensureSpace(count * 13);
      for (let i = 0; i < count; i++) {
        ensureSpace(13);
        if (labels[i]) doc.setFont("helvetica", "normal").setFontSize(10).setTextColor("#404941").text(labels[i], x + 5, y);
        if (values[i]) doc.setFont("helvetica", "bold").setFontSize(10).setTextColor("#19251B").text(values[i], right - 5, y, { align: "right" });
        y += 13;
      }
      y += 2;
    }
    if (section.note) {
      y += 2;
      paragraph(section.note, 9);
    }
    y += 9;
  }
  ensureSpace(44);
  doc.setDrawColor("#CDD4CD").line(x, y - 4, right, y - 4);
  y += 10;
  paragraph(model.disclosures.join(" "), 9);
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page).setFont("helvetica", "normal").setFontSize(9).setTextColor("#535D55");
    doc.text(`Indicative / non-binding  |  ${page} of ${pages}`, right, 767, { align: "right" });
  }
  return doc;
}
