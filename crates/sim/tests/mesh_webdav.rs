//! Device sync through a real WebDAV server, encrypted (Phase 10, step 2). Runs when `WB_WEBDAV_URL` names an
//! empty folder on a WebDAV server (with `WB_WEBDAV_USER` and `WB_WEBDAV_PASSWORD`), for example a local
//! `wsgidav` or the NAS itself: `cargo test -p wb-sim --features webdav --test mesh_webdav`.
#![cfg(feature = "webdav")]

use wb_sim::mesh::MeshDevice;
use wb_sim::Clock;
use wb_sync::mesh::crypt::Encrypted;
use wb_sync::mesh::webdav::WebDav;
use wb_sync::mesh::{PeerError, Store};

fn folder(sub: &str) -> Option<WebDav> {
    let url = std::env::var("WB_WEBDAV_URL").ok()?;
    let user = std::env::var("WB_WEBDAV_USER").unwrap_or_default();
    let pass = std::env::var("WB_WEBDAV_PASSWORD").unwrap_or_default();
    Some(
        WebDav::new(
            &format!("{}/{sub}", url.trim_end_matches('/')),
            &user,
            &pass,
        )
        .unwrap(),
    )
}

#[test]
fn three_devices_through_an_encrypted_webdav_folder() {
    let Some(dav) = folder(&format!("t{}", std::process::id())) else {
        eprintln!("WB_WEBDAV_URL not set: skipped");
        return;
    };
    // A first device makes the folder; the others open it with the same password.
    let made = |d: WebDav| Encrypted::open_with_cost(d, "il faro", (1024, 1, 1));
    let s1 = made(dav).unwrap();
    s1.inner.check().ok();
    let c = Clock::default();
    let p = MeshDevice::new("Phone", false, &c);
    let l = MeshDevice::new("Laptop", true, &c);
    let f = MeshDevice::new("Fedora", false, &c);
    p.dev.type_text("Uno.md", "La notte era fredda.\n");
    p.dev.type_text("Why do I write?.md", "Perché.\n");
    p.sync_store(&s1, None).unwrap();
    let s2 = made(folder(&format!("t{}", std::process::id())).unwrap()).unwrap();
    l.sync_store(&s2, None).unwrap();
    f.sync_store(&s2, None).unwrap();
    assert_eq!(
        f.dev.text("Uno.md").as_deref(),
        Some("La notte era fredda.\n")
    );
    p.dev.type_text("Uno.md", "La notte era gelida.\n");
    l.dev
        .type_text("Uno.md", "La notte era fredda.\n\nIl faro.\n");
    for _ in 0..2 {
        for d in [&p, &l, &f] {
            d.sync_store(&s2, None).unwrap();
        }
    }
    assert_eq!(p.dev.all(), l.dev.all());
    assert_eq!(p.dev.all(), f.dev.all());
    assert_eq!(
        p.dev.text("Uno.md").as_deref(),
        Some("La notte era gelida.\n\nIl faro.\n")
    );
    assert!(p.dev.text("Why do I write？.md").is_some());
    // On the server: nothing readable, nothing half-written.
    for k in s2.inner.list("blobs/").unwrap() {
        let raw = s2.inner.get(&k).unwrap().unwrap();
        assert!(!raw.windows(5).any(|w| w == b"notte"), "{k}");
    }
    assert!(s2.inner.list("manifests/").unwrap().len() == 3);
    // A wrong password is refused before anything is read.
    let wrong = Encrypted::open(
        folder(&format!("t{}", std::process::id())).unwrap(),
        "il fato",
    );
    assert!(matches!(wrong, Err(PeerError::Denied(_))));
    // A wrong login says so in words.
    let url = std::env::var("WB_WEBDAV_URL").unwrap();
    let bad = WebDav::new(&url, "nobody", "x").unwrap();
    assert!(matches!(bad.check(), Err(PeerError::Denied(_))));
}
