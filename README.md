# WeatherNow

A small, no-fuss weather app. Open it and you get the current conditions, the next 24 hours and a 7-day forecast. The background changes with the sky, so a rainy evening looks different from a sunny morning.

It's plain HTML, CSS and JavaScript. There's no framework, no build step and no API key to sign up for.

## What it does

- **Right now:** temperature, what it feels like, and today's high and low.
- **The details:** humidity, wind (with an arrow showing which way it's blowing), rain, pressure, UV index, sunrise and sunset.
- **Hour by hour:** the next 24 hours, with the chance of rain. Tap any day in the 7-day list to see that day's hours instead.
- **Search any city:** suggestions appear as you type, and you can pick one with the arrow keys or the mouse.
- **Use my location:** tap the crosshair button and it finds the weather where you are. Your browser will ask for permission first.
- **°C or °F:** switch whenever you like.
- **Remembers you:** it reopens on the last city and unit you used.
- **Stays fresh:** it refreshes itself every 15 minutes while the tab is open.

It starts in Kathmandu until you choose somewhere else.

## Running it

Double-click `index.html`. It opens in your browser and works straight away.

There's nothing to install and no server to start. You only need an internet connection, because the weather is fetched live each time.

## How it's put together

```
weather-app/
├── index.html    the page layout (the empty "boxes" the weather goes into)
├── style.css     all the styling, including the sky backgrounds
├── script.js     asks for the weather, then fills in the boxes
└── icons/        every icon, one SVG file each
```

### Step 1: building the request

An API request is just a web address (URL). The part after the `?` holds the details of your order, written as `name=value` pairs joined by `&`. These are called **query parameters**.

Here's a shortened version of what the app asks the forecast API for Kathmandu:

```
https://api.open-meteo.com/v1/forecast
  ?latitude=27.7172
  &longitude=85.324
  &current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,...
  &hourly=temperature_2m,precipitation_probability,weather_code,is_day
  &daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,...
  &timezone=auto
  &forecast_days=7
  &temperature_unit=celsius
```

(It's shown on several lines to make it readable. In reality it's one long line.)

In plain English, that says:

- **latitude / longitude:** the exact spot on Earth we want weather for.
- **current:** the "right now" values we want.
- **hourly:** values we want for every hour.
- **daily:** values we want once per day.
- **timezone=auto:** give us times in that city's local time, not ours.
- **forecast_days=7:** one week ahead.
- **temperature_unit:** Celsius or Fahrenheit. When you press °F, the app asks the API again with `fahrenheit`, so the API does the conversion for us.




In `script.js`, this is the `getForecast()` function. It builds the URL from a list of settings so it's easy to add or remove fields.

### Step 2: sending it with `fetch`

JavaScript has a built-in function called `fetch` that sends a request and waits for the answer. Simplified, the app does this:

```js
const res = await fetch(url);   // send the order and wait for the reply
if (!res.ok) throw new Error(); // the kitchen said "sorry, can't do that"
const data = await res.json();  // turn the reply text into a JavaScript object
```

- **`await`** means "pause here until the answer arrives". The internet takes a moment, and the rest of the page keeps working while we wait.
- **`res.ok`** is `true` when everything went fine. If it's `false` (say the service is down), the app shows a friendly error message instead of breaking.
- **`res.json()`** reads the reply and turns it into an object we can use, like `data.current.temperature_2m`.

### Step 3: what comes back

The forecast API sends back one JSON object. Here's a trimmed example (the real one has more fields, and the numbers will be different when you try it):

```json
{
  "latitude": 27.75,
  "longitude": 85.25,
  "timezone": "Asia/Kathmandu",

  "current_units": { "temperature_2m": "°C", "wind_speed_10m": "km/h", "...": "..." },
  "current": {
    "time": "2026-12-08T14:15",
    "interval": 900,
    "temperature_2m": 18.4,
    "relative_humidity_2m": 52,
    "apparent_temperature": 17.1,
    "is_day": 1,
    "weather_code": 2,
    "wind_speed_10m": 6.5,
    "wind_direction_10m": 250
  },

  "hourly": {
    "time":                      ["2026-12-08T00:00", "2026-12-08T01:00", "..."],
    "temperature_2m":            [8.1, 7.6, "..."],
    "precipitation_probability": [0, 5, "..."],
    "weather_code":              [0, 1, "..."],
    "is_day":                    [0, 0, "..."]
  },

  "daily": {
    "time":               ["2026-12-08", "2026-12-09", "..."],
    "temperature_2m_max": [19.2, 20.1, "..."],
    "temperature_2m_min": [5.3, 6.0, "..."],
    "sunrise":            ["2026-12-08T06:42", "..."],
    "sunset":             ["2026-12-08T17:09", "..."]
  }
}
```

There are three parts to notice:

**1. `current` is simple.** Each value is one number. `data.current.temperature_2m` is the temperature right now, and that's it. (`interval: 900` just means the "current" reading is updated every 900 seconds, which is 15 minutes.)

**2. `hourly` and `daily` are lists that line up.** This trips people up at first. Instead of one object per hour, you get one list per *kind of value*, and they're matched by position:

```
position:          0         1         2
time:          00:00     01:00     02:00
temperature:     8.1       7.6       7.2
rain chance:       0         5        10
```

So to know everything about 1 AM, you take item number `1` from *every* list. That's exactly what the app does: it loops over the positions and reads `hourly.time[i]`, `hourly.temperature_2m[i]` and so on, all with the same `i`. Hourly lists hold 168 items (7 days × 24 hours). Daily lists hold 7.

**3. `weather_code` is a number, not words.** The API says `2`, not "partly cloudy". These are standard **WMO weather codes**, used by weather services worldwide. The `WMO` table near the top of `script.js` translates each code into a description and an icon:

| Code | Meaning | Icon |
| --- | --- | --- |
| 0, 1 | Clear / mainly clear | `clear-day` or `clear-night` |
| 2 | Partly cloudy | `partly-day` or `partly-night` |
| 3 | Overcast | `cloudy` |
| 45, 48 | Fog | `fog` |
| 51–57 | Drizzle | `drizzle` |
| 61–67, 80–82 | Rain and showers | `rain` |
| 71–77, 85–86 | Snow | `snow` |
| 95–99 | Thunderstorm | `storm` |

`is_day` is `1` for daytime and `0` for night, which is how the app knows whether to show a sun or a moon.

A few other things worth knowing:

- **The `_units` parts** (`current_units`, `hourly_units`, `daily_units`) tell you what each number is measured in, such as `"°C"` or `"km/h"`. The app already knows which units it asked for, so it doesn't need to read these, but they're handy when you're exploring the data by hand.

- **The `_2m` and `_10m` endings** mean "measured 2 metres or 10 metres above the ground". That's the standard height for thermometers (2 m) and wind meters (10 m). You can treat them as part of the name.
- **Times are text, like `"2026-12-08T14:00"`.** That's year-month-day, a `T`, then the time. Because we asked for `timezone=auto`, it's already the city's local time.
- **Wind direction is in degrees**, where 0 is north, 90 is east and so on. The API tells you where the wind comes *from*. The app turns that into N, NE, E… and rotates the arrow so it points where the wind is *going*.

### The city search

When you type a city name, the app waits a quarter of a second after you stop typing (so it doesn't send a request on every key press), then asks:

```
https://geocoding-api.open-meteo.com/v1/search?name=Paris&count=6&language=en&format=json
```

It gets back up to 6 matching places:

```json
{
  "results": [
    { "name": "Paris", "admin1": "Île-de-France Region", "country": "France",
      "latitude": 48.85341, "longitude": 2.3488 },
    { "name": "Paris", "admin1": "Texas", "country": "United States",
      "latitude": 33.66094, "longitude": -95.55551 }
  ]
}
```

Each result is joined into a readable label like "Paris, Île-de-France Region, France" for the suggestion list. When you pick one, its `latitude` and `longitude` go into the forecast request from Step 1. A city name becomes coordinates, and the coordinates become weather.

### The location button

1. The browser asks you for permission, then hands the app your latitude and longitude. This uses the browser's built-in `navigator.geolocation`, not an API call.
2. The app sends those coordinates to BigDataCloud to get a name to show, like "Pokhara, Nepal". If that fails, it just says "My location".
3. Then it loads the forecast for those coordinates, exactly as in Step 1.

### Putting it on screen

Once the data arrives, `render()` in `script.js` takes over. It fills each part of the page: the big temperature, the stat cards, the hourly strip and the 7-day list. It also sets the sky background based on the weather code and whether it's day or night.

### What's saved, and what isn't

Your last city and your °C/°F choice are saved in your own browser's `localStorage`, so the app remembers them next time. That's the only thing saved, and it never leaves your computer. Weather data is never stored; it's fetched fresh each time.

## Icons

Each icon is its own SVG file in `icons/`, so you can open, edit or replace one without touching any code.

| File | Used for |
| --- | --- |
| `clear-day.svg`, `clear-night.svg` | Clear sky (sun or moon) |
| `partly-day.svg`, `partly-night.svg` | Partly cloudy |
| `cloudy.svg` | Overcast |
| `fog.svg` | Fog |
| `drizzle.svg` | Drizzle |
| `rain.svg` | Rain and showers |
| `snow.svg` | Snow |
| `storm.svg` | Thunderstorms |
| `wind-arrow.svg` | The wind direction arrow (rotated in code) |
| `locate.svg` | The "use my location" button |



