## `avatar-svg-rs` in Rust

![avatar-svg-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `backend/app/services/avatar_svg.py` (Python) |
| Comparison | exact |
| Recorded cases matched | 402 / 402 |
| Speedup, call included | 2.0x slower (geometric mean) |
| Fallback to the original | 0.0% (0 of 402 recorded cases) |
| Switched on | off |
| End state | not chosen |

### What was checked

Matches the original on everything tried. This is a test result, not a proof. Other inputs may differ. Gate of 2027-01-01.

| What | Result | How it is known |
| --- | --- | --- |
| recorded calls, all exports | passed | tested |
| the replay with 8 changed answers | passed | tested |
| new inputs, all exports (fresh+boundary+perturbed, seed 446510242) | passed | tested |

### Not known

- Inputs nobody recorded or generated, and how often callers reach them.

### Data

- `cases.jsonl` holds the inputs and the original's answers of 402 recorded cases: 402 were generated. It is meant to be committed, so whoever can read the repository can read them.
- No recorded input is shown on this page. rust-anything uploads nothing; what a coding agent sent to its model is not known here.

### Speed

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `render_avatar_svg` | 402 | 939 ns | 1.8 µs | 2.0x slower |

Measured with `rust-anything report` on AMD EPYC 9D25 126-Core Processor, 4 cores, Linux: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
