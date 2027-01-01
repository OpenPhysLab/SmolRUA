"use strict";
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const icon = (k) => `<svg aria-hidden="true"><use href="#${k}"/></svg>`;
let zh = new URLSearchParams(location.search).get("lang") === "zh";
const t = (en, cn) => (zh ? cn : en);
const animate = !matchMedia("(prefers-reduced-motion:reduce)").matches;
function watch(selector, callback, threshold = 0) {
  const observer = new IntersectionObserver(
    ([entry]) => callback(entry.isIntersecting && entry.intersectionRatio >= threshold),
    { threshold: [0, threshold] },
  );
  observer.observe($(selector));
}
function action(selector, name, en, cn) {
  const button = $(selector);
  button.innerHTML = icon(name);
  button.ariaLabel = t(en, cn);
  button.title = button.ariaLabel;
}
function progress(control) {
  control.style.setProperty(
    "--progress",
    (100 * (control.value - control.min)) / (control.max - control.min) + "%",
  );
}
function menu(on) {
  $("#menu").setAttribute("aria-expanded", String(on));
  $("header").classList.toggle("open", on);
}
$("#menu").onclick = () => menu(!$("header").classList.contains("open"));
document.addEventListener("click", (e) => {
  if (!e.target.closest("#menu")) menu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    menu(false);
    document.querySelector(".focus-film")?.classList.remove("focus-film");
  }
});
const sections = all("nav a").map((a) => $(a.hash));
function position() {
  $("header").classList.toggle("solid", scrollY > 24);
  $("header").classList.toggle("over-page", $("#home").getBoundingClientRect().bottom <= 48);
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const n = atEnd
    ? sections.length - 1
    : sections.findLastIndex((section) => section.getBoundingClientRect().top < innerHeight * 0.37);
  all("nav a").forEach((item, i) =>
    i === n ? item.setAttribute("aria-current", "location") : item.removeAttribute("aria-current"),
  );
}
addEventListener("scroll", position, { passive: true });
addEventListener("resize", position);
position();

// Dialogue is always readable. Media time only changes the emphasis and waveform.
const tasks = [
  ["drawer", 28, "Tuck the bowl into the top drawer", "拉开最上层抽屉，把碗放进去"],
  ["oven", 37, "Put the mug inside and close the microwave", "放入杯子，关上微波炉门"],
  ["mugs", 36, "White mug on the right, yellow on the left", "白杯放右盘，黄白杯放左盘"],
  ["soup", 32, "Pack the soup and tomato sauce together", "把汤罐和番茄酱一起装进篮子"],
];
const spoken = [
  ["motion", "Bowl to plate", "把黑碗放上盘子", "嘿，刚才的动作还在继续吗？", "机械臂正在移动。"],
  [
    "progress",
    "Cream cheese to basket",
    "把奶油奶酪放进篮子",
    "刚才那一下完成任务了吗？",
    "任务还没有完成。",
  ],
];
const messages = [
  ["color_count", "Color & count", "按颜色计数", "能看到几个黑碗？", "能看到两个黑碗。"],
  ["position", "Spatial reasoning", "判断方位", "瓶子在篮子左边还是右边？", "在篮子右边。"],
  ["compare_count", "Comparison", "比较数量", "杯子和盘子哪个更多？", "一样多，各一个。"],
  ["count", "Counting", "清点物体", "能看到几把摩卡壶？", "能看到一把摩卡壶。"],
  ["color_presence", "Visual search", "寻找物体", "能看到蓝色的碗吗？", "我没看到蓝色的碗。"],
  ["goal", "Task progress", "追踪进度", "任务完成了吗？", "任务还在进行。"],
  ["gripper", "Proprioception", "感知自身状态", "夹爪现在张开多少？", "夹爪张开约 7.9 厘米。"],
  ["manual", "Fine adjustment", "微调动作", "把夹爪竖直向上抬两厘米。", "正在移动夹爪。"],
  ["pause", "Intervention", "随时叫停", "立即停下，等待下一条指令。", "机械臂停下，等待指令。"],
];
const players = new Map();
const visibleFilms = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const player = players.get(entry.target);
      player.visible = entry.isIntersecting && entry.intersectionRatio >= 0.18;
      player.sync();
    }
  },
  { threshold: [0, 0.18] },
);
document.addEventListener("visibilitychange", () => players.forEach((p) => p.sync()));
const phrase = (en, cn) => '<span data-zh="' + cn + '">' + en + "</span>";
function ribbon(key, i, cn) {
  const [, , peaks, words] = speech[key][i];
  const wave = peaks.map((h) => '<i style="height:' + Math.max(h, 9) + '%"></i>').join("");
  return (
    '<div class="ribbon"><div><b>' +
    (i ? "Omni" : phrase("User", "你")) +
    '</b><div class="wave" aria-hidden="true">' +
    wave +
    "</div></div>" +
    phrase(words, cn) +
    "</div>"
  );
}
function film(kind, row) {
  const [key, a, b, c, d] = row;
  const voice = kind === "spoken",
    text = kind === "messages";
  const tile = document.createElement("article");
  tile.id = "clip-" + key;
  const label = text || voice ? phrase(a, b) : phrase(b, c);
  const heading = voice
    ? '<div class="voice-heading"><h3>' + label + '</h3><button class="listen"></button></div>'
    : "";
  const media =
    '<div class="media"><video playsinline muted loop preload="none" poster="media/' +
    key +
    '.webp"></video>' +
    (text ? '<b class="tag">' + label + "</b>" : "") +
    '<div class="transport"><button class="toggle"></button><input aria-label="Seek" type="range" min="0" max="1000" value="0"><button class="expand">' +
    icon("full") +
    "</button></div></div>";
  let copy;
  if (voice) copy = '<div class="dialogue">' + ribbon(key, 0, c) + ribbon(key, 1, d) + "</div>";
  else if (text) {
    const [query, reply] = exchanges[key];
    copy =
      '<div class="messages"><strong>' +
      phrase(query, c) +
      "</strong><div><b>" +
      (key === "pause" ? phrase("Action", "动作") : "Omni") +
      "</b>" +
      phrase(reply || "Arm halted, awaiting instructions.", d) +
      "</div></div>";
  } else
    copy =
      '<div class="task"><strong>' +
      label +
      "</strong><small>" +
      a +
      " " +
      phrase("decisions", "次决策") +
      "</small></div>";
  tile.innerHTML = heading + media + copy;
  $("#" + kind).append(tile);
  const find = (s) => tile.querySelector(s);
  const v = find("video"),
    toggle = find(".toggle"),
    seek = find("input"),
    expand = find(".expand"),
    listen = find(".listen");
  const ribbons = [...tile.querySelectorAll(".ribbon")];
  v.muted = true;
  const player = { visible: false, held: !animate, sync, refresh };
  players.set(tile, player);
  const stream = "media/" + key + (v.canPlayType('video/webm; codecs="vp9, opus"') ? ".webm" : ".mp4");
  function play() {
    if (!v.hasAttribute("src")) v.src = stream;
    v.play().catch((error) => {
      if (error.name === "AbortError") return;
      if (error.name === "NotAllowedError") {
        player.held = true;
        refresh();
        return;
      }
      console.error("Playback failed", key, error);
    });
  }
  function sync() {
    if (document.hidden || !player.visible) {
      v.pause();
      v.muted = true;
      refresh();
    } else if (!player.held) play();
  }
  function refresh() {
    v.toggleAttribute("data-paused", v.paused);
    toggle.innerHTML = icon(v.paused ? "play" : "pause");
    toggle.ariaLabel = v.paused ? t("Play", "播放") : t("Pause", "暂停");
    const name = tile.querySelector("h3,.tag,.task strong").textContent;
    v.ariaLabel = name;
    seek.ariaLabel = t("Seek · ", "播放进度 · ") + name;
    expand.ariaLabel = t("Toggle fullscreen", "切换全屏");
    if (voice) {
      listen.innerHTML =
        icon(v.muted ? "sound" : "mute") + (v.muted ? t("Listen", "听对话") : t("Mute", "静音"));
      listen.setAttribute("aria-pressed", String(!v.muted));
      v.setAttribute("aria-describedby", key + "-caption");
      find(".dialogue").id = key + "-caption";
    }
  }
  function update() {
    const seconds = v.currentTime;
    seek.value = Math.round((seconds / (v.duration || 1)) * 1000);
    progress(seek);
    if (text) tile.classList.toggle("replied", seconds >= exchanges[key][2]);
    if (voice)
      ribbons.forEach((line, i) => {
        const [start, end] = speech[key][i];
        const fraction = Math.min(1, Math.max(0, (seconds - start) / (end - start)));
        line.classList.toggle("talking", fraction > 0 && fraction < 1);
        line.style.setProperty("--spoken", 100 * fraction + "%");
      });
  }
  let frame;
  function tick() {
    update();
    if (!v.paused) frame = requestAnimationFrame(tick);
  }
  v.onplay = () => {
    refresh();
    cancelAnimationFrame(frame);
    tick();
  };
  v.onpause = () => {
    cancelAnimationFrame(frame);
    refresh();
    update();
  };
  v.onseeked = update;
  v.onvolumechange = () => {
    v.loop = v.muted;
    refresh();
  };
  v.onerror = () => {
    const notice = document.createElement("a");
    notice.href = stream;
    notice.className = "error";
    notice.textContent = t("Open video file", "打开视频文件");
    find(".media").append(notice);
  };
  toggle.onclick = v.onclick = () => {
    player.held = !v.paused;
    if (player.held) v.pause();
    else play();
  };
  seek.oninput = () => {
    if (!v.hasAttribute("src")) {
      v.src = stream;
      v.load();
    }
    const p = seek.value / 1000;
    const jump = () => {
      v.currentTime = p * v.duration;
      update();
    };
    if (Number.isFinite(v.duration)) jump();
    else v.addEventListener("loadedmetadata", jump, { once: true });
  };
  if (voice) {
    listen.onclick = () => {
      if (!v.muted) {
        v.muted = true;
        return;
      }
      for (const other of all("#spoken video")) other.muted = true;
      player.held = false;
      v.loop = false;
      v.muted = false;
      v.currentTime = 0;
      play();
      refresh();
    };
    // A single audible pass, then return to a silent loop.
    v.onended = () => {
      v.muted = true;
      v.loop = true;
      if (player.visible && !player.held) play();
    };
  }
  expand.onclick = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (tile.requestFullscreen) {
      try {
        await tile.requestFullscreen();
        return;
      } catch (e) {
        if (e.name !== "TypeError") throw e;
      }
    }
    tile.classList.toggle("focus-film");
  };
  visibleFilms.observe(tile);
}
for (const [kind, data] of Object.entries({ tasks, spoken, messages }))
  for (const row of data) film(kind, row);
const group = [
  [15, 2],
  [15, 2],
  [15, 2],
  [15, 2],
  [15, 2],
  [15, 2],
  [16, 1],
  [16, 1],
];
function refreshWall() {
  players.forEach((p) => p.refresh());
  $("#lanes").innerHTML = group
    .map(
      ([turns, reward], i) =>
        '<div class="lane ' +
        (reward === 2 ? "short" : "") +
        '"><small>0' +
        (i + 1) +
        "</small><div>" +
        Array.from({ length: turns }, (_, n) => '<i style="--n:' + n + '"></i>').join("") +
        "</div><strong>" +
        turns +
        t(" moves", " 轮") +
        "</strong><b>+" +
        reward +
        "</b></div>",
    )
    .join("");
  $("#runtrace").ariaLabel = timer ? t("Pause trajectory", "暂停轨迹") : t("Play trajectory", "播放轨迹");
  $("#step").ariaLabel = t("Decision number", "决策轮次");
}
watch(".race", (on) => $(".race").classList.toggle("active", on), 0.22);

// An independent chart cursor follows observed state, before each action.
const trace = records.frames,
  step = $("#step");
let timer = null,
  index = 0;
function curve(j) {
  const values = trace.map((row) => row[j]),
    high = Math.max(...values),
    low = Math.min(...values);
  return values.map((v, i) => [(528 * i) / (values.length - 1), 120 - (108 * (v - low)) / (high - low)]);
}
const paths = [curve(0), curve(1)];
function drawTrace() {
  $("#trajectory").innerHTML =
    [12, 48, 84, 120]
      .map((y) => `<path d="M0 ${y}h528" stroke="#fff" opacity=".14" stroke-dasharray="3 6"/>`)
      .join("") +
    paths
      .map(
        (pts, j) =>
          `<polyline points="${pts.join(" ")}" stroke="${j ? "#a9e7c6" : "#fda06b"}" stroke-width="3.6"/>`,
      )
      .join("") +
    '<g id="cursor"><path stroke="#fff9" stroke-width="1.2" d="M0 0v132"/><circle r="6" fill="#fda06b" stroke="#15382a"/><circle r="6" fill="#a9e7c6" stroke="#15382a"/></g>';
}
function showTurn(n) {
  index = n;
  step.value = n + 1;
  progress(step);
  const [w, z, from, to, grip] = trace[n];
  $("#turn").textContent = String(n + 1).padStart(2, "0");
  $("#env").src = `media/agentview-${n}.webp`;
  $("#wrist").src = `media/wrist-${n}.webp`;
  $("#widthval").textContent = w.toFixed(1) + " cm";
  $("#heightval").textContent = z.toFixed(1) + " cm";
  $("#ticks").textContent = t("Steps ", "控制步 ") + from + "–" + to;
  const item = n < 16 ? t("soup", "汤罐") : t("sauce", "番茄酱");
  const verb =
    grip < 0
      ? t("Grasp ", "抓取")
      : grip > 0
        ? t("Release ", "松开")
        : (n >= 6 && n < 15) || (n >= 25 && n < 32)
          ? t("Carry ", "移动")
          : t("Reach for ", "靠近");
  $("#phase").textContent = verb + item;
  $("#cursor").setAttribute("transform", "translate(" + paths[0][n][0] + " 0)");
  all("#cursor circle").forEach((c, j) => c.setAttribute("cy", paths[j][n][1]));
}
function runTrace(start) {
  clearInterval(timer);
  timer = null;
  if (start) {
    if (index === trace.length - 1) showTurn(0);
    timer = setInterval(() => {
      showTurn(index + 1);
      if (index === trace.length - 1) runTrace(false);
    }, 490);
  }
  action(
    "#runtrace",
    start ? "pause" : index === 32 ? "repeat" : "play",
    start ? "Pause trajectory" : "Play trajectory",
    start ? "暂停轨迹" : "播放轨迹",
  );
}
$("#runtrace").onclick = () => runTrace(!timer);
step.oninput = () => {
  showTurn(Number(step.value) - 1);
  runTrace(false);
};
function plotSeek(e) {
  const r = $("#trajectory").getBoundingClientRect();
  showTurn(Math.min(32, Math.max(0, Math.round((32 * (e.clientX - r.left)) / r.width))));
  runTrace(false);
}
$(".plot").onpointerdown = (e) => {
  e.currentTarget.setPointerCapture(e.pointerId);
  plotSeek(e);
};
$(".plot").onpointermove = (e) => {
  if (e.buttons === 1) plotSeek(e);
};
let firstTrace = true;
watch(
  ".tracegrid",
  (on) => {
    if (!on) {
      runTrace(false);
      return;
    }
    if (firstTrace) {
      for (let i = 0; i < 33; i++)
        for (const cam of ["agentview", "wrist"]) {
          const img = new Image();
          img.src = `media/${cam}-${i}.webp`;
        }
      if (animate) runTrace(true);
      firstTrace = false;
    }
  },
  0.32,
);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    runTrace(false);
  }
});

function results() {
  $("#bars").innerHTML = records.success
    .map(
      (n, i) =>
        `<div><div class="between"><b>${["Spatial", "Object", "Goal", "Long"][i]}</b><span><small>${n} / 500</small><b>${(n / 5).toFixed(1)}%</b></span></div><div class="bar"><i style="width:${n / 5}%"></i></div></div>`,
    )
    .join("");
  const bins = Array(24).fill(0);
  for (const n of records.latencies) bins[Math.floor(n / 10) - 7]++;
  const barWidth = 18.5;
  const select = (i) => {
    all("#latency rect").forEach((bar, j) =>
      bar.setAttribute("fill", i === +bar.dataset.bin ? "#e9571c" : "#498567"),
    );
    $("#bucket").innerHTML =
      `<span>${70 + i * 10}–${80 + i * 10} ms</span><b>${bins[i]} ${t("decisions", "次决策")}</b>`;
  };
  const hist = $("#latency svg");
  hist.innerHTML =
    bins
      .map((n, i) =>
        n
          ? `<rect tabindex="0" role="button" aria-label="${70 + 10 * i}–${80 + 10 * i} ms, ${n}" data-bin="${i}" x="${9 + barWidth * i}" y="${122 - n * 2.24}" width="15" rx="3" height="${n * 2.24}" style="transition-delay:${i * 17}ms"/>`
          : "",
      )
      .join("") +
    [70, 130, 190, 250, 310]
      .map(
        (v, i) =>
          `<text x="${10 + 111 * i}" text-anchor="middle" y="145" fill="#456158" font-size="14">${v}</text>`,
      )
      .join("");
  all("#latency rect").forEach((rect) => {
    const show = () => select(+rect.dataset.bin);
    rect.onfocus = rect.onpointerenter = rect.onclick = show;
    rect.onkeydown = (e) => {
      if ([" ", "Enter"].includes(e.key)) {
        e.preventDefault();
        show();
      }
    };
  });
  select(5);
}
watch(
  ".results",
  (on) => {
    if (on) $("#results").classList.add("ready");
  },
  0.12,
);
const updateArchitecture = createArchitecture();
const translated = all("[data-zh]").map((el) => [el, el.textContent]);
function language() {
  document.documentElement.lang = zh ? "zh-CN" : "en";
  $("#lang span").textContent = t("中文", "EN");
  $("#lang").ariaLabel = t("切换至中文", "Switch to English");
  for (const [el, en] of translated) el.textContent = t(en, el.dataset.zh);
  updateArchitecture();
  refreshWall();
  results();
  showTurn(index);
  position();
}
$("#lang").onclick = () => {
  const anchor = sections
    .concat([$("#trace"), $("#chat")])
    .filter((el) => el.getBoundingClientRect().top <= innerHeight * 0.22)
    .sort((a, b) => b.offsetTop - a.offsetTop)[0];
  const delta = anchor ? anchor.getBoundingClientRect().top : 0;
  zh = !zh;
  const url = new URL(location.href);
  if (zh) url.searchParams.set("lang", "zh");
  else url.searchParams.delete("lang");
  if (location.protocol !== "file:") history.replaceState(null, "", url);
  language();
  if (anchor) scrollBy({ top: anchor.getBoundingClientRect().top - delta, behavior: "instant" });
};
drawTrace();
language();
