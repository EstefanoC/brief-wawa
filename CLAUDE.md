# WAWA brief — reglas del proyecto

MVP de planificación de transporte para una prueba técnica.

## Reglas

- **`Brief_Prueba_Tecnica.pdf` es la regla principal.** Toda tarea y toda decisión se contrasta con él. Si una tarea entra en conflicto con lo que pide el brief o se sale de lo explícito, avisa antes de hacerla.
- **Prioridad:** primero el núcleo obligatorio (rutas, duties con la regla de no-solapamiento, vistas de lista y detalle con mapa, persistencia). Lo opcional va después, salvo Swagger, que se mantiene siempre.
- **Simplicidad:** nada de infraestructura ni capas que el brief no pida (sin Docker, sin GraphQL, sin Prisma). Las mínimas dependencias necesarias.
- **pnpm siempre**, en `backend/` y en `frontend/`: `pnpm install`, `pnpm add`, `pnpm <script>`, `pnpm dlx` en lugar de `npx`. Nunca npm ni yarn, ni sus lockfiles (`package-lock.json`, `yarn.lock`). pnpm solo deja usar lo declarado en `package.json`: si algo falla por un paquete que no se encuentra, decláralo en lugar de importarlo de forma indirecta. Los scripts de instalación de dependencias están bloqueados salvo los permitidos en `allowBuilds` (`pnpm-workspace.yaml`).
- **Mapa sin costo:** solo Maps JavaScript API (mapa, marcadores y línea recta). Ninguna API de Google que cobre por solicitud (Routes, Roads, Geocoding, Places). Las comprobaciones se hacen sin red: por ejemplo, el clic en el mar se detecta con `frontend/src/land.ts` y los datos de Natural Earth (`frontend/public/data/land.json`, generado por `frontend/scripts/build-land.mjs`).
- **Commits:** mensajes con Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`…), validados por commitlint. El hook `pre-commit` (Husky, en la raíz) aplica Prettier a los archivos en el commit y, en cada proyecto que el commit toca, corre `pnpm lint` (cero warnings) y `pnpm build`. Nunca usar `--no-verify`: si un hook falla, se corrige la causa. El `package.json` de la raíz solo tiene estas herramientas; las apps siguen en `backend/` y `frontend/`.
- **Tipos globales:** los tipos e interfaces que se usan en más de un archivo van en `src/types/global.d.ts` (backend y frontend) y se usan sin `import`. Ese archivo no lleva `import`/`export` arriba del todo, porque si los tiene sus tipos dejan de ser globales. En el backend se derivan del esquema Zod con `Infer<typeof import('…').schema>`, nunca se reescriben a mano. Los tipos privados de un solo archivo (props de un componente, tipos auxiliares) se quedan en ese archivo. Las clases (`ApiError`, los esquemas de Mongoose) son valores y se importan normalmente.
- **Imports:** nunca rutas relativas (`./`, `../`): siempre alias, en el frontend y en el backend.
  - Frontend: `@/` (raíz de `src`), `@components/`, `@pages/` y `@utils/`.
  - Backend: `@/` (raíz de `src`), `@common/`, `@routes/`, `@units/`, `@duties/` y `@test/`.
  - Los alias se definen en `paths` del `tsconfig` (en el frontend, `tsconfig.app.json`). Una carpeta nueva lleva su propio alias.
  - Los imports van agrupados por origen, con un comentario por grupo. Orden de los grupos en el frontend: `// Node`, `// React`, `// Testing`, `// Libraries`, `// API`, `// Components`, `// Pages`, `// Hook`, `// Utils`, `// Config`, `// Styles`. En el backend: `// Setup`, `// Node`, `// NestJS`, `// Testing`, `// Libraries`, `// App`, `// Common`, `// Duties`, `// Routes`, `// Units`, `// Test helpers`.
  - Dentro de cada grupo, de la línea más corta a la más larga.
  - Ejemplo:

    ```ts
    // React
    import { Link, useNavigate } from "react-router";
    import { useCallback, useEffect, useState } from "react";

    // Components
    import { Icon } from "@components/Icon";
    import { RouteMap } from "@components/RouteMap";
    ```

- **Comentarios:** solo `//`, nunca `/** */`. En inglés, breves y puntuales: explican el porqué, no lo que el código ya dice. En las reglas de integridad (solapamiento, versiones, borrados) se conserva siempre el motivo.
- **Dónde va cada cosa (frontend):** la lógica pura (validar, convertir, formatear) va en `src/utils/` con su `*.spec.ts`; los bloques de interfaz reutilizables o grandes van en `src/components/`; las páginas (`src/pages/`) solo arman la pantalla y manejan su estado. En el backend, la lógica compartida entre módulos va en `src/common/` (por ejemplo, `versioning.ts`).
- **`DECISIONS.md`:** pide permiso antes de modificarlo. Solo decisiones importantes del proyecto, cada una en una línea: qué propuso o hizo la IA, qué decidí yo y por qué. Por ejemplo: «La IA usa npm, pero decidí usar pnpm por seguridad y mejor manejo de paquetes.» Sin detalles de implementación.

## Stack

TypeScript · NestJS + Mongoose (`backend/`) · React + Vite (`frontend/`) · MongoDB local standalone · Google Maps (`@vis.gl/react-google-maps`).

- Backend: `pnpm start:dev` (API en `http://localhost:3000/api`, Swagger en `/docs`).
- Frontend: `pnpm dev` (`http://localhost:5173`; el proxy de Vite envía `/api` y `/docs` al backend). La API key de Google Maps va en `frontend/.env` (ver `.env.example`), nunca en el código.

## Regla de solapamiento (núcleo)

Sin transacciones: el MongoDB local no es replica set. Cada `Unit` guarda sus ventanas ocupadas (`busy`). Para reservar una ventana se hace **un único `updateOne` condicional** que agrega la ventana solo si no se solapa con ninguna existente. Editar un duty pasa por la misma reserva (ignorando la ventana del propio duty) y solo confirma si el duty conserva la ventana que tenía al empezar (`windowId`). No reemplazar esto por "leer, comprobar y luego escribir": eso deja una ventana entre la lectura y la escritura en la que dos solicitudes simultáneas pasan las dos.

Segunda barrera, independiente: índice único `{ start, unit }` en duties (`unique_unit_start`). Dos duties de una unidad que empiezan a la misma hora siempre se solapan, así que MongoDB bloquea el duplicado exacto aunque la reserva fallara; responde 409 `DUTY_OVERLAP`. La regla completa está cubierta por `backend/test/duties.e2e-spec.ts`: casos límite, dos instancias del servidor, estrés aleatorio con invariantes y pruebas validadas rompiendo la lógica a propósito.

Otras dos reglas del mismo tipo, verificadas con pruebas de concurrencia:

- **Editar una ruta** envía la `version` que el cliente cargó. El `PUT` es un único `findOneAndUpdate` condicionado a esa versión, que además la incrementa. Si otra persona guardó antes, responde 409 `ROUTE_CHANGED` en lugar de pisar sus cambios.
- **Borrar una ruta** contra **asignarle un duty** al mismo tiempo: cada lado vuelve a comprobar después de escribir. La ruta se restaura si apareció un duty, y el duty se deshace si la ruta ya no existe. Así nunca queda un duty apuntando a una ruta borrada.
- **Editar una unidad** usa la misma `version` que las rutas (409 `UNIT_CHANGED`) y solo cambia `code` y `name`, nunca `busy`.
- **Borrar una unidad** sin `cascade` es un único `findOneAndDelete` condicionado a `busy: { $size: 0 }`. Cada duty reserva su ventana en la unidad antes de guardarse, así que una lista vacía garantiza que no tiene duties, ni siquiera uno que se esté asignando en ese momento. No reemplazarlo por "contar duties y después borrar". Si tiene duties, responde 409 `UNIT_HAS_DUTIES` con cuántos son y el aviso para el usuario.
- **Borrar una unidad con `cascade=true`** (solo después de que el usuario confirme el aviso): se marca `deleting` (y desde ahí no acepta reservas), se borran sus duties, se borra la unidad y se repite el borrado de duties. `DutiesService` vuelve a comprobar la unidad después de guardar un duty y lo deshace si no existe o se está eliminando. Lo cubre una prueba que fuerza el orden peligroso (`units.e2e-spec.ts`, "orden forzado").

## Skills

Cada skill vive en la carpeta del área que la usa y se versiona en git:

- `backend/.claude/skills`: `nestjs`, `nestjs-feature`, `nestjs-testing` (oficiales de NestJS), `mongodb`, `mongodb-schema-design`. Validación con Zod (`StandardSchemaValidationPipe`), también usada por Swagger.
- `frontend/.claude/skills`: `google-maps-platform` (mapa), `ui-ux-pro-max` (construir la interfaz) y `web-design-guidelines` (auditarla).

Las que vienen de `skills` CLI quedan registradas en el `skills-lock.json` de cada carpeta; se actualizan desde esa carpeta con `pnpm dlx skills`.
