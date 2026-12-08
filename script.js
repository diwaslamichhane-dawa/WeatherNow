// Weather app using the free Open-Meteo API (no API key required).
// Forecast:  https://api.open-meteo.com/v1/forecast
// Geocoding: https://geocoding-api.open-meteo.com/v1/search
{
  const $ = (s) => document.querySelector(s);

  // ---------- Storage (remembers last city + unit) ----------
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v ? JSON.parse(v) : d;
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch {
        /* ignore */
      }
    },
  };

  const DEFAULT_PLACE = {
    label: "Kathmandu, Nepal",
    lat: 27.7172,
    lon: 85.324,
  };
  let unit = store.get("wx-unit", "c");
  let place = store.get("wx-place", DEFAULT_PLACE);
  let data = null;
  let selectedDay = 0;

  // ---------- Weather codes (WMO) ----------
  const WMO = {
    0: ["Clear sky", "clear"],
    1: ["Mainly clear", "clear"],
    2: ["Partly cloudy", "partly"],
    3: ["Overcast", "cloudy"],
    45: ["Fog", "fog"],
    48: ["Freezing fog", "fog"],
    51: ["Light drizzle", "drizzle"],
    53: ["Drizzle", "drizzle"],
    55: ["Heavy drizzle", "drizzle"],
    56: ["Freezing drizzle", "drizzle"],
    57: ["Freezing drizzle", "drizzle"],
    61: ["Light rain", "rain"],
    63: ["Rain", "rain"],
    65: ["Heavy rain", "rain"],
    66: ["Freezing rain", "rain"],
    67: ["Freezing rain", "rain"],
    71: ["Light snow", "snow"],
    73: ["Snow", "snow"],
    75: ["Heavy snow", "snow"],
    77: ["Snow grains", "snow"],
    80: ["Light showers", "rain"],
    81: ["Showers", "rain"],
    82: ["Violent showers", "rain"],
    85: ["Snow showers", "snow"],
    86: ["Heavy snow showers", "snow"],
    95: ["Thunderstorm", "storm"],
    96: ["Thunderstorm, hail", "storm"],
    99: ["Thunderstorm, heavy hail", "storm"],
  };
  const wmo = (code) => WMO[code] || ["Unknown", "cloudy"];

  // ---------- Icons (SVG files in /icons) ----------
  // Only clear and partly-cloudy skies have separate day/night artwork.
  function icon(kind, isDay = true) {
    const file =
      kind === "clear" || kind === "partly"
        ? `${kind}-${isDay ? "day" : "night"}`
        : kind;
    return `<img class="ic" src="icons/${file}.svg" alt="">`;
  }

  // ---------- Formatting ----------
  // API times are already in the location's local time ("2026-12-08T22:00").
  const toDate = (s) => new Date(s.length === 10 ? s + "T00:00" : s);
  const fmtHour = (s) => toDate(s).toLocaleTimeString([], { hour: "numeric" });
  const fmtTime = (s) =>
    toDate(s).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const fmtWeekday = (s, style = "short") =>
    toDate(s).toLocaleDateString([], { weekday: style });
  const fmtLong = (s) =>
    toDate(s).toLocaleDateString([], {
      weekday: "long",
      month: "short",
      day: "numeric",
    });
  const r = (n) => Math.round(n);
  const compass = (deg) =>
    ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
  const uvLevel = (u) =>
    u < 3
      ? "Low"
      : u < 6
        ? "Moderate"
        : u < 8
          ? "High"
          : u < 11
            ? "Very high"
            : "Extreme";
  const units = () =>
    unit === "f"
      ? { t: "°F", wind: "mph", precip: "in" }
      : { t: "°C", wind: "km/h", precip: "mm" };

  // ---------- API ----------
  async function getForecast(p) {
    const u = new URL("https://api.open-meteo.com/v1/forecast");
    const params = {
      latitude: p.lat,
      longitude: p.lon,
      current:
        "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
      hourly: "temperature_2m,precipitation_probability,weather_code,is_day",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset,uv_index_max,wind_speed_10m_max",
      timezone: "auto",
      forecast_days: 7,
      temperature_unit: unit === "f" ? "fahrenheit" : "celsius",
      wind_speed_unit: unit === "f" ? "mph" : "kmh",
      precipitation_unit: unit === "f" ? "inch" : "mm",
    };
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
    const res = await fetch(u);
    if (!res.ok) throw new Error(`weather service returned ${res.status}`);
    return res.json();
  }

  async function geocode(name) {
    const u = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=6&language=en&format=json`;
    const res = await fetch(u);
    if (!res.ok) throw new Error(`search returned ${res.status}`);
    const j = await res.json();
    return (j.results || []).map((x) => ({
      label: [x.name, x.admin1, x.country]
        .filter((s, i, a) => s && a.indexOf(s) === i)
        .join(", "),
      lat: x.latitude,
      lon: x.longitude,
    }));
  }

  // ---------- Load + render ----------
  const main = $("#main");
  const errBox = $("#error");
  const showError = (msg) => {
    errBox.textContent = msg;
    errBox.hidden = false;
  };
  const hideError = () => {
    errBox.hidden = true;
  };

  async function load(p) {
    main.classList.add("loading");
    hideError();
    try {
      data = await getForecast(p);
      place = p;
      store.set("wx-place", p);
      selectedDay = 0;
      render();
    } catch (e) {
      showError(
        `Couldn't load the weather: ${e.message}. Check your connection and try again.`,
      );
    } finally {
      main.classList.remove("loading");
    }
  }

  function render() {
    const c = data.current;
    const [, kind] = wmo(c.weather_code);
    document.body.dataset.sky = c.is_day ? kind : `${kind}-night`;
    document.title = `${r(c.temperature_2m)}${units().t} · ${place.label.split(",")[0]}`;
    renderNow();
    renderStats();
    renderHourly();
    renderDaily();
  }

  function renderNow() {
    const c = data.current,
      d = data.daily;
    const [desc, kind] = wmo(c.weather_code);
    $("#place").textContent = place.label;
    $("#updated").textContent =
      `${fmtLong(c.time)} · local time ${fmtTime(c.time)}`;
    $("#now-icon").innerHTML = icon(kind, !!c.is_day);
    $("#temp").textContent = r(c.temperature_2m);
    $("#deg").textContent = units().t;
    $("#desc").textContent = desc;
    $("#hilo").textContent =
      `High ${r(d.temperature_2m_max[0])}° · Low ${r(d.temperature_2m_min[0])}°`;
  }

  function renderStats() {
    const c = data.current,
      d = data.daily,
      u = units();
    // Arrow points where the wind is blowing to (the API gives where it comes from)
    const arrow = `<img class="arrow" src="icons/wind-arrow.svg" alt="" style="transform:rotate(${c.wind_direction_10m + 180}deg)">`;
    const uv = d.uv_index_max[0] ?? 0;
    const stats = [
      [
        "Feels like",
        `${r(c.apparent_temperature)}°`,
        `Actual ${r(c.temperature_2m)}°`,
      ],
      [
        "Humidity",
        `${c.relative_humidity_2m}%`,
        `Cloud cover ${c.cloud_cover}%`,
      ],
      [
        "Wind",
        `${arrow}${r(c.wind_speed_10m)} ${u.wind}`,
        `${compass(c.wind_direction_10m)} · gusts ${r(c.wind_gusts_10m)}`,
      ],
      [
        "Precipitation",
        `${d.precipitation_sum[0]} ${u.precip}`,
        `${d.precipitation_probability_max[0] ?? 0}% chance today`,
      ],
      ["Pressure", `${r(c.pressure_msl)} hPa`, "Sea level"],
      ["UV index", `${r(uv)}`, uvLevel(uv)],
      ["Sunrise", fmtTime(d.sunrise[0]), ""],
      ["Sunset", fmtTime(d.sunset[0]), ""],
    ];
    $("#stats").innerHTML = stats
      .map(
        ([k, v, s]) =>
          `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`,
      )
      .join("");
  }

  function renderHourly() {
    const h = data.hourly;
    let idx;
    if (selectedDay === 0) {
      const nowKey = data.current.time.slice(0, 13); // "YYYY-MM-DDTHH"
      let start = h.time.findIndex((t) => t.slice(0, 13) === nowKey);
      if (start < 0) start = 0;
      idx = Array.from({ length: 24 }, (_, i) => start + i).filter(
        (i) => i < h.time.length,
      );
      $("#hourly-title").textContent = "Next 24 hours";
    } else {
      const day = data.daily.time[selectedDay];
      idx = h.time
        .map((t, i) => (t.startsWith(day) ? i : -1))
        .filter((i) => i >= 0);
      $("#hourly-title").textContent = `Hourly · ${fmtLong(day)}`;
    }
    $("#hourly").innerHTML = idx
      .map((i, n) => {
        const [desc, kind] = wmo(h.weather_code[i]);
        const p = h.precipitation_probability[i];
        const label = selectedDay === 0 && n === 0 ? "Now" : fmtHour(h.time[i]);
        return `<div class="hour ${n === 0 && selectedDay === 0 ? "first" : ""}" title="${desc}">
        <div class="t">${label}</div>
        ${icon(kind, !!h.is_day[i])}
        <div class="tp">${r(h.temperature_2m[i])}°</div>
        <div class="p">${p ? p + "%" : ""}</div>
      </div>`;
      })
      .join("");
    $("#hourly").scrollLeft = 0;
  }

  function renderDaily() {
    const d = data.daily;
    const lo = Math.min(...d.temperature_2m_min),
      hi = Math.max(...d.temperature_2m_max);
    const span = hi - lo || 1;
    $("#daily").innerHTML = d.time
      .map((t, i) => {
        const [desc, kind] = wmo(d.weather_code[i]);
        const mn = d.temperature_2m_min[i],
          mx = d.temperature_2m_max[i];
        const left = ((mn - lo) / span) * 100,
          width = Math.max(((mx - mn) / span) * 100, 4);
        const pp = d.precipitation_probability_max[i];
        return `<li><button class="day" type="button" data-i="${i}" aria-pressed="${i === selectedDay}"
          aria-label="${fmtLong(t)}: ${desc}, high ${r(mx)}, low ${r(mn)}">
        <span class="n">${i === 0 ? "Today" : fmtWeekday(t)}</span>
        ${icon(kind, true)}
        <span class="pp">${pp ? pp + "%" : ""}</span>
        <span class="lo">${r(mn)}°</span>
        <span class="range"><i style="left:${left}%;width:${width}%"></i></span>
        <span class="hi">${r(mx)}°</span>
      </button></li>`;
      })
      .join("");
  }

  $("#daily").addEventListener("click", (e) => {
    const btn = e.target.closest(".day");
    if (!btn || !data) return;
    selectedDay = Number(btn.dataset.i);
    renderDaily();
    renderHourly();
    if (window.innerWidth <= 820)
      $(".hourly-card").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // ---------- Search with suggestions ----------
  const q = $("#q"),
    list = $("#suggest");
  let results = [],
    active = -1,
    timer = null;

  function showSuggest() {
    list.innerHTML = "";
    if (!results.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = "No matching places";
      list.appendChild(li);
    }
    results.forEach((p, i) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.dataset.i = i;
      li.className = i === active ? "active" : "";
      const [first, ...rest] = p.label.split(", ");
      li.textContent = first;
      if (rest.length) {
        const sm = document.createElement("small");
        sm.textContent = " " + rest.join(", ");
        li.appendChild(sm);
      }
      list.appendChild(li);
    });
    list.hidden = false;
  }
  const hideSuggest = () => {
    list.hidden = true;
    active = -1;
  };

  async function runSearch(v) {
    try {
      const found = await geocode(v);
      if (q.value.trim() !== v) return; // user kept typing
      results = found;
      active = -1;
      showSuggest();
    } catch (e) {
      showError(`Search failed: ${e.message}`);
    }
  }

  function pick(p) {
    hideSuggest();
    q.value = "";
    q.blur();
    load(p);
  }

  q.addEventListener("input", () => {
    clearTimeout(timer);
    const v = q.value.trim();
    if (v.length < 2) {
      results = [];
      hideSuggest();
      return;
    }
    timer = setTimeout(() => runSearch(v), 250);
  });

  q.addEventListener("keydown", (e) => {
    if (list.hidden || !results.length) return;
    if (e.key === "ArrowDown") {
      active = (active + 1) % results.length;
      showSuggest();
      e.preventDefault();
    } else if (e.key === "ArrowUp") {
      active = (active - 1 + results.length) % results.length;
      showSuggest();
      e.preventDefault();
    } else if (e.key === "Escape") hideSuggest();
  });

  $("#search").addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = q.value.trim();
    if (!v) return;
    if (results.length) return pick(results[Math.max(active, 0)]);
    try {
      const found = await geocode(v);
      if (found.length) pick(found[0]);
      else showError(`No place found for "${v}".`);
    } catch (err) {
      showError(`Search failed: ${err.message}`);
    }
  });

  // mousedown fires before the input loses focus
  list.addEventListener("mousedown", (e) => {
    const li = e.target.closest("li[data-i]");
    if (li) {
      e.preventDefault();
      pick(results[Number(li.dataset.i)]);
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search")) hideSuggest();
  });

  // ---------- Use my location ----------
  $("#locate").addEventListener("click", () => {
    if (!navigator.geolocation)
      return showError("Your browser does not support location.");
    main.classList.add("loading");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude,
          lon = pos.coords.longitude;
        let label = "My location";
        try {
          // Free reverse geocoding (no key) to get a readable place name
          const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
          );
          const j = await res.json();
          const city = j.city || j.locality;
          if (city) label = [city, j.countryName].filter(Boolean).join(", ");
        } catch {
          /* keep generic label */
        }
        load({ label, lat, lon });
      },
      (err) => {
        main.classList.remove("loading");
        showError(
          `Couldn't get your location (${err.message}). Try searching for a city instead.`,
        );
      },
      { timeout: 10000, maximumAge: 600000 },
    );
  });

  // ---------- Units ----------
  const unitBtns = document.querySelectorAll(".units button");
  const markUnit = () =>
    unitBtns.forEach((b) => b.classList.toggle("on", b.dataset.unit === unit));
  unitBtns.forEach((b) =>
    b.addEventListener("click", () => {
      if (b.dataset.unit === unit) return;
      unit = b.dataset.unit;
      store.set("wx-unit", unit);
      markUnit();
      load(place);
    }),
  );

  // ---------- Start ----------
  markUnit();
  load(place);
  // Refresh every 15 minutes while the tab is visible
  setInterval(
    () => {
      if (!document.hidden) load(place);
    },
    15 * 60 * 1000,
  );
}
