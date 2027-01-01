## `chat-otomatis-rs` in Rust

![chat-otomatis-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `app/services/chat_otomatis.py` (Python) |
| Comparison | exact |
| Recorded cases matched | 536 / 536 |
| Speedup, call included | 4.1x (geometric mean) |
| Fallback to the original | 0.0% (0 of 536 recorded cases) |
| Switched on | off |
| End state | not chosen |

### What was checked

Matches the original on everything tried. This is a test result, not a proof. Other inputs may differ. Gate of 2027-01-01.

| What | Result | How it is known |
| --- | --- | --- |
| recorded calls, all exports | passed | tested |
| the replay with 8 changed answers | passed | tested |
| new inputs, all exports (fresh+boundary+perturbed, seed 408446301) | passed | tested |

Rests on: 1 function kept in the original.

### Not known

- 83 condition outcomes (such as app/services/chat\_otomatis.py:172:32 \`edukasi\` was never true): no recorded call reached them. For a person: add an input that gets there with \`record --inputs FILE\`, or decide that it is not worth a case.
- Inputs nobody recorded or generated, and how often callers reach them.

### Data

- `cases.jsonl` holds the inputs and the original's answers of 536 recorded cases: 380 were generated, 156 came from a person, a test or traffic. It is meant to be committed, so whoever can read the repository can read them.
- No recorded input is shown on this page. rust-anything uploads nothing; what a coding agent sent to its model is not known here.

### Speed

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `tentukan_rute` | 536 | 23.1 µs | 5.6 µs | 4.1x |

### Kept in Python

| Export | Where | Reason |
| --- | --- | --- |
| `jawab_chat_otomatis` | `app/services/chat_otomatis.py:227` | memanggil Tavily/LLM/RAG jaringan, bukan fungsi murni |

Measured with `rust-anything report` on AMD EPYC 9D25 126-Core Processor, 4 cores, Linux: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
