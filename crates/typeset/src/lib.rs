//! PDF (and later EPUB and compile) with Typst: real fonts, Italian, English and German hyphenation,
//! proper typography (PLAN, section 6, "Export and compile").
//!
//! Phase 0 (spike 4): turn a Typst document into PDF bytes with the fonts bundled in the app, no files and
//! no network. The Markdown → Typst step (from Note Export's model) comes in Phase 6.

use std::collections::HashMap;
use typst::diag::{FileError, FileResult, SourceDiagnostic};
use typst::foundations::{Bytes, Datetime, Duration};
use typst::syntax::{FileId, RootedPath, Source, VirtualPath, VirtualRoot};
use typst::text::{Font, FontBook};
use typst::utils::LazyHash;
use typst::{Library, LibraryExt, World};
use typst_layout::PagedDocument;

/// One document in memory, with the bundled fonts (Libertinus Serif, New Computer Modern, DejaVu Sans Mono).
struct Doc {
    library: LazyHash<Library>,
    book: LazyHash<FontBook>,
    fonts: Vec<Font>,
    main: Source,
    /// Pictures and other files the markup refers to, by their path without the leading `/`.
    files: HashMap<String, Bytes>,
}

impl Doc {
    fn new(text: &str, files: HashMap<String, Vec<u8>>) -> Self {
        let fonts: Vec<Font> = typst_assets::fonts()
            .flat_map(|data| Font::iter(Bytes::new(data)))
            .collect();
        let book = FontBook::from_fonts(&fonts);
        let id = FileId::new(RootedPath::new(
            VirtualRoot::Project,
            VirtualPath::new("/main.typ").expect("valid path"),
        ));
        Doc {
            library: LazyHash::new(Library::default()),
            book: LazyHash::new(book),
            fonts,
            main: Source::new(id, text.to_string()),
            files: files
                .into_iter()
                .map(|(k, v)| (k.trim_start_matches('/').to_string(), Bytes::new(v)))
                .collect(),
        }
    }
}

impl World for Doc {
    fn library(&self) -> &LazyHash<Library> {
        &self.library
    }
    fn book(&self) -> &LazyHash<FontBook> {
        &self.book
    }
    fn main(&self) -> FileId {
        self.main.id()
    }
    fn source(&self, id: FileId) -> FileResult<Source> {
        if id == self.main.id() {
            Ok(self.main.clone())
        } else {
            Err(FileError::NotFound(id.vpath().get_without_slash().into()))
        }
    }
    fn file(&self, id: FileId) -> FileResult<Bytes> {
        let path = id.vpath().get_without_slash();
        self.files
            .get(path)
            .cloned()
            .ok_or_else(|| FileError::NotFound(path.into()))
    }
    fn font(&self, index: usize) -> Option<Font> {
        self.fonts.get(index).cloned()
    }
    fn today(&self, _offset: Option<Duration>) -> Option<Datetime> {
        None
    }
}

/// Typst markup in, PDF bytes out. Errors come back as readable lines.
pub fn pdf(typst_source: &str) -> Result<Vec<u8>, String> {
    pdf_with(typst_source, HashMap::new())
}

/// The same, with the files the markup refers to (pictures: `image("img/1.png")`).
pub fn pdf_with(typst_source: &str, files: HashMap<String, Vec<u8>>) -> Result<Vec<u8>, String> {
    let doc = Doc::new(typst_source, files);
    let compiled = typst::compile::<PagedDocument>(&doc)
        .output
        .map_err(|e| describe(e.as_slice()))?;
    typst_pdf::pdf(&compiled, &typst_pdf::PdfOptions::default()).map_err(|e| describe(e.as_slice()))
}

/// A book laid out once (Publish's preview): its pages can be drawn one at a time, and where each binder item
/// starts is known from the `#metadata(n) <wbch>` markers `core/export/typst.ts` puts before them.
pub struct Book {
    doc: PagedDocument,
}

/// What the preview needs to know about a laid-out book.
#[derive(Debug, Clone, PartialEq)]
pub struct BookInfo {
    pub pages: usize,
    /// The first page's size in points.
    pub width: f64,
    pub height: f64,
    /// Each marker's number (the heading it is before) and the page it is on, counted from 0.
    pub marks: Vec<(i64, usize)>,
}

impl Book {
    /// Lays out the markup (with its pictures). Errors come back as readable lines.
    pub fn layout(
        typst_source: &str,
        files: HashMap<String, Vec<u8>>,
    ) -> Result<(Book, BookInfo), String> {
        let world = Doc::new(typst_source, files);
        let doc = typst::compile::<PagedDocument>(&world)
            .output
            .map_err(|e| describe(e.as_slice()))?;
        let pages = doc.pages().len();
        let (width, height) = doc
            .pages()
            .first()
            .map(|p| (p.frame.width().to_pt(), p.frame.height().to_pt()))
            .unwrap_or((0.0, 0.0));
        let mut marks = Vec::new();
        if let Some(label) = typst::foundations::Label::new(typst::utils::PicoStr::intern("wbch")) {
            let intro = doc.introspector();
            for c in intro
                .elements()
                .query(&typst::foundations::Selector::Label(label))
            {
                let Some(m) = c.to_packed::<typst::introspection::MetadataElem>() else {
                    continue;
                };
                let n = match &m.value {
                    typst::foundations::Value::Int(i) => *i,
                    _ => continue,
                };
                if let Some(page) = c.location().and_then(|l| intro.position(l)) {
                    marks.push((n, page.page.get() - 1));
                }
            }
        }
        Ok((
            Book { doc },
            BookInfo {
                pages,
                width,
                height,
                marks,
            },
        ))
    }

    /// One page as SVG (counted from 0), or None past the end.
    pub fn svg(&self, page: usize) -> Option<String> {
        self.doc
            .pages()
            .get(page)
            .map(|p| typst_svg::svg(p, &typst_svg::SvgOptions::default()))
    }

    /// The whole book as PDF bytes.
    pub fn pdf(&self) -> Result<Vec<u8>, String> {
        typst_pdf::pdf(&self.doc, &typst_pdf::PdfOptions::default())
            .map_err(|e| describe(e.as_slice()))
    }
}

fn describe(errors: &[SourceDiagnostic]) -> String {
    errors
        .iter()
        .map(|e| e.message.to_string())
        .collect::<Vec<_>>()
        .join("; ")
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_small_italian_page_becomes_a_pdf() {
        let pdf =
            super::pdf("#set text(lang: \"it\")\n= Il faro\nAlle sei il guardiano sale le scale.")
                .unwrap();
        assert!(pdf.starts_with(b"%PDF-"));
    }

    #[test]
    fn a_picture_given_with_the_markup_is_placed() {
        let svg = br#"<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>"#.to_vec();
        let mut files = std::collections::HashMap::new();
        files.insert("img/1.svg".to_string(), svg);
        let pdf = super::pdf_with("#image(\"img/1.svg\", width: 2cm)", files).unwrap();
        assert!(pdf.starts_with(b"%PDF-"));
        assert!(super::pdf("#image(\"img/1.svg\")").is_err());
    }

    #[test]
    fn a_book_is_laid_out_its_pages_drawn_and_its_chapters_found() {
        let src = "#set page(width: 10cm, height: 12cm)\n#metadata(0) <wbch>\n= Uno\nTesto.\n#pagebreak()\nAncora.\n#pagebreak()\n#metadata(2) <wbch>\n= Due\nFine.";
        let (book, info) = super::Book::layout(src, Default::default()).unwrap();
        assert_eq!(info.pages, 3);
        assert!((info.width - 283.46).abs() < 0.1, "{}", info.width);
        assert_eq!(info.marks, vec![(0, 0), (2, 2)]);
        let svg = book.svg(1).unwrap();
        assert!(svg.starts_with("<svg"), "{}", &svg[..40]);
        assert!(book.svg(3).is_none());
        assert!(book.pdf().unwrap().starts_with(b"%PDF-"));
    }

    #[test]
    fn a_mistake_in_the_markup_is_reported_not_a_crash() {
        let err = super::pdf("#let = ").unwrap_err();
        assert!(!err.is_empty());
    }
}
