const STORAGE_KEY = "minimal_weather_prefs_v1";

const defaultLocation = {
    name: "Islamabad",
    region: "Islamabad Capital Territory",
    country: "Pakistan",
    lat: 33.6844,
    lon: 73.0479
};

const defaultPrefs = {
    unit: "celsius", // "celsius" | "fahrenheit"
    use24Hour: false,
    timezone: "auto",
    savedLocations: []
};

function loadPrefs() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...defaultPrefs, savedLocations: [] };
        const parsed = JSON.parse(raw);
        return {
            unit: parsed.unit === "fahrenheit" ? "fahrenheit" : "celsius",
            use24Hour: Boolean(parsed.use24Hour),
            timezone: typeof parsed.timezone === "string" && parsed.timezone ? parsed.timezone : "auto",
            savedLocations: Array.isArray(parsed.savedLocations) ? parsed.savedLocations : []
        };
    } catch {
        return { ...defaultPrefs, savedLocations: [] };
    }
}

const prefs = loadPrefs();

const state = {
    location: { ...defaultLocation },
    selectedDayIndex: 0,
    weatherData: null,
    aqiValue: null,
    searchTimer: null
};

const els = {
    cloudsWrap: document.getElementById("cloudsWrap"),
    rainWrap: document.getElementById("rainWrap"),
    cityInput: document.getElementById("cityInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    searchResults: document.getElementById("searchResults"),
    settingsToggleBtn: document.getElementById("settingsToggleBtn"),
    settingsPanel: document.getElementById("settingsPanel"),
    refreshBtn: document.getElementById("refreshBtn"),
    unitCBtn: document.getElementById("unitCBtn"),
    unitFBtn: document.getElementById("unitFBtn"),
    time12Btn: document.getElementById("time12Btn"),
    time24Btn: document.getElementById("time24Btn"),
    timezoneSelect: document.getElementById("timezoneSelect"),
    savedLocationLabel: document.getElementById("savedLocationLabel"),
    saveLocationBtn: document.getElementById("saveLocationBtn"),
    resetAllBtn: document.getElementById("resetAllBtn"),
    savedLocationsList: document.getElementById("savedLocationsList"),
    statusBanner: document.getElementById("statusBanner"),
    locationName: document.getElementById("locationName"),
    currentTemp: document.getElementById("currentTemp"),
    currentIcon: document.getElementById("currentIcon"),
    currentCondition: document.getElementById("currentCondition"),
    highLow: document.getElementById("highLow"),
    hourlyTitle: document.getElementById("hourlyTitle"),
    resetTodayBtn: document.getElementById("resetTodayBtn"),
    localClock: document.getElementById("localClock"),
    hourlyStrip: document.getElementById("hourlyStrip"),
    dailyList: document.getElementById("dailyList"),
    aqiValue: document.getElementById("aqiValue"),
    aqiStatus: document.getElementById("aqiStatus"),
    sunriseTime: document.getElementById("sunriseTime"),
    sunsetTime: document.getElementById("sunsetTime"),
    sunsetNote: document.getElementById("sunsetNote"),
    feelsLikeVal: document.getElementById("feelsLikeVal"),
    humidityVal: document.getElementById("humidityVal"),
    windVal: document.getElementById("windVal"),
    windDir: document.getElementById("windDir"),
    gustVal: document.getElementById("gustVal")
};

function savePrefs() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (err) {
        console.error(err);
    }
}

function syncSettingsUI() {
    if (prefs.unit === "fahrenheit") {
        els.unitFBtn.className = "rounded-full px-2.5 py-1 bg-white text-slate-950 font-medium cursor-pointer";
        els.unitCBtn.className = "rounded-full px-2.5 py-1 text-white/75 cursor-pointer";
    } else {
        els.unitCBtn.className = "rounded-full px-2.5 py-1 bg-white text-slate-950 font-medium cursor-pointer";
        els.unitFBtn.className = "rounded-full px-2.5 py-1 text-white/75 cursor-pointer";
    }

    if (prefs.use24Hour) {
        els.time24Btn.className = "rounded-full px-2.5 py-1 bg-white text-slate-950 font-medium cursor-pointer";
        els.time12Btn.className = "rounded-full px-2.5 py-1 text-white/75 cursor-pointer";
    } else {
        els.time12Btn.className = "rounded-full px-2.5 py-1 bg-white text-slate-950 font-medium cursor-pointer";
        els.time24Btn.className = "rounded-full px-2.5 py-1 text-white/75 cursor-pointer";
    }

    els.timezoneSelect.value = prefs.timezone;
    renderSavedLocations();
}

function renderSavedLocations() {
    els.savedLocationsList.innerHTML = "";
    if (!prefs.savedLocations.length) {
        els.savedLocationLabel.textContent = "None saved";
        return;
    }

    els.savedLocationLabel.textContent = `${prefs.savedLocations.length} saved`;
    prefs.savedLocations.forEach((loc) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "m-btn rounded-full px-3 py-1 text-xs text-white/90 cursor-pointer";
        btn.textContent = loc.name;
        btn.addEventListener("click", () => {
            state.location = { ...loc };
            state.selectedDayIndex = 0;
            syncBrowserHistory(false);
            loadWeather({ preserveDayIndex: false });
        });
        els.savedLocationsList.appendChild(btn);
    });
}

function syncBrowserHistory(replace = false) {
    const payload = {
        location: state.location,
        selectedDayIndex: state.selectedDayIndex
    };
    const params = new URLSearchParams(window.location.search);
    params.set("city", state.location.name);
    if (state.selectedDayIndex > 0) {
        params.set("day", String(state.selectedDayIndex));
    } else {
        params.delete("day");
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    if (replace) {
        window.history.replaceState(payload, "", nextUrl);
    } else {
        window.history.pushState(payload, "", nextUrl);
    }
}

(function seedRain() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 36; i++) {
        const line = document.createElement("span");
        line.className = "rain-line";
        line.style.left = `${(i * 2.8 + (i % 5) * 1.1) % 100}%`;
        line.style.animationDuration = `${0.65 + (i % 5) * 0.12}s`;
        line.style.animationDelay = `${-((i * 0.19) % 1.3)}s`;
        line.style.opacity = `${0.2 + (i % 4) * 0.1}`;
        frag.appendChild(line);
    }
    els.rainWrap.appendChild(frag);
})();

function resolveEffectiveCondition(code, isDay = true, cloudCover = null, precipitation = 0) {
    const numCode = Number(code);
    const cc = typeof cloudCover === "number" && !Number.isNaN(cloudCover) ? cloudCover : null;
    const precip = typeof precipitation === "number" && !Number.isNaN(precipitation) ? precipitation : 0;

    const isStorm = numCode >= 95;
    const isRain = !isStorm && ((numCode >= 51 && numCode <= 67) || (numCode >= 80 && numCode <= 82) || precip > 0.1);
    const isFog = !isStorm && !isRain && (numCode === 45 || numCode === 48);

    if (isStorm) {
        return { category: "storm", label: "Thunderstorm", iconCode: numCode };
    }
    if (isRain) {
        const label = numCode >= 65 || numCode === 82 ? "Heavy Rain" : numCode >= 51 && numCode <= 57 ? "Drizzle" : "Rain";
        return { category: "rain", label, iconCode: numCode };
    }
    if (isFog) {
        return { category: "cloudy", label: "Fog", iconCode: 45 };
    }

    if (cc !== null) {
        if (cc >= 75 || numCode === 3) {
            return { category: "cloudy", label: "Cloudy", iconCode: 3 };
        }
        if (cc >= 35 || numCode === 2) {
            return { category: "partly", label: "Partly Cloudy", iconCode: 2 };
        }
        if (cc >= 15 || numCode === 1) {
            return { category: "clear", label: "Mostly Clear", iconCode: 1 };
        }
        return { category: "clear", label: isDay ? "Clear" : "Clear Night", iconCode: 0 };
    }

    const fallbackMap = {
        0: isDay ? "Clear" : "Clear Night",
        1: "Mostly Clear",
        2: "Partly Cloudy",
        3: "Cloudy"
    };
    const category = numCode === 3 ? "cloudy" : numCode === 2 ? "partly" : "clear";
    return { category, label: fallbackMap[numCode] || "Cloudy", iconCode: numCode };
}

function weatherIconSvg(code, isDay = true, sizeClass = "h-5 w-5", cloudCover = null) {
    const sun = `
    <svg class="${sizeClass} text-amber-100/90" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/>
      <path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/>
      <path d="M2 12h2"/><path d="M20 12h2"/>
      <path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>
    </svg>`;

    const moon = `
    <svg class="${sizeClass} text-slate-200/85" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
    </svg>`;

    const cloud = `
    <svg class="${sizeClass} text-white/85" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>
    </svg>`;

    const rain = `
    <svg class="${sizeClass} text-sky-200/90" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M17.5 15H9a6 6 0 1 1 5.75-7.7A4 4 0 1 1 17.5 15Z"/>
      <path d="m8 18-1 2.5"/><path d="m12 18-1 2.5"/><path d="m16 18-1 2.5"/>
    </svg>`;

    const storm = `
    <svg class="${sizeClass} text-amber-100/90" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M17.5 14H9a6 6 0 1 1 5.75-7.7A4 4 0 1 1 17.5 14Z"/>
      <path d="m13 13-2 4h2.5L11.5 21"/>
    </svg>`;

    const resolved = resolveEffectiveCondition(code, isDay, cloudCover, 0);
    if (resolved.category === "storm") return storm;
    if (resolved.category === "rain") return rain;
    if (resolved.category === "cloudy" || resolved.category === "partly") return cloud;
    return isDay ? sun : moon;
}

function applySky(category, isDay) {
    const root = document.documentElement;
    const rainy = category === "rain" || category === "storm";
    const clearDay = Boolean(isDay) && category === "clear";

    if (rainy) {
        root.style.setProperty("--sky-top", "#050b14");
        root.style.setProperty("--sky-mid", "#0b1626");
        root.style.setProperty("--sky-bot", "#12233b");
    } else if (clearDay) {
        root.style.setProperty("--sky-top", "#071428");
        root.style.setProperty("--sky-mid", "#0e2647");
        root.style.setProperty("--sky-bot", "#163b6b");
    } else {
        root.style.setProperty("--sky-top", "#060f1d");
        root.style.setProperty("--sky-mid", "#0c1d36");
        root.style.setProperty("--sky-bot", "#142d52");
    }

    els.cloudsWrap.classList.toggle("is-visible", !clearDay || rainy);
    els.rainWrap.classList.toggle("is-visible", rainy);
}

function fmtTemp(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return "--°";
    return `${Math.round(n)}°`;
}

function fmtClock(iso) {
    if (!iso) return "--:--";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "--:--";
    return d.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
        hour12: !prefs.use24Hour
    });
}

function fmtHourLabel(hourRaw, isNow = false) {
    if (isNow) return "Now";
    if (prefs.use24Hour) {
        return `${String(hourRaw).padStart(2, "0")}:00`;
    }
    const h12 = hourRaw % 12 === 0 ? 12 : hourRaw % 12;
    const suffix = hourRaw >= 12 ? "PM" : "AM";
    return `${h12}${suffix}`;
}

function fmtWind(kmh) {
    if (kmh === null || kmh === undefined || Number.isNaN(kmh)) return "--";
    return prefs.unit === "fahrenheit"
        ? `${Math.round(kmh * 0.621371)} mph`
        : `${Math.round(kmh)} km/h`;
}

function compassDir(deg) {
    if (deg === null || deg === undefined || Number.isNaN(deg)) return "";
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return dirs[Math.round(deg / 45) % 8];
}

function aqiLabel(aqi) {
    if (aqi === null || aqi === undefined || Number.isNaN(aqi)) return "--";
    if (aqi <= 50) return "Good";
    if (aqi <= 100) return "Moderate";
    if (aqi <= 150) return "Sensitive";
    if (aqi <= 200) return "Unhealthy";
    return "Very Poor";
}

function formatDayLabel(dateStr, idx) {
    if (idx === 0) return "Today";
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

function setStatus(text, isError = false) {
    if (!text) {
        els.statusBanner.classList.add("hidden");
        els.statusBanner.textContent = "";
        return;
    }
    els.statusBanner.textContent = text;
    els.statusBanner.classList.remove("hidden");
    els.statusBanner.classList.toggle("border-rose-400/40", isError);
}

async function loadWeather({ preserveDayIndex = false } = {}) {
    const { lat, lon } = state.location;
    const nextDayIndex = preserveDayIndex ? state.selectedDayIndex : 0;

    const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
    weatherUrl.searchParams.set("latitude", String(lat));
    weatherUrl.searchParams.set("longitude", String(lon));
    weatherUrl.searchParams.set("temperature_unit", prefs.unit);
    weatherUrl.searchParams.set("wind_speed_unit", "kmh");
    weatherUrl.searchParams.set("timezone", prefs.timezone || "auto");
    weatherUrl.searchParams.set("forecast_days", "7");
    weatherUrl.searchParams.set(
        "current",
        "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,cloud_cover,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m"
    );
    weatherUrl.searchParams.set("hourly", "temperature_2m,weather_code,is_day,cloud_cover");
    weatherUrl.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset");

    const aqUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
    aqUrl.searchParams.set("latitude", String(lat));
    aqUrl.searchParams.set("longitude", String(lon));
    aqUrl.searchParams.set("current", "us_aqi");

    try {
        setStatus("Updating...");
        const [wRes, aRes] = await Promise.all([fetch(weatherUrl), fetch(aqUrl)]);
        if (!wRes.ok) throw new Error("Weather request failed");
        const wJson = await wRes.json();
        const aJson = aRes.ok ? await aRes.json() : null;

        state.weatherData = wJson;
        state.aqiValue = aJson?.current?.us_aqi ?? null;
        state.selectedDayIndex = nextDayIndex;
        setStatus("");
        render();
    } catch (err) {
        console.error(err);
        setStatus("Unable to fetch forecast right now.", true);
    }
}

function renderHourlyForSelectedDay() {
    const data = state.weatherData;
    if (!data?.hourly?.time?.length || !data?.daily?.time?.length) return;

    const cur = data.current;
    const hourly = data.hourly;
    const dayIdx = Math.max(0, Math.min(state.selectedDayIndex, data.daily.time.length - 1));
    const targetDateStr = data.daily.time[dayIdx];
    const dayName = formatDayLabel(targetDateStr, dayIdx);

    els.hourlyTitle.textContent = dayIdx === 0 ? "Hourly" : `Hourly · ${dayName}`;
    els.resetTodayBtn.classList.toggle("hidden", dayIdx === 0);

    els.hourlyStrip.innerHTML = "";

    if (dayIdx === 0) {
        const prefix = cur?.time ? cur.time.slice(0, 13) : "";
        let start = hourly.time.findIndex((t) => t.startsWith(prefix));
        if (start < 0) start = 0;
        const end = Math.min(start + 24, hourly.time.length);

        for (let i = start; i < end; i++) {
            const hr = Number((hourly.time[i].split("T")[1] || "00:00").split(":")[0]);
            const label = fmtHourLabel(hr, i === start);
            const hCloud = hourly.cloud_cover?.[i] ?? null;

            const card = document.createElement("div");
            card.className = `flex shrink-0 flex-col items-center justify-between rounded-xl px-3 py-2.5 min-w-[64px] ${i === start ? "bg-white/15 border border-white/20" : "bg-white/[0.04]"
                }`;
            card.innerHTML = `
        <span class="text-[11px] text-white/75">${label}</span>
        <div class="my-1.5">${weatherIconSvg(Number(hourly.weather_code[i]), Number(hourly.is_day[i]) === 1, "h-5 w-5", hCloud)}</div>
        <span class="text-xs font-medium text-white">${fmtTemp(hourly.temperature_2m[i])}</span>
      `;
            els.hourlyStrip.appendChild(card);
        }
    } else {
        hourly.time.forEach((tStr, i) => {
            if (!tStr.startsWith(targetDateStr)) return;
            const hr = Number((tStr.split("T")[1] || "00:00").split(":")[0]);
            const label = fmtHourLabel(hr, false);
            const hCloud = hourly.cloud_cover?.[i] ?? null;

            const card = document.createElement("div");
            card.className = "flex shrink-0 flex-col items-center justify-between rounded-xl px-3 py-2.5 min-w-[64px] bg-white/[0.04]";
            card.innerHTML = `
        <span class="text-[11px] text-white/75">${label}</span>
        <div class="my-1.5">${weatherIconSvg(Number(hourly.weather_code[i]), Number(hourly.is_day[i]) === 1, "h-5 w-5", hCloud)}</div>
        <span class="text-xs font-medium text-white">${fmtTemp(hourly.temperature_2m[i])}</span>
      `;
            els.hourlyStrip.appendChild(card);
        });
    }

    els.hourlyStrip.scrollLeft = 0;
}

function renderDailyForecast() {
    const data = state.weatherData;
    const daily = data?.daily;
    els.dailyList.innerHTML = "";
    if (!daily?.time?.length) return;

    const maxArr = daily.temperature_2m_max.filter((v) => typeof v === "number");
    const minArr = daily.temperature_2m_min.filter((v) => typeof v === "number");
    const weekHi = Math.max(...maxArr);
    const weekLo = Math.min(...minArr);
    const span = Math.max(weekHi - weekLo, 1);

    daily.time.forEach((dStr, idx) => {
        const dayName = formatDayLabel(dStr, idx);
        const dMin = daily.temperature_2m_min[idx];
        const dMax = daily.temperature_2m_max[idx];
        const left = Math.max(0, Math.min(100, ((dMin - weekLo) / span) * 100));
        const width = Math.max(10, Math.min(100 - left, ((dMax - dMin) / span) * 100));
        const isSelected = idx === state.selectedDayIndex;

        const row = document.createElement("button");
        row.type = "button";
        row.className = `w-full flex items-center justify-between gap-2 py-2.5 px-2 rounded-xl text-left transition cursor-pointer ${isSelected ? "bg-white/12" : "hover:bg-white/[0.05]"
            }`;
        row.innerHTML = `
      <span class="w-12 text-xs ${isSelected ? "font-semibold text-white" : "text-white/85"}">${dayName}</span>
      <span class="w-6 flex justify-center">${weatherIconSvg(Number(daily.weather_code[idx]), true, "h-4 w-4")}</span>
      <span class="w-8 text-right text-xs text-white/55">${fmtTemp(dMin)}</span>
      <div class="relative h-1 flex-1 rounded-full bg-white/10 overflow-hidden">
        <div class="absolute top-0 bottom-0 rounded-full bg-sky-200/75" style="left:${left}%;width:${width}%;"></div>
      </div>
      <span class="w-8 text-right text-xs font-medium text-white">${fmtTemp(dMax)}</span>
    `;

        row.addEventListener("click", () => {
            if (state.selectedDayIndex === idx) return;
            state.selectedDayIndex = idx;
            syncBrowserHistory(false);
            renderDailyForecast();
            renderHourlyForSelectedDay();
        });

        els.dailyList.appendChild(row);
    });
}

function render() {
    const data = state.weatherData;
    if (!data || !data.current) return;

    const { name, region, country } = state.location;
    const cur = data.current;
    const daily = data.daily;
    const code = Number(cur.weather_code);
    const isDay = Number(cur.is_day) === 1;
    const cloudCover = cur.cloud_cover ?? null;
    const precipitation = cur.precipitation ?? 0;

    const resolved = resolveEffectiveCondition(code, isDay, cloudCover, precipitation);
    applySky(resolved.category, isDay);

    const sub = [region, country].filter(Boolean).join(", ");
    els.locationName.textContent = sub ? `${name} · ${sub}` : name;
    els.currentTemp.textContent = fmtTemp(cur.temperature_2m);
    els.currentCondition.textContent = resolved.label;
    els.currentIcon.innerHTML = weatherIconSvg(code, isDay, "h-4 w-4", cloudCover);

    const hi = daily?.temperature_2m_max?.[0];
    const lo = daily?.temperature_2m_min?.[0];
    els.highLow.textContent = `H: ${fmtTemp(hi)} · L: ${fmtTemp(lo)}`;
    els.localClock.textContent = fmtClock(cur.time);

    renderHourlyForSelectedDay();
    renderDailyForecast();

    if (state.aqiValue !== null && state.aqiValue !== undefined) {
        els.aqiValue.textContent = Math.round(state.aqiValue);
        els.aqiStatus.textContent = aqiLabel(state.aqiValue);
    } else {
        els.aqiValue.textContent = "--";
        els.aqiStatus.textContent = "Unavailable";
    }

    const sr = daily?.sunrise?.[0];
    const ss = daily?.sunset?.[0];
    els.sunriseTime.textContent = fmtClock(sr);
    els.sunsetTime.textContent = fmtClock(ss);

    if (sr && ss) {
        const diffMs = Math.max(0, new Date(ss).getTime() - new Date(sr).getTime());
        const hrs = Math.floor(diffMs / 3600000);
        const mins = Math.floor((diffMs % 3600000) / 60000);
        els.sunsetNote.textContent = `Daylight: ${hrs}h ${mins}m`;
    }

    els.feelsLikeVal.textContent = fmtTemp(cur.apparent_temperature);
    els.humidityVal.textContent = cur.relative_humidity_2m != null ? `${Math.round(cur.relative_humidity_2m)}%` : "--%";
    els.windVal.textContent = fmtWind(cur.wind_speed_10m);
    els.windDir.textContent = compassDir(cur.wind_direction_10m);
    els.gustVal.textContent = `Gusts: ${fmtWind(cur.wind_gusts_10m)}`;
}

async function runCitySearch(q) {
    if (!q || q.trim().length < 2) {
        els.searchResults.classList.add("hidden");
        els.searchResults.innerHTML = "";
        return;
    }

    try {
        const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
        url.searchParams.set("name", q.trim());
        url.searchParams.set("count", "6");
        const res = await fetch(url);
        if (!res.ok) return;
        const json = await res.json();
        const list = json.results || [];

        els.searchResults.innerHTML = "";
        if (!list.length) {
            els.searchResults.innerHTML = `<li class="px-3 py-2 text-xs text-white/60">No cities found</li>`;
            els.searchResults.classList.remove("hidden");
            return;
        }

        list.forEach((item) => {
            const li = document.createElement("li");
            const meta = [item.admin1, item.country].filter(Boolean).join(", ");
            li.className = "flex items-center justify-between rounded-xl px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer";
            li.innerHTML = `
        <div>
          <div class="font-medium">${item.name}</div>
          <div class="text-[11px] text-white/55">${meta}</div>
        </div>
        <span class="text-[10px] text-white/45">${Number(item.latitude).toFixed(1)}°, ${Number(item.longitude).toFixed(1)}°</span>
      `;
            li.addEventListener("click", () => {
                state.location = {
                    name: item.name,
                    region: item.admin1 || "",
                    country: item.country || "",
                    lat: item.latitude,
                    lon: item.longitude
                };
                state.selectedDayIndex = 0;
                els.cityInput.value = item.name;
                els.clearSearchBtn.classList.remove("hidden");
                els.searchResults.classList.add("hidden");
                syncBrowserHistory(false);
                loadWeather({ preserveDayIndex: false });
            });
            els.searchResults.appendChild(li);
        });

        els.searchResults.classList.remove("hidden");
    } catch (err) {
        console.error(err);
    }
}

window.addEventListener("popstate", (event) => {
    const prevLocation = state.location;
    const nextState = event.state;

    if (nextState?.location) {
        state.location = nextState.location;
        state.selectedDayIndex = Number(nextState.selectedDayIndex) || 0;
    } else {
        state.location = { ...defaultLocation };
        state.selectedDayIndex = 0;
    }

    els.cityInput.value = state.location.name === defaultLocation.name ? "" : state.location.name;
    els.clearSearchBtn.classList.toggle("hidden", els.cityInput.value.length === 0);

    const sameSpot =
        Math.abs(prevLocation.lat - state.location.lat) < 0.0001 &&
        Math.abs(prevLocation.lon - state.location.lon) < 0.0001 &&
        state.weatherData;

    if (sameSpot) {
        renderDailyForecast();
        renderHourlyForSelectedDay();
    } else {
        loadWeather({ preserveDayIndex: true });
    }
});

// Settings event listeners
els.settingsToggleBtn.addEventListener("click", () => {
    els.settingsPanel.classList.toggle("hidden");
});

els.refreshBtn.addEventListener("click", () => {
    loadWeather({ preserveDayIndex: true });
});

els.unitCBtn.addEventListener("click", () => {
    if (prefs.unit === "celsius") return;
    prefs.unit = "celsius";
    savePrefs();
    syncSettingsUI();
    loadWeather({ preserveDayIndex: true });
});

els.unitFBtn.addEventListener("click", () => {
    if (prefs.unit === "fahrenheit") return;
    prefs.unit = "fahrenheit";
    savePrefs();
    syncSettingsUI();
    loadWeather({ preserveDayIndex: true });
});

els.time12Btn.addEventListener("click", () => {
    if (!prefs.use24Hour) return;
    prefs.use24Hour = false;
    savePrefs();
    syncSettingsUI();
    render();
});

els.time24Btn.addEventListener("click", () => {
    if (prefs.use24Hour) return;
    prefs.use24Hour = true;
    savePrefs();
    syncSettingsUI();
    render();
});

els.timezoneSelect.addEventListener("change", (e) => {
    prefs.timezone = e.target.value;
    savePrefs();
    loadWeather({ preserveDayIndex: true });
});

els.saveLocationBtn.addEventListener("click", () => {
    const exists = prefs.savedLocations.some(
        (item) =>
            Math.abs(item.lat - state.location.lat) < 0.01 &&
            Math.abs(item.lon - state.location.lon) < 0.01
    );
    if (!exists) {
        prefs.savedLocations.push({ ...state.location });
        savePrefs();
        renderSavedLocations();
        setStatus(`Saved ${state.location.name}`);
        setTimeout(() => setStatus(""), 1800);
    }
});

els.resetAllBtn.addEventListener("click", () => {
    prefs.unit = defaultPrefs.unit;
    prefs.use24Hour = defaultPrefs.use24Hour;
    prefs.timezone = defaultPrefs.timezone;
    prefs.savedLocations = [];
    savePrefs();
    syncSettingsUI();
    state.location = { ...defaultLocation };
    state.selectedDayIndex = 0;
    els.cityInput.value = "";
    els.clearSearchBtn.classList.add("hidden");
    syncBrowserHistory(true);
    loadWeather({ preserveDayIndex: false });
});

els.resetTodayBtn.addEventListener("click", () => {
    if (state.selectedDayIndex === 0) return;
    state.selectedDayIndex = 0;
    syncBrowserHistory(false);
    renderDailyForecast();
    renderHourlyForSelectedDay();
});

els.cityInput.addEventListener("input", (e) => {
    const val = e.target.value;
    els.clearSearchBtn.classList.toggle("hidden", val.length === 0);
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => runCitySearch(val), 220);
});

els.clearSearchBtn.addEventListener("click", () => {
    els.cityInput.value = "";
    els.clearSearchBtn.classList.add("hidden");
    els.searchResults.classList.add("hidden");
    els.cityInput.focus();
});

document.addEventListener("click", (e) => {
    if (!e.target.closest("#searchResults") && !e.target.closest("#cityInput")) {
        els.searchResults.classList.add("hidden");
    }
});

syncSettingsUI();
syncBrowserHistory(true);
loadWeather({ preserveDayIndex: false });
