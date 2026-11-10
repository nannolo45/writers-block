//! The real GitHub, over HTTPS (ported from Simple GitHub Sync 1.13.0, `src/github.ts`).
//!
//! - The branch tip is read through GraphQL, the same service that applies commits, so it is never older than what
//!   a commit will check against; REST is the fallback.
//! - A commit is one GraphQL `createCommitOnBranch`: one request, all or nothing, refused when the branch moved
//!   (reported as `Stale`, and the pass runs again).
//! - Slow answers (499, 502, 503, 504) are asked again up to three times; errors are put in plain words.

use crate::remote::{Addition, RResult, Remote, RemoteError, TreeEntry};
use base64::Engine as _;
use serde_json::{json, Value};
use std::time::Duration;

const API: &str = "https://api.github.com";

pub struct GitHub {
    token: String,
    /// "owner/name"
    repo: String,
    branch: String,
    agent: ureq::Agent,
}

fn tls() -> ureq::tls::TlsConfig {
    let mut b = ureq::tls::TlsConfig::builder();
    // Machines that reach the internet through a proxy with its own certificate name it here; the app on his
    // devices uses the usual public roots.
    if let Ok(file) = std::env::var("SSL_CERT_FILE") {
        if let Ok(pem) = std::fs::read(&file) {
            let certs: Vec<ureq::tls::Certificate<'static>> = ureq::tls::parse_pem(&pem)
                .filter_map(|i| match i {
                    Ok(ureq::tls::PemItem::Certificate(c)) => Some(c),
                    _ => None,
                })
                .collect();
            if !certs.is_empty() {
                b = b.root_certs(ureq::tls::RootCerts::new_with_certs(&certs));
            }
        }
    }
    b.build()
}

/// Percent-encoding for one part of a URL.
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

/// GitHub's status codes in words (the plugin's `friendly`).
fn friendly(status: u16, api: &str) -> RemoteError {
    match status {
        401 => RemoteError::Denied("GitHub rejected the token (invalid or expired).".into()),
        403 | 429 if api.to_lowercase().contains("rate limit") => {
            RemoteError::Offline("GitHub rate limit reached. Sync will retry later.".into())
        }
        403 | 429 => RemoteError::Denied(format!(
            "GitHub denied access. The token needs \"Contents: read and write\" on this repository. ({api})"
        )),
        499 | 502 | 503 | 504 => RemoteError::Offline(format!(
            "GitHub took too long to answer (error {status}). It will be tried again; big pushes are sent in small batches."
        )),
        404 => RemoteError::Denied(
            "Repository or branch not found, or the token has no access to it.".into(),
        ),
        409 => RemoteError::Other(
            "The repository is empty. Create a first commit (for example a README) on GitHub, then sync again."
                .into(),
        ),
        _ => RemoteError::Other(format!("GitHub error {status}: {api}")),
    }
}

/// What the repository and the token allow, for the settings.
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, serde::Serialize)]
pub struct RepoInfo {
    pub full_name: String,
    pub default_branch: String,
    pub private: bool,
    pub can_push: bool,
}

impl GitHub {
    pub fn new(token: &str, repo: &str, branch: &str) -> GitHub {
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .http_status_as_error(false)
            .timeout_global(Some(Duration::from_secs(120)))
            .tls_config(tls())
            .user_agent("writers-block")
            .build()
            .into();
        GitHub {
            token: token.trim().to_string(),
            repo: repo.trim().to_string(),
            branch: branch.trim().to_string(),
            agent,
        }
    }

    fn api(&self, path: &str) -> String {
        format!("{API}/repos/{}{path}", self.repo)
    }

    /// One request, asked again when GitHub is slow. Returns the body's bytes.
    fn send(
        &self,
        method: &str,
        url: &str,
        accept: &str,
        body: Option<&Value>,
    ) -> RResult<Vec<u8>> {
        let mut last = 0u16;
        for attempt in 0..3u64 {
            let auth = format!("Bearer {}", self.token);
            let res = match (method, body) {
                ("POST", Some(b)) => self
                    .agent
                    .post(url)
                    .header("Authorization", &auth)
                    .header("Accept", accept)
                    .header("X-GitHub-Api-Version", "2022-11-28")
                    .send_json(b),
                _ => self
                    .agent
                    .get(url)
                    .header("Authorization", &auth)
                    .header("Accept", accept)
                    .header("X-GitHub-Api-Version", "2022-11-28")
                    .header("Cache-Control", "no-cache")
                    .call(),
            };
            let mut res = match res {
                Ok(r) => r,
                Err(e) => return Err(RemoteError::Offline(e.to_string())),
            };
            let status = res.status().as_u16();
            if [499, 502, 503, 504].contains(&status) {
                last = status;
                std::thread::sleep(Duration::from_millis(2000 * (attempt + 1)));
                continue;
            }
            let bytes = res
                .body_mut()
                .with_config()
                .limit(64 * 1024 * 1024)
                .read_to_vec()
                .map_err(|e| RemoteError::Offline(e.to_string()))?;
            if status >= 400 {
                let msg = serde_json::from_slice::<Value>(&bytes)
                    .ok()
                    .and_then(|v| v.get("message").and_then(|m| m.as_str()).map(String::from))
                    .unwrap_or_else(|| String::from_utf8_lossy(&bytes).chars().take(200).collect());
                return Err(friendly(status, &msg));
            }
            return Ok(bytes);
        }
        Err(friendly(last, ""))
    }

    fn get_json(&self, url: &str) -> RResult<Value> {
        let b = self.send("GET", url, "application/vnd.github+json", None)?;
        serde_json::from_slice(&b)
            .map_err(|e| RemoteError::Other(format!("GitHub answered something unreadable: {e}")))
    }

    fn graphql(&self, query: &str, variables: Value) -> RResult<Value> {
        let b = self.send(
            "POST",
            &format!("{API}/graphql"),
            "application/vnd.github+json",
            Some(&json!({ "query": query, "variables": variables })),
        )?;
        serde_json::from_slice(&b)
            .map_err(|e| RemoteError::Other(format!("GitHub answered something unreadable: {e}")))
    }

    /// The repository, as the token sees it (for "Check" in the settings).
    pub fn repo_info(&self) -> RResult<RepoInfo> {
        let v = self.get_json(&self.api(""))?;
        Ok(RepoInfo {
            full_name: v["full_name"].as_str().unwrap_or(&self.repo).to_string(),
            default_branch: v["default_branch"].as_str().unwrap_or("main").to_string(),
            private: v["private"].as_bool().unwrap_or(true),
            can_push: v["permissions"]["push"].as_bool().unwrap_or(false),
        })
    }
}

impl Remote for GitHub {
    fn head(&self) -> RResult<String> {
        let (owner, name) = self.repo.split_once('/').unwrap_or((&self.repo, ""));
        let q = "query($owner: String!, $name: String!, $ref: String!) { repository(owner: $owner, name: $name) { ref(qualifiedName: $ref) { target { oid } } } }";
        match self.graphql(
            q,
            json!({ "owner": owner, "name": name, "ref": format!("refs/heads/{}", self.branch) }),
        ) {
            Ok(v) => {
                if let Some(oid) = v["data"]["repository"]["ref"]["target"]["oid"].as_str() {
                    return Ok(oid.to_string());
                }
            }
            Err(e @ RemoteError::Denied(_)) | Err(e @ RemoteError::Offline(_)) => return Err(e),
            Err(_) => {}
        }
        let refpath: Vec<String> = self.branch.split('/').map(enc).collect();
        let v = self.get_json(&self.api(&format!("/git/ref/heads/{}", refpath.join("/"))))?;
        v["object"]["sha"]
            .as_str()
            .map(String::from)
            .ok_or_else(|| RemoteError::Other("GitHub did not say where the branch is.".into()))
    }

    fn tree(&self, commit: &str) -> RResult<Vec<TreeEntry>> {
        let c = self.get_json(&self.api(&format!("/git/commits/{commit}")))?;
        let tree = c["tree"]["sha"]
            .as_str()
            .ok_or_else(|| RemoteError::Other("GitHub did not list the commit.".into()))?;
        let t = self.get_json(&self.api(&format!("/git/trees/{tree}?recursive=1")))?;
        if t["truncated"].as_bool() == Some(true) {
            return Err(RemoteError::Other(
                "The repository is too large to list in one request.".into(),
            ));
        }
        Ok(t["tree"]
            .as_array()
            .map(|a| a.as_slice())
            .unwrap_or(&[])
            .iter()
            .filter(|e| e["type"] == "blob" && (e["mode"] == "100644" || e["mode"] == "100755"))
            .filter_map(|e| {
                Some(TreeEntry {
                    path: e["path"].as_str()?.to_string(),
                    sha: e["sha"].as_str()?.to_string(),
                    size: e["size"].as_u64().unwrap_or(0),
                })
            })
            .collect())
    }

    fn blob(&self, sha: &str) -> RResult<Vec<u8>> {
        self.send(
            "GET",
            &self.api(&format!("/git/blobs/{sha}")),
            "application/vnd.github.raw+json",
            None,
        )
    }

    fn commit(
        &self,
        expected: &str,
        headline: &str,
        body: &str,
        adds: &[Addition],
        dels: &[String],
    ) -> RResult<String> {
        let b64 = base64::engine::general_purpose::STANDARD;
        let input = json!({
            "branch": { "repositoryNameWithOwner": self.repo, "branchName": self.branch },
            "message": { "headline": headline, "body": body },
            "expectedHeadOid": expected,
            "fileChanges": {
                "additions": adds.iter().map(|a| json!({ "path": a.path, "contents": b64.encode(&a.data) })).collect::<Vec<_>>(),
                "deletions": dels.iter().map(|p| json!({ "path": p })).collect::<Vec<_>>(),
            }
        });
        let v = self.graphql(
            "mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }",
            json!({ "input": input }),
        )?;
        if let Some(errs) = v["errors"].as_array().filter(|e| !e.is_empty()) {
            let msg = errs
                .iter()
                .filter_map(|e| e["message"].as_str())
                .collect::<Vec<_>>()
                .join("; ");
            let low = msg.to_lowercase();
            if low.contains("expected branch to point to") {
                return Err(RemoteError::Stale(msg));
            }
            if low.contains("requested for deletion which does not exist") {
                return Err(RemoteError::StaleRecord(msg));
            }
            return Err(RemoteError::Other(format!("GitHub: {msg}")));
        }
        v["data"]["createCommitOnBranch"]["commit"]["oid"]
            .as_str()
            .map(String::from)
            .ok_or_else(|| RemoteError::Other("GitHub did not confirm the commit.".into()))
    }

    fn last_edit(&self, path: &str) -> RResult<Option<(i64, String)>> {
        let v = self.get_json(&self.api(&format!(
            "/commits?sha={}&path={}&per_page=1",
            enc(&self.branch),
            enc(path)
        )))?;
        let Some(c) = v.get(0).map(|x| &x["commit"]) else {
            return Ok(None);
        };
        let at = c["committer"]["date"]
            .as_str()
            .or(c["author"]["date"].as_str())
            .map(crate::time::parse_iso)
            .unwrap_or(0);
        let dev = c["message"]
            .as_str()
            .unwrap_or("")
            .lines()
            .find_map(|l| l.strip_prefix("Device: "))
            .unwrap_or("")
            .trim()
            .to_string();
        Ok(Some((at, dev)))
    }

    fn messages_between(&self, from: &str, to: &str) -> RResult<Vec<String>> {
        if from.is_empty() || from == to {
            return Ok(vec![]);
        }
        let v = self.get_json(&self.api(&format!("/compare/{from}...{to}")))?;
        let mut out: Vec<String> = v["commits"]
            .as_array()
            .map(|a| a.as_slice())
            .unwrap_or(&[])
            .iter()
            .filter_map(|c| c["commit"]["message"].as_str().map(String::from))
            .collect();
        out.reverse(); // GitHub lists oldest first
        Ok(out)
    }

    fn commit_time(&self, commit: &str) -> RResult<i64> {
        let c = self.get_json(&self.api(&format!("/git/commits/{commit}")))?;
        Ok(c["committer"]["date"]
            .as_str()
            .or(c["author"]["date"].as_str())
            .map(crate::time::parse_iso)
            .unwrap_or(0))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn urls_and_errors() {
        assert_eq!(enc("Racconti/Il faro?.md"), "Racconti%2FIl%20faro%3F.md");
        assert!(matches!(friendly(401, ""), RemoteError::Denied(_)));
        assert!(matches!(
            friendly(403, "API rate limit exceeded"),
            RemoteError::Offline(_)
        ));
        assert!(matches!(friendly(503, ""), RemoteError::Offline(_)));
    }

    /// Against the real GitHub, when a test repository is named:
    /// `WB_GH_TOKEN=… WB_GH_REPO=owner/name WB_GH_BRANCH=sync-test cargo test -p wb-sync live -- --ignored`
    #[test]
    #[ignore]
    fn live() {
        let (Ok(token), Ok(repo)) = (std::env::var("WB_GH_TOKEN"), std::env::var("WB_GH_REPO"))
        else {
            return;
        };
        let branch = std::env::var("WB_GH_BRANCH").unwrap_or_else(|_| "sync-test".into());
        let gh = GitHub::new(&token, &repo, &branch);
        let head = gh.head().expect("head");
        let before = gh.tree(&head).expect("tree").len();
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let path = format!("sync-test/Perché {now}?.md").replace('?', "？");
        let next = gh
            .commit(
                &head,
                "Writer’s Block transport test",
                "Device: test",
                &[Addition {
                    path: path.clone(),
                    data: "Perché? «Così».\n".as_bytes().to_vec(),
                }],
                &[],
            )
            .expect("commit");
        let t = gh.tree(&next).expect("tree");
        let e = t
            .iter()
            .find(|e| e.path == path)
            .expect("the file is there");
        assert_eq!(gh.blob(&e.sha).unwrap(), "Perché? «Così».\n".as_bytes());
        assert_eq!(
            e.sha,
            crate::remote::git_blob_sha("Perché? «Così».\n".as_bytes())
        );
        let (at, dev) = gh.last_edit(&path).unwrap().unwrap();
        assert!(at > 0 && dev == "test");
        let msgs = gh.messages_between(&head, &next).unwrap();
        assert_eq!(msgs.len(), 1);
        assert!(msgs[0].contains("Device: test"));
        assert!(matches!(
            gh.commit(
                &head,
                "stale",
                "",
                &[Addition {
                    path: "sync-test/stale.md".into(),
                    data: b"x".to_vec()
                }],
                &[]
            ),
            Err(RemoteError::Stale(_))
        ));
        let back = gh
            .commit(
                &next,
                "Writer’s Block transport test (clean up)",
                "Device: test",
                &[],
                &[path],
            )
            .unwrap();
        assert_eq!(gh.tree(&back).unwrap().len(), before);
    }
}
