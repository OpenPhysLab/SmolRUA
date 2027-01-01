<div align="center">

# SmolRUA

### Towards On-Device Robot Intelligence with Small yet Powerful Robot-Use Agents

**[Project page](https://openphyslab.github.io/SmolRUA/) &nbsp; · &nbsp; [🤗 Hugging Face collection](https://huggingface.co/collections/OpenPhysLab/smolrua) &nbsp; · &nbsp; [VL weights](https://huggingface.co/OpenPhysLab/SmolRUA-VL-2B-SFT) &nbsp; · &nbsp; [Omni weights](https://huggingface.co/OpenPhysLab/SmolRUA-Omni-2B-SFT)**

*Intelligence Within Reach.*

</div>

SmolRUA explores how much a **2B** model can do with two camera views and a robot's measured state. **SmolRUA-VL** turns a language instruction into a sequence of precise arm and gripper movements. **SmolRUA-Omni** can also listen, answer questions and respond to interruptions during a task.

| SmolRUA-VL · Sort two mugs | SmolRUA-Omni · Talk while moving |
| :---: | :---: |
| [![The arm places the white mug on the right and the yellow mug on the left](https://raw.githubusercontent.com/OpenPhysLab/SmolRUA/gh-pages/media/mugs.gif)](https://openphyslab.github.io/SmolRUA/media/mugs.mp4) | [![The user asks whether the arm is still moving as it transfers a bowl](https://raw.githubusercontent.com/OpenPhysLab/SmolRUA/gh-pages/media/motion.gif)](https://openphyslab.github.io/SmolRUA/media/motion.mp4) |
| [Watch the full rollout](https://openphyslab.github.io/SmolRUA/media/mugs.mp4) | [Play with sound](https://openphyslab.github.io/SmolRUA/media/motion.mp4) · [View captions](https://openphyslab.github.io/SmolRUA/#voice) |

The previews are sped up. The Omni clip pairs the original spoken question with a synthesized reading of the model's text reply. [Explore more demonstrations](https://openphyslab.github.io/SmolRUA/#demos).

## Release checklist

- [x] SFT weights
- [x] Inference code
- [ ] RLVR weights
- [ ] Training code
- [ ] Datasets
- [ ] Technical report

We plan to release the RLVR weights alongside the technical report.

## Run a prediction

Start with Python 3.11 on Linux. The first run downloads the selected checkpoint from Hugging Face. The script loads custom model code from pinned revisions. Review the [VL](https://huggingface.co/OpenPhysLab/SmolRUA-VL-2B-SFT/tree/4c35ff01a9a5b514429dc79663f61ffe6f55a9ae) and [Omni](https://huggingface.co/OpenPhysLab/SmolRUA-Omni-2B-SFT/tree/077d6843ae1f3282b7d5f048a7c29097a22195ce) snapshots before running.

```bash
git clone https://github.com/OpenPhysLab/SmolRUA.git
cd SmolRUA
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt

python infer.py --model vl
python infer.py --model omni
python infer.py --model omni --text "What is the current gripper opening?"
```

The included [observation](example/) comes from LIBERO. The goal is to put the bowl on the stove. Both policies print a single JSON decision. The example runs without a simulator and sends no commands to hardware.

- Use `--device cpu` for FP32 inference or `--device cuda:0` on a BF16-capable GPU.
- Use `--checkpoint /path/to/snapshot` for a trusted local model directory.
- For speech input, pass `--model omni --audio question.wav`. Spoken replies are returned as text in `speech`.
- For your own observation, pass `--goal "..." --observation ./scene`. Supply `agentview.webp` and `wrist.webp` as 512 × 512 RGB images, plus [state.json](example/state.json) with absolute arm pose and gripper width. Match the [camera orientation and coordinate conventions](prompts/vl.txt) for this example.

A `move` contains **relative changes** to `arm.x/y/z` and `gripper.width` in centimeters and `arm.roll/pitch/yaw` in radians. A zero preserves that quantity. Omni can also return `hold`, `wait`, `done`, `answer` or `question`. The script converts each model's native response into the same named fields.

### Multi-turn use

Load the model once, call `policy.reset(goal)` at the start of each episode, then call `policy.step(state, agentview, wrist)` for each new observation. The views are PIL images. Supply the measured state after the previous action. Omni also accepts `text=`, `audio=` and the executor status via `executor=`.

```python
import json
from pathlib import Path
from PIL import Image
from infer import Policy

policy = Policy("vl", device="cpu")
policy.reset("put the bowl on the stove")
obs = Path("example")
with Image.open(obs / "agentview.webp") as front, Image.open(obs / "wrist.webp") as wrist:
    decision = policy.step(json.loads((obs / "state.json").read_text()), front, wrist)
print(decision)
```

This reference implementation reprocesses the full episode history at each step. Memory use and latency grow with the number of turns. It is intended for inference on recorded observations.

## Standard LIBERO

Each model was evaluated in simulation on 40 tasks with 50 starting states per task, for a total of 2,000 trials. Each suite contributes 500 trials.

| Model | Spatial | Object | Goal | Long | Overall |
| :--- | ---: | ---: | ---: | ---: | ---: |
| [SmolRUA-VL](https://huggingface.co/OpenPhysLab/SmolRUA-VL-2B-SFT) | 99.0% | 99.6% | 97.0% | 88.0% | **95.90%** (1,918/2,000) |
| [SmolRUA-Omni](https://huggingface.co/OpenPhysLab/SmolRUA-Omni-2B-SFT) | 85.2% | 97.4% | 94.2% | 62.2% | **84.75%** (1,695/2,000) |

Both models used vision and text for this benchmark. Three Omni inference errors in the Long suite count as failures. These results describe performance on the standard suite and do not establish generalization to unseen starting states. [VL trial records](https://openphyslab.github.io/SmolRUA/media/libero-vl.csv) · [Omni evaluation](https://huggingface.co/datasets/OpenPhysLab/SmolRUA-Omni-2B-SFT-LIBERO)

### Action latency

Across 271 decisions in nine long-horizon demonstrations, SmolRUA-Omni took a median **122.2 ms** on GPU from prompt construction to a complete action. We measured this in a separate rollout system and excluded simulator execution time. On-device latency has yet to be measured. [Download the timing samples](https://openphyslab.github.io/SmolRUA/media/omni-latency.csv)

## Acknowledgments

SmolRUA builds on [Liquid AI's VL](https://huggingface.co/LiquidAI/LFM3-VL-2B) and [Omni](https://huggingface.co/LiquidAI/LFM3-Omni-2B) models. Their checkpoint repositories include the LFM Open License. We thank [LIBERO](https://github.com/Lifelong-Robot-Learning/LIBERO) for the simulation benchmark and [SPAR](https://github.com/manyuan97/spar) for the VL prompt and interaction protocol. The VL prompt is adapted for this release. See the [SPAR license](third_party/SPAR-LICENSE) and [notice](third_party/SPAR-NOTICE).
