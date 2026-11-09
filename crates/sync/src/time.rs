//! Dates in words for commit messages and version names, in the device's local time (the screen passes the
//! offset from UTC; no time-zone database is needed).

const MONTHS: [&str; 12] = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/// (year, month 1–12, day, hour, minute) of `ms` since 1970, shifted by `offset_min`.
pub fn civil(ms: i64, offset_min: i32) -> (i64, u32, u32, u32, u32) {
    let secs = ms.div_euclid(1000) + offset_min as i64 * 60;
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    // Howard Hinnant's days-to-civil.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = yoe + era * 400 + i64::from(m <= 2);
    (y, m, d, (rem / 3600) as u32, (rem % 3600 / 60) as u32)
}

/// "2026-11-09 14:32".
pub fn stamp(ms: i64, offset_min: i32) -> String {
    let (y, mo, d, h, mi) = civil(ms, offset_min);
    format!("{y}-{mo:02}-{d:02} {h:02}:{mi:02}")
}

/// "UTC+01:00".
pub fn zone(offset_min: i32) -> String {
    let sign = if offset_min < 0 { '-' } else { '+' };
    let a = offset_min.abs();
    format!("UTC{sign}{:02}:{:02}", a / 60, a % 60)
}

/// "9 Nov".
pub fn day(ms: i64, offset_min: i32) -> String {
    let (_, mo, d, _, _) = civil(ms, offset_min);
    format!("{d} {}", MONTHS[mo as usize - 1])
}

/// "9 Nov, 14:32".
pub fn day_time(ms: i64, offset_min: i32) -> String {
    let (_, _, _, h, mi) = civil(ms, offset_min);
    format!("{}, {h:02}:{mi:02}", day(ms, offset_min))
}

/// ISO time in UTC, as JavaScript's `toISOString`: "2026-11-09T13:32:05.120Z".
pub fn iso(ms: i64) -> String {
    let (y, mo, d, h, mi) = civil(ms, 0);
    let s = ms.div_euclid(1000).rem_euclid(60);
    let milli = ms.rem_euclid(1000);
    format!("{y}-{mo:02}-{d:02}T{h:02}:{mi:02}:{s:02}.{milli:03}Z")
}

/// Parses GitHub's "2026-11-09T13:32:05Z" into ms; 0 when it cannot.
pub fn parse_iso(s: &str) -> i64 {
    let b = s.as_bytes();
    if b.len() < 19 {
        return 0;
    }
    let n = |a: usize, z: usize| s.get(a..z).and_then(|x| x.parse::<i64>().ok());
    let (Some(y), Some(mo), Some(d), Some(h), Some(mi), Some(se)) =
        (n(0, 4), n(5, 7), n(8, 10), n(11, 13), n(14, 16), n(17, 19))
    else {
        return 0;
    };
    // days-from-civil
    let y2 = if mo <= 2 { y - 1 } else { y };
    let era = y2.div_euclid(400);
    let yoe = y2 - era * 400;
    let mp = if mo > 2 { mo - 3 } else { mo + 9 };
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    let mut ms = (days * 86_400 + h * 3600 + mi * 60 + se) * 1000;
    // A zone other than Z: "+02:00".
    if let Some(tz) = s
        .get(19..)
        .map(|t| t.trim_start_matches(|c: char| c == '.' || c.is_ascii_digit()))
    {
        if let (Some(sign), Some(hh), Some(mm)) = (tz.chars().next(), tz.get(1..3), tz.get(4..6)) {
            if let (Ok(hh), Ok(mm)) = (hh.parse::<i64>(), mm.parse::<i64>()) {
                let off = (hh * 60 + mm) * 60_000;
                ms += if sign == '+' {
                    -off
                } else if sign == '-' {
                    off
                } else {
                    0
                };
            }
        }
    }
    ms
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates() {
        let ms = 1_794_231_125_120; // 2026-11-09T13:32:05.120Z
        assert_eq!(iso(ms), "2026-11-09T13:32:05.120Z");
        assert_eq!(stamp(ms, 60), "2026-11-09 14:32");
        assert_eq!(day(ms, 60), "9 Nov");
        assert_eq!(day_time(ms, -600), "9 Nov, 03:32");
        assert_eq!(zone(60), "UTC+01:00");
        assert_eq!(zone(-330), "UTC-05:30");
        assert_eq!(parse_iso("2026-11-09T13:32:05Z"), ms - 120);
        assert_eq!(parse_iso("2026-11-09T15:32:05+02:00"), ms - 120);
        assert_eq!(civil(0, 0), (1970, 1, 1, 0, 0));
        assert_eq!(stamp(951_782_400_000, 0), "2000-02-29 00:00");
    }
}
