//! Lays out a `.typ` file as Publish's preview does and writes each page as SVG beside it, with the chapter
//! markers found: `cargo run --example pages -- book.typ [picture files…]`.
use std::collections::HashMap;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let path = &args[0];
    let src = std::fs::read_to_string(path).expect("read the .typ file");
    let dir = std::path::Path::new(path).parent().unwrap();
    let mut files = HashMap::new();
    for f in &args[1..] {
        files.insert(
            f.clone(),
            std::fs::read(dir.join(f)).expect("read a picture"),
        );
    }
    let t = std::time::Instant::now();
    let (book, info) = wb_typeset::Book::layout(&src, files).unwrap_or_else(|e| panic!("{e}"));
    println!(
        "{} pages, {:.0} × {:.0} pt, marks {:?}, in {:?}",
        info.pages,
        info.width,
        info.height,
        info.marks,
        t.elapsed()
    );
    for i in 0..info.pages {
        std::fs::write(
            format!("{}-{:03}.svg", path.trim_end_matches(".typ"), i + 1),
            book.svg(i).unwrap(),
        )
        .unwrap();
    }
}
