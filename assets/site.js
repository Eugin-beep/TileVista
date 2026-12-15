const $ = (s) => document.querySelector(s);
const tiles = [
  [
    1,
    "Calacatta Gold",
    "Marble",
    "Polished Italian marble with warm gold and grey veining.",
  ],
  [
    2,
    "Travertine Sand",
    "Porcelain",
    "Satin porcelain with the layered grain of travertine. 60 × 120 cm.",
  ],
  [
    3,
    "Natural Oak",
    "Wood look",
    "A matte timber finish with a tactile grain.",
  ],
  [
    6,
    "Graphite Slate",
    "Outdoor",
    "Textured outdoor slabs with a charcoal finish. 20 mm thick.",
  ],
  [
    5,
    "Ivory Mosaic",
    "Marble",
    "Mesh-backed marble in a herringbone pattern for accent walls.",
  ],
  [
    4,
    "Urban Grey",
    "Porcelain",
    "Concrete-look porcelain with a brushed surface. 80 × 80 cm.",
  ],
].map(([id, title, category, description], i) => ({
  id,
  title,
  category,
  description,
  image: "assets/" + i + ".jpg",
}));
const categories = [...new Set(tiles.map((t) => t.category))];
const arrow = '<svg><use href="#arrow"/></svg>';
const photo = (t) => '<img src="' + t.image + '" alt="">';
const closeButton = '<button class="close" aria-label="Close">×</button>';
document
  .querySelectorAll("dialog")
  .forEach((d) => d.insertAdjacentHTML("beforeend", closeButton));
function openPanel(id) {
  const panel = $("#" + id);
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
function menu(open) {
  $("nav").classList.toggle("open", open);
  $("#menu").setAttribute("aria-expanded", open);
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (button === $("#menu")) return menu(!$("nav").classList.contains("open"));
  menu(false);
  if (e.target.matches("dialog,.close")) e.target.closest("dialog").close();
  if (!button) return;
  const { open, tile, category, filter, add, delta } = button.dataset;
  if (open === "catalog" || category) {
    $("#query").value = "";
    render(category || "All");
    openPanel("catalog");
  } else if (open) openPanel(open);
  if (filter) render(filter);
  if (tile) detail(tiles.find((t) => t.id === +tile));
  if (add) {
    change(+add, 1);
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    openPanel("basket");
  }
  if (delta) change(+button.dataset.id, +delta);
});
let slide = 0;
const scenes = ["bath", "lounge"];
function room(index) {
  slide = index;
  const t = tiles[index];
  $("#home").style.setProperty("--room", "url(" + scenes[index] + ".jpg)");
  $("#page").textContent = "0" + (index + 1);
  $("#track").style.setProperty("--position", index * 100 + "%");
  $("#feature").innerHTML =
    photo(t) + "<span><b>Featured tile</b>" + t.title + "</span>" + arrow;
  $("#feature").dataset.tile = t.id;
}
room(0);
document
  .querySelectorAll(".circle")
  .forEach(
    (b, i) =>
      (b.onclick = () =>
        room((slide + (i ? 1 : -1) + scenes.length) % scenes.length)),
  );
$("#materials").innerHTML = categories
  .map(
    (c, i) =>
      '<button class="card" data-category="' +
      c +
      '">' +
      photo(tiles[i]) +
      c +
      arrow +
      "</button>",
  )
  .join("");
let selected = "All";
function render(category) {
  selected = category;
  $("#filters").innerHTML = ["All", ...categories]
    .map(
      (c) =>
        '<button data-filter="' +
        c +
        '" aria-pressed="' +
        (c === category) +
        '">' +
        c +
        "</button>",
    )
    .join("");
  const q = $("#query").value.trim().toLowerCase();
  $("#results").innerHTML =
    tiles
      .filter(
        (t) =>
          (category === "All" || category === t.category) &&
          [t.title, t.category, t.description]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .map(
        (t) =>
          '<button class="card" data-tile="' +
          t.id +
          '">' +
          photo(t) +
          t.title +
          "</button>",
      )
      .join("") || "<p>No tiles found. Try another search or collection.</p>";
}
$("#query").oninput = () => render(selected);
function detail(t) {
  $("#detail").innerHTML =
    closeButton +
    photo(t) +
    "<p>" +
    t.category +
    "</p><h2>" +
    t.title +
    "</h2><p>" +
    t.description +
    '</p><button class="pill" data-add="' +
    t.id +
    '" ' +
    (cart[t.id] >= 20 ? "disabled>Sample limit reached" : ">Add sample +") +
    '</button> <button class="link testTile" data-try="' +
    t.id +
    '">Try in demo ↗</button>';
  openPanel("detail");
}
let cart = {};
try {
  const saved = JSON.parse(localStorage.getItem("tilevista.samples"));
  for (const { id } of tiles)
    if (Number.isInteger(saved?.[id]) && saved[id] > 0 && saved[id] <= 20)
      cart[id] = saved[id];
} catch {}
function samples() {
  return tiles
    .filter((t) => cart[t.id])
    .map(({ id, title }) => ({ id, title, quantity: cart[id] }));
}
function change(id, delta) {
  cart[id] = Math.min(20, (cart[id] || 0) + delta);
  updateBasket();
}
function updateBasket() {
  try {
    localStorage.setItem("tilevista.samples", JSON.stringify(cart));
  } catch {}
  $("#count").textContent = samples().reduce((n, t) => n + t.quantity, 0);
  $("#items").innerHTML =
    tiles
      .filter((t) => cart[t.id])
      .map(
        (t) =>
          '<div class="item">' +
          photo(t) +
          "<span>" +
          t.title +
          '</span><button aria-label="Decrease ' +
          t.title +
          '" data-id="' +
          t.id +
          '" data-delta="-1">−</button>' +
          cart[t.id] +
          '<button aria-label="Increase ' +
          t.title +
          '" data-id="' +
          t.id +
          '" data-delta="1" ' +
          (cart[t.id] >= 20 ? "disabled" : "") +
          ">+</button></div>",
      )
      .join("") ||
    '<p>Your sample basket is empty.</p><button class="pill" data-open="catalog">Browse tiles →</button>';
  $("#request").hidden = !samples().length;
}
updateBasket();
const api =
  ["localhost", "127.0.0.1"].includes(location.hostname) &&
  location.port !== "8000"
    ? "http://127.0.0.1:8000/api/"
    : "/api/";
document.querySelectorAll("[data-api]").forEach(
  (form) =>
    (form.onsubmit = async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(form));
      if (form.dataset.api === "sample-requests") payload.samples = samples();
      const submit = form.querySelector("button"),
        status = form.querySelector("output");
      submit.disabled = true;
      status.textContent = "Sending…";
      try {
        const response = await fetch(api + form.dataset.api, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw Error();
        if (payload.samples) {
          cart = {};
          updateBasket();
        }
        form.reset();
        status.textContent = "";
        document.querySelectorAll("dialog[open]").forEach((d) => d.close());
        $("#done p").textContent =
          "We received your " +
          (payload.samples ? "sample request" : "inquiry") +
          ". Reference " +
          (data.request_id || data.inquiry_id);
        openPanel("done");
      } catch {
        status.textContent =
          "Unable to send. Check your details and connection, then try again.";
      } finally {
        submit.disabled = false;
      }
    }),
);
$("#estimate").onsubmit = (e) => {
  e.preventDefault();
  const [area, size] = e.target.elements;
  $("#estimate output").textContent =
    Math.ceil((area.value * 1.1) / size.value - 1e-9) +
    " tiles including 10% extra.";
};
$("#chart").innerHTML = categories
  .map((c) => {
    const n = tiles.filter((t) => t.category === c).length;
    return (
      "<p>" +
      c +
      '<meter max="' +
      tiles.length +
      '" value="' +
      n +
      '"></meter>' +
      n +
      "</p>"
    );
  })
  .join("");
function weatherLabel(code) {
  const m = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Rime fog",
    51: "Light drizzle",
    53: "Drizzle",
    55: "Dense drizzle",
    61: "Light rain",
    63: "Rain",
    65: "Heavy rain",
    71: "Light snow",
    73: "Snow",
    75: "Heavy snow",
    80: "Rain showers",
    81: "Rain showers",
    82: "Heavy rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Thunderstorm with heavy hail",
  };
  return m[code] || "Unknown conditions";
}
$("#weather").onsubmit = async (e) => {
  e.preventDefault();
  const [lat, lon, button, out] = e.target.elements;
  button.disabled = true;
  out.textContent = "Loading…";
  try {
    const response = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=" +
        lat.value +
        "&longitude=" +
        lon.value +
        "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
    );
    const { current: c } = await response.json();
    out.textContent =
      weatherLabel(c.weather_code) +
      " · " +
      c.temperature_2m +
      " °C · " +
      c.relative_humidity_2m +
      "% humidity · " +
      c.wind_speed_10m +
      " km/h wind";
  } catch {
    out.textContent = "Weather unavailable. Try again later.";
  } finally {
    button.disabled = false;
  }
};
$("#show").onchange = (e) =>
  ($("#password").type = e.target.checked ? "text" : "password");
function checkPassword() {
  const p = $("#password").value;
  const rules = {
    "12 or more characters": p.length >= 12,
    Uppercase: /[A-Z]/.test(p),
    Lowercase: /[a-z]/.test(p),
    Number: /\d/.test(p),
    Symbol: /[^A-Za-z0-9]/.test(p),
  };
  $("#rules").innerHTML =
    Object.values(rules).filter(Boolean).length +
    " of 5 rules met<br>" +
    Object.entries(rules)
      .map(([label, ok]) => (ok ? "✓ " : "○ ") + label)
      .join("<br>");
}
$("#password").oninput = checkPassword;
checkPassword();
