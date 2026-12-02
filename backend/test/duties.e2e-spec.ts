// Libraries
import request from 'supertest';
import { Types, type Connection } from 'mongoose';

// Test helpers
import { createTestApp, type TestApp } from '@test/setup-app.js';

// The overlap rule, the core of the brief: a unit can't hold two duties whose [start, end) windows
// overlap, and it must hold under concurrent requests, not just on the happy path.

let t: TestApp; // instance A
let t2: TestApp; // instance B: same database, its own connection pool (like a second server)
beforeAll(async () => {
  t = await createTestApp('wawa_test_duties');
  t2 = await createTestApp('wawa_test_duties', { fresh: false });
});
afterAll(async () => {
  await t2.close();
  await t.close();
});
beforeEach(async () => {
  await Promise.all(
    ['routes', 'units', 'duties'].map((c) => t.db.collection(c).deleteMany({})),
  );
});

const api = (app: TestApp = t) => request(app.http);
const at = (hhmm: string, day = 5) =>
  `2026-12-${String(day).padStart(2, '0')}T${hhmm}:00Z`;

async function newRoute(name = 'Ruta') {
  const res = await api()
    .post('/api/routes')
    .send({
      name,
      points: [
        { lat: 0, lng: 0 },
        { lat: 1, lng: 1 },
      ],
    })
    .expect(201);
  return res.body.id as string;
}
async function newUnit(code: string) {
  return (await api().post('/api/units').send({ code }).expect(201)).body
    .id as string;
}
const assign = (
  routeId: string,
  unitId: string,
  start: string,
  end: string,
  app: TestApp = t,
) => api(app).post('/api/duties').send({ routeId, unitId, start, end });
const edit = (
  dutyId: string,
  body: { routeId: string; unitId: string; start: string; end: string },
  app: TestApp = t,
) => api(app).put(`/api/duties/${dutyId}`).send(body);

type Stored = {
  _id: Types.ObjectId;
  unit: Types.ObjectId;
  start: Date;
  end: Date;
  windowId: Types.ObjectId;
};

// The invariants the rule promises, read straight from MongoDB.
async function invariants(db: Connection) {
  const duties = await db.collection<Stored>('duties').find().toArray();
  const units = await db
    .collection<{
      _id: Types.ObjectId;
      busy: { windowId: Types.ObjectId; start: Date; end: Date }[];
    }>('units')
    .find()
    .toArray();

  // 1. No two duties of a unit overlap.
  let overlaps = 0;
  const byUnit = new Map<string, Stored[]>();
  for (const d of duties) {
    const key = d.unit.toString();
    byUnit.set(key, [...(byUnit.get(key) ?? []), d]);
  }
  for (const list of byUnit.values()) {
    list.sort((a, b) => +a.start - +b.start);
    for (let i = 1; i < list.length; i++) {
      if (+list[i].start < +list[i - 1].end) overlaps++;
    }
  }

  // 2. Each duty holds exactly its window on its unit, and no window is left over.
  const windows = new Map<string, { start: Date; end: Date; unit: string }>();
  for (const u of units) {
    for (const w of u.busy) {
      windows.set(w.windowId.toString(), { ...w, unit: u._id.toString() });
    }
  }
  let missingWindows = 0;
  for (const d of duties) {
    const w = windows.get(d.windowId.toString());
    if (
      !w ||
      w.unit !== d.unit.toString() ||
      +w.start !== +d.start ||
      +w.end !== +d.end
    ) {
      missingWindows++;
    }
    windows.delete(d.windowId.toString());
  }
  return {
    duties: duties.length,
    overlaps,
    missingWindows,
    leakedWindows: windows.size,
  };
}

const overlapsWith = (
  a: { start: string | Date; end: string | Date },
  b: { start: string | Date; end: string | Date },
) =>
  +new Date(a.start) < +new Date(b.end) &&
  +new Date(b.start) < +new Date(a.end);

// Small seeded PRNG: random but reproducible runs.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function randomWindow(next: () => number) {
  const startMin = Math.floor(next() * 96) * 15; // a quarter-hour of the day
  const length = 15 + Math.floor(next() * 12) * 15; // 15 min to 3 h
  const base = Date.UTC(2026, 11, 5);
  return {
    start: new Date(base + startMin * 60_000).toISOString(),
    end: new Date(base + (startMin + length) * 60_000).toISOString(),
  };
}

describe('Casos límite contra un duty existente de 10:00 a 12:00 (UTC)', () => {
  it.each([
    ['termina justo cuando empieza el otro', at('08:00'), at('10:00'), 201],
    ['empieza justo cuando termina el otro', at('12:00'), at('14:00'), 201],
    ['se cruza por la izquierda', at('09:00'), at('11:00'), 409],
    ['se cruza por la derecha', at('11:00'), at('13:00'), 409],
    ['queda dentro', at('10:30'), at('11:30'), 409],
    ['lo contiene', at('09:00'), at('13:00'), 409],
    ['es idéntico (duplicado)', at('10:00'), at('12:00'), 409],
    ['se cruza 1 minuto', at('11:59'), at('13:00'), 409],
    ['se cruza 1 milisegundo', '2026-12-05T11:59:59.999Z', at('13:00'), 409],
    [
      'mismo instante en otra zona horaria (-04:00), dentro',
      '2026-12-05T06:30:00-04:00',
      '2026-12-05T07:30:00-04:00',
      409,
    ],
    [
      'otra zona horaria, adyacente',
      '2026-12-05T08:00:00-04:00',
      '2026-12-05T09:00:00-04:00',
      201,
    ],
  ])('%s → %i', async (_, start, end, expected) => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const base = (
      await assign(route, unit, at('10:00'), at('12:00')).expect(201)
    ).body;

    const res = await assign(route, unit, start, end).expect(expected);

    if (expected === 409) {
      expect(res.body).toMatchObject({
        errorCode: 'DUTY_OVERLAP',
        conflict: { dutyId: base.id, start: base.start, end: base.end },
      });
      expect(res.body.message).toBe(
        'La unidad BUS-01 ya tiene un duty que se solapa con ese horario',
      );
    }
    expect(await invariants(t.db)).toMatchObject({
      duties: expected === 201 ? 2 : 1,
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });

  it('el mismo horario en otra unidad sí se permite', async () => {
    const route = await newRoute();
    await assign(
      route,
      await newUnit('BUS-01'),
      at('10:00'),
      at('12:00'),
    ).expect(201);
    await assign(
      route,
      await newUnit('BUS-02'),
      at('10:00'),
      at('12:00'),
    ).expect(201);
  });

  it('la regla es por unidad: en otra ruta, la misma unidad también choca', async () => {
    const unit = await newUnit('BUS-01');
    await assign(
      await newRoute('Norte'),
      unit,
      at('10:00'),
      at('12:00'),
    ).expect(201);
    await assign(await newRoute('Sur'), unit, at('11:00'), at('13:00')).expect(
      409,
    );
  });
});

describe('Validación antes de reservar', () => {
  it.each([
    ['fin igual al inicio (duración cero)', at('10:00'), at('10:00')],
    ['fin anterior al inicio', at('12:00'), at('10:00')],
    ['hora sin zona horaria', '2026-12-05T10:00:00', '2026-12-05T12:00:00'],
    ['fecha imposible', '2026-13-45T10:00:00Z', at('12:00')],
    ['texto en lugar de fecha', 'mañana', at('12:00')],
  ])('400: %s, sin reservar nada', async (_, start, end) => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    await assign(route, unit, start, end).expect(400);
    expect(await invariants(t.db)).toMatchObject({
      duties: 0,
      leakedWindows: 0,
    });
  });

  it('ids inválidos o inyección de operadores: 400', async () => {
    const route = await newRoute();
    await assign(route, 'no-es-un-id', at('10:00'), at('11:00')).expect(400);
    await api()
      .post('/api/duties')
      .send({
        routeId: route,
        unitId: { $ne: null },
        start: at('10:00'),
        end: at('11:00'),
      })
      .expect(400);
  });

  it('ruta o unidad inexistentes: 404, sin dejar horarios reservados', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const ghost = new Types.ObjectId().toString();
    await assign(ghost, unit, at('10:00'), at('11:00')).expect(404);
    await assign(route, ghost, at('10:00'), at('11:00')).expect(404);
    expect(await invariants(t.db)).toMatchObject({
      duties: 0,
      leakedWindows: 0,
    });
  });
});

describe('Editar y eliminar pasan por la misma regla', () => {
  it('mover un duty encima de otro: 409 y nada cambia', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    await assign(route, unit, at('10:00'), at('12:00')).expect(201);
    const other = (
      await assign(route, unit, at('14:00'), at('15:00')).expect(201)
    ).body;

    await edit(other.id, {
      routeId: route,
      unitId: unit,
      start: at('11:00'),
      end: at('15:00'),
    }).expect(409);

    const stored = (await api().get(`/api/duties?unitId=${unit}`).expect(200))
      .body;
    expect(stored.find((d: { id: string }) => d.id === other.id)).toMatchObject(
      {
        start: new Date(at('14:00')).toISOString(),
      },
    );
    expect(await invariants(t.db)).toMatchObject({
      duties: 2,
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });

  it('ampliar un duty sobre su propio horario sí se permite', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const duty = (
      await assign(route, unit, at('10:00'), at('11:00')).expect(201)
    ).body;
    await edit(duty.id, {
      routeId: route,
      unitId: unit,
      start: at('09:30'),
      end: at('11:30'),
    }).expect(200);
    expect(await invariants(t.db)).toMatchObject({
      duties: 1,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });

  it('moverlo a otra unidad ocupada: 409; a una libre: 200 y libera la anterior', async () => {
    const route = await newRoute();
    const a = await newUnit('BUS-01');
    const b = await newUnit('BUS-02');
    const c = await newUnit('BUS-03');
    await assign(route, b, at('10:00'), at('12:00')).expect(201);
    const duty = (await assign(route, a, at('10:00'), at('12:00')).expect(201))
      .body;

    await edit(duty.id, {
      routeId: route,
      unitId: b,
      start: at('10:00'),
      end: at('12:00'),
    }).expect(409);
    await edit(duty.id, {
      routeId: route,
      unitId: c,
      start: at('10:00'),
      end: at('12:00'),
    }).expect(200);
    await assign(route, a, at('10:00'), at('12:00')).expect(201); // a's slot is free again
    expect(await invariants(t.db)).toMatchObject({
      duties: 3,
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });

  it('eliminar un duty libera su horario', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const duty = (
      await assign(route, unit, at('10:00'), at('12:00')).expect(201)
    ).body;
    await api().delete(`/api/duties/${duty.id}`).expect(204);
    await assign(route, unit, at('10:00'), at('12:00')).expect(201);
    expect(await invariants(t.db)).toMatchObject({
      duties: 1,
      leakedWindows: 0,
    });
  });
});

describe('Segunda barrera: índice único en MongoDB', () => {
  it('si la reserva fallara (horarios borrados a mano), un duplicado exacto igual se rechaza', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    await assign(route, unit, at('10:00'), at('12:00')).expect(201);
    // Simulate the first guard being bypassed: wipe the unit's busy windows.
    await t.db
      .collection('units')
      .updateOne({ _id: new Types.ObjectId(unit) }, { $set: { busy: [] } });

    const res = await assign(route, unit, at('10:00'), at('11:00')).expect(409);

    expect(res.body).toMatchObject({
      errorCode: 'DUTY_OVERLAP',
      message: 'La unidad ya tiene un duty que empieza a esa misma hora',
    });
    expect(await t.db.collection('duties').countDocuments()).toBe(1);
    // The window reserved for the refused duty was rolled back.
    const stored = await t.db
      .collection('units')
      .findOne({ _id: new Types.ObjectId(unit) });
    expect(stored?.busy).toEqual([]);
  });
});

describe('Solicitudes simultáneas', () => {
  it('50 solicitudes idénticas a la vez: exactamente 1 se crea, 49 reciben 409', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const results = await Promise.all(
      Array.from({ length: 50 }, () =>
        assign(route, unit, at('10:00'), at('12:00')),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(49);
    expect(await invariants(t.db)).toEqual({
      duties: 1,
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });

  it('30 horarios distintos que se cruzan entre sí: solo 1 gana', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => {
        const start = Date.UTC(2026, 11, 5, 10, i); // 10:00, 10:01, … each lasting 1 h
        return assign(
          route,
          unit,
          new Date(start).toISOString(),
          new Date(start + 3_600_000).toISOString(),
        );
      }),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await invariants(t.db)).toMatchObject({
      duties: 1,
      overlaps: 0,
      leakedWindows: 0,
    });
  });

  it('24 horarios contiguos sin cruce, a la vez: los 24 se crean (sin rechazos falsos)', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const results = await Promise.all(
      Array.from({ length: 24 }, (_, h) =>
        assign(
          route,
          unit,
          at(`${String(h).padStart(2, '0')}:00`),
          new Date(Date.UTC(2026, 11, 5, h + 1)).toISOString(),
        ),
      ),
    );
    expect(results.map((r) => r.status)).toEqual(Array(24).fill(201));
    expect(await invariants(t.db)).toEqual({
      duties: 24,
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });

  it('20 ediciones de duties distintos hacia el mismo horario: solo 1 se aplica', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const duties = [];
    for (let i = 0; i < 20; i++) {
      duties.push(
        (
          await assign(
            route,
            unit,
            at(
              `0${Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, '0')}`,
            ),
            new Date(
              Date.UTC(2026, 11, 5, Math.floor(i / 4), (i % 4) * 15 + 10),
            ).toISOString(),
          ).expect(201)
        ).body,
      );
    }
    const results = await Promise.all(
      duties.map((d) =>
        edit(d.id, {
          routeId: route,
          unitId: unit,
          start: at('15:00'),
          end: at('16:00'),
        }),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await invariants(t.db)).toEqual({
      duties: 20,
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });

  it('dos servidores a la vez (dos instancias, conexiones separadas): 40 solicitudes, 1 se crea', async () => {
    const route = await newRoute();
    const unit = await newUnit('BUS-01');
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        assign(route, unit, at('10:00'), at('12:00'), i % 2 ? t2 : t),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await invariants(t.db)).toEqual({
      duties: 1,
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });
});

describe('Estrés aleatorio (reproducible) en dos servidores', () => {
  it('200 duties al azar en 3 unidades: ninguno se solapa y ningún rechazo es falso', async () => {
    const next = rng(20261205);
    const route = await newRoute();
    const units = [
      await newUnit('BUS-01'),
      await newUnit('BUS-02'),
      await newUnit('BUS-03'),
    ];
    const requests = Array.from({ length: 200 }, () => ({
      unit: units[Math.floor(next() * units.length)],
      ...randomWindow(next),
    }));

    const results = await Promise.all(
      requests.map((r, i) =>
        assign(route, r.unit, r.start, r.end, i % 2 ? t2 : t),
      ),
    );

    expect(results.every((r) => r.status === 201 || r.status === 409)).toBe(
      true,
    );
    const accepted = requests.filter((_, i) => results[i].status === 201);
    const rejected = requests.filter((_, i) => results[i].status === 409);
    // Every rejection really clashed with a duty that was kept.
    for (const r of rejected) {
      expect(
        accepted.some((a) => a.unit === r.unit && overlapsWith(a, r)),
      ).toBe(true);
    }
    expect(await invariants(t.db)).toEqual({
      duties: accepted.length,
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
    expect(accepted.length).toBeGreaterThan(3); // the run did exercise both outcomes
    expect(rejected.length).toBeGreaterThan(3);
  });

  it('150 operaciones mezcladas a la vez (crear, editar, mover de unidad, eliminar): las invariantes se sostienen', async () => {
    const next = rng(42);
    const route = await newRoute();
    const units = [
      await newUnit('BUS-01'),
      await newUnit('BUS-02'),
      await newUnit('BUS-03'),
    ];
    // Some existing duties to edit and delete.
    const existing: string[] = [];
    for (let h = 0; h < 12; h++) {
      const res = await assign(
        route,
        units[h % 3],
        at(`${String(h * 2).padStart(2, '0')}:00`),
        new Date(Date.UTC(2026, 11, 5, h * 2, 45)).toISOString(),
      );
      if (res.status === 201) existing.push(res.body.id);
    }

    const ops = Array.from({ length: 150 }, (_, i) => {
      const app = i % 2 ? t2 : t;
      const roll = next();
      const window = randomWindow(next);
      const unit = units[Math.floor(next() * units.length)];
      const target = existing[Math.floor(next() * existing.length)];
      if (roll < 0.5) return assign(route, unit, window.start, window.end, app);
      if (roll < 0.85)
        return edit(target, { routeId: route, unitId: unit, ...window }, app);
      return api(app).delete(`/api/duties/${target}`);
    });
    const results = await Promise.all(ops);

    // Only expected outcomes: no 500s.
    expect(
      results.every((r) => [200, 201, 204, 404, 409].includes(r.status)),
    ).toBe(true);
    expect(await invariants(t.db)).toMatchObject({
      overlaps: 0,
      missingWindows: 0,
      leakedWindows: 0,
    });
  });
});
