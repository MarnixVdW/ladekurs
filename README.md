# Ladekurs

A trip planner for charging electric cars at Tesla Superchargers in Europe. Enter a start, a destination and your car, and Ladekurs works out where to stop, how much to charge and what the trip will cost.

It runs entirely in the browser, with no account, no ads and no build step. The interface is available in **English, French, Dutch and German**.

> This is an unofficial hobby project. It is not affiliated with or endorsed by Tesla. Prices, availability and range are estimates, so check the Tesla app before you rely on them.

## Features

**Planning**
- Plans charging stops from your battery size, consumption, starting charge and reserve
- Shows the total cost and marks fixed and time-of-day tariffs differently on the map
- Lets you add, swap or remove stations, or limit the plan to fixed tariffs
- Lets you set the charge level at each stop and at the destination, and shows how much more or less that costs than the automatic plan
- Compares 25 departure times to find the cheapest one
- Plans round trips, including charging at the destination

**Stations and prices**
- Shows stall versions (V2, V3, V4) for every station, with the number of each at mixed sites and coloured rings on the map. Tick the versions you want in the legend; this applies to the map and the plan
- Shows the street address of each station and leaves temporarily closed stations out of the plan
- Shows sites under construction, approved or planned as an optional map layer
- Lists other fast chargers near each stop if you want it to, useful when your car's navigation doesn't know Superchargers
- Offers 11 currencies. Prices in another currency are also shown converted

**Range and vehicles**
- Takes temperature, wind, hills and your motorway speed into account
- Shows an animated range area on the map for any station, the start or the destination
- Works for Teslas and other brands: enter the 10–80% charging time from the spec sheet and the charging curve is adjusted to match
- Saves your own vehicles with their own consumption, and can learn their real consumption, if you want it to

**On the road**
- Drive view with the next stop in large type, free stalls (where available) and a navigation button
- Optional location in the drive view, once or while driving, to update the remaining distance and all times. You can also type in the remaining kilometres
- Optional reminder to preheat the battery before a charging stop, shown large in the drive view
- Plan B: suggests other stations when the next one is full, with the difference in cost and time
- Sends the route to Google Maps by link or QR code
- On a phone, a floating menu bar jumps between map, planning, driving view and stations. In landscape, the map stays beside the charging plan while you scroll, and you can drag the divider to change its width
- Can be installed on a phone's home screen and still does basic planning offline

## Try it

**On GitHub Pages:** fork the repository, then open *Settings → Pages* and publish the branch and folder that contain `index.html`.

**On your computer:** open a terminal in the folder that contains `index.html` and run:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` by double-clicking does not work, because browsers block the data files.

**On a phone:** open the HTTPS address and choose *Add to Home Screen*.

## Where live availability works

| Country | Free stalls | Notes |
| --- | --- | --- |
| Germany | Yes | Usually recent, but the source has been hours behind at times |
| Belgium | Yes, after setup | See below. New since December 2026, when the source covered 26 sites |
| Elsewhere | No | Each stop links to Google Maps instead |

If the data is more than 30 minutes old, the app says so and leaves it out of the plan.

<details>
<summary>Setting up Belgium</summary>

A GitHub Action runs `belgien.mjs` about every 10 minutes and stores the result in a branch called `live`. It needs a workflow file at `.github/workflows/belgien.yml`. Start it once under *Actions → Belgien → Run workflow*. The step *Freie Säulen holen* shows whether the source reports free stalls.

This only works on a `github.io` address. GitHub may run scheduled jobs late, and it pauses them after 60 days without activity in the repository.

</details>

## Data sources

| Data | Source |
| --- | --- |
| Availability in Germany | [OCPDB, MobiData BW](https://github.com/binary-butterfly/ocpdb) |
| Availability in Belgium | [Tesla on transportdata.be](https://transportdata.be/dataset/tesla-api) |
| Prices and tariff times | [Niek/tesla-superchargers](https://github.com/Niek/tesla-superchargers) |
| Stall versions, addresses, closures, upcoming sites | [supercharge.info](https://supercharge.info/), a community project. A snapshot is included and refreshed at most every 3 days |
| Routes | [OSRM](https://project-osrm.org/) demo server |
| Addresses | [Photon](https://photon.komoot.io/), with swisstopo and Nominatim as backup |
| Other fast chargers | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, via [Overpass API](https://overpass-api.de/) |
| Map | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors |
| Weather | [Open-Meteo](https://open-meteo.com/) |
| Elevation | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) ([credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)), with [OpenZenith](https://openzenith.org/) and Open-Meteo as backup |
| Exchange rates | [Frankfurter](https://frankfurter.dev/) |
| Built-in towns | [GeoNames](https://www.geonames.org/) |
| Built-in road network and land outlines | [Natural Earth](https://www.naturalearthdata.com/) |

These are free services with fair-use limits, and Open-Meteo is free for non-commercial use only. For a busy or commercial site, use your own or paid services. The addresses are at the top of `sources.js` and `terrain.js`; the map tiles are set in `app.js`.

## Privacy

- There is no tracking, and the project has no server that collects data.
- Settings, vehicles and the current trip are stored only in your browser. Elevation profiles are kept for the last 20 route sections and deleted 14 days after their last use.
- As a starting point, your location is used only when you press the button. The app asks every time and does not save it. To calculate the route, it is sent to the routing, elevation and weather services.
- To plan a trip, the app sends the necessary details to the services above: addresses you search for, and coordinates for routes and weather. For elevation it usually loads only map tiles about 50 km wide. The map service sees which area you view.

## Good to know

- Only Superchargers open to **all car brands** are included: about 1,650 in Europe. Tesla-only sites are missing.
- The price list is an unofficial snapshot that is updated irregularly. You can correct a price yourself in the app.
- Traffic, roadworks, tolls and idle fees are not included.
- Charging times are based on typical charging curves. They assume a warm battery; charging in cold weather can take longer.
- Location in the drive view is off by default and asked for again on every trip. It's compared with the route on your device, never stored and never sent. It only works while the page is visible and the phone is unlocked.
- The preheating reminder is an estimate based on temperature, time and battery level. It only appears while the page is open, and you turn on preheating in the car yourself. The extra energy isn't included in the plan.
- Other fast chargers come from OpenStreetMap through the public Overpass API. They're loaded only when you start the drive view or tap the button. Some stations or power ratings may be missing. If many people use your copy, set up your own Overpass server.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | Page and styles |
| `app.js` | Interface, map and drive view |
| `planner.js` | Route, consumption, charging and cost calculations |
| `lang.js` | English, French and Dutch texts, one row per sentence |
| `terrain.js` | Reads elevation from terrain tiles |
| `sources.js` | Fetches data from the services above |
| `belgien.mjs` | Fetches Belgian availability in the GitHub Action |
| `sw.js` | Offline support |
| `qrcode.js`, `leaflet/` | Included libraries |
| `app.webmanifest`, `icon.png` | Name and icon for the home screen |
| `data/` | Built-in stations, towns and road network |

The app is plain JavaScript. It includes [Leaflet](https://leafletjs.com/) (BSD-2-Clause) for the map and [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) for QR codes.

## Contributing

For a better translation, edit the matching row in `lang.js`. The German sentence on the left is the key, so leave it as it is.

Bug reports and corrections are welcome as GitHub issues. Please include your browser and the version shown under the title, and leave out private addresses.
