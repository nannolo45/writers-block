//! Typesets a Typst file into a PDF, for checking what the app's export makes (Phase 6).
//! Run: cargo run -p wb-typeset --example file -- in.typ out.pdf [picture files as name=path …]
fn main() {
    let mut args = std::env::args().skip(1);
    let input = args.next().expect("a .typ file");
    let out = args.next().unwrap_or_else(|| "out.pdf".into());
    let mut files = std::collections::HashMap::new();
    for a in args {
        if let Some((name, path)) = a.split_once('=') {
            files.insert(
                name.to_string(),
                std::fs::read(path).expect("read a picture"),
            );
        }
    }
    let src = std::fs::read_to_string(&input).expect("read the .typ file");
    let start = std::time::Instant::now();
    match wb_typeset::pdf_with(&src, files) {
        Ok(bytes) => {
            std::fs::write(&out, &bytes).expect("write the PDF");
            println!(
                "PDF: {} bytes in {} ms → {out}",
                bytes.len(),
                start.elapsed().as_millis()
            );
        }
        Err(e) => {
            eprintln!("Typst: {e}");
            std::process::exit(1);
        }
    }
}
