/**
 * Coarse continent outlines for the decorative home-page globe. Stored as
 * [lon, lat] rings and sampled into dots at runtime — intentionally low
 * fidelity, no external geodata or textures are downloaded.
 */
export const LAND_RINGS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // North America + Central America
  [
    [-168, 66], [-160, 71], [-140, 70], [-125, 70], [-110, 68], [-95, 70], [-80, 73], [-62, 66],
    [-55, 52], [-66, 45], [-70, 42], [-75, 35], [-81, 25], [-90, 21], [-88, 16], [-83, 9],
    [-78, 8], [-84, 14], [-97, 16], [-105, 20], [-110, 23], [-117, 32], [-125, 40], [-124, 48],
    [-135, 58], [-152, 60], [-165, 55], [-168, 66],
  ],
  // South America
  [
    [-81, 12], [-70, 12], [-60, 10], [-50, 0], [-35, -5], [-38, -18], [-48, -28], [-58, -38],
    [-65, -55], [-74, -52], [-72, -40], [-70, -20], [-78, -5], [-81, 2], [-81, 12],
  ],
  // Europe
  [
    [-10, 36], [-9, 43], [-2, 49], [4, 54], [8, 58], [10, 64], [20, 70], [30, 70], [42, 67],
    [48, 58], [42, 48], [30, 45], [28, 41], [22, 37], [15, 38], [8, 44], [0, 44], [-6, 40], [-10, 36],
  ],
  // British Isles
  [[-10, 51], [-6, 55], [-3, 58], [0, 53], [-2, 50], [-6, 50], [-10, 51]],
  // Africa
  [
    [-17, 15], [-16, 25], [-8, 34], [10, 37], [24, 32], [33, 31], [36, 22], [43, 12], [51, 11],
    [42, -2], [40, -15], [36, -24], [28, -33], [18, -34], [12, -18], [9, -5], [0, 5], [-8, 4],
    [-13, 9], [-17, 15],
  ],
  // Northern + eastern Asia
  [
    [26, 40], [45, 42], [55, 45], [70, 48], [90, 52], [110, 52], [130, 52], [145, 48], [160, 55],
    [180, 62], [178, 68], [160, 70], [140, 72], [110, 75], [80, 74], [60, 70], [40, 66], [30, 60],
    [28, 50], [26, 40],
  ],
  // Arabian peninsula
  [[35, 30], [48, 30], [56, 24], [54, 16], [44, 13], [38, 20], [35, 30]],
  // Indian subcontinent
  [[68, 24], [72, 20], [75, 8], [80, 6], [88, 22], [92, 26], [88, 27], [80, 30], [74, 34], [68, 24]],
  // South-east Asia
  [[95, 20], [105, 22], [110, 12], [118, 8], [112, -5], [102, -8], [95, 2], [93, 12], [95, 20]],
  // Japan
  [[130, 32], [136, 36], [142, 42], [145, 44], [141, 38], [136, 34], [132, 31], [130, 32]],
  // Indonesia / New Guinea
  [[96, 5], [110, 2], [125, 2], [140, -2], [145, -6], [130, -8], [115, -9], [103, -5], [96, 5]],
  // Australia
  [
    [113, -22], [120, -14], [130, -12], [142, -11], [153, -25], [150, -37], [140, -38], [128, -32],
    [115, -34], [113, -22],
  ],
  // New Zealand
  [[166, -46], [174, -41], [178, -38], [174, -34], [168, -44], [166, -46]],
  // Greenland
  [[-52, 60], [-42, 60], [-18, 70], [-22, 82], [-45, 84], [-62, 80], [-55, 70], [-52, 60]],
  // Madagascar
  [[44, -25], [48, -13], [51, -16], [49, -25], [44, -25]],
];

/** Ray-casting point-in-polygon test on a lon/lat ring. */
export function isOnLand(lon: number, lat: number): boolean {
  for (const ring of LAND_RINGS) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      const intersects = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
      if (intersects) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

/** Convert latitude/longitude (degrees) to a point on a sphere of the given radius. */
export function latLonToVector3(lat: number, lon: number, radius: number): [number, number, number] {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return [
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  ];
}
