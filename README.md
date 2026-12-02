# Brief WAWA EstefanoC

## Description

- Small MVP software of transport control

## Feedback of Brief

Información relevante:

- Tiempo invertido: **4h**
- Se usó Claude Code como herramienta de IA. Qué le acepté, dónde la corregí y por qué está en [DECISIONS.md](DECISIONS.md).

### Qué construí

Un MVP de planificación de transporte con las cuatro capacidades del núcleo:

- **Rutas:** crear y editar rutas como una lista ordenada de puntos (latitud, longitud y nombre opcional). Los puntos se agregan con un clic en el mapa o escribiendo las coordenadas, y se reordenan con botones ↑/↓.
- **Duties:** asignar, editar y eliminar duties (ruta + unidad + ventana con inicio y fin explícitos). Una unidad no puede tener dos duties que se solapen.
- **Vistas:** lista de rutas y detalle de cada ruta con sus puntos sobre Google Maps, los puntos también como lista en texto y los duties asignados.
- **Persistencia:** MongoDB.

**La regla de solapamiento la decide el servidor.** Cada unidad guarda sus horarios ocupados y un duty se reserva con una sola operación atómica de MongoDB, así que de dos solicitudes simultáneas solo una entra. No necesita transacciones, así que funciona con un MongoDB standalone. Un índice único es una segunda barrera contra duties duplicados. El cliente valida los datos básicos y explica los conflictos que detecta el servidor, marcando en la tabla el duty con el que se choca.

**Pruebas:** 82 pruebas e2e en el backend (casos límite, solicitudes simultáneas, dos servidores a la vez y estrés aleatorio, validadas rompiendo la lógica a propósito) y 49 en el frontend.

**Opcionales del brief que incluí:** visualización de conflictos, documentación de la API con Swagger (`/docs`), pruebas automatizadas e integración con Google Maps, con una validación sin costo que rechaza los clics en el mar.

**Feature por decisión propia:** edición de duties y gestión de unidades (editar y eliminar; si una unidad tiene duties, la API avisa cuántos son antes de eliminarlos).

**Calidad:** lint sin warnings, Prettier y Husky en cada commit, interfaz responsive y accesible con los colores de la marca, e instrucciones para la IA en `CLAUDE.md`.

### Qué dejé fuera y por qué

- **GraphQL y Prisma:** Prisma necesita un replica set y no puede expresar la operación atómica de los duties; GraphQL no aporta nada a vistas simples que REST + Swagger ya cubren.
- **Rutas que siguen las calles:** Routes API de Google cobra por consulta, y el brief define la ruta como una lista ordenada de puntos, así que se dibujan en línea recta.
- **Transacciones:** el MongoDB local es standalone; la integridad se resuelve con operaciones atómicas sobre un solo documento.
- **Autenticación:** el brief no la pide; hoy cualquiera puede crear, editar o eliminar.

### Qué haría distinto con más tiempo

- **Borrado lógico (`deletedAt`):** hoy eliminar una unidad elimina sus duties después de confirmar; con borrado lógico se conservaría el historial.
- **Rutas reales con Google Maps:** recorrido por calles, kilómetros y tiempos estimados, y validar que los puntos estén dentro de un área permitida.
- **Autenticación y límite de solicitudes:** usuarios con permisos para editar, y un límite por cliente (`@nestjs/throttler`) contra tráfico abusivo.
- **Recuperación ante caídas:** si el servidor se cae entre reservar un horario y guardar el duty, ese horario queda bloqueado (nunca permite un solape). Con un replica set usaría transacciones, o una tarea que limpie esas reservas.
- **Historial de horarios:** la lista de horarios ocupados de cada unidad crece sin límite; archivaría los pasados.
- **CI:** los hooks corren lint y build, pero no las pruebas. Agregaría GitHub Actions con las pruebas y pruebas de navegador automatizadas.
- **Interfaz:** reemplazar los `confirm()` nativos del navegador por diálogos propios y accesibles, sumar íconos a rutas y unidades, que el aviso de cambios sin guardar cubra también los enlaces internos, y una zona horaria explícita por operación (hoy se usa la del navegador).

## Repository

- [Github](https://github.com/EstefanoC/brief-wawa)

## Pre-Requirements

- [nodeJs](https://nodejs.org/en)
- [pnpm](https://pnpm.io/)
- [MongoDB Community Server](https://www.mongodb.com/try/download/community)

## Install and configuration

- Steps for install

> All `cd` and `pnpm` commands in this guide are the same on Windows (PowerShell or CMD), macOS and Linux. Run them from the repository root. Only the MongoDB service commands change per system (see "Start MongoDB").

- Repository (commit hooks)

Run once in the repository root. It installs Husky, commitlint, lint-staged and Prettier, and activates the git hooks:

```bash
  pnpm install
```

Every commit then:

1. Checks the message follows [Conventional Commits](https://www.conventionalcommits.org) (`feat: …`, `fix: …`, `docs: …`).
2. Formats the staged files with Prettier.
3. Runs `pnpm lint` (zero warnings allowed) and `pnpm build` in each project the commit touches (`backend/`, `frontend/`).

If any step fails, the commit is stopped.

- Backend

**1. Environment variables (optional)**

The backend works without a `.env` file: by default it uses port `3000` and the local MongoDB at `mongodb://localhost:27017/wawa`. Create `backend/.env` only to change them, copying `backend/.env.example`.

**2. Install project**

Just run to install all dependencies ( test with v25.4.0 Node )

```bash
  cd backend

  pnpm install
```

- Frontend

**1. Google Maps API key (optional, needed to see the map)**

Without it the app works, but the route maps show a notice and the points appear only as a list. To see the maps, copy `frontend/.env.example` to `frontend/.env` and set `VITE_GOOGLE_MAPS_API_KEY`:

- The only API to enable is **Maps JavaScript API**.
- No Google Cloud billing account? Get a free [Maps Demo Key](https://mapsplatform.google.com/maps-demo-key) (sign in with a Google account, no card required; daily limit, not for production).
- `VITE_GOOGLE_MAPS_MAP_ID` is optional: by default it uses `DEMO_MAP_ID`.

**2. Install project**

Just run to install all dependencies ( test with v25.4.0 Node )

```bash
  cd frontend

  pnpm install
```

- Steps for configure

- backend

**1. Start MongoDB**

The backend needs a running MongoDB server (tested with v6.0). A standalone local install is enough: no replica set, Docker or Atlas account required.

> MongoDB Compass is only a visual client: it does **not** include the server. Install the server first; Compass is optional.

- Install [MongoDB Community Server](https://www.mongodb.com/try/download/community). On Windows, keep **"Install MongoDB as a Service"** checked so it starts automatically with the system.
- Check that it is running:

```bash
  # Windows (PowerShell): Status must be "Running"
  Get-Service MongoDB

  # If it is "Stopped", start it from a terminal opened as Administrator
  net start MongoDB

  # macOS (Homebrew)
  brew services start mongodb-community

  # Linux
  sudo systemctl start mongod
```

- The default connection is `mongodb://localhost:27017/wawa` (see `backend/.env.example`). The `wawa` database and its collections are created automatically on first use.
- Optional: connect MongoDB Compass to `mongodb://localhost:27017` to browse the data.

**2. Run Build and dev mode**

With MongoDB running and all dependencies installed, start the development environment:

```bash
  pnpm start:dev
```

- API: <http://localhost:3000/api>
- Swagger (API docs): <http://localhost:3000/docs>

If the console shows `Unable to connect to the database. Retrying (1)...` with `ECONNREFUSED 127.0.0.1:27017`, MongoDB is not running (go back to step 1).

- frontend

**1. Run Build and dev mode**

With all dependencies installed, to development environment first:

```bash
  pnpm run dev
```

## Production

- Backend

With all dependencies installed:

```bash
  pnpm run build
```

Then

```bash
  pnpm run start:prod
```

- Frontend

With all dependencies installed:

```bash
  pnpm run build
```

Then

```bash
  pnpm run preview
```

### Important Routes

```text
/
├── backend/
│ ├──  src/
│ │  ├── common/
│ │  ├── duties/
│ │  ├── routes/
│ │  ├── units/
│ │  └── config.ts
│ └── package.json
├── frontend/
│ ├── src/
│ │  ├── components/
│ │  ├── pages/
│ │  ├── api.ts
│ │  └── config.ts
│ └── package.json
└── CLAUDE.md
└── DECISIONS.md
└── README.md
```

## Tech Stack

- [HTML](https://developer.mozilla.org/es/docs/Web/HTML)
- [CSS](https://developer.mozilla.org/es/docs/Web/CSS)
- [Javascript](https://developer.mozilla.org/es/docs/Web/JavaScript)
- [Typescript](https://www.typescriptlang.org/docs/)
- [React](https://react.dev/)
- [Vite](https://vite.dev/)
- [NestJs](https://docs.nestjs.com/)
- [Swagger](https://swagger.io/)
- [MongoDB](https://www.mongodb.com/products/platform/atlas-database)

## Authors

- [EstefanoC](https://estefanoc.github.io/EstefanoC/)
