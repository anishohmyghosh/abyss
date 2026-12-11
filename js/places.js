/* Abyss places: the curated seafloor regions and the geometry every grid shares. Also read by tools/bake.mjs. */
(function () {
  const AB = (window.AB = window.AB || {});
  AB.GW = 384; AB.GH = 256;                                   // every region is this many samples, 3:2
  AB.WOA_LEVELS = [0, 50, 100, 200, 400, 700, 1000, 1500, 2000, 3000, 4000, 5500];   // World Ocean Atlas standard depths kept in the snapshot, m
  // region box: km wide, 2/3 as tall, true proportions at its centre latitude
  AB.box = (lat, lon, km) => {
    const dy = km * 2 / 3 / 111.32 / 2, dx = km / (111.32 * Math.cos(lat * Math.PI / 180)) / 2;
    return { n: lat + dy, s: lat - dy, w: lon - dx, e: lon + dx };
  };
  // pin: where you land, as [lat, lon] or the deepest / shallowest point of the grid
  AB.PLACES = [
    { id: 'mariana', name: 'Mariana Trench', sea: 'Western Pacific', lat: 11.75, lon: 142.4, km: 340, pin: 'deep' },
    { id: 'kermadec', name: 'Kermadec Trench', sea: 'South Pacific', lat: -29.2, lon: -177.0, km: 260, pin: 'deep' },
    { id: 'midatlantic', name: 'Mid-Atlantic Ridge', sea: 'North Atlantic', lat: 37.28, lon: -32.3, km: 200, pin: 'high' },
    { id: 'monterey', name: 'Monterey Canyon', sea: 'California margin', lat: 36.55, lon: -122.35, km: 130, pin: [36.74, -122.02] },
    { id: 'hawaii', name: 'Kamaʻehuakanaloa', sea: 'Hawaiʻi seamount', lat: 18.85, lon: -155.2, km: 130, pin: [18.92, -155.27] },
    { id: 'axial', name: 'Axial Seamount', sea: 'Juan de Fuca Ridge', lat: 45.95, lon: -130.0, km: 130, pin: [45.95, -130.0] },
    { id: 'bahama', name: 'Tongue of the Ocean', sea: 'Bahamas', lat: 24.4, lon: -77.4, km: 220, pin: [24.6, -77.5] },
    { id: 'redsea', name: 'Atlantis II Deep', sea: 'Red Sea', lat: 21.35, lon: 38.08, km: 130, pin: [21.35, 38.07] },
    { id: 'molloy', name: 'Molloy Deep', sea: 'Fram Strait, Arctic', lat: 79.13, lon: 2.8, km: 180, pin: 'deep' },
    { id: 'sargasso', name: 'Sargasso Sea', sea: 'North Atlantic', lat: 28.5, lon: -64.5, km: 300, pin: [28.5, -64.5] }
  ];
})();
