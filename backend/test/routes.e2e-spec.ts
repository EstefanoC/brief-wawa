// Testing
import request from 'supertest';

// Libraries
import { Types } from 'mongoose';

// Test helpers
import { createTestApp, type TestApp } from '@test/setup-app.js';

// Brief, task 1: create and edit routes. A route is an ordered list of geographic points,
// each with a latitude, a longitude and an optional name.

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp('wawa_test_routes');
});
afterAll(() => t.close());
beforeEach(async () => {
  await Promise.all(
    ['routes', 'units', 'duties'].map((c) => t.db.collection(c).deleteMany({})),
  );
});

const quitoNorte = {
  name: 'Ruta Norte',
  points: [
    { name: 'Terminal', lat: -0.1, lng: -78.48 },
    { lat: -0.15, lng: -78.49 },
    { name: 'Centro', lat: -0.2, lng: -78.5 },
  ],
};

const api = () => request(t.http);
const create = (body: object) => api().post('/api/routes').send(body);

describe('Crear rutas', () => {
  it('crea una ruta y devuelve los puntos en el mismo orden, con nombre opcional', async () => {
    const res = await create(quitoNorte).expect(201);

    expect(res.body).toMatchObject({
      name: 'Ruta Norte',
      points: quitoNorte.points,
    });
    expect(res.body.id).toMatch(/^[0-9a-f]{24}$/);
    expect(res.body.points[1]).not.toHaveProperty('name');
    expect(Date.parse(res.body.createdAt)).not.toBeNaN();

    const stored = await api().get(`/api/routes/${res.body.id}`).expect(200);
    expect(stored.body).toEqual(res.body);
  });

  it('acepta los límites exactos de latitud y longitud', async () => {
    await create({
      name: 'Bordes',
      points: [
        { lat: -90, lng: -180 },
        { lat: 90, lng: 180 },
      ],
    }).expect(201);
  });

  it('recorta espacios y trata un nombre de punto vacío como sin nombre', async () => {
    const res = await create({
      name: '  Ruta Sur  ',
      points: [
        { name: '   ', lat: 1, lng: 1 },
        { name: ' Plaza ', lat: 2, lng: 2 },
      ],
    }).expect(201);

    expect(res.body.name).toBe('Ruta Sur');
    expect(res.body.points[0]).not.toHaveProperty('name');
    expect(res.body.points[1].name).toBe('Plaza');
  });

  it.each([
    ['sin nombre', { points: quitoNorte.points }],
    ['nombre solo con espacios', { ...quitoNorte, name: '   ' }],
    [
      'nombre de más de 120 caracteres',
      { ...quitoNorte, name: 'x'.repeat(121) },
    ],
    ['un solo punto', { ...quitoNorte, points: [{ lat: 1, lng: 1 }] }],
    ['sin puntos', { ...quitoNorte, points: [] }],
    [
      'más de 100 puntos',
      {
        ...quitoNorte,
        points: Array.from({ length: 101 }, () => ({ lat: 1, lng: 1 })),
      },
    ],
    [
      'latitud fuera de rango',
      {
        ...quitoNorte,
        points: [
          { lat: 90.01, lng: 0 },
          { lat: 0, lng: 0 },
        ],
      },
    ],
    [
      'longitud fuera de rango',
      {
        ...quitoNorte,
        points: [
          { lat: 0, lng: -180.01 },
          { lat: 0, lng: 0 },
        ],
      },
    ],
    [
      'coordenada como texto',
      {
        ...quitoNorte,
        points: [
          { lat: '1', lng: 1 },
          { lat: 0, lng: 0 },
        ],
      },
    ],
    [
      'punto sin longitud',
      { ...quitoNorte, points: [{ lat: 1 }, { lat: 0, lng: 0 }] },
    ],
    [
      'puntos que no son una lista',
      { ...quitoNorte, points: { lat: 1, lng: 1 } },
    ],
    [
      'nombre de punto de más de 120 caracteres',
      {
        ...quitoNorte,
        points: [
          { name: 'x'.repeat(121), lat: 1, lng: 1 },
          { lat: 0, lng: 0 },
        ],
      },
    ],
  ])('rechaza con 400: %s', async (_, body) => {
    await create(body).expect(400);
    expect(await t.db.collection('routes').countDocuments()).toBe(0);
  });

  it('explica el error en español', async () => {
    const res = await create({
      ...quitoNorte,
      points: [{ lat: 1, lng: 1 }],
    }).expect(400);
    expect(res.body.message.join(' ')).toContain(
      'Una ruta necesita al menos 2 puntos',
    );
  });

  it('rechaza un cuerpo que no es JSON válido sin romper el servidor', async () => {
    await api()
      .post('/api/routes')
      .set('content-type', 'application/json')
      .send('{"name":')
      .expect(400);
  });

  it('ignora campos que el cliente no debe controlar (_id, fechas, __proto__)', async () => {
    const forgedId = '64b000000000000000000001';
    const res = await api()
      .post('/api/routes')
      .set('content-type', 'application/json')
      // Written by hand: in an object literal, __proto__ sets the prototype instead of a key.
      .send(
        `{"name":"Ruta Norte","points":${JSON.stringify(quitoNorte.points)},` +
          `"_id":"${forgedId}","createdAt":"2000-01-01T00:00:00.000Z","isAdmin":true,` +
          `"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}`,
      )
      .expect(201);

    expect(res.body.id).not.toBe(forgedId);
    expect(res.body.createdAt.startsWith('2000')).toBe(false);
    const stored = await t.db.collection('routes').findOne({});
    expect(Object.keys(stored ?? {}).sort()).toEqual([
      '_id',
      'createdAt',
      'name',
      'points',
      'updatedAt',
      'version',
    ]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rechaza operadores de MongoDB en lugar de valores (inyección NoSQL)', async () => {
    await create({ ...quitoNorte, name: { $gt: '' } }).expect(400);
    await create({
      ...quitoNorte,
      points: [
        { lat: { $gt: 0 }, lng: 1 },
        { lat: 0, lng: 0 },
      ],
    }).expect(400);
    expect(await t.db.collection('routes').countDocuments()).toBe(0);
  });
});

const edit = (id: string, body: object) =>
  api().put(`/api/routes/${id}`).send(body);

describe('Editar rutas', () => {
  it('reemplaza el nombre y la lista completa de puntos: reordenar, quitar y agregar', async () => {
    const created = (await create(quitoNorte).expect(201)).body;
    expect(created.version).toBe(0);
    const edited = {
      name: 'Ruta Norte (invertida)',
      points: [
        { name: 'Centro', lat: -0.2, lng: -78.5 },
        { name: 'Nueva parada', lat: -0.12, lng: -78.47 },
        { name: 'Terminal', lat: -0.1, lng: -78.48 },
      ],
    };

    const res = await edit(created.id, { ...edited, version: 0 }).expect(200);

    expect(res.body).toMatchObject({ id: created.id, ...edited, version: 1 });
    expect(res.body.createdAt).toBe(created.createdAt);
    const stored = await api().get(`/api/routes/${created.id}`).expect(200);
    expect(stored.body.points).toEqual(edited.points);
  });

  it('cada edición sube la versión', async () => {
    const created = (await create(quitoNorte).expect(201)).body;
    await edit(created.id, { ...quitoNorte, name: 'v1', version: 0 }).expect(
      200,
    );
    const res = await edit(created.id, {
      ...quitoNorte,
      name: 'v2',
      version: 1,
    }).expect(200);
    expect(res.body).toMatchObject({ name: 'v2', version: 2 });
  });

  it('rechaza con 409 ROUTE_CHANGED una edición basada en una versión vieja, sin cambiar nada', async () => {
    const created = (await create(quitoNorte).expect(201)).body;
    const first = await edit(created.id, {
      ...quitoNorte,
      name: 'Guardó primero',
      version: 0,
    }).expect(200);

    const stale = await edit(created.id, {
      ...quitoNorte,
      name: 'Llegó tarde',
      version: 0,
    }).expect(409);

    expect(stale.body.errorCode).toBe('ROUTE_CHANGED');
    expect(stale.body.message).toContain('Otra persona modificó esta ruta');
    const stored = await api().get(`/api/routes/${created.id}`).expect(200);
    expect(stored.body).toEqual(first.body);
  });

  it('exige la versión al editar', async () => {
    const created = (await create(quitoNorte).expect(201)).body;
    await edit(created.id, quitoNorte).expect(400);
    await edit(created.id, { ...quitoNorte, version: -1 }).expect(400);
    await edit(created.id, { ...quitoNorte, version: '0' }).expect(400);
  });

  it('edita rutas guardadas antes de que existiera la versión (cuentan como versión 0)', async () => {
    const { insertedId } = await t.db.collection('routes').insertOne({
      name: 'Ruta antigua',
      points: quitoNorte.points,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const id = insertedId.toString();
    expect(
      (await api().get(`/api/routes/${id}`).expect(200)).body.version,
    ).toBe(0);
    const res = await edit(id, { ...quitoNorte, version: 0 }).expect(200);
    expect(res.body.version).toBe(1);
  });

  it('una edición inválida no cambia nada', async () => {
    const created = (await create(quitoNorte).expect(201)).body;
    await edit(created.id, {
      name: 'X',
      points: [{ lat: 1, lng: 1 }],
      version: 0,
    }).expect(400);
    const stored = await api().get(`/api/routes/${created.id}`).expect(200);
    expect(stored.body).toEqual(created);
  });

  it('404 si la ruta no existe y 400 si el id no es válido', async () => {
    await edit('64b000000000000000000001', {
      ...quitoNorte,
      version: 0,
    }).expect(404);
    await edit('no-es-un-id', { ...quitoNorte, version: 0 }).expect(400);
    await api().get('/api/routes/%7B%22%24ne%22%3A1%7D').expect(400); // {"$ne":1}
  });
});

describe('Listar y eliminar rutas', () => {
  it('lista la ruta más reciente primero', async () => {
    await create({ ...quitoNorte, name: 'Primera' }).expect(201);
    await create({ ...quitoNorte, name: 'Segunda' }).expect(201);
    const res = await api().get('/api/routes').expect(200);
    expect(res.body.map((r: { name: string }) => r.name)).toEqual([
      'Segunda',
      'Primera',
    ]);
  });

  it('elimina una ruta sin duties (204) y luego responde 404', async () => {
    const created = (await create(quitoNorte).expect(201)).body;
    await api().delete(`/api/routes/${created.id}`).expect(204);
    await api().get(`/api/routes/${created.id}`).expect(404);
    await api().delete(`/api/routes/${created.id}`).expect(404);
  });

  it('no elimina una ruta con duties (409 ROUTE_HAS_DUTIES)', async () => {
    const route = (await create(quitoNorte).expect(201)).body;
    const unit = (
      await api().post('/api/units').send({ code: 'BUS-01' }).expect(201)
    ).body;
    await api()
      .post('/api/duties')
      .send({
        routeId: route.id,
        unitId: unit.id,
        start: '2026-12-05T08:00:00Z',
        end: '2026-12-05T10:00:00Z',
      })
      .expect(201);

    const res = await api().delete(`/api/routes/${route.id}`).expect(409);
    expect(res.body.errorCode).toBe('ROUTE_HAS_DUTIES');
    await api().get(`/api/routes/${route.id}`).expect(200);
  });
});

describe('Solicitudes simultáneas', () => {
  it('20 creaciones idénticas al mismo tiempo: todas responden 201 y se guardan 20 rutas distintas', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => create(quitoNorte)),
    );

    expect(results.map((r) => r.status)).toEqual(Array(20).fill(201));
    expect(new Set(results.map((r) => r.body.id)).size).toBe(20);
    expect(await t.db.collection('routes').countDocuments()).toBe(20);
  });

  it('10 personas guardan a la vez la misma versión: una gana, las otras 9 reciben 409 y nada se mezcla', async () => {
    const created = (await create(quitoNorte).expect(201)).body;
    const versions = Array.from({ length: 10 }, (_, i) => ({
      name: `Versión ${i}`,
      points: [
        { name: `A${i}`, lat: i, lng: i },
        { name: `B${i}`, lat: -i, lng: -i },
      ],
      version: 0,
    }));

    const results = await Promise.all(versions.map((v) => edit(created.id, v)));

    const ok = results.filter((r) => r.status === 200);
    expect(ok).toHaveLength(1);
    expect(
      results.filter(
        (r) => r.status === 409 && r.body.errorCode === 'ROUTE_CHANGED',
      ),
    ).toHaveLength(9);
    const stored = (await api().get(`/api/routes/${created.id}`).expect(200))
      .body;
    expect(stored).toEqual(ok[0].body); // the winner's name and points, together, at version 1
    expect(stored.version).toBe(1);
  });

  it('borrar una ruta mientras se le asigna un duty nunca deja duties apuntando a una ruta borrada', async () => {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let orphans = 0;
    for (let i = 0; i < 40; i++) {
      const route = (await create(quitoNorte).expect(201)).body;
      const unit = (
        await api()
          .post('/api/units')
          .send({ code: `RACE-${i}` })
          .expect(201)
      ).body;
      const offset = (i % 8) - 4; // sweep the timing to land inside the check-then-act gap
      await Promise.all([
        sleep(Math.max(offset, 0)).then(() =>
          api().delete(`/api/routes/${route.id}`),
        ),
        sleep(Math.max(-offset, 0)).then(() =>
          api().post('/api/duties').send({
            routeId: route.id,
            unitId: unit.id,
            start: '2026-12-05T08:00:00Z',
            end: '2026-12-05T09:00:00Z',
          }),
        ),
      ]);
      const routeId = new Types.ObjectId(route.id as string);
      const routeExists =
        (await t.db.collection('routes').countDocuments({ _id: routeId })) > 0;
      const duties = await t.db
        .collection('duties')
        .countDocuments({ route: routeId });
      if (!routeExists && duties > 0) orphans++;
    }
    expect(orphans).toBe(0);
  });
});

describe('Seguridad', () => {
  it('no anuncia la tecnología del servidor (sin X-Powered-By)', async () => {
    const res = await api().get('/api/routes').expect(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
