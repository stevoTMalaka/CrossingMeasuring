// ABOUTME: Tests the DOM-free airspace and traffic logic embedded in crossingmeasuring.html.
// ABOUTME: Reads the logic script out of the HTML file, so the delivered code itself is tested.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'crossingmeasuring.html'), 'utf8');
const source = html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const { AirspaceLogic: L, TrafficLogic: T } = new Function(`${source}\nreturn { AirspaceLogic, TrafficLogic };`)();

const SIZE = { width: 1400, height: 900 };
const ZOOM_PIXEL = { x: 300, y: 200 };
const ZOOM_FACTORS = [0.5, 0.5, 3, 0.7];
const PAN_FROM = { x: 300, y: 200 };
const PAN_TO = { x: 1100, y: 750 };
const PAN_SCALES = [0.02, 0.28333, 1];

function assertNear(actual, expected, tolerance) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);
}

// Reference measurements: AirspaceDescription.docx, second picture.
function assertReference(from, to, miles, degrees) {
  const [a, b] = [L.pointByName(from), L.pointByName(to)];
  assertNear(L.distanceNm(a, b), miles, 1);
  assertNear(L.bearing(a, b), degrees, 1);
  assertNear(L.bearing(b, a), degrees + 180, 1);
}

test('PENDU-ABESI matches the reference', () => assertReference('PENDU', 'ABESI', 142.6, 120));
test('MOKIP-RESIA matches the reference', () => assertReference('MOKIP', 'RESIA', 201.2, 89));
test('IRMAR-LOKTA matches the reference', () => assertReference('IRMAR', 'LOKTA', 225.4, 26));

test('measures one degree of latitude as 60.04 NM', () => {
  assertNear(L.distanceNm(L.project(46.4, 8), L.project(47.4, 8)), 60.04, 0.01);
});

test('holds all points of the map once', () => {
  const kinds = {};
  for (const { kind } of L.points) kinds[kind] = (kinds[kind] ?? 0) + 1;
  assert.deepEqual(kinds, { waypoint: 60, vor: 19, filled: 1, airport: 2 });
  assert.equal(new Set(L.points.map(({ name }) => name)).size, 82);
});

test('uses only known points in the routes', () => {
  assert.equal(L.routes.length, 18);
  assert.ok(L.routes.flat().every((point) => L.points.includes(point)));
});

test('starts with the whole airspace in view', () => {
  const view = L.startView(SIZE);
  assert.equal(view.x, -6.5);
  assert.equal(view.y, -37.5);
  assertNear(view.nmPerPixel, 0.28333, 0.00001);
});

test('shows north up and east to the right', () => {
  const view = { x: 0, y: 0, nmPerPixel: 0.5 };
  assert.deepEqual(L.toScreen(view, SIZE, { x: 10, y: 20 }), { x: 720, y: 410 });
});

test('reads the position back from a pixel', () => {
  const view = { x: 0, y: 0, nmPerPixel: 0.5 };
  assert.deepEqual(L.toPositionNm(view, SIZE, { x: 720, y: 410 }), { x: 10, y: 20 });
});

test('keeps the miles at every zoom level', () => {
  const ends = [L.pointByName('PENDU'), L.pointByName('ABESI')];
  let view = L.startView(SIZE);
  for (const factor of ZOOM_FACTORS) {
    const previousScale = view.nmPerPixel;
    view = L.zoomAt(view, SIZE, ZOOM_PIXEL, factor);
    assertNear(view.nmPerPixel, previousScale * factor, 1e-9);
    const [a, b] = ends.map((end) => L.toPositionNm(view, SIZE, L.toScreen(view, SIZE, end)));
    assertNear(L.distanceNm(a, b), L.distanceNm(...ends), 1e-9);
  }
});

test('keeps the position under the mouse pointer while zooming', () => {
  let view = L.startView(SIZE);
  const before = L.toPositionNm(view, SIZE, ZOOM_PIXEL);
  for (const factor of ZOOM_FACTORS) {
    view = L.zoomAt(view, SIZE, ZOOM_PIXEL, factor);
    const after = L.toPositionNm(view, SIZE, ZOOM_PIXEL);
    assertNear(after.x, before.x, 1e-9);
    assertNear(after.y, before.y, 1e-9);
  }
});

test('limits the zoom', () => {
  const view = L.startView(SIZE);
  assert.equal(L.zoomAt(view, SIZE, ZOOM_PIXEL, 1e-6).nmPerPixel, 0.02);
  assert.equal(L.zoomAt(view, SIZE, ZOOM_PIXEL, 1e6).nmPerPixel, 1);
});

test('moves the map with the pointer', () => {
  const view = { x: 0, y: 0, nmPerPixel: 0.5 };
  assert.deepEqual(L.panBy(view, { x: 300, y: 200 }, { x: 400, y: 250 }), { x: -50, y: 25, nmPerPixel: 0.5 });
});

test('moves the map left and up', () => {
  const view = { x: 0, y: 0, nmPerPixel: 0.5 };
  assert.deepEqual(L.panBy(view, { x: 400, y: 250 }, { x: 300, y: 200 }), { x: 50, y: -25, nmPerPixel: 0.5 });
});

test('leaves the map in place without movement', () => {
  const view = { x: 0, y: 0, nmPerPixel: 0.5 };
  assert.deepEqual(L.panBy(view, { x: 300, y: 200 }, { x: 300, y: 200 }), view);
});

test('keeps the position under the pointer while moving', () => {
  for (const nmPerPixel of PAN_SCALES) {
    const view = { ...L.startView(SIZE), nmPerPixel };
    const before = L.toPositionNm(view, SIZE, PAN_FROM);
    const after = L.toPositionNm(L.panBy(view, PAN_FROM, PAN_TO), SIZE, PAN_TO);
    assertNear(after.x, before.x, 1e-9);
    assertNear(after.y, before.y, 1e-9);
  }
});

test('keeps the miles while moving', () => {
  const ends = [L.pointByName('PENDU'), L.pointByName('ABESI')];
  for (const nmPerPixel of PAN_SCALES) {
    const view = L.panBy({ ...L.startView(SIZE), nmPerPixel }, PAN_FROM, PAN_TO);
    const [a, b] = ends.map((end) => L.toPositionNm(view, SIZE, L.toScreen(view, SIZE, end)));
    assertNear(L.distanceNm(a, b), L.distanceNm(...ends), 1e-9);
  }
});

test('zooms out with the wheel backwards and in with the wheel forwards', () => {
  assertNear(L.zoomFactor(100, 0), 1.1617, 0.0001);
  assertNear(L.zoomFactor(-100, 0), 0.8608, 0.0001);
});

test('handles wheel steps in lines and pages, and limits large steps', () => {
  assertNear(L.zoomFactor(3, 1), 1.16, 0.001);
  assertNear(L.zoomFactor(1, 2), 1.1617, 0.0001);
  assertNear(L.zoomFactor(500, 0), 1.1617, 0.0001);
  assert.equal(L.zoomFactor(0, 0), 1);
});

// Traffic. Expected values: Aircraft_Labels_RBLineEtc.pptx, CLAUDE.md "Calculation Rules" and the plan in issue #1.
const [FIN, AFR] = T.exampleAircraft ?? [];
const CPA_RULES_EXAMPLE = [
  { callsign: 'A', groundspeed: 480, heading: 90, position: { x: -32, y: 0 } },
  { callsign: 'B', groundspeed: 420, heading: 0, position: { x: 0, y: -35 } },
];

// Flies an aircraft independently of the code under test.
function fly({ groundspeed, heading, position }, minutes) {
  const miles = groundspeed / 60 * minutes;
  const radians = heading * Math.PI / 180;
  return { x: position.x + Math.sin(radians) * miles, y: position.y + Math.cos(radians) * miles };
}

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const randomPairs = (count) => {
  const random = seededRandom(1);
  return Array.from({ length: count }, () => T.randomPair(random));
};

test('flies along the heading', () => {
  const position = T.positionAfter(AFR, 3);
  assertNear(position.x, -43.979, 0.001);
  assertNear(position.y, -41.263, 0.001);
});

test('covers 114.75 NM in 15 minutes at 459 knots', () => {
  assertNear(L.distanceNm(AFR.position, T.positionAfter(AFR, 15)), 114.75, 0.001);
});

test('updates the radar every 4 seconds', () => {
  assert.deepEqual([0, 3999, 4000, 11999].map(T.radarSeconds), [0, 0, 4, 8]);
});

test('moves an aircraft by the radar seconds and keeps its data', () => {
  const moved = T.aircraftAt(AFR, 180);
  assertNear(L.distanceNm(moved.position, fly(AFR, 3)), 0, 1e-9);
  assert.deepEqual({ ...moved, position: AFR.position }, AFR);
});

test('leaves three history dots 1.5 NM apart behind the aircraft', () => {
  for (const [aircraft, back] of [[AFR, 147], [FIN, 224]]) {
    const dots = T.historyDots(aircraft);
    assert.equal(dots.length, 3);
    dots.forEach((dot, index) => {
      assertNear(L.distanceNm(aircraft.position, dot), 1.5 * (index + 1), 0.001);
      assertNear(L.bearing(aircraft.position, dot), back, 0.001);
    });
  }
});

test('changes the speed vector by one minute per wheel click', () => {
  assert.equal(T.changeVector(0, -100), 1);
  assert.equal(T.changeVector(3, 100), 2);
  assert.equal(T.changeVector(5, 0), 5);
});

test('limits the speed vector to 0 to 15 minutes', () => {
  assert.equal(T.changeVector(15, -100), 15);
  assert.equal(T.changeVector(0, 100), 0);
});

test('shows groundspeed, callsign and heading in the label', () => {
  assert.deepEqual(T.labelLines(AFR), ['G459', 'AFR145', '327°']);
  assert.deepEqual(T.labelLines(FIN), ['G439', 'FIN608', '044°']);
  assert.equal(T.labelLines({ ...FIN, heading: 0 })[2], '000°');
});

test('goes through seven label positions and back to the first', () => {
  const positions = [0];
  for (let step = 0; step < 7; step++) positions.push(T.nextLabelPosition(positions.at(-1)));
  assert.deepEqual(positions, [0, 1, 2, 3, 4, 5, 6, 0]);
});

test('reads the RB-Line between two aircraft', () => {
  assert.deepEqual(T.rbReading(AFR, FIN), { lines: ['274°/094°', '52.1', '06:48'], side: 'left' });
});

test('takes the RB-Line time from the aircraft at the start', () => {
  assert.deepEqual(T.rbReading(FIN, AFR), { lines: ['094°/274°', '52.1', '07:07'], side: 'right' });
});

test('takes the RB-Line time from the aircraft at the end if the start is a free point', () => {
  const reading = T.rbReading({ position: { x: 0, y: 0 } }, { position: { x: 0, y: 20 }, groundspeed: 480 });
  assert.deepEqual(reading, { lines: ['360°/180°', '20.0', '02:30'], side: 'left' });
});

test('shows no RB-Line time without an aircraft', () => {
  const reading = T.rbReading({ position: { x: 0, y: 0 } }, { position: { x: 0, y: 21.9 } });
  assert.deepEqual(reading.lines, ['360°/180°', '21.9']);
});

test('rounds the RB-Line bearing and shows north as 360', () => {
  const firstLine = (heading) => {
    const start = { groundspeed: 1200, heading, position: { x: 0, y: 0 } };
    return T.rbReading({ position: start.position }, { position: fly(start, 1) }).lines[0];
  };
  assert.equal(firstLine(359.4), '359°/179°');
  assert.equal(firstLine(359.6), '360°/180°');
});

test('reads an RB-Line without length', () => {
  const end = { position: { x: 5, y: 5 } };
  assert.deepEqual(T.rbReading(end, end).lines, ['360°/180°', '0.0']);
});

test('finds the CPA of the example aircraft', () => {
  const { minutes, distance, positions } = T.closestApproach(FIN, AFR);
  assertNear(distance, 2.8075, 0.001);
  assertNear(minutes, 5.5836, 0.001);
  assertNear(L.distanceNm(positions[0], fly(FIN, minutes)), 0, 1e-9);
  assertNear(L.distanceNm(positions[1], fly(AFR, minutes)), 0, 1e-9);
});

test('finds the CPA of the example in the calculation rules', () => {
  const { minutes, distance } = T.closestApproach(...CPA_RULES_EXAMPLE);
  assertNear(distance, 5.268, 0.001);
  assertNear(minutes, 4.434, 0.001);
});

test('shows the CPA distance on the RB-Line when the aircraft reach the CPA', () => {
  const pair = [AFR, FIN].map((aircraft) => T.aircraftAt(aircraft, 336));
  assert.equal(T.rbReading(...pair).lines[1], '2.8');
  assert.equal(T.closestApproach(...pair).distance.toFixed(1), '2.8');
});

test('uses the current positions once the CPA has passed', () => {
  const { minutes, distance } = T.closestApproach(...[FIN, AFR].map((aircraft) => T.aircraftAt(aircraft, 340)));
  assert.equal(minutes, 0);
  assertNear(distance, 2.9124, 0.001);
});

test('uses the current positions for identical velocities', () => {
  const { minutes, distance } = T.closestApproach(FIN, { ...FIN, position: { x: FIN.position.x + 10, y: FIN.position.y } });
  assert.equal(minutes, 0);
  assertNear(distance, 10, 1e-9);
});

test('knows which positions are inside the airspace', () => {
  const inside = (name) => T.isInAirspace(L.pointByName(name));
  assert.deepEqual(['BERSU', 'PELAD', 'SIO', 'LTP'].map(inside), [true, true, false, false]);
});

test('creates random pairs that follow the rules', () => {
  const cross = (u, v) => u.x * v.y - u.y * v.x;
  const difference = (to, from) => ({ x: to.x - from.x, y: to.y - from.y });
  for (const pair of randomPairs(1000)) {
    const [a, b] = pair;
    for (const { callsign, groundspeed, heading } of pair) {
      assert.match(callsign, /^(KLM|SWR|BAW|OAW|EDW|ETH|UAL|DLH)[1-9]\d{2,3}$/);
      assert.ok(Number.isInteger(groundspeed) && groundspeed >= 380 && groundspeed <= 520);
      assert.ok(Number.isInteger(heading) && heading >= 0 && heading <= 359);
    }
    assert.notEqual(a.callsign, b.callsign);
    const turn = Math.abs(a.heading - b.heading);
    const angle = Math.min(turn, 360 - turn);
    assert.ok(angle >= 30 && angle <= 150);

    const { minutes, distance } = T.closestApproach(a, b);
    assert.ok(minutes >= 4 - 1e-9 && minutes <= 8 + 1e-9);
    assert.ok(distance >= 2.5 - 1e-9 && distance <= 18 + 1e-9);

    const [va, vb] = pair.map((aircraft) => difference(fly(aircraft, 1), aircraft.position));
    const gap = difference(b.position, a.position);
    const crossings = [cross(gap, vb) / cross(va, vb), cross(gap, va) / cross(va, vb)];
    pair.forEach((aircraft, index) => {
      assert.ok(crossings[index] > 0);
      const end = Math.max(minutes, crossings[index]) + 1;
      for (let minute = 0; minute < end; minute += 0.1) assert.ok(T.isInAirspace(fly(aircraft, minute)));
      assert.ok(T.isInAirspace(fly(aircraft, end)));
    });
  }
});

test('finds the same CPA as flying both aircraft in small steps', () => {
  for (const [a, b] of randomPairs(100)) {
    let closest = { distance: Infinity };
    for (let step = 0; step <= 10000; step++) {
      const distance = L.distanceNm(fly(a, step / 1000), fly(b, step / 1000));
      if (distance < closest.distance) closest = { distance, minutes: step / 1000 };
    }
    const { minutes, distance } = T.closestApproach(a, b);
    assertNear(distance, closest.distance, 0.001);
    assertNear(minutes, closest.minutes, 0.001);
  }
});
