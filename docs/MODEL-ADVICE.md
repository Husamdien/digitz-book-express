# Which Melious model for Arabic questions about the Quran

Date checked: 2026-12-22. No model was tested (no API key). All advice rests on published material.

## Advice

- **Use `gemma-4-31b`.**
- **Fallback: `qwen3.5-397b-a17b`.**
- **Switch reasoning off** (`reasoning_effort: "none"`) as the starting setting, then test.

**Why Gemma 4 31B**
1. Independent Arabic results are the best among the open-weight Melious models I found evidence for. MEASURED: HELM Arabic mean 0.823, against 0.802 for Qwen3.5 397B [1].
2. It has the best Quran-related result among the Melious models in that test. MEASURED: QuranicMMLU 93.3% multiple choice, 82.5% open answers [2]. This tests Quranic *language* knowledge, not tool use or religious rulings.
3. Cheap: €0.10 input, €0.30 output per 1M tokens [3].
4. Apache 2.0 [4]. Four operators in Sweden, Germany, France, Italy [5], so one outage matters less.

**Why Qwen3.5 397B as fallback**: a different model family and maker. Close on HELM Arabic (0.802) [1] and higher than Gemma on QIMMA [6]. Apache 2.0. It costs much more and has one operator (Scaleway, France) [7].

**Against the choice (please note)**
- On the QIMMA leaderboard Gemma 4 31B (instruct) is clearly behind: average 60.38 against 69.24 for the fallback; Llama 3.3 70B (67.09) is also higher [6].
- Some providers are slow. Melious shows 41 tok/s measured for Gemma overall [5].

## Comparison

Prices are EUR per 1M tokens, input / output, from the catalogue [3]. "Tools" is the catalogue flag `function_calling`. HELM = HELM Arabic v2.2.0 mean, 0 to 1 [1]. QIMMA = leaderboard average, 0 to 100 [6]. Both are MEASURED. "-" = I found no result.

| Model ID | HELM | QIMMA | Tools | Context | Price | Licence | Operators (country) |
|---|---|---|---|---|---|---|---|
| `gemma-4-31b` | 0.823 | 60.38 | yes | 256,000 | 0.10 / 0.30 | Apache 2.0 | Berget (SE), Infercom (DE), Melious (FR), Regolo (IT) |
| `qwen3.5-397b-a17b` | 0.802 | 69.24 (FP8) | yes | 256,000 | 0.60 / 3.60 | Apache 2.0 | Scaleway (FR) |
| `qwen3.5-122b-a10b` | - | 66.33 (FP8: 66.85) | yes | 240,000 | 0.60 / 3.60 | Apache 2.0 (Melious page) | Regolo (IT) |
| `qwen3-235b-a22b-instruct` | 0.795 (FP8) | 52.79 | yes | 250,000 | 0.75 / 2.25 | Apache 2.0 | Scaleway (FR) |
| `llama-3.3-70b-instruct` | 0.764 | 67.09 | yes | 128,000 | 0.65 / 0.65 | Llama community licence | IONOS (DE), Scaleway (FR) |
| `mistral-small-4-119b-instruct` | - | 60.19 | yes | 60,000 | 0.20 / 0.70 | Apache 2.0 | Regolo (IT) |
| `qwen3.8-27b` | - | 42.27 (see note) | yes | 262,000 | 0.40 / 2.40 | Apache 2.0 | Melious (FR) |
| `gpt-oss-120b` | - | 40.45 | yes | 128,000 | 0.15 / 0.60 | Apache 2.0 | Infercom, IONOS (DE), Regolo (IT), Scaleway (FR) |
| `deepseek-v4.1-flash` (also `-1017`, `-1214`) | - | - | yes | 1,000,000 | 0.20 / 1.00 (dated: 0.30 / 1.20) | MIT | Melious (FR) |
| `deepseek-v4-flash-0731` | - | - | yes | 1,000,000 | 0.10 / 0.25 | MIT | Melious (FR) |
| `glm-5.3-flash` | - | - | yes | 1,000,000 | 0.15 / 0.40 | MIT | Melious (FR) |
| `glm-5.3` | - | - | yes | 1,000,000 | 1.00 / 3.00 | GLM-5.3 licence (custom) | Melious (FR) |
| `apertus-70b` | - | - | yes | 60,000 | 1.00 / 3.40 | see below | not found |

**Note on QIMMA.** Several new instruct models score far below their own base versions or near guessing level (for example Qwen3.8 27B: ArabicMMLU 30.92) [6]. My judgement, not proven: the multiple-choice scoring method suits "thinking" instruct models badly. So I give HELM more weight. HELM states that it turned thinking off [8]; that statement is in the launch post, which predates Gemma 4, so I assume the method did not change.

Not in the table: `gemma-4-26b-a4b` (dearer than the 31B at 0.25 / 0.50, one operator, lower on QuranicMMLU) and `qwen3.6-35b-a3b` (QIMMA 55.43) [2][3][6]. Also seen: `kimi-k2.6`, `kimi-k3.1-pro` and `amazon-ergo` cost more (output €3.50, €9.00, €2.80), have custom or modified licences, and I found no Arabic result for these versions. Kimi K3.1 Pro and Ergo are previews with limited capacity [3][9].

## Evidence by criterion

**1. Arabic**
- HELM Arabic, Gemma 4 31B / Qwen3.5 397B [1] (MEASURED): ArabicMMLU 0.816 / 0.781; MadinahQA (grammar) 0.893 / 0.824; AraTrust (safety) 0.931 / 0.927; ALRAGE (answer from a passage) 0.916 / 0.915.
- HELM Arabic Enterprise: Gemma 4 31B 0.738, Qwen3.5 397B 0.653 (MEASURED) [10].
- A Fraunhofer / Bonn study of 43 Arabic tasks: Gemma 4 31B 71.81, Qwen3.8 27B 65.15 (MEASURED, preprint) [11].
- QuranicMMLU (MEASURED), multiple choice / open: Gemma 4 31B 93.3 / 82.5; Gemma 4 26B 91.2 / 75.7; Qwen3-235B 88.3 / 52.3. Qwen3.5 397B was **not** tested. Questions were written with one AI model and open answers graded by another [2].
- IslamicMMLU (Quran, Hadith, Fiqh) does not include these versions [12].
- DeepSeek V4 Flash and V4.1, GLM 5.3: **no independent Arabic result found** for these exact versions. They may well be good; there is just no proof yet. (HELM Enterprise has DeepSeek V4 *Pro*, 0.728, which Melious' list does not contain [10].)

**2. Tool calling**
- All rows above have the catalogue flag [3].
- Vendor CLAIMS: Gemma 4 31B Tau2 76.9% [4]; Qwen3.5 397B TAU2-Bench 86.7, BFCL-V4 72.9 [13]. Different setups, so do not compare them directly.
- A study found that Arabic prompts lower tool-calling accuracy by about 5 to 10% (MEASURED, on older, other models) [14]. So test tool use in Arabic.
- Arabic tool calling for the two recommended models: NOT CHECKED (nothing found).

**3. Long system prompt**
- Gemma 4 has a native system role (CLAIM) [4].
- How well either model *follows* a long Arabic system prompt: NOT CHECKED. No evidence found.

**4. Context.** 256,000 tokens for both [3]. Enough for a long prompt plus tool results. Limits can differ per operator: NOT CHECKED.

**5. Price.** Example, my arithmetic, assuming 20,000 input and 1,000 output tokens per question (an assumption, not a measurement): Gemma about €0.0023, Qwen3.5 397B about €0.0156. Tool loops send the prompt several times, so real cost is higher. Web search costs €0.004 per call [15].

**6. Licence and openness**
- Gemma 4 31B and Qwen3.5 397B: **open weights under Apache 2.0** [4][13]. Not fully open source: I found no release of the training data.
- **Apertus** is the truly open one: its 70B card states open weights, open data and training recipes, Apache 2.0, plus an acceptable use policy [16]. But Melious' public list does not show `apertus-70b` (only the API catalogue does), its page is missing, it names no Hugging Face repo, and I found no Arabic result I could use (Arabic quality NOT CHECKED). Which Apertus version Melious runs is not stated. If full openness matters more than quality, test it later.
- GLM-5.3 (not Flash): own licence; very large model-service companies need a security review [17].
- Llama 3.3: community licence, as stated on the Melious page; repo licence NOT CHECKED. Kimi K3.1 Pro and Ergo licence texts: NOT CHECKED.

**7. Hosting and renewable power**
- Melious publishes **100% renewable electricity** for every operator of every model page I opened (Gemma's four, Scaleway, Melious' own, IONOS) [7][18]. This is provider-reported (CLAIM) [19]. It does not separate the models. Apertus: not available.

## Reasoning: off to start

- Send `reasoning_effort: "none"`; Melious documents that this turns reasoning off [20]. Both models are "hybrid" in the catalogue [3].
- For: the HELM Arabic scores were reached without thinking [8]; thinking tokens are billed as output and add delay [20].
- Against: tool choice over several steps may be better with thinking. Vendor tool scores probably do not reflect thinking off (NOT CHECKED).
- QuranicMMLU does not clearly say which setting it used.

## Test before release (once there is a key)

1. 30 to 50 real Arabic and English questions with the real system prompt, reasoning off and on.
2. Check: right tool, correct arguments in Arabic, correct verse reference, no verse quoted from memory (the app should print verse text from its own data, never from the model).
3. Run Gemma on each operator it routes to; tool behaviour can differ.

## Sources (all read 2026-12-22)

1. HELM Arabic v2.2.0 data: https://storage.googleapis.com/crfm-helm-public/arabic/benchmark_output/releases/v2.2.0/groups/arabic_scenarios.json
2. QuranicMMLU: https://aclanthology.org/2026.arabicnlp-main.21.pdf
3. Melious catalogue: https://api.melious.ai/v1/models?include_meta=true
4. https://huggingface.co/google/gemma-4-31B-it (and https://huggingface.co/google/gemma-4-31B)
5. https://melious.ai/models/gemma-4-31b.md
6. QIMMA: https://qimma-leaderboard.hf.space/api/leaderboard ; per-benchmark files: https://huggingface.co/datasets/qimma/leaderboard-results
7. https://melious.ai/hub/models/qwen3.5-397b-a17b
8. HELM Arabic method: https://crfm.stanford.edu/2025/12/18/helm-arabic.html
9. Model pages: https://melious.ai/models/{model-id}.md
10. https://crfm.stanford.edu/2026/05/26/helm-arabic-enterprise.html ; data: https://storage.googleapis.com/crfm-helm-public/arabic-enterprise/benchmark_output/releases/v1.1.0/groups/arabic_scenarios.json
11. https://arxiv.org/pdf/2611.10802
12. https://arxiv.org/pdf/2603.23750
13. https://huggingface.co/Qwen/Qwen3.5-397B-A17B
14. https://arxiv.org/pdf/2601.05101
15. https://melious.ai/tools
16. https://huggingface.co/swiss-ai/Apertus-70B-Instruct-2509
17. https://huggingface.co/zai-org/GLM-5.3/raw/main/LICENSE
18. https://melious.ai/hub/models/{model-id} (for example /gemma-4-31b, /gpt-oss-120b)
19. https://melious.ai/docs/concepts/environmental-impact
20. https://melious.ai/docs/reference/chat-completions

Licences in the table were read from the Hugging Face repo metadata (`https://huggingface.co/api/models/{repo}`, repo links in [3]) unless marked "Melious page".

## Dictation: which speech model (checked 26 December 2026)

Melious offers three, all Whisper (its public model list). None was tried with a key yet.

| Model | Price per minute | Word errors in Arabic, average of six test sets |
|---|---|---|
| **whisper-large-v3** (ours) | EUR 0.003 | 36.9% |
| whisper-large-v3-turbo (fallback) | EUR 0.001 | 40.1% |
| faster-whisper-large-v3 | EUR 0.009 | the same model as the first, by its source |

- Errors: [Open Universal Arabic ASR Leaderboard](https://huggingface.co/spaces/elmresearchcenter/open_universal_arabic_asr_leaderboard). Better Arabic models exist, but not at this provider.
- Dialect is harder: Jordanian 39.7%, Palestinian 50.2% ([Casablanca](https://arxiv.org/html/2410.04527v1)). No figures for Iraqi were found. So the text always goes into the field first, for the reader to correct.
- Whisper makes up sentences when nobody speaks ([study](https://arxiv.org/html/2501.11378)). The app does not send a silent recording.
- Language: `ar` in the Arabic interface, else not set. Never `en`: it would translate Arabic speech.
- The key needs the scope `inference.audio` ([docs](https://melious.ai/docs/concepts/authentication)). Scopes of an existing key cannot be changed: make a new one if it is missing.
- What Whisper writes is never Quran text.
