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
    fn a_mistake_in_the_markup_is_reported_not_a_crash() {
        let err = super::pdf("#let = ").unwrap_err();
        assert!(!err.is_empty());
    }
}
