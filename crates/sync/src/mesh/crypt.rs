//! Everything device sync puts in the storage folder is encrypted on the device first, with a key made from the
//! sync password (Argon2id, then XChaCha20-Poly1305). Contents are stored under a keyed hash of their hash, so the
//! storage host learns neither the text nor which files are alike. The host sees how many files there are and
//! their sizes.
//!
//! `storage.json` at the top of the folder holds what a new device needs to make the same key from the password
//! (the salt and the cost), and a check that tells a wrong password at once.

use super::store::{PeerError, Store};
use chacha20poly1305::aead::{Aead, AeadCore, KeyInit, OsRng, Payload};
use chacha20poly1305::{Key, XChaCha20Poly1305, XNonce};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;

pub const HEADER: &str = "storage.json";
const CHECK: &[u8] = b"Writer's Block device sync";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Header {
    format: u32,
    kdf: String,
    /// Argon2id cost: memory (KiB), passes, lanes.
    m: u32,
    t: u32,
    p: u32,
    salt: String,
    check: String,
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

fn unhex(s: &str) -> Option<Vec<u8>> {
    (0..s.len())
        .step_by(2)
        .map(|i| s.get(i..i + 2).and_then(|h| u8::from_str_radix(h, 16).ok()))
        .collect()
}

fn mac(key: &[u8], what: &[u8]) -> [u8; 32] {
    let mut m = <Hmac<Sha256> as Mac>::new_from_slice(key).expect("any key length");
    m.update(what);
    m.finalize().into_bytes().into()
}

/// The keys made from the password.
#[derive(Clone)]
pub struct Keys {
    enc: [u8; 32],
    names: [u8; 32],
}

impl Keys {
    fn from_password(
        password: &str,
        salt: &[u8],
        m: u32,
        t: u32,
        p: u32,
    ) -> Result<Keys, PeerError> {
        let params = argon2::Params::new(m, t, p, Some(32))
            .map_err(|e| PeerError::Other(format!("Key settings: {e}")))?;
        let a = argon2::Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params);
        let mut master = [0u8; 32];
        a.hash_password_into(password.as_bytes(), salt, &mut master)
            .map_err(|e| PeerError::Other(format!("Key: {e}")))?;
        Ok(Keys {
            enc: mac(&master, b"contents"),
            names: mac(&master, b"names"),
        })
    }

    fn seal(&self, aad: &str, data: &[u8]) -> Vec<u8> {
        let c = XChaCha20Poly1305::new(Key::from_slice(&self.enc));
        let nonce = XChaCha20Poly1305::generate_nonce(&mut OsRng);
        let body = c
            .encrypt(
                &nonce,
                Payload {
                    msg: data,
                    aad: aad.as_bytes(),
                },
            )
            .expect("encrypting in memory does not fail");
        let mut out = Vec::with_capacity(1 + nonce.len() + body.len());
        out.push(1u8);
        out.extend_from_slice(&nonce);
        out.extend_from_slice(&body);
        out
    }

    fn open(&self, aad: &str, data: &[u8]) -> Result<Vec<u8>, PeerError> {
        if data.len() < 25 || data[0] != 1 {
            return Err(PeerError::Bad(format!("{aad}: not a file this app wrote.")));
        }
        let c = XChaCha20Poly1305::new(Key::from_slice(&self.enc));
        c.decrypt(
            XNonce::from_slice(&data[1..25]),
            Payload {
                msg: &data[25..],
                aad: aad.as_bytes(),
            },
        )
        .map_err(|_| PeerError::Bad(format!("{aad}: damaged, or written with another password.")))
    }
}

/// A storage folder seen through the encryption: the same keys as the folder underneath, but contents named by a
/// keyed hash, and every file encrypted.
pub struct Encrypted<S: Store> {
    pub inner: S,
    keys: Keys,
}

/// Argon2id cost for new folders: 64 MiB, 3 passes (about a second on a phone, once per device).
const COST: (u32, u32, u32) = (64 * 1024, 3, 1);

impl<S: Store> Encrypted<S> {
    /// Opens the storage folder with the password; on an empty folder, sets it up. A wrong password is `Denied`.
    pub fn open(inner: S, password: &str) -> Result<Encrypted<S>, PeerError> {
        Self::open_with_cost(inner, password, COST)
    }

    /// The same, with a chosen cost for new folders (tests use a small one).
    pub fn open_with_cost(
        inner: S,
        password: &str,
        cost: (u32, u32, u32),
    ) -> Result<Encrypted<S>, PeerError> {
        if password.is_empty() {
            return Err(PeerError::Denied("The sync password is empty.".into()));
        }
        match inner.get(HEADER)? {
            Some(raw) => {
                let h: Header = serde_json::from_slice(&raw)
                    .map_err(|e| PeerError::Bad(format!("{HEADER}: {e}")))?;
                if h.format != 1 || h.kdf != "argon2id" {
                    return Err(PeerError::Bad(
                        "This storage folder was made by a newer version of the app.".into(),
                    ));
                }
                let salt =
                    unhex(&h.salt).ok_or_else(|| PeerError::Bad(format!("{HEADER}: salt")))?;
                let keys = Keys::from_password(password, &salt, h.m, h.t, h.p)?;
                let check =
                    unhex(&h.check).ok_or_else(|| PeerError::Bad(format!("{HEADER}: check")))?;
                match keys.open(HEADER, &check) {
                    Ok(c) if c == CHECK => Ok(Encrypted { inner, keys }),
                    _ => Err(PeerError::Denied(
                        "Wrong sync password for this storage folder.".into(),
                    )),
                }
            }
            None => {
                use chacha20poly1305::aead::rand_core::RngCore;
                let mut salt = [0u8; 16];
                OsRng.fill_bytes(&mut salt);
                let keys = Keys::from_password(password, &salt, cost.0, cost.1, cost.2)?;
                let h = Header {
                    format: 1,
                    kdf: "argon2id".into(),
                    m: cost.0,
                    t: cost.1,
                    p: cost.2,
                    salt: hex(&salt),
                    check: hex(&keys.seal(HEADER, CHECK)),
                };
                let raw =
                    serde_json::to_vec_pretty(&h).map_err(|e| PeerError::Other(e.to_string()))?;
                inner.put(HEADER, &raw)?;
                Ok(Encrypted { inner, keys })
            }
        }
    }
}

impl<S: Store> Store for Encrypted<S> {
    fn get(&self, key: &str) -> Result<Option<Vec<u8>>, PeerError> {
        let name = self.name(key);
        match self.inner.get(&name)? {
            Some(d) => self.keys.open(&name, &d).map(Some),
            None => Ok(None),
        }
    }
    fn put(&self, key: &str, data: &[u8]) -> Result<(), PeerError> {
        let name = self.name(key);
        self.inner.put(&name, &self.keys.seal(&name, data))
    }
    fn list(&self, prefix: &str) -> Result<Vec<String>, PeerError> {
        self.inner.list(prefix)
    }
    fn delete(&self, key: &str) -> Result<(), PeerError> {
        self.inner.delete(&self.name(key))
    }
    fn name(&self, key: &str) -> String {
        match key.strip_prefix("blobs/") {
            Some(h) => format!("blobs/{}", hex(&mac(&self.keys.names, h.as_bytes()))),
            None => key.to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mesh::store::MemStore;

    const CHEAP: (u32, u32, u32) = (64, 1, 1);

    #[test]
    fn encrypted_names_and_contents_and_the_wrong_password() {
        let s = Encrypted::open_with_cost(MemStore::default(), "faro", CHEAP).unwrap();
        s.put("blobs/abc", b"Il faro.").unwrap();
        s.put("manifests/id-phone", b"{}").unwrap();
        assert_eq!(
            s.get("blobs/abc").unwrap().as_deref(),
            Some(&b"Il faro."[..])
        );
        let raw = s.inner.files.borrow().clone();
        assert!(!raw.contains_key("blobs/abc"));
        assert!(raw
            .keys()
            .any(|k| k.starts_with("blobs/") && k.len() == 6 + 64));
        assert!(raw.values().all(|v| !v.windows(4).any(|w| w == b"faro")));
        // A file moved to another name does not open.
        let (k, v) = raw.iter().find(|(k, _)| k.starts_with("blobs/")).unwrap();
        s.inner
            .files
            .borrow_mut()
            .insert("manifests/x".into(), v.clone());
        assert!(matches!(s.get("manifests/x"), Err(PeerError::Bad(_))));
        let _ = k;
        // Another device with the same password reads it; a wrong password is refused.
        let inner = MemStore::default();
        *inner.files.borrow_mut() = raw.clone();
        let again = Encrypted::open(inner, "faro").unwrap();
        assert_eq!(
            again.get("manifests/id-phone").unwrap().as_deref(),
            Some(&b"{}"[..])
        );
        let inner = MemStore::default();
        *inner.files.borrow_mut() = raw;
        assert!(matches!(
            Encrypted::open(inner, "fato"),
            Err(PeerError::Denied(_))
        ));
    }
}
