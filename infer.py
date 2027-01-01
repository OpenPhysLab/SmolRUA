"""Run a SmolRUA SFT policy on recorded observations. No robot connection is used."""

import argparse
import io
import json
import math
from pathlib import Path

import torch
from huggingface_hub import snapshot_download
from PIL import Image
from transformers import (
    AutoModelForImageTextToText,
    AutoModelForMultimodalLM,
    AutoProcessor,
)

ROOT = Path(__file__).resolve().parent
CHECKPOINTS = {
    "vl": ("OpenPhysLab/SmolRUA-VL-2B-SFT", "4c35ff01a9a5b514429dc79663f61ffe6f55a9ae"),
    "omni": (
        "OpenPhysLab/SmolRUA-Omni-2B-SFT",
        "077d6843ae1f3282b7d5f048a7c29097a22195ce",
    ),
}
FIELDS = {"arm": ("x", "y", "z", "roll", "pitch", "yaw"), "gripper": ("width",)}
PREFIX = '```json\n{"arm": {"x":'
CLOSE = "\n```"


def validate(values):
    """Check both measured states and relative actions, preserving field order."""
    if not isinstance(values, dict) or values.keys() != FIELDS.keys():
        raise ValueError("Expected arm and gripper")
    result = {}
    for part, keys in FIELDS.items():
        row = values[part]
        if not isinstance(row, dict) or row.keys() != set(keys):
            raise ValueError(f"Expected {part} fields {keys}")
        if not all(type(v) in (float, int) and math.isfinite(v) for v in row.values()):
            raise ValueError(f"Invalid {part} value")
        result[part] = {key: row[key] for key in keys}
    return result


def parse_omni(reply):
    lines = reply.strip().splitlines()
    if len(lines) not in (1, 2):
        raise ValueError(f"Invalid Omni response: {reply!r}")
    code, *args = lines[0].split()
    if code in ("A", "F") and len(args) == 7:
        xyz = [int(v) / 10 for v in args[:3]]
        angles = [int(v) / (100 if code == "A" else 1000) for v in args[3:6]]
        action = {
            "arm": dict(zip(FIELDS["arm"], xyz + angles)),
            "gripper": {"width": int(args[6]) / 10},
        }
        result = {"type": "move", "action": validate(action)}
    elif code in ("H", "W", "D") and not args:
        result = {"type": {"H": "hold", "W": "wait", "D": "done"}[code]}
    elif code in ("R", "Q") and args and len(lines) == 1:
        return {
            "type": "answer" if code == "R" else "question",
            "speech": lines[0].split(maxsplit=1)[1],
        }
    else:
        raise ValueError(f"Invalid Omni response: {reply!r}")
    if len(lines) == 2:
        if not lines[1].startswith("S ") or not lines[1][2:].strip():
            raise ValueError(f"Invalid speech line: {lines[1]!r}")
        result["speech"] = lines[1][2:].strip()
    return result


def vl_frame(image):
    # Reproduce the camera encoding used in the VL rollout harness.
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=90)
    return Image.open(buffer).convert("RGB")


def vl_inputs(processor, messages):
    # Only the active response gets the empty thought and fixed JSON prefix.
    images, segments = [], []
    for message in messages:
        segments.append("<|im_start|>" + message["role"] + "\n")
        content = message["content"]
        if isinstance(content, str):
            segments.append(content)
        else:
            for item in content:
                if item["type"] == "image":
                    images.append(item["image"])
                    segments.append("<|vision_start|><|image|><|vision_end|>")
                else:
                    segments.append(item["text"])
        segments.append("<|im_end|>\n")
    segments.append("<|im_start|>assistant\n<think>\n\n</think>\n\n" + PREFIX)
    return processor(
        text="".join(segments),
        images=images,
        add_special_tokens=False,
        return_tensors="pt",
    )


class Policy:
    """One loaded checkpoint. Call reset(goal) before starting each episode."""

    def __init__(self, model, device="cuda", checkpoint=None):
        repo, revision = CHECKPOINTS[model]
        path = (
            str(Path(checkpoint).resolve())
            if checkpoint
            else snapshot_download(repo, revision=revision)
        )
        if (
            json.loads((Path(path) / "config.json").read_text())["model_type"]
            != "lfm3_" + model
        ):
            raise ValueError(f"Expected a {model} checkpoint")
        self.family = model
        self.device = torch.device(device)
        self.dtype = torch.float32 if self.device.type == "cpu" else torch.bfloat16
        self.processor = AutoProcessor.from_pretrained(path, trust_remote_code=True)
        cls = AutoModelForImageTextToText if model == "vl" else AutoModelForMultimodalLM
        self.model = cls.from_pretrained(
            path,
            trust_remote_code=True,
            dtype=self.dtype,
            device_map={"": str(self.device)},
            attn_implementation="sdpa",
        ).eval()
        self.history = []

    def reset(self, goal):
        if not goal.strip():
            raise ValueError("Provide a nonempty goal")
        template = (ROOT / "prompts" / f"{self.family}.txt").read_text().strip()
        self.history = [
            {"role": "system", "content": template.replace("{{goal}}", goal.strip())}
        ]

    @torch.inference_mode()
    def step(self, state, agentview, wrist, *, text=None, audio=None, executor="idle"):
        """Predict one turn from two PIL images and an absolute state in cm and radians."""
        if not self.history:
            raise RuntimeError("Call reset(goal) first")
        vl = self.family == "vl"
        if vl and (text is not None or audio is not None or executor != "idle"):
            raise ValueError("Interactive inputs require Omni")
        if text is not None and audio is not None:
            raise ValueError("Choose either a text or an audio utterance")
        state = validate(state)
        for row in state.values():
            for key, value in row.items():
                precision = 2 if key in ("roll", "pitch", "yaw") else 1
                row[key] = round(float(value), precision) or 0.0
        if vl:
            description = (
                json.dumps(state)
                + "\n\nThe current camera frames follow. End your response with one json block containing the next action."
            )
        else:
            description = f"Executor: {executor}. State: " + json.dumps(
                state, separators=(",", ":")
            )
        parts = [{"type": "text", "text": description}]
        for name, frame in (("agentview", agentview), ("wrist", wrist)):
            rgb = frame.convert("RGB")
            parts.append({"type": "text", "text": f"[{name}]"})
            parts.append({"type": "image", "image": vl_frame(rgb) if vl else rgb})
        if text is not None:
            parts.append({"type": "text", "text": text})
        if audio is not None:
            parts.append(
                {"type": "audio", "audio": str(Path(audio).resolve(strict=True))}
            )
        messages = self.history + [{"role": "user", "content": parts}]
        if vl:
            inputs = vl_inputs(self.processor, messages)
            options = {"stop_strings": [CLOSE], "tokenizer": self.processor.tokenizer}
        else:
            inputs = self.processor.apply_chat_template(
                messages,
                add_generation_prompt=True,
                tokenize=True,
                return_dict=True,
                return_tensors="pt",
                processor_kwargs={"load_audio_backend": "soundfile"},
            )
            options = {"generation_mode": "text"}
        inputs = inputs.to(self.device, dtype=self.dtype)
        output = self.model.generate(
            **inputs,
            **options,
            do_sample=False,
            repetition_penalty=1.0,
            max_new_tokens=160,
            return_dict_in_generate=True,
        )
        tokens = output.sequences[0, inputs["input_ids"].shape[1] :]
        reply = self.processor.tokenizer.decode(tokens, skip_special_tokens=True)
        if vl:
            reply = (PREFIX + reply).strip()
            if not reply.endswith(CLOSE):
                raise ValueError(f"Incomplete VL response: {reply!r}")
            action = json.loads(reply.removeprefix("```json\n").removesuffix(CLOSE))
            result = {"type": "move", "action": validate(action)}
        else:
            reply = reply.strip()
            result = parse_omni(reply)
        self.history = messages + [{"role": "assistant", "content": reply}]
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", choices=CHECKPOINTS, required=True)
    parser.add_argument(
        "--checkpoint",
        type=Path,
        help="Trusted local export instead of the pinned Hub revision",
    )
    parser.add_argument(
        "--device", default="cuda" if torch.cuda.is_available() else "cpu"
    )
    parser.add_argument("--goal", default="put the bowl on the stove")
    parser.add_argument(
        "--observation",
        type=Path,
        default=ROOT / "example",
        help="Folder containing state.json, agentview.webp and wrist.webp",
    )
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--text", help="Omni user utterance")
    group.add_argument("--audio", type=Path, help="Omni user speech clip")
    args = parser.parse_args()
    if args.model == "vl" and (args.text is not None or args.audio is not None):
        parser.error("--text and --audio require --model omni")
    obs = args.observation
    state = json.loads((obs / "state.json").read_text())
    policy = Policy(args.model, args.device, args.checkpoint)
    policy.reset(args.goal)
    with (
        Image.open(obs / "agentview.webp") as front,
        Image.open(obs / "wrist.webp") as wrist,
    ):
        print(
            json.dumps(
                policy.step(state, front, wrist, text=args.text, audio=args.audio),
                indent=2,
            )
        )


if __name__ == "__main__":
    main()
