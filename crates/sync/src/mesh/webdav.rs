//! A storage folder over WebDAV: his NAS (UGOS: Control Panel › File Service › WebDAV), Nextcloud, or any WebDAV
//! host. Only whole files: GET, PUT (to a temporary name, then MOVE, so a dropped connection never leaves half a
//! file under the real name), PROPFIND one level deep, DELETE, and MKCOL for the two folders.
//!
//! Plain `http://` is accepted: inside Tailscale the connection is already encrypted, and the contents are
//! encrypted by `crypt` before they leave the device.

use super::store::{PeerError, Store};
use std::cell::RefCell;
use std::collections::BTreeSet;
use std::time::Duration;
use ureq::http::{Method, Request};

pub struct WebDav {
    /// The folder's address, ending in "/".
    base: String,
    auth: String,
    agent: ureq::Agent,
    /// Folders known to exist.
    made: RefCell<BTreeSet<String>>,
}

fn enc(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn dec(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// The `href`s of a PROPFIND answer, whatever prefix the server gives the DAV namespace.
fn hrefs(xml: &str) -> Vec<String> {
    let mut out = vec![];
    let mut rest = xml;
    while let Some(i) = rest.find("href>") {
        // Only opening tags: "<d:href>", "<D:href>", "<href>".
        let before = &rest[..i];
        let open = before
            .rfind('<')
            .map(|j| !before[j..].starts_with("</"))
            .unwrap_or(false);
        rest = &rest[i + 5..];
        if !open {
            continue;
        }
        if let Some(end) = rest.find('<') {
            out.push(rest[..end].trim().replace("&amp;", "&"));
            rest = &rest[end..];
        }
    }
    out
}

fn status_error(status: u16, what: &str) -> PeerError {
    match status {
        401 | 403 => PeerError::Denied(format!(
            "The storage folder refused the login ({what}). Check the user name and password."
        )),
        404 => PeerError::Denied(format!(
            "The storage folder's address was not found ({what}). Check the address and the shared folder."
        )),
        502..=504 | 408 | 429 => PeerError::Offline(format!("error {status}")),
        507 => PeerError::Other("The storage folder is full.".into()),
        _ => PeerError::Other(format!("The storage folder answered {status} to {what}.")),
    }
}

impl WebDav {
    /// `address`: the folder, for example "http://100.101.102.103:5005/WritersBlock".
    pub fn new(address: &str, user: &str, password: &str) -> Result<WebDav, PeerError> {
        let a = address.trim();
        if !(a.starts_with("http://") || a.starts_with("https://")) {
            return Err(PeerError::Denied(
                "The address must start with http:// or https://.".into(),
            ));
        }
        use base64::Engine;
        let auth = format!(
            "Basic {}",
            base64::engine::general_purpose::STANDARD.encode(format!("{user}:{password}"))
        );
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .http_status_as_error(false)
            .allow_non_standard_methods(true)
            .timeout_global(Some(Duration::from_secs(60)))
            .user_agent("writers-block")
            .build()
            .into();
        Ok(WebDav {
            base: format!("{}/", a.trim_end_matches('/')),
            auth,
            agent,
            made: RefCell::new(BTreeSet::new()),
        })
    }

    fn url(&self, key: &str) -> String {
        let parts: Vec<String> = key.split('/').map(enc).collect();
        format!("{}{}", self.base, parts.join("/"))
    }

    /// One request; returns the status and the body.
    fn send(
        &self,
        method: &str,
        url: &str,
        headers: &[(&str, &str)],
        body: Vec<u8>,
    ) -> Result<(u16, Vec<u8>), PeerError> {
        let mut last = String::new();
        for attempt in 0..3u64 {
            let m = Method::from_bytes(method.as_bytes())
                .map_err(|e| PeerError::Other(e.to_string()))?;
            let mut req = Request::builder()
                .method(m)
                .uri(url)
                .header("Authorization", &self.auth);
            for (k, v) in headers {
                req = req.header(*k, *v);
            }
            let req = req
                .body(body.clone())
                .map_err(|e| PeerError::Other(e.to_string()))?;
            match self.agent.run(req) {
                Ok(mut res) => {
                    let status = res.status().as_u16();
                    if [502, 503, 504].contains(&status) && attempt < 2 {
                        std::thread::sleep(Duration::from_millis(1000 * (attempt + 1)));
                        continue;
                    }
                    let data = res
                        .body_mut()
                        .with_config()
                        .limit(256 * 1024 * 1024)
                        .read_to_vec()
                        .map_err(|e| PeerError::Offline(e.to_string()))?;
                    return Ok((status, data));
                }
                Err(e) => last = e.to_string(),
            }
        }
        Err(PeerError::Offline(last))
    }

    /// Makes the folder itself and the one above `key` ("blobs", "manifests") when they are not there yet.
    fn folders_for(&self, key: &str) -> Result<(), PeerError> {
        let mut need = vec![String::new()];
        if let Some((dir, _)) = key.rsplit_once('/') {
            need.push(dir.to_string());
        }
        for dir in need {
            if self.made.borrow().contains(&dir) {
                continue;
            }
            let url = if dir.is_empty() {
                self.base.clone()
            } else {
                format!("{}/", self.url(&dir))
            };
            let (status, _) = self.send("MKCOL", &url, &[], vec![])?;
            // 405: it is already there.
            if !(200..300).contains(&status) && status != 405 {
                return Err(status_error(status, &format!("making the folder {dir}")));
            }
            self.made.borrow_mut().insert(dir);
        }
        Ok(())
    }

    /// Checks the address and the login (for Settings › Sync › Check).
    pub fn check(&self) -> Result<(), PeerError> {
        let (status, _) = self.send("PROPFIND", &self.base, &[("Depth", "0")], vec![])?;
        if status == 207 || (200..300).contains(&status) {
            Ok(())
        } else {
            Err(status_error(status, "the folder"))
        }
    }
}

impl Store for WebDav {
    fn get(&self, key: &str) -> Result<Option<Vec<u8>>, PeerError> {
        let (status, data) = self.send("GET", &self.url(key), &[], vec![])?;
        match status {
            200 => Ok(Some(data)),
            404 => Ok(None),
            s => Err(status_error(s, key)),
        }
    }

    fn put(&self, key: &str, data: &[u8]) -> Result<(), PeerError> {
        self.folders_for(key)?;
        let tmp = format!("{key}.partial");
        let (status, _) = self.send("PUT", &self.url(&tmp), &[], data.to_vec())?;
        if !(200..300).contains(&status) {
            return Err(status_error(status, key));
        }
        let dest = self.url(key);
        let (status, _) = self.send(
            "MOVE",
            &self.url(&tmp),
            &[("Destination", dest.as_str()), ("Overwrite", "T")],
            vec![],
        )?;
        if !(200..300).contains(&status) {
            return Err(status_error(status, key));
        }
        Ok(())
    }

    fn list(&self, prefix: &str) -> Result<Vec<String>, PeerError> {
        let dir = prefix.trim_end_matches('/');
        let url = format!("{}/", self.url(dir));
        let (status, body) = self.send(
            "PROPFIND",
            &url,
            &[("Depth", "1"), ("Content-Type", "application/xml")],
            br#"<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>"#.to_vec(),
        )?;
        match status {
            404 => return Ok(vec![]),
            207 | 200 => {}
            s => return Err(status_error(s, prefix)),
        }
        let xml = String::from_utf8_lossy(&body);
        let mut out: Vec<String> = hrefs(&xml)
            .into_iter()
            .filter_map(|h| {
                let h = dec(&h);
                let name = h.trim_end_matches('/').rsplit('/').next()?.to_string();
                (!h.ends_with('/') && !name.is_empty() && !name.ends_with(".partial"))
                    .then(|| format!("{dir}/{name}"))
            })
            .collect();
        out.sort();
        out.dedup();
        Ok(out)
    }

    fn delete(&self, key: &str) -> Result<(), PeerError> {
        let (status, _) = self.send("DELETE", &self.url(key), &[], vec![])?;
        if (200..300).contains(&status) || status == 404 {
            Ok(())
        } else {
            Err(status_error(status, key))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hrefs_with_any_prefix() {
        let xml = r#"<?xml version="1.0"?><d:multistatus xmlns:d="DAV:"><d:response><d:href>/dav/blobs/</d:href></d:response><d:response><d:href>/dav/blobs/ab%20c</d:href></d:response><D:response><D:href>/dav/blobs/x.partial</D:href></D:response><response><href>/dav/blobs/z</href></response></d:multistatus>"#;
        let h: Vec<String> = hrefs(xml).iter().map(|s| dec(s)).collect();
        assert_eq!(
            h,
            [
                "/dav/blobs/",
                "/dav/blobs/ab c",
                "/dav/blobs/x.partial",
                "/dav/blobs/z"
            ]
        );
    }
}
