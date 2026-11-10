// @ts-nocheck: Scrivener Importer 1.0.0's test/rtf.test.mjs, case for case, on the app's core.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rtfToMarkdown } from "../src/import/scrivener/rtf";
import { parseXml, findAll } from "../src/import/scrivener/xml";

const t = (name, fn) => test("scrivener RTF: " + name, fn);
const HEAD = String.raw`{\rtf1\ansi\ansicpg1252\cocoartf2639
\cocoatextscaling0\cocoaplatform0{\fonttbl\f0\fswiss\fcharset0 Helvetica;}
{\colortbl;\red255\green255\blue255;}
{\*\expandedcolortbl;;}
\pard\tx720\pardirnatural\partightenfactor0

\f0\fs24 \cf0 `;

t("plain paragraphs, accents and smart quotes", () => {
  const rtf = HEAD + String.raw`Ciao, perch\'e9 \uc0\u8220 s\u236 \u8221 .\
Seconda riga.}`;
  assert.equal(rtfToMarkdown(rtf), "Ciao, perché “sì”.\n\nSeconda riga.");
});

t("bold, italic, strike, with spaces kept outside the markers", () => {
  const rtf = HEAD + String.raw`Un \b grande \b0 \i giorno\i0  e \strike via\strike0 .}`;
  assert.equal(rtfToMarkdown(rtf), "Un **grande** *giorno* e ~~via~~.");
});

t("bold+italic together; style carried across a paragraph break", () => {
  const rtf = HEAD + String.raw`\b\i both\b0\i0 !\
next}`;
  assert.equal(rtfToMarkdown(rtf), "***both***!\n\nnext");
});

t("characters Markdown would misread are escaped", () => {
  const rtf = HEAD + String.raw`2*3 and snake_case, $5 and $6, [sic]\
# not a heading\
- not a list}`;
  assert.equal(rtfToMarkdown(rtf), "2\\*3 and snake\\_case, \\$5 and \\$6, \\[sic\\]\n\n\\# not a heading\n\n\\- not a list");
});

t("bullet and numbered lists", () => {
  const rtf = HEAD + String.raw`Intro\
\pard\li720\fi-720 \ls1\ilvl0{\listtext	\uc0\u8226 	}uno\
\ls1\ilvl0{\listtext	\uc0\u8226 	}due\
\pard \ls2\ilvl0{\listtext	1.	}primo\
\ls2\ilvl0{\listtext	2.	}secondo\
}`;
  assert.equal(rtfToMarkdown(rtf), "Intro\n\n- uno\n- due\n\n1. primo\n2. secondo");
});

t("links: web link, comment marker kept as text, link to another note", () => {
  const rtf = HEAD + String.raw`Vedi {\field{\*\fldinst{HYPERLINK "https://example.com/a(b)"}}{\fldrslt \ul questo}} e {\field{\*\fldinst{HYPERLINK "scrivcmt://AAAA"}}{\fldrslt commento}} e {\field{\*\fldinst{HYPERLINK "x-scrivener-item://1234"}}{\fldrslt la storia}}.}`;
  const md = rtfToMarkdown(rtf, { internalLink: (u) => (u.includes("1234") ? "Storie/La storia" : null) });
  assert.equal(md, "Vedi [questo](https://example.com/a(b%29) e commento e [[Storie/La storia|la storia]].");
});

t("headings are guessed from larger, short, uniform paragraphs", () => {
  const rtf = HEAD + String.raw`\fs48 Titolo\
\fs24 Il testo normale che occupa quasi tutto il documento, in corpo normale.\
\fs24 Ancora testo normale, un'altra riga abbastanza lunga da pesare di più.\
}`;
  assert.equal(rtfToMarkdown(rtf).split("\n")[0], "# Titolo");
  assert.equal(rtfToMarkdown(rtf, { headings: false }).split("\n")[0], "Titolo");
});

t("pictures, tables of fonts and colours, and unknown groups never leak into the text", () => {
  const rtf = HEAD + String.raw`{\pict\pngblip\picw10 89504e47}visibile{\*\unknown secret}!\
}`;
  assert.equal(rtfToMarkdown(rtf), "visibile!");
});

t("line breaks inside a paragraph, empty paragraphs collapse, blank input", () => {
  const rtf = HEAD + String.raw`uno\line due\
\
\
tre}`;
  assert.equal(rtfToMarkdown(rtf), "uno  \ndue\n\ntre");
  assert.equal(rtfToMarkdown(""), "");
  assert.equal(rtfToMarkdown(HEAD + "}"), "");
});

t("unicode escapes with a fallback character are not doubled", () => {
  assert.equal(rtfToMarkdown(HEAD + String.raw`caff\u232? \u8212? ok}`), "caffè — ok");
});

t("XML: attributes, entities, CDATA, nesting", () => {
  const x = parseXml(`<?xml version="1.0"?><A v="1"><B id="x&amp;y"><T>Fish &amp; &#233;</T><![CDATA[raw <b>]]></B><C/><B id="2"><T>two</T></B></A>`);
  const bs = findAll(x, "B");
  assert.equal(bs.length, 2);
  assert.equal(bs[0].attrs.id, "x&y");
  assert.equal(bs[0].children[0].text, "Fish & é");
  assert.equal(bs[0].text, "raw <b>");
  assert.equal(x.attrs.v, "1");
});

