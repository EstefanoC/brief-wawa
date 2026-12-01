// NestJS
import { getModelToken } from '@nestjs/mongoose';

// Testing
import request from 'supertest';

// Libraries
import { type Model, Types } from 'mongoose';

// Duties
import { Duty } from '@duties/duty.schema.js';

// Test helpers
import { createTestApp, type TestApp } from '@test/setup-app.js';

// Units (vehicles): create, list, edit and delete. Deleting a unit with duties first answers with
// a warning; with cascade=true it deletes the unit and its duties. Editing a unit never touches
// its schedule (the overlap rule keeps working).

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp('wawa_test_units');
});
afterAll(() => t.close());
beforeEach(async () => {
  await Promise.all(
    ['routes', 'units', 'duties'].map((c) => t.db.collection(c).deleteMany({})),
  );
});

const api = () => request(t.http);
const createUnit = (body: object) => api().post('/api/units').send(body);
const editUnit = (id: string, body: object) =>
  api().put(`/api/units/${id}`).send(body);
const route = {
  name: 'Ruta',
  points: [
    { lat: 0, lng: 0 },
    { lat: 1, lng: 1 },
  ],
};
const assign = (routeId: string, unitId: string, start: string, end: string) =>
  api().post('/api/duties').send({ routeId, unitId, start, end });

describe('Crear y listar unidades', () => {
  it('crea una unidad con el código en mayúsculas y versión 0', async () => {
    const res = await createUnit({ code: 'bus-01', name: 'Bus 40' }).expect(
      201,
    );
    expect(res.body).toMatchObject({
      code: 'BUS-01',
      name: 'Bus 40',
      version: 0,
    });
    expect(res.body).not.toHaveProperty('busy');
  });

  it('lista por código y nunca expone los horarios ocupados', async () => {
    await createUnit({ code: 'VAN-02' }).expect(201);
    await createUnit({ code: 'BUS-01' }).expect(201);
    const res = await api().get('/api/units').expect(200);
    expect(res.body.map((u: { code: string }) => u.code)).toEqual([
      'BUS-01',
      'VAN-02',
    ]);
    expect(res.body[0]).not.toHaveProperty('busy');
  });
});

describe('Editar unidades', () => {
  it('cambia código y descripción y sube la versión', async () => {
    const unit = (await createUnit({ code: 'BUS-01', name: 'Bus' }).expect(201))
      .body;
    const res = await editUnit(unit.id, {
      code: 'bus-02',
      name: 'Bus grande',
      version: 0,
    }).expect(200);
    expect(res.body).toEqual({
      id: unit.id,
      code: 'BUS-02',
      name: 'Bus grande',
      version: 1,
    });
  });

  it('sin descripción, la quita', async () => {
    const unit = (await createUnit({ code: 'BUS-01', name: 'Bus' }).expect(201))
      .body;
    const res = await editUnit(unit.id, { code: 'BUS-01', version: 0 }).expect(
      200,
    );
    expect(res.body).not.toHaveProperty('name');
  });

  it('rechaza con 409 DUPLICATE_KEY un código que ya usa otra unidad, sin cambiar nada', async () => {
    await createUnit({ code: 'BUS-01' }).expect(201);
    const other = (await createUnit({ code: 'BUS-02' }).expect(201)).body;
    const res = await editUnit(other.id, { code: 'bus-01', version: 0 }).expect(
      409,
    );
    expect(res.body.errorCode).toBe('DUPLICATE_KEY');
    const stored = await t.db
      .collection('units')
      .findOne({ _id: new Types.ObjectId(other.id as string) });
    expect(stored).toMatchObject({ code: 'BUS-02' });
  });

  it('rechaza con 409 UNIT_CHANGED una edición basada en una versión vieja', async () => {
    const unit = (await createUnit({ code: 'BUS-01' }).expect(201)).body;
    await editUnit(unit.id, { code: 'BUS-A', version: 0 }).expect(200);
    const stale = await editUnit(unit.id, { code: 'BUS-B', version: 0 }).expect(
      409,
    );
    expect(stale.body.errorCode).toBe('UNIT_CHANGED');
  });

  it('valida el cuerpo y el id', async () => {
    const unit = (await createUnit({ code: 'BUS-01' }).expect(201)).body;
    await editUnit(unit.id, { code: 'BUS-01' }).expect(400); // no version
    await editUnit(unit.id, { code: 'x', version: 0 }).expect(400); // too short
    await editUnit(unit.id, { code: { $ne: 1 }, version: 0 }).expect(400);
    await editUnit('no-es-un-id', { code: 'BUS-01', version: 0 }).expect(400);
    await editUnit('64b000000000000000000001', {
      code: 'BUS-09',
      version: 0,
    }).expect(404);
  });

  it('edita unidades guardadas antes de que existiera la versión (cuentan como versión 0)', async () => {
    const { insertedId } = await t.db
      .collection('units')
      .insertOne({ code: 'OLD-01', busy: [] });
    const res = await editUnit(insertedId.toString(), {
      code: 'OLD-02',
      version: 0,
    }).expect(200);
    expect(res.body.version).toBe(1);
  });

  it('editar la unidad no toca sus horarios: la regla de solapamiento sigue funcionando', async () => {
    const r = (await api().post('/api/routes').send(route).expect(201)).body;
    const unit = (await createUnit({ code: 'BUS-01' }).expect(201)).body;
    await assign(
      r.id,
      unit.id,
      '2026-12-05T08:00:00Z',
      '2026-12-05T10:00:00Z',
    ).expect(201);

    await editUnit(unit.id, {
      code: 'BUS-99',
      name: 'Renombrada',
      version: 0,
    }).expect(200);

    const overlap = await assign(
      r.id,
      unit.id,
      '2026-12-05T09:00:00Z',
      '2026-12-05T11:00:00Z',
    ).expect(409);
    expect(overlap.body.message).toContain('BUS-99');
    const duties = (
      await api().get(`/api/duties?unitId=${unit.id}`).expect(200)
    ).body;
    expect(duties).toHaveLength(1);
    expect(duties[0].unit).toMatchObject({ code: 'BUS-99', version: 1 });
  });
});

describe('Eliminar unidades', () => {
  it('elimina una unidad sin duties (204) y luego responde 404', async () => {
    const unit = (await createUnit({ code: 'BUS-01' }).expect(201)).body;
    await api().delete(`/api/units/${unit.id}`).expect(204);
    await api().delete(`/api/units/${unit.id}`).expect(404);
    await editUnit(unit.id, { code: 'BUS-01', version: 0 }).expect(404);
  });

  it('no elimina una unidad con duties (409 UNIT_HAS_DUTIES); sí después de quitarlos', async () => {
    const r = (await api().post('/api/routes').send(route).expect(201)).body;
    const unit = (await createUnit({ code: 'BUS-01' }).expect(201)).body;
    const duty = (
      await assign(
        r.id,
        unit.id,
        '2026-12-05T08:00:00Z',
        '2026-12-05T10:00:00Z',
      ).expect(201)
    ).body;

    const res = await api().delete(`/api/units/${unit.id}`).expect(409);
    expect(res.body).toMatchObject({ errorCode: 'UNIT_HAS_DUTIES', duties: 1 });
    expect(res.body.message).toBe(
      'La unidad BUS-01 tiene 1 duty asignado. Si la eliminas, ese duty se eliminará y sus horarios quedarán libres',
    );
    const kept = await api().get(`/api/duties?unitId=${unit.id}`).expect(200);
    expect(kept.body).toHaveLength(1); // nothing was deleted

    await api().delete(`/api/duties/${duty.id}`).expect(204);
    await api().delete(`/api/units/${unit.id}`).expect(204);
  });

  it('con cascade=true (el usuario confirmó) elimina la unidad y sus duties; la ruta los pierde', async () => {
    const r = (await api().post('/api/routes').send(route).expect(201)).body;
    const unit = (await createUnit({ code: 'BUS-01' }).expect(201)).body;
    const other = (await createUnit({ code: 'BUS-02' }).expect(201)).body;
    for (const [s, e] of [
      ['08', '09'],
      ['10', '11'],
    ]) {
      await assign(
        r.id,
        unit.id,
        `2026-12-05T${s}:00:00Z`,
        `2026-12-05T${e}:00:00Z`,
      ).expect(201);
    }
    await assign(
      r.id,
      other.id,
      '2026-12-05T08:00:00Z',
      '2026-12-05T09:00:00Z',
    ).expect(201);

    const warning = await api().delete(`/api/units/${unit.id}`).expect(409);
    expect(warning.body.duties).toBe(2);
    expect(warning.body.message).toContain('tiene 2 duties asignados');
    expect(warning.body.message).toContain('esos duties se eliminarán');

    await api().delete(`/api/units/${unit.id}?cascade=true`).expect(204);

    await api().delete(`/api/units/${unit.id}`).expect(404);
    const left = (await api().get(`/api/duties?routeId=${r.id}`).expect(200))
      .body;
    expect(left).toHaveLength(1); // only the other unit's duty
    expect(left[0].unit.code).toBe('BUS-02');
    // The route itself can now be deleted only if it has no duties: it still has BUS-02's.
    await api().delete(`/api/routes/${r.id}`).expect(409);
  });

  it('cascade=false se comporta como sin cascade, y un valor inválido es 400', async () => {
    const unit = (await createUnit({ code: 'BUS-01' }).expect(201)).body;
    await api().delete(`/api/units/${unit.id}?cascade=si`).expect(400);
    await api().delete(`/api/units/${unit.id}?cascade=false`).expect(204);
  });
});

describe('Solicitudes simultáneas', () => {
  it('10 personas editan a la vez la misma versión: una gana y las otras 9 reciben UNIT_CHANGED', async () => {
    const unit = (await createUnit({ code: 'BUS-01' }).expect(201)).body;
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        editUnit(unit.id, { code: `BUS-${10 + i}`, version: 0 }),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(
      results.filter(
        (r) => r.status === 409 && r.body.errorCode === 'UNIT_CHANGED',
      ),
    ).toHaveLength(9);
  });

  it('borrar una unidad mientras se le asigna un duty nunca deja duties sin unidad', async () => {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const r = (await api().post('/api/routes').send(route).expect(201)).body;
    let orphans = 0;
    let deletedWithDuty = 0;
    for (let i = 0; i < 40; i++) {
      const unit = (await createUnit({ code: `RACE-${i}` }).expect(201)).body;
      const offset = (i % 8) - 4; // sweep the timing across the window
      const [del, duty] = await Promise.all([
        sleep(Math.max(offset, 0)).then(() =>
          api().delete(`/api/units/${unit.id}`),
        ),
        sleep(Math.max(-offset, 0)).then(() =>
          assign(r.id, unit.id, '2026-12-05T08:00:00Z', '2026-12-05T09:00:00Z'),
        ),
      ]);
      if (del.status === 204 && duty.status === 201) deletedWithDuty++;
      const unitId = new Types.ObjectId(unit.id as string);
      const unitExists =
        (await t.db.collection('units').countDocuments({ _id: unitId })) > 0;
      const duties = await t.db
        .collection('duties')
        .countDocuments({ unit: unitId });
      if (!unitExists && duties > 0) orphans++;
    }
    expect(deletedWithDuty).toBe(0);
    expect(orphans).toBe(0);
  });

  it('orden forzado: un duty que se guarda después de borrar su unidad en cascada se deshace solo', async () => {
    const r = (await api().post('/api/routes').send(route).expect(201)).body;
    const unit = (await createUnit({ code: 'LATE-01' }).expect(201)).body;

    // Hold the duty's save until the cascade delete has finished: the worst possible order.
    const dutyModel = t.app.get<Model<Duty>>(getModelToken(Duty.name));
    const realCreate = dutyModel.create.bind(dutyModel);
    let releaseSave!: () => void;
    const saveGate = new Promise<void>((resolve) => (releaseSave = resolve));
    const spy = vi
      .spyOn(dutyModel, 'create')
      .mockImplementationOnce(
        async (...args: Parameters<typeof realCreate>) => {
          await saveGate;
          return realCreate(...args);
        },
      );
    try {
      const assigning = assign(
        r.id,
        unit.id,
        '2026-12-05T08:00:00Z',
        '2026-12-05T09:00:00Z',
      );
      const pending = assigning.then((res) => res); // starts the request
      await new Promise((resolve) => setTimeout(resolve, 50)); // its window is reserved by now

      await api().delete(`/api/units/${unit.id}?cascade=true`).expect(204);
      releaseSave(); // only now is the duty written

      const res = await pending;
      expect(res.status).toBe(404);
      expect(res.body.message).toBe('La unidad no existe');
      const unitId = new Types.ObjectId(unit.id as string);
      expect(
        await t.db.collection('duties').countDocuments({ unit: unitId }),
      ).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('borrar en cascada mientras se asigna un duty nunca deja duties sin unidad', async () => {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const r = (await api().post('/api/routes').send(route).expect(201)).body;
    let orphans = 0;
    for (let i = 0; i < 40; i++) {
      const unit = (await createUnit({ code: `CASC-${i}` }).expect(201)).body;
      // An existing duty, so the cascade has something to delete.
      await assign(
        r.id,
        unit.id,
        '2026-12-05T01:00:00Z',
        '2026-12-05T02:00:00Z',
      ).expect(201);
      const offset = (i % 8) - 4;
      await Promise.all([
        sleep(Math.max(offset, 0)).then(() =>
          api().delete(`/api/units/${unit.id}?cascade=true`),
        ),
        sleep(Math.max(-offset, 0)).then(() =>
          assign(r.id, unit.id, '2026-12-05T08:00:00Z', '2026-12-05T09:00:00Z'),
        ),
      ]);
      const unitId = new Types.ObjectId(unit.id as string);
      const unitExists =
        (await t.db.collection('units').countDocuments({ _id: unitId })) > 0;
      const duties = await t.db
        .collection('duties')
        .countDocuments({ unit: unitId });
      if (!unitExists && duties > 0) orphans++;
    }
    expect(orphans).toBe(0);
  });
});
