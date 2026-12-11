# Abyss (beta)

**Every depth has a frequency.** Abyss is a bass synthesizer whose interface is the ocean floor. Spin the globe, dive anywhere in the sea, and the real seabed becomes the sound: a slice of it is the waveform, a route across it moves the filter and the folds in time with the music, and if you want, it writes the bassline too.

**Live:** https://anishohmyghosh.github.io/abyss/

It runs in the browser with no login and no keys. Headphones or decent speakers help; it is a bass instrument. A sibling of [Geoizer](https://anishohmyghosh.github.io/geoizer/) and [Biophony](https://anishohmyghosh.github.io/biophony/).

## Playing it
- **Keys:** A to K on your keyboard, the on-screen keys, or a MIDI keyboard (Settings). Z and X change octave.
- **Play** runs a bass line; pressing a key while it plays moves its root. Pick **From the seabed** and the route writes the line: steep ground plays, flat ground rests, deeper is lower, snapped to the scale you choose.
- **Sound, Place, Motion** in the header are three separate choices. Lock any of them and press **Explore** to change the rest.
- **On the map:** Pin moves you, Slice and Orbit choose what ground becomes the waveform, Route draws a journey, Drift wanders.
- **Data to sound:** each reading drives exactly one thing. Switch any of them off, drag its amount, or click it to see the source, the raw value and what it does.
- **Perform / Sound tabs:** drag the graphs; the dots on each module hold the less used controls. Terrain at 0 makes Abyss an ordinary synthesizer.

## What is real and what is a choice
- The seafloor is measured data (see below). Nothing is invented to make a place sound more interesting: flat ground stays quiet, and missing readings say "no data".
- Water temperature, salinity and oxygen are long-term averages from an ocean atlas, read at the standard depth nearest above the seabed. They are not live.
- Which reading drives which sound, and how strongly, are musical design choices, not physics. The relief on the map is drawn taller than life; the caption says by how much.

## Data
- **Seafloor, built-in places and the globe:** GEBCO Compilation Group (2020) *GEBCO 2020 Grid* (doi:10.5285/a29c5465-b138-234d-e053-6c86abc040b9), via NOAA CoastWatch ERDDAP.
- **Anywhere else you dive:** NOAA NCEI *DEM Global Mosaic*, fetched when you pick the spot (cached so it plays offline after).
- **Water:** NOAA NCEI *World Ocean Atlas 2023*, annual means, averaged to 2° cells.
- Not for navigation.

## Code
Plain HTML, CSS and scripts, no build step. `python3 tools/serve.py` serves it at http://127.0.0.1:8984.
- `js/places.js` places and region geometry · `js/data.js` loading, features, the mapping list, the terrain wavetable, routes
- `js/engine.js` the Web Audio voice and terrain oscillator · `js/map.js` the seafloor relief (WebGL2) · `js/globe.js` the globe
- `js/app.js` interface, presets, transport and the seabed melody · `tools/bake.mjs` rebuilds the data snapshots in `data/`
- `node test/abyss.test.mjs` checks the original factory presets still match v0.1, tuning, data honesty and the interface (needs Chrome and Playwright)

Built with Claude Code.
