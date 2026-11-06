import JSZip from "jszip";
import { normalizeDocumentStyleValues, summarizeDocumentStyle } from "../../../agentd/src/delivery-preferences.js";
import type { DocumentCanvasStyleCard } from "../shared/document-canvas-session.ts";

function xmlBlocks(source: string, tag: string) {
  const pattern = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi");
  return source.match(pattern) || [];
}

function attr(source: string, name: string) {
  const match = source.match(new RegExp(`${name}="([^"]*)"`, "i"));
  return match ? match[1] : "";
}

function firstTag(source: string, tag: string) {
  const match = source.match(new RegExp(`<${tag}\\b[^>]*/?>`, "i"));
  return match ? match[0] : "";
}

function innerText(source: string) {
  return [...source.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/gi)]
    .map((match) => match[1].replace(/<[^>]+>/g, "").trim())
    .filter(Boolean);
}

function halfPointsToPt(value: string) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return undefined;
  return Math.round((number / 2) * 10) / 10;
}

function lineTwipsToSpacing(value: string, rule: string) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return undefined;
  if (rule.toLowerCase() === "auto") return Math.round((number / 240) * 100) / 100;
  return Math.round((number / 240) * 100) / 100;
}

function twipsToMm(value: string) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return undefined;
  return Math.round((number / 1440) * 25.4);
}

function styleById(stylesXml: string, styleId: string) {
  return xmlBlocks(stylesXml, "w:style").find((block) => attr(block, "w:styleId") === styleId) || "";
}

function collectFonts(block: string) {
  const fonts = firstTag(block, "w:rFonts");
  return attr(fonts, "w:eastAsia") || attr(fonts, "w:ascii") || attr(fonts, "w:hAnsi") || "";
}

function collectSize(block: string) {
  return halfPointsToPt(attr(firstTag(block, "w:szCs"), "w:val") || attr(firstTag(block, "w:sz"), "w:val"));
}

function collectBold(block: string) {
  return /<w:b\b/i.test(block);
}

function collectLineSpacing(block: string) {
  const spacing = firstTag(block, "w:spacing");
  return lineTwipsToSpacing(attr(spacing, "w:line"), attr(spacing, "w:lineRule") || "auto");
}

function collectMargins(documentXml: string) {
  const sect = xmlBlocks(documentXml, "w:sectPr")[0] || "";
  const mar = firstTag(sect, "w:pgMar");
  const margins = {
    top: twipsToMm(attr(mar, "w:top")),
    right: twipsToMm(attr(mar, "w:right")),
    bottom: twipsToMm(attr(mar, "w:bottom")),
    left: twipsToMm(attr(mar, "w:left"))
  };
  return Object.values(margins).some((item) => item != null) ? margins : undefined;
}

async function headerChrome(zip: JSZip): Promise<string[]> {
  const texts: string[] = [];
  for (const [name, file] of Object.entries(zip.files)) {
    if (file.dir || !/word\/header\d*\.xml$/i.test(name)) continue;
    const xml = await file.async("string");
    for (const item of innerText(xml)) {
      if (item && !texts.includes(item)) texts.push(item);
    }
  }
  return texts.slice(0, 6);
}

export async function extractDocumentStyleFromDocx(bytes: Buffer | Uint8Array, sourceFileName = ""): Promise<DocumentCanvasStyleCard> {
  const zip = await JSZip.loadAsync(bytes);
  const stylesEntry = zip.file("word/styles.xml");
  const documentEntry = zip.file("word/document.xml");
  if (!stylesEntry || !documentEntry) throw new Error("DOCX 缺少 styles.xml 或 document.xml，无法抽样式。");
  const stylesXml = await stylesEntry.async("string");
  const documentXml = await documentEntry.async("string");
  const normal = styleById(stylesXml, "Normal") || xmlBlocks(stylesXml, "w:style")[0] || "";
  const heading = styleById(stylesXml, "Heading1") || styleById(stylesXml, "1") || "";
  const firstRun = xmlBlocks(documentXml, "w:r")[0] || "";
  const values = normalizeDocumentStyleValues({
    fontFamily: collectFonts(normal) || collectFonts(firstRun),
    fontSizePt: collectSize(normal) || collectSize(firstRun),
    lineSpacing: collectLineSpacing(normal) || collectLineSpacing(documentXml),
    headingBold: heading ? collectBold(heading) : undefined,
    titleFontSizePt: collectSize(heading),
    marginsMm: collectMargins(documentXml)
  });
  const headerTexts = await headerChrome(zip);
  return {
    summary: summarizeDocumentStyle(values) || "样张样式",
    values,
    chrome: { headerTexts, approximate: false },
    sourceFileName: String(sourceFileName || "").trim(),
    confirmed: false
  };
}
