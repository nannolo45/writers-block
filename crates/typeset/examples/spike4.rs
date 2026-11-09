//! Spike 4, PDF half: the story from spike4-word.ts as a PDF made by Typst inside the app's Rust code, with
//! the bundled fonts, Italian hyphenation, justified text, and comments shown as Note Export shows them in PDF:
//! numbered highlights in the text, then the list of comments at the end.
//!
//! Run: cargo run -p wb-typeset --example spike4 -- "spikes/out/Il faro (spike 4).pdf"
//! In Phase 6 the Typst markup is made from Note Export's model instead of written by hand.

const STORY: &str = r##"
#set document(title: "Il faro")
#set page(paper: "a5", margin: (x: 1.8cm, y: 2cm), numbering: "1")
#set text(font: "Libertinus Serif", size: 11pt, lang: "it", hyphenate: true)
#set par(justify: true, first-line-indent: 1.2em, leading: 0.62em, spacing: 0.62em)
#show heading.where(level: 1): it => align(center, block(below: 1.6em, text(size: 20pt, weight: "regular", it.body)))
#show heading.where(level: 2): it => block(above: 1.4em, below: 0.8em, smallcaps(it.body))

#let note(n, body) = box(fill: rgb("#f6e7c8"), outset: (y: 2pt), radius: 1pt, body) + super(text(fill: rgb("#7a5c2e"), str(n)))

= Il faro

Alle sei il guardiano sale le scale. Conta i gradini come ogni sera, *centoquaranta*, e a ogni pianerottolo si ferma a guardare il mare, che a quell'ora cambia colore più in fretta di quanto un occhio stanco riesca a seguire.

#note(1)[Il mare è _calmo_, troppo calmo.] La radio gracchia un bollettino che nessuno ascolta, e le parole si perdono nel ronzio delle valvole come sassi gettati in un pozzo.

== La barca

Verso le sette vede la barca:

- una luce rossa, poi verde;
- nessun motore;
- #note(2)[un uomo in piedi a prua].

#quote(block: true)[«Chi va per mare di notte» diceva suo padre «o ha fretta o ha paura.»]

Il guardiano accende la lanterna e aspetta.

#v(1fr)
#line(length: 100%, stroke: 0.4pt + rgb("#c9bfa9"))
#text(size: 8.5pt)[
  #text(weight: "bold", tracking: 0.06em, upper[Commenti])

  + *Stile* · Tom, 9 nov 2026 — Troppo calmo: ripetizione voluta? Forse «immobile». \
    _Risposta_ · Tom — Voluta. La lascio.
  + *Trama* · Tom, 9 nov 2026 — Chi è l'uomo a prua? Va preparato nella scena prima.
]
"##;

fn main() {
    let out = std::env::args()
        .nth(1)
        .unwrap_or_else(|| "Il faro (spike 4).pdf".into());
    let start = std::time::Instant::now();
    match wb_typeset::pdf(STORY) {
        Ok(bytes) => {
            if let Some(dir) = std::path::Path::new(&out).parent() {
                let _ = std::fs::create_dir_all(dir);
            }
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
