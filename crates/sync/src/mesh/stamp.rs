//! Version stamps: for each device, how many versions of a file it has made (a version vector). Two stamps tell
//! whether one version came after the other, or whether two devices changed the file without seeing each other's
//! change, which is when a merge is needed. No rule depends on a clock (APP_BRIEF: no rule may depend on a file's
//! age).

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Stamp(pub BTreeMap<String, u64>);

/// How one stamp stands to another.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Order {
    Same,
    /// This version came before the other: the other has seen it.
    Older,
    /// This version came after the other.
    Newer,
    /// Neither has seen the other: both changed the file.
    Concurrent,
}

impl Stamp {
    pub fn of(device: &str) -> Stamp {
        Stamp::default().bumped(device)
    }

    pub fn get(&self, device: &str) -> u64 {
        self.0.get(device).copied().unwrap_or(0)
    }

    /// The stamp of the next version made on `device`.
    pub fn bumped(&self, device: &str) -> Stamp {
        let mut s = self.clone();
        *s.0.entry(device.to_string()).or_default() += 1;
        s
    }

    /// The smallest stamp that has seen both.
    pub fn join(&self, other: &Stamp) -> Stamp {
        let mut s = self.clone();
        for (d, n) in &other.0 {
            let e = s.0.entry(d.clone()).or_default();
            *e = (*e).max(*n);
        }
        s
    }

    pub fn order(&self, other: &Stamp) -> Order {
        let (mut less, mut more) = (false, false);
        for d in self.0.keys().chain(other.0.keys()) {
            let (a, b) = (self.get(d), other.get(d));
            less |= a < b;
            more |= a > b;
        }
        match (less, more) {
            (false, false) => Order::Same,
            (true, false) => Order::Older,
            (false, true) => Order::Newer,
            (true, true) => Order::Concurrent,
        }
    }

    /// Whether this stamp has seen `other` (the same, or newer).
    pub fn covers(&self, other: &Stamp) -> bool {
        matches!(self.order(other), Order::Same | Order::Newer)
    }

    pub fn total(&self) -> u64 {
        self.0.values().sum()
    }

    /// A fixed text for the stamp, to break ties the same way on every device.
    pub fn key(&self) -> String {
        self.0
            .iter()
            .map(|(d, n)| format!("{d}={n}"))
            .collect::<Vec<_>>()
            .join(",")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn orders() {
        let a = Stamp::of("Laptop");
        let b = a.bumped("Phone");
        let c = a.bumped("Laptop");
        assert_eq!(a.order(&a), Order::Same);
        assert_eq!(a.order(&b), Order::Older);
        assert_eq!(b.order(&a), Order::Newer);
        assert_eq!(b.order(&c), Order::Concurrent);
        let j = b.join(&c);
        assert!(j.covers(&b) && j.covers(&c));
        assert_eq!((j.get("Laptop"), j.get("Phone"), j.total()), (2, 1, 3));
        assert_eq!(j.key(), "Laptop=2,Phone=1");
    }
}
