import assert from "node:assert/strict";
import JSZip from "jszip";
import test from "node:test";
import { extractDocumentStyleFromDocx } from "./document-style-extract.ts";

async function fixtureDocx() {
  const zip = new JSZip();
  zip.file("word/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:eastAsia="FangSong" w:hAnsi="Times New Roman"/>
      <w:sz w:val="32"/>
    </w:rPr>
    <w:pPr>
      <w:spacing w:line="560" w:lineRule="auto"/>
    </w:pPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:rPr>
      <w:rFonts w:eastAsia="SimSun"/>
      <w:b/>
      <w:sz w:val="44"/>
    </w:rPr>
  </w:style>
</w:styles>`);
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:rPr><w:rFonts w:eastAsia="FangSong"/></w:rPr><w:t>正文</w:t></w:r></w:p>
    <w:sectPr>
      <w:pgMar w:top="1440" w:right="1134" w:bottom="1440" w:left="1701"/>
    </w:sectPr>
  </w:body>
</w:document>`);
  zip.file("word/header1.xml", `<?xml version="1.0" encoding="UTF-8"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>某某市人民政府</w:t></w:r></w:p>
</w:hdr>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

test("extracts FangSong size spacing margins and red-header chrome from a docx sample", async () => {
  const card = await extractDocumentStyleFromDocx(await fixtureDocx(), "红头通知.docx");
  assert.equal(card.values.fontFamily, "FangSong");
  assert.equal(card.values.fontSizePt, 16);
  assert.equal(card.values.lineSpacing, 2.33);
  assert.equal(card.values.headingBold, true);
  assert.equal(card.values.titleFontSizePt, 22);
  assert.equal(card.values.marginsMm?.top, 25);
  assert.ok(card.chrome.headerTexts.includes("某某市人民政府"));
  assert.match(card.summary, /FangSong|仿宋/);
  assert.equal(card.sourceFileName, "红头通知.docx");
  assert.equal(card.confirmed, false);
});
