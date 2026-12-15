(() => {
  const spaces = [
    "Bathroom",
    "Living room",
    "Bedroom",
    "Kitchen",
    "Front elevation",
    "Balcony",
    "Other",
  ];
  const examples = ["bath", "lounge", "space0", "space1", "space2", "space3"];
  const space = $("#space"),
    surface = $("#surface"),
    status = $("#feedback"),
    preview = $("#preview");
  space.replaceChildren(...spaces.map((s) => new Option(s, s)));
  $("#gallery").innerHTML = examples
    .map(
      (src, i) =>
        '<button class="card" data-scene="' +
        i +
        '"><img loading="lazy" src="assets/' +
        src +
        '.jpg" alt="">' +
        spaces[i] +
        arrow +
        "</button>",
    )
    .join("");
  document.querySelectorAll(".scrollbuttons").forEach((group) => {
    const rail = $("#" + group.dataset.rail);
    for (const dir of [-1, 1]) {
      const b = document.createElement("button");
      b.innerHTML = arrow;
      b.setAttribute(
        "aria-label",
        (dir < 0 ? "Previous " : "Next ") + group.dataset.rail,
      );
      b.onclick = () => {
        const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
        const end = rail.scrollWidth - rail.clientWidth;
        const left =
          dir > 0 && rail.scrollLeft >= end - 2
            ? 0
            : dir < 0 && rail.scrollLeft <= 2
              ? end
              : rail.scrollLeft + step * dir;
        rail.scrollTo({
          left,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      };
      group.append(b);
    }
  });
  const context = (w, h) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext("2d", { willReadFrequently: true });
  };
  const output = preview.getContext("2d");
  let worker,
    job = 0,
    segmentation,
    source,
    mask,
    base,
    tone,
    chosen,
    pending,
    textureJob = 0,
    activeTool = "paint",
    drawing,
    paintFrame;
  const textures = new Map();
  const pressed = (id) => $(id).getAttribute("aria-pressed") === "true";
  const press = (id, value) => $(id).setAttribute("aria-pressed", value);
  function resetPhoto() {
    job++;
    worker?.terminate();
    worker = null;
    segmentation = source = mask = base = chosen = drawing = null;
    textureJob++;
    cancelAnimationFrame(paintFrame);
    $("#studio").hidden = $("#replace").hidden = true;
    $("#welcome").hidden = false;
    preview.width = 1;
    edit(false);
    press("#original", false);
    $("#original").textContent = "Show original";
    status.textContent = "";
  }
  $("#replace").onclick = () => {
    pending = null;
    resetPhoto();
  };
  $("#upload").onclick = () => $("#file").click();
  $("#snap").onclick = () => $("#camera").click();
  for (const el of [$("#file"), $("#camera")])
    el.onchange = () => {
      const file = el.files[0];
      if (file) load(file);
      el.value = "";
    };
  const drop = $("#dropzone");
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add("over");
  };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    if (e.dataTransfer.files.length) load(e.dataTransfer.files[0]);
  };
  document.addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const index = button.dataset.scene;
    if (index !== undefined) load("assets/" + examples[index] + ".jpg", +index);
    else if (button.dataset.try) {
      document.querySelectorAll("dialog[open]").forEach((d) => d.close());
      pending = tiles.find((t) => t.id === +button.dataset.try);
      if (!$("#studio").hidden && !$("#choices").hidden) {
        choose(pending);
        pending = null;
      } else
        status.textContent = "Choose a photo to try " + pending.title + ".";
    } else return;
    $("#demo").scrollIntoView();
  });
  function segment(rgba, id) {
    return new Promise((resolve) => {
      const w = (worker = new Worker("assets/vision/segment.js", {
        type: "module",
      }));
      const finish = (data) => {
        clearTimeout(timer);
        w.terminate();
        resolve(data);
      };
      const timer = setTimeout(() => finish(null), 30000);
      w.onerror = () => finish(null);
      w.onmessage = (e) => finish(e.data.error ? null : e.data);
      w.postMessage({ rgba, job: id }, [rgba.buffer]);
    });
  }
  async function load(input, example) {
    resetPhoto();
    const id = job;
    status.textContent = "Analysing colours and finding surfaces…";
    const local = input instanceof File;
    if (
      local &&
      (!/^image\/(jpeg|png|webp)$/.test(input.type) ||
        input.size > 20 * 1024 * 1024)
    ) {
      status.textContent = "Choose a JPG, PNG or WebP photo up to 20 MB.";
      return;
    }
    const img = new Image();
    img.src = local ? URL.createObjectURL(input) : input;
    try {
      await img.decode();
      if (id !== job) return;
      const ratio = Math.min(1, 1280 / img.width, 1050 / img.height);
      const w = (preview.width = Math.max(1, Math.round(img.width * ratio))),
        h = (preview.height = Math.max(1, Math.round(img.height * ratio)));
      base = context(w, h);
      base.drawImage(img, 0, 0, w, h);
      source = base.getImageData(0, 0, w, h);
      output.putImageData(source, 0, 0);
      $("#welcome").hidden = true;
      $("#replace").hidden = $("#studio").hidden = false;
      $("#choices").hidden = $(".toolbar").hidden = true;
      const reduced = context(512, 512);
      reduced.drawImage(img, 0, 0, 512, 512);
      const rgba = reduced.getImageData(0, 0, 512, 512).data;
      let warmth = 0,
        light = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        warmth += rgba[i] - rgba[i + 2];
        light += rgba[i + 1];
      }
      tone = { warm: warmth / 262144 > 12, bright: light / 262144 > 135 };
      const result =
        $("#demo").dataset.detection === "enabled"
          ? await segment(rgba, id).catch(() => null)
          : null;
      if (id !== job) return;
      segmentation = result;
      space.selectedIndex = example ?? (result ? infer(result) : 6);
      $("#choices").hidden = $(".toolbar").hidden = false;
      setSpace();
      pending = null;
    } catch (err) {
      if (id === job) {
        resetPhoto();
        status.textContent =
          "Could not open this photo. Try a different JPG, PNG or WebP.";
      }
    } finally {
      if (local) URL.revokeObjectURL(img.src);
    }
  }
  // ADE20K object labels provide clues, not a definitive room classification.
  function infer({ counts: c, labels }) {
    const share = (...ids) => ids.reduce((n, i) => n + c[i], 0) / labels.length;
    if (share(7) > 0.025) return 2;
    if (share(37, 65) > 0.009) return 0;
    if (
      share(71, 73, 118, 124, 129, 50, 133) > 0.004 ||
      (share(10, 70, 45) > 0.12 && share(47, 70, 45) > 0.01)
    )
      return 3;
    if (share(38, 95) > 0.018 && share(3, 19, 17) > 0.04) return 5;
    if (share(1, 25) > 0.14) return 4;
    if (share(47, 27, 81) > 0.02) return 0;
    if (share(23, 30, 64, 89) > 0.02) return 1;
    return 6;
  }
  function setSpace() {
    surface.value = [
      "Wall",
      "Floor",
      "Floor",
      "Wall",
      "Facade",
      "Floor",
      "Wall",
    ][space.selectedIndex];
    if (segmentation && surface.value !== "Facade") {
      const c = segmentation.counts;
      if (surface.value === "Wall" && c[0] < 160 && c[3] > 160)
        surface.value = "Floor";
      else if (surface.value === "Floor" && c[3] < 160 && c[0] > 160)
        surface.value = "Wall";
    }
    setSurface();
  }
  space.onchange = setSpace;
  surface.onchange = setSurface;
  function setSurface() {
    const { width: w, height: h } = preview;
    mask = context(w, h);
    mask.fillStyle = "white";
    let covered = 0;
    if (segmentation) {
      const { labels, width, height } = segmentation;
      const coarse = context(width, height),
        pixels = coarse.createImageData(width, height);
      const ids = { Wall: [0], Floor: [3], Facade: [1, 25, 0] }[surface.value];
      labels.forEach((value, i) => {
        if (ids.includes(value)) {
          pixels.data[i * 4 + 3] = 255;
          covered++;
        }
      });
      coarse.putImageData(pixels, 0, 0);
      mask.drawImage(coarse.canvas, 0, 0, w, h);
    }
    // Building labels also cover glass and openings. Reduce automatic coverage
    // on high-contrast details while allowing full brush corrections.
    if (surface.value === "Facade" && covered >= 100) {
      const region = mask.getImageData(0, 0, w, h);
      const pixels = source.data;
      const r = Math.max(1, Math.round(w / 160));
      for (let y = r; y < h - r; y++)
        for (let x = r; x < w - r; x++) {
          const i = (y * w + x) * 4;
          if (!region.data[i + 3]) continue;
          const variation =
            Math.abs(pixels[i + 1 + r * 4] - pixels[i + 1 - r * 4]) +
            Math.abs(pixels[i + 1 + w * r * 4] - pixels[i + 1 - w * r * 4]);
          region.data[i + 3] *= Math.max(0.1, 1 - variation / 110);
        }
      mask.putImageData(region, 0, 0);
    }
    const manual = covered < 100;
    if (manual) mask.clearRect(0, 0, w, h);
    status.textContent = !segmentation
      ? "Manual preview. Choose a space and surface, then paint on the photo."
      : manual
        ? "No clear surface found. Select a space and paint the area you want to tile."
        : (space.value === "Other"
            ? "Choose your room type for a closer match. "
            : "Check the suggested space and surface. ") +
          "Use Adjust area to refine edges.";
    edit(manual);
    recommend();
  }
  function recommend() {
    const outdoor = [4, 5].includes(space.selectedIndex);
    const preferences = [
      [5, 1, 2],
      [2, 3, 4],
      [3, 2, 1],
      [5, 2, 1],
      [6, 4, 2],
      [6, 2, 4],
      [2, 1, 4],
    ][space.selectedIndex];
    function score(t) {
      const position = preferences.indexOf(t.id);
      let value = position < 0 ? 0 : 5 - position;
      if (tone.warm === [1, 2, 3, 5].includes(t.id)) value += 2;
      if (!tone.bright && [1, 2, 5].includes(t.id)) value++;
      if (surface.value === "Floor" && t.id === 5) value -= 8;
      if (outdoor && t.id === 6) value += 6;
      return value;
    }
    const ranked = [...tiles].sort((a, b) => score(b) - score(a));
    $("#reason").textContent =
      (tone.warm ? "Warm" : "Neutral or cool") +
      " tones · " +
      (tone.bright ? "Bright" : "Soft") +
      " light. Ranked for your " +
      surface.value.toLowerCase() +
      " and colour palette.";
    $("#swatches").replaceChildren(
      ...ranked.map((t) => {
        const b = document.createElement("button");
        b.innerHTML = photo(t) + t.title;
        b.dataset.finish = t.id;
        b.onclick = () => choose(t);
        return b;
      }),
    );
    choose(pending || ranked[0]);
  }
  async function choose(t) {
    chosen = t;
    const id = ++textureJob;
    $("#sample").dataset.add = $("#info").dataset.tile = t.id;
    $("#sample").disabled = cart[t.id] >= 20;
    $("#sample").textContent =
      cart[t.id] >= 20 ? "Sample limit reached" : "Add sample +";
    $("#swatches")
      .querySelectorAll("button")
      .forEach((b) =>
        b.setAttribute("aria-pressed", +b.dataset.finish === t.id),
      );
    if (!textures.has(t.id)) {
      const img = new Image();
      img.src = t.image;
      try {
        await img.decode();
      } catch {
        if (id === textureJob)
          status.textContent = "Finish unavailable. Choose another tile.";
        return;
      }
      const ctx = context(384, 384);
      ctx.drawImage(img, 0, 0, 384, 384);
      textures.set(t.id, ctx.getImageData(0, 0, 384, 384).data);
    }
    if (id === textureJob) showOriginal(false);
  }
  $("#basket").addEventListener("close", () => {
    if (chosen) {
      $("#sample").disabled = cart[chosen.id] >= 20;
      $("#sample").textContent = $("#sample").disabled
        ? "Sample limit reached"
        : "Add sample +";
    }
  });
  // Project repeating textures onto the mask, retaining light and shade from the photo.
  function draw() {
    if (!source || !chosen) return;
    const texture = textures.get(chosen.id);
    if (!texture || pressed("#original"))
      return output.putImageData(source, 0, 0);
    const { width: w, height: h, data } = source;
    const region = mask.getImageData(0, 0, w, h).data;
    const frame = output.createImageData(w, h);
    frame.data.set(data);
    const size = (w * $("#scale").value) / 100;
    const floor = surface.value === "Floor";
    for (let y = 0; y < h; y++) {
      const depth = floor ? Math.max(0.23, (1.55 * y) / h - 0.5) : 1;
      const v = (floor ? (-h * 0.52) / depth : y) / size;
      const ty = Math.floor((v - Math.floor(v)) * 384);
      for (let x = 0; x < w; x++) {
        const i = (w * y + x) * 4;
        if (!region[i + 3]) continue;
        const u = (x - w / 2) / (size * depth);
        const tx = Math.floor((u - Math.floor(u)) * 384);
        const offset = 4 * (ty * 384 + tx);
        const shade =
          0.56 +
          0.003 * (0.3 * data[i] + 0.6 * data[i + 1] + 0.1 * data[i + 2]);
        const alpha =
          (region[i + 3] / 255) * (surface.value === "Facade" ? 0.62 : 0.89);
        for (let c = 0; c < 3; c++) {
          const pigment =
            chosen.id !== 5 && (tx < 3 || ty < 3) ? 145 : texture[offset + c];
          frame.data[i + c] =
            data[i + c] * (1 - alpha) + pigment * shade * alpha;
        }
      }
    }
    output.putImageData(frame, 0, 0);
  }
  function showOriginal(value) {
    press("#original", value);
    $("#original").textContent = value ? "Show tiles" : "Show original";
    if (value) edit(false);
    draw();
  }
  $("#original").onclick = () => showOriginal(!pressed("#original"));
  $("#scale").oninput = () => showOriginal(false);
  $("#download").onclick = () => {
    showOriginal(false);
    const a = document.createElement("a");
    a.href = preview.toDataURL("image/jpeg", 0.94);
    a.download = "TileVista-" + chosen.title + ".jpg";
    a.click();
  };
  function edit(value) {
    press("#edit", value);
    $("#brushes").hidden = !value;
    preview.classList.toggle("editing", value);
    if (value) {
      showOriginal(false);
      $("#paint").click();
    }
  }
  $("#edit").onclick = () => edit(!pressed("#edit"));
  for (const tool of ["paint", "erase"])
    $("#" + tool).onclick = () => {
      activeTool = tool;
      press("#paint", tool === "paint");
      press("#erase", tool === "erase");
    };
  $("#clear").onclick = () => {
    mask.clearRect(0, 0, preview.width, preview.height);
    draw();
  };
  $("#reset").onclick = () => {
    pending = chosen;
    setSurface();
    pending = null;
  };
  function stroke(e) {
    const rect = preview.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * preview.width) / rect.width,
      y = ((e.clientY - rect.top) * preview.height) / rect.height;
    mask.globalCompositeOperation =
      activeTool === "paint" ? "source-over" : "destination-out";
    mask.lineCap = "round";
    mask.lineWidth = (preview.width * $("#radius").value) / 100;
    mask.beginPath();
    mask.moveTo(drawing?.x ?? x + 0.01, drawing?.y ?? y);
    mask.lineTo(x, y);
    mask.stroke();
    drawing = { x, y };
    cancelAnimationFrame(paintFrame);
    paintFrame = requestAnimationFrame(draw);
  }
  preview.onpointerdown = (e) => {
    if (!pressed("#edit")) return;
    preview.setPointerCapture(e.pointerId);
    stroke(e);
  };
  preview.onpointermove = (e) => {
    if (drawing && preview.hasPointerCapture(e.pointerId)) stroke(e);
  };
  preview.onlostpointercapture = () => (drawing = null);
})();
