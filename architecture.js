// The two policies use separate weights and the same LFM3 text layer schedule.
function createArchitecture() {
  const root = document.getElementById("architecture");
  const one = (s) => root.querySelector(s);
  const many = (s) => Array.from(root.querySelectorAll(s));
  const board = one(".schematic"),
    routes = one("#routes"),
    pause = one(".motion-control");
  const layers = [
    "conv",
    "conv",
    "full",
    "conv",
    "window",
    "conv",
    "full",
    "conv",
    "window",
    "conv",
    "full",
    "conv",
    "window",
    "conv",
    "full",
    "conv",
    "window",
    "conv",
    "full",
    "conv",
    "window",
    "conv",
    "full",
    "conv",
  ];
  const colors = {
    conv: ["leafGlass", "#518967"],
    full: ["pineGlass", "#1e604b"],
    window: ["citrusGlass", "#cb612a"],
  };
  const shape = "M0 33 Q0 28 5 25 L44 3 Q50 0 50 7 V106 Q50 111 45 114 L6 136 Q0 139 0 132Z";
  // Oblique projection makes each of the 24 successive layers visible.
  one(".plates").innerHTML = layers
    .map((kind, i) => {
      const [gradient, edge] = colors[kind];
      const offset = 13 + i * 10.25;
      return `<g transform="translate(${offset},21)"><g class="plate">
     <path d="${shape}" fill="${edge}" transform="translate(-4,-2)" stroke="${edge}"/>
     <path d="${shape}" fill="url(#${gradient})" stroke="${edge}" stroke-width="1.4"/>
     <path d="M1 131V33Q1 28 6 26L45 4" stroke="#fffee6" stroke-opacity=".86" stroke-width="1.8"/>
     <path d="M4 48v20" stroke="#fffee6" stroke-opacity=".7"/>
     <circle cx="5" cy="123" r="2.1" fill="#faffdc"/>
     ${i === layers.length - 1 ? '<path d="' + shape + '" fill="url(#cells)"/><g transform="matrix(1,-.55,0,1,25,69)"><circle r="18" fill="#fff8d9" stroke="#618c56"/><g fill="#f77630"><ellipse rx="5" ry="13"/><ellipse rx="5" ry="13" transform="rotate(60)"/><ellipse rx="5" ry="13" transform="rotate(120)"/></g><circle r="4.5" fill="#ffce50"/></g>' : ""}
    </g></g>`;
    })
    .join("");
  const plates = many(".plate");
  const track = one(".timeline input"),
    speed = one(".playback-rate");
  const spans = [
    ["Reach for the can", "靠近汤罐"],
    ["Lower the gripper", "下探夹爪"],
    ["Grasp the soup can", "夹住汤罐"],
    ["Lift the can", "提起汤罐"],
    ["Carry it upward", "继续抬升"],
  ];
  const cues = [
    [
      "motion",
      "Put the black bowl on the plate.",
      "把黑碗放到盘子上。",
      "嘿，刚才的动作还在继续吗？",
      "机械臂正在移动。",
      "Resume placing the bowl",
      "继续放碗",
    ],
    [
      "progress",
      "Put the cream cheese in the basket.",
      "把奶油奶酪放进篮子。",
      "刚才那一下完成任务了吗？",
      "任务还没有完成。",
      "Resume packing the basket",
      "继续装篮",
    ],
  ];
  let count = 5,
    example = -1,
    rate = 1,
    segments = [],
    emissions = [],
    lastLayer = -1;
  function showExample(n) {
    example = n;
    const omni = root.dataset.model === "omni";
    const label = omni
      ? t("Exchange ", "问答 ") + (n + 1) + " / 2"
      : t("Decision ", "决策 ") + String(n + 4).padStart(2, "0");
    one(".decision-label").textContent = label;
    const shot = one(".camera-set");
    const background = one(".flow-note span");
    if (omni) {
      const [key, en, cn, query, reply, verb, zhVerb] = cues[n];
      const pair = shot.querySelector(".omni-only");
      pair.src = "media/query-" + key + ".webp";
      pair.alt = t("Scene and wrist at the spoken question", "提问时的环境与腕部画面");
      one(".words .omni-only").textContent = t(en, cn);
      one(".speech-plot").innerHTML = speech[key][0][2]
        .map((h) => '<i style="height:' + Math.max(9, h) + '%"></i>')
        .join("");
      one(".sound-input q").textContent = t(speech[key][0][3], query);
      const answer = one(".answer-code");
      answer.replaceChildren(document.createElement("code"));
      answer.firstChild.textContent = "R";
      for (const word of speech[key][1][3].split(" ")) {
        const span = document.createElement("span");
        span.textContent = word;
        answer.append(" ", span);
      }
      one(".translation").textContent = t("", reply);
      one(".omni-only .pred-bottom img").src = "media/" + key + ".webp";
      one(".omni-only .pred-bottom b").textContent = t(verb, zhVerb);
      background.textContent = t(
        "Speech and text in, a text reply out · Illustrative timing",
        "语音与文字输入 · 文字回复 · 动画时长仅作示意",
      );
    } else {
      const idx = n + 3;
      const [scene, wrist] = shot.querySelectorAll(".vl-only img");
      scene.src = "media/agentview-" + idx + ".webp";
      wrist.src = "media/wrist-" + idx + ".webp";
      scene.alt = t("Scene before decision ", "决策前的环境画面 ") + (idx + 1);
      wrist.alt = t("Wrist before decision ", "决策前的腕部画面 ") + (idx + 1);
      const [width, height] = records.frames[idx];
      one(".state small").textContent =
        t("Height ", "高度 ") + height.toFixed(1) + t(" · Grip ", " · 开度 ") + width.toFixed(1) + " cm";
      const { arm, gripper } = graspActions[n];
      const raw = `{
  "arm": {
    "x": ${arm.x}, "y": ${arm.y},
    "z": ${arm.z},
    "roll": ${arm.roll},
    "pitch": ${arm.pitch},
    "yaw": ${arm.yaw}
  },
  "gripper": {"width": ${gripper.width}}
}`;
      one("#vl-code").innerHTML = raw.replace(
        /-?\d+(?:\.\d+)?/g,
        (value) => "<strong>" + value + "</strong>",
      );
      one(".vl-only .pred-bottom b").textContent = t(...spans[n]);
      root.dataset.grasp = gripper.width < 0;
      background.textContent = t(
        "LIBERO-Long · Decisions 4–8 · Illustrative timing",
        "LIBERO-Long · 第 4–8 轮决策 · 动画时长仅作示意",
      );
    }
    emissions = many(omni ? ".answer-code span" : "#vl-code strong");
    step = -1;
    lastLayer = -1;
    layout();
  }
  track.oninput = () => {
    paused = true;
    time = Math.min(count * duration - 0.01, (Number(track.value) * duration) / 1000);
    sync();
  };
  speed.onclick = () => {
    rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1;
    speed.textContent = rate + "×";
  };

  const preferences = matchMedia("(prefers-reduced-motion:reduce)");
  const narrow = matchMedia("(max-width: 899px)");
  const duration = 5500;
  let visible = false,
    paused = preferences.matches,
    last = 0,
    time = preferences.matches ? 2 * duration : 0,
    frame = 0,
    pulsePaths = [],
    step = -1;
  const stages = [
    ["Observe", "感知"],
    ["Encode", "编码"],
    ["Decode", "解码"],
    ["Respond", "输出"],
  ];
  const clamp = (n) => Math.max(0, Math.min(n, 1));
  const dot = (el, side) => {
    const box = el.getBoundingClientRect(),
      base = board.getBoundingClientRect();
    const dx = side === "left" ? 0 : side === "right" ? 1 : 0.5,
      dy = side === "top" ? 0 : side === "bottom" ? 1 : 0.5;
    return [box.left - base.left + box.width * dx, box.top - base.top + box.height * dy];
  };
  function route(start, end, color, begin, finish, vertical = false) {
    const [x, y] = start,
      [a, b] = end,
      mx = (x + a) / 2,
      my = (y + b) / 2;
    const control = vertical ? `${x} ${my} ${a} ${my}` : `${mx} ${y} ${mx} ${b}`;
    routes.insertAdjacentHTML(
      "beforeend",
      `<g stroke="${color}" fill="${color}">
    <path d="M${x} ${y} C ${control} ${a} ${b}" fill="none" stroke-width="1.65" opacity=".58"/>
    <path d="${vertical ? "M-4 -6L0 0L4 -6" : "M-6 -4L0 0L-6 4"}" stroke-width="1.8" fill="none" transform="translate(${a} ${b})"/>
    <g class="packet"><rect x="-4.8" y="-4.8" width="9.6" height="9.6" rx="2.2" stroke="#fffde9" stroke-width="1.3"/><rect x="-14" y="-3.5" width="7" height="7" opacity=".68" rx="2"/><rect x="-22" y="-3" width="6" height="6" opacity=".33" rx="2"/></g>
    </g>`,
    );
    const g = routes.lastElementChild,
      path = g.firstElementChild;
    pulsePaths.push({ path, packet: g.lastElementChild, length: path.getTotalLength(), begin, finish });
  }
  function layout() {
    routes.replaceChildren();
    pulsePaths = [];
    const vertical = narrow.matches;
    const core = one(".engine-art"),
      prediction = one(".prediction");
    const inputs = many(".channel").filter((el) => el.offsetWidth > 0);
    for (const [i, row] of inputs.entries()) {
      const src = row.querySelector(".source"),
        enc = row.querySelector(".encoder");
      const hue = getComputedStyle(row).getPropertyValue("--signal").trim();
      const [x, y] = dot(enc, "left");
      route(dot(src, "right"), [x - 4, y], hue, 0.03 + i * 0.022, 0.17 + i * 0.02);
      if (!vertical) {
        const [cx, cy] = dot(core, "left");
        route(
          dot(enc, "right"),
          [cx + 3, cy + (i - (inputs.length - 1) / 2) * 23],
          hue,
          0.205 + i * 0.012,
          0.36 + i * 0.012,
        );
      } else {
        // Route separate input paths through a clear gutter on the right.
        const [ex, ey] = dot(enc, "right");
        const [bx, by] = dot(one(".decoder-title"), "top");
        const lane = board.clientWidth - 4 - i * 8,
          tx = bx + 28 * (i - (inputs.length - 1) / 2);
        const bend = by - 23 + i * 5;
        const path = `M${ex} ${ey} H${lane - 5}Q${lane} ${ey} ${lane} ${ey + 6} V${bend - 8}Q${lane} ${bend} ${lane - 8} ${bend}H${tx + 6}Q${tx} ${bend} ${tx} ${bend + 6}V${by - 2}`;
        route([ex, ey], [tx, by - 2], hue, 0.205 + i * 0.012, 0.36 + i * 0.012, true);
        const item = pulsePaths.at(-1);
        item.path.setAttribute("d", path);
        item.length = item.path.getTotalLength();
      }
    }
    const [px, py] = dot(prediction, vertical ? "top" : "left");
    route(
      dot(vertical ? one(".decoder") : core, vertical ? "bottom" : "right"),
      vertical ? [px, py - 4] : [px - 5, py],
      "#cf5b28",
      0.66,
      0.785,
      vertical,
    );
  }
  function render() {
    const idx = Math.floor(time / duration);
    if (idx !== example) showExample(idx);
    const p = (time % duration) / duration;
    track.value = Math.round((time / duration) * 1000);
    for (const [n, segment] of segments.entries())
      segment.style.setProperty("--remaining", 100 * (1 - clamp(idx + p - n)) + "%");
    const current = p < 0.17 ? 0 : p < 0.38 ? 1 : p < 0.77 ? 2 : 3;
    if (current !== step) {
      step = current;
      one(".flow-stage").textContent = t(...stages[current]);
      root.dataset.phase = step;
      track.setAttribute(
        "aria-valuetext",
        one(".decision-label").textContent + " · " + one(".flow-stage").textContent,
      );
    }
    for (const { packet, path, length, begin, finish } of pulsePaths) {
      const f = clamp((p - begin) / (finish - begin));
      packet.style.opacity = f <= 0 || f >= 1 ? "0" : "1";
      if (f > 0 && f < 1) {
        const pos = path.getPointAtLength(length * f);
        const before = path.getPointAtLength(Math.max(0, length * f - 1));
        const angle = (Math.atan2(pos.y - before.y, pos.x - before.x) * 180) / Math.PI;
        const scale = clamp((f * length) / 23);
        packet.setAttribute(
          "transform",
          "translate(" + pos.x + " " + pos.y + ") rotate(" + angle + ") scale(" + scale + ")",
        );
      }
    }
    const wave = (p - 0.36) * 91;
    const activeLayer = Math.min(23, Math.max(0, Math.floor(wave)));
    if (lastLayer !== activeLayer) {
      lastLayer = activeLayer;
      one(".layer-number").textContent =
        t("Layer ", "第 ") + String(activeLayer + 1).padStart(2, "0") + t(" / 24", " / 24 层");
      root.dataset.layer = layers[activeLayer];
    }
    const focus = Math.floor(((p - 0.77) / 0.2) * emissions.length);
    emissions.forEach((word, n) => word.classList.toggle("writing", n === focus));

    for (let i = 0; i < plates.length; i++) {
      const u = (wave - i) / 3.5;
      const lift = Math.abs(u) < 1 ? (1 + Math.cos(Math.PI * u)) / 2 : 0;
      if (lift > 0 || plates[i].hasAttribute("transform")) {
        if (lift > 0) plates[i].setAttribute("transform", "translate(0 " + (-13 * lift).toFixed(1) + ")");
        else plates[i].removeAttribute("transform");
      }
    }
    one(".speech-plot").style.setProperty("--read", 100 * clamp(p / 0.185) + "%");
    one(".camera-set").style.setProperty("--sweep", clamp(p / 0.17) * 100 + "%");
  }
  function tick(now) {
    time = (time + Math.max(0, Math.min(100, now - last)) * rate) % (count * duration);
    last = now;
    render();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    const run = !paused && visible && !document.hidden;
    root.classList.toggle("still", !run);
    pause.innerHTML = icon(paused ? "play" : "pause");
    pause.ariaLabel = paused
      ? t("Play inference animation", "播放推理动画")
      : t("Pause inference animation", "暂停推理动画");
    pause.title = pause.ariaLabel;
    last = performance.now();
    render();
    if (run) frame = requestAnimationFrame(tick);
  }
  pause.onclick = () => {
    paused = !paused;
    sync();
  };
  preferences.addEventListener("change", () => {
    paused = preferences.matches;
    sync();
  });
  for (const button of many("[data-family]"))
    button.onclick = () => {
      root.dataset.model = button.dataset.family;
      for (const other of many("[data-family]")) other.setAttribute("aria-pressed", String(button === other));
      time = paused && button.dataset.family === "vl" ? 2 * duration : 0;
      refresh();
    };
  function refresh() {
    step = -1;
    const omni = root.dataset.model === "omni",
      link = one(".flow-note a");
    link.href = omni ? "#voice" : "#trace";
    link.textContent = omni ? t("Hear the exchange", "听这段对话") : t("Follow the grasp", "看完整轨迹");
    one(".variants").ariaLabel = t("Model", "模型切换");
    count = omni ? cues.length : graspActions.length;
    track.max = count * 1000;
    track.ariaLabel = t("Decision timeline", "推理进度");
    speed.ariaLabel = t("Change playback speed", "切换动画速度");
    one(".timeline-tracks").innerHTML = "<i></i>".repeat(count);
    segments = many(".timeline-tracks i");
    example = -1;
    sync();
  }
  const redraw = () => {
    layout();
    render();
  };
  const observer = new ResizeObserver(redraw);
  for (const node of [board, one(".sensors"), one(".decoder"), one(".prediction")]) observer.observe(node);
  document.fonts.ready.then(redraw);
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(root);
  return refresh;
}
