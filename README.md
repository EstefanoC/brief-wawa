# Brief WAWA EstefanoC

## Description

- Small MVP software of transport control

## Feedback of Brief

Información relevante:

- Tiempo invertido: **4h**
- Se uso Claude como herramienta IA

### Explicaré que construí:

Un MVP con un frontend sencillo totalmente responsive y accesible, con 3 páginas base, una donde muestra las rutas, otra donde muestra las unidades y una que muestra las llamadas API con swagger.

Un backend que maneja la lógica correcta de solapación y posible error de los duties y rutas de cada unidad, tiene un test interno para verificar que todo funciona como lo esperado.

Cada pantalla tiene validación del lado del cliente para verificar que la fecha y hora de la unidad no choque con otra ademas de ir de la mano con los colores de la marca y simplificar el UI UX para que cumpla con las tareas básicas.

En el código se puede encontrar buenas practicas usando lint, prettier, husky, test y instrucciones para que la IA entienda el contexto del proyecto y que debe hacer.

### Explicaré que deje afuera y que hubiera hecho con más tiempo:

- Lo ideal es que la API de google maps maneje las rutas, con los Km y tiempos estimados ademas de validar los limites y que las rutas sean validas dentro de un area definida, lo omití por tema de tiempo
- No eliminaria los registros si no que le agregaria un valor booleano como "isDelete" , no lo hice porque no lo vi necesario para la lógica que se iba a evaluar
- Yo usaria otros recursos visuales como iconos en las unidades y rutas para mejorar el UI UX de la interfaz, sin embargo le di prioridad a la lógica de negocio
- Hubiera agregado autenticación por solicitudes para poner un limite y evitar saturación con trafico irreal proviniento de un usuario
- Para mejorar la UI UX del usuario hubiera agregado modales o toast mas intuitivos para enviar mensajes, no lo hice por falta de tiempo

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

**1. remember create .env inside of ./backend/**

use env.example to see all var, most important is MongoDB

**2. Install project**

Just run to install all dependencies ( test with v25.4.0 Node )

```bash
  cd backend

  pnpm install
```

- Frontend

**1. remember create .env inside of ./frontend/**

use env.example to see all var, most important is Google API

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
