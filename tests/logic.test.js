// ABOUTME: Tests the DOM-free airspace logic embedded in crossingmeasuring.html.
// ABOUTME: Reads the logic script out of the HTML file, so the delivered code itself is tested.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'crossingmeasuring.html'), 'utf8');
const source = html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const L = new Function(`${source}\nreturn AirspaceLogic;`)();

const SIZE = { width: 1400, height: 900 };
const ZOOM_PIXEL = { x: 300, y: 200 };
const ZOOM_FACTORS = [0.5, 0.5, 3, 0.7];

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
