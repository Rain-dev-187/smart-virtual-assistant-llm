//! The clock and random numbers the original saw while rust-anything recorded it.
//!
//! Written by `rust-anything record --pin-clock`. Declare it with `mod pinned;` in `port.rs`,
//! then call `pinned::now_ms()` where the original reads the clock and `pinned::random()` where
//! it draws a random number. While `record`, `diff`, `fuzz` and `gate` run, the clock is fixed at
//! `RUST_ANYTHING_NOW_MS` (time zone UTC) and the numbers come from mulberry32 seeded with
//! `RUST_ANYTHING_SEED`, restarted at every case (the drivers change `RUST_ANYTHING_CASE` between
//! cases). Without those variables (in production) the real clock and a clock seed are used.
//!
//! The generator, as the drivers run it, on wrapping `u32` arithmetic:
//!
//! ```text
//! state = state + 0x6D2B79F5
//! t = (state ^ (state >> 15)) * (state | 1)
//! t = t ^ (t + (t ^ (t >> 7)) * (t | 61))
//! next_u32 = t ^ (t >> 14)
//! ```
//!
//! JS `Math.random()` and Python `random.random()` are `next_u32() / 2^32`. Python's
//! `getrandbits(k)` is `next_u32() >> (32 - k)` up to 32 bits and fills wider values 32 bits at a
//! time from the low end; `randint`, `choice`, `shuffle` and the other `random` functions are
//! CPython's own on top of those two, drawing indexes with `randbelow`. `random.seed()` does
//! nothing while pinned. `Date.now()`, `new Date()` and `Date()` read `now_ms()`; `time.time()`,
//! `datetime.now()`, `datetime.utcnow()` and `date.today()` read `now_secs()`.
//!
//! `uuid.uuid4()` has a stream of its own, so it does not move the `random` draws: four
//! `next_u32()`, lowest first, with the version and variant bits set. It starts from the seed plus
//! 2^31 at every case. A UUID the original makes while its module is imported comes from a third
//! stream, from the seed plus 2^30, that no case restarts: `import_uuid4()`.

#![allow(dead_code)]

use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{SystemTime, UNIX_EPOCH};

/// The generators' states, `None` until the first draw. The process has one set, as Python has:
/// a worker thread goes on where the thread that started it stopped.
struct Streams {
    case: Option<u64>,
    random: Option<u32>,
    uuid: Option<u32>,
    import_uuid: Option<u32>,
}

static STREAMS: Mutex<Streams> = Mutex::new(Streams {
    case: None,
    random: None,
    uuid: None,
    import_uuid: None,
});

fn var<T: std::str::FromStr>(name: &str) -> Option<T> {
    std::env::var(name).ok()?.parse().ok()
}

fn real_ms() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0.0, |d| d.as_secs_f64() * 1000.0)
}

/// Milliseconds since the Unix epoch, like JS `Date.now()`.
pub fn now_ms() -> f64 {
    var::<i64>("RUST_ANYTHING_NOW_MS").map_or_else(|| real_ms().floor(), |ms| ms as f64)
}

/// Seconds since the Unix epoch, like Python `time.time()`.
pub fn now_secs() -> f64 {
    var::<i64>("RUST_ANYTHING_NOW_MS").map_or_else(|| real_ms() / 1000.0, |ms| ms as f64 / 1000.0)
}

fn seed() -> Option<u32> {
    var("RUST_ANYTHING_SEED")
}

/// The streams, restarted when the driver has moved on to another case.
fn streams() -> MutexGuard<'static, Streams> {
    let mut streams = STREAMS.lock().unwrap_or_else(PoisonError::into_inner);
    let case = var("RUST_ANYTHING_CASE");
    if seed().is_some() && case != streams.case {
        streams.case = case;
        streams.random = None;
        streams.uuid = None;
    }
    streams
}

fn step(state: &mut u32) -> u32 {
    *state = state.wrapping_add(0x6D2B_79F5);
    let mut t = (*state ^ (*state >> 15)).wrapping_mul(*state | 1);
    t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
    t ^ (t >> 14)
}

/// The next 32 random bits.
pub fn next_u32() -> u32 {
    let start = || seed().unwrap_or_else(|| real_ms().to_bits() as u32);
    step(streams().random.get_or_insert_with(start))
}

/// A float in `[0, 1)`, like JS `Math.random()` and Python `random.random()`.
pub fn random() -> f64 {
    f64::from(next_u32()) / 4_294_967_296.0
}

/// Python's `random.getrandbits(k)`, for `k` up to 64.
pub fn getrandbits(k: u32) -> u64 {
    assert!(k <= 64, "getrandbits takes at most 64 bits here");
    match k {
        0 => 0,
        1..=32 => u64::from(next_u32() >> (32 - k)),
        _ => {
            let low = u64::from(next_u32());
            low | (u64::from(next_u32() >> (64 - k)) << 32)
        }
    }
}

/// CPython's `Random._randbelow(n)`: an integer in `[0, n)`, as `randint`, `randrange`,
/// `choice` and `shuffle` draw them.
pub fn randbelow(n: u64) -> u64 {
    assert!(n > 0, "randbelow requires a positive upper bound");
    let k = 64 - n.leading_zeros();
    loop {
        let r = getrandbits(k);
        if r < n {
            return r;
        }
    }
}

/// The bits of Python's `uuid.uuid4()`, most significant first, as `uuid.UUID(int=...)` takes
/// them. `real` makes the UUID when nothing is pinned (in production): the numbers above then
/// start from a 32-bit clock seed, which would repeat ids. With the `uuid` crate (feature `v4`):
/// `Uuid::from_u128(pinned::uuid4(|| Uuid::new_v4().as_u128())).to_string()`.
pub fn uuid4(real: impl FnOnce() -> u128) -> u128 {
    match seed() {
        Some(seed) => next_uuid4(&mut streams().uuid, seed.wrapping_add(1 << 31)),
        None => real(),
    }
}

/// `uuid4` for a UUID the original makes while a module is imported (`ID = uuid.uuid4()` at
/// module level), also when a call imports that module. Keep it in a `LazyLock`; several go in
/// one, drawn in the order the original imports them.
pub fn import_uuid4(real: impl FnOnce() -> u128) -> u128 {
    match seed() {
        Some(seed) => next_uuid4(&mut streams().import_uuid, seed.wrapping_add(1 << 30)),
        None => real(),
    }
}

fn next_uuid4(state: &mut Option<u32>, start: u32) -> u128 {
    let state = state.get_or_insert(start);
    let bits = (0..4).fold(0, |bits, i| bits | (u128::from(step(state)) << (32 * i)));
    (bits & !(0xF000 << 64) & !(0xC000 << 48)) | (0x4000 << 64) | (0x8000 << 48)
}
