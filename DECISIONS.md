# Decisiones

Decisiones importantes del proyecto: qué propuso o hizo la IA (Claude Code), qué decidí yo, dónde la corregí y por qué.

## Stack

- **Vite en lugar de Next.js:** la IA propuso React + Vite y lo acepté. El backend ya es NestJS, así que el servidor de Next.js sobraría.
- **Google Maps en lugar de Leaflet:** la IA propuso Leaflet porque no necesita API key, pero elegí Google Maps porque el brief valora integrar un servicio de mapas real.
- **pnpm en lugar de npm:** la IA usa npm, pero decidí usar pnpm por seguridad y mejor manejo de paquetes.
- **Sin GraphQL ni Prisma:** le pedí a la IA que lo evaluara y acepté su recomendación de no usar ninguno. Prisma necesita un replica set y no puede expresar la operación atómica de los duties. GraphQL no aporta nada a vistas simples que REST + Swagger ya cubren.
- **Zod en lugar de class-validator:** la IA lo propuso y lo acepté, porque Swagger documenta la API desde el mismo esquema que valida.

## Calidad del código

- **Husky en cada commit:** decidí usar Husky para evitar errores antes de que lleguen al repositorio. Cada commit valida el mensaje con commitlint (Conventional Commits), aplica Prettier a los archivos modificados y, en el proyecto que toca, exige lint sin ningún warning y un build correcto.
- **Imports normalizados:** la IA escribía rutas relativas (`../components/Icon`) sin un orden fijo. Decidí normalizarlas todas con alias (`@components/Icon`), agrupadas con un comentario por origen y ordenadas de la línea más corta a la más larga, en el frontend y en el backend, para que cualquier archivo se lea igual.
- **Tipos globales:** la IA importaba los tipos en cada archivo; decidí declarar los compartidos en `global.d.ts` para usarlos sin importarlos.
- **Código simplificado:** las páginas más grandes mezclaban interfaz, validación y conversión de datos, y el backend repetía la lógica de versiones. Le sugerí a la IA simplificar el código para que sea más legible y fácil de mantener: la lógica pura pasó a `utils/` con sus pruebas, los bloques grandes de interfaz a componentes propios, lo repetido del backend a `common/`, y los comentarios a `//` breves en inglés.

## Integridad de los duties

- **Sin Docker Compose:** la IA propuso un docker-compose con MongoDB en replica set para usar transacciones. Lo rechacé: es un MVP y no quiero infraestructura extra.
- **Sin transacciones:** la IA propuso transacciones, pero al ver que mi MongoDB local es standalone acepté su segunda propuesta. Cada unidad guarda sus horarios ocupados y un duty se reserva con una sola operación atómica condicional. De dos solicitudes simultáneas, solo una entra.
- **Regla de solapamiento probada a fondo:** pedí verificarla bajo concurrencia real, no solo en el camino feliz. Las pruebas (casos límite, dos servidores a la vez y estrés aleatorio), validadas rompiendo la lógica a propósito, confirmaron la reserva atómica. Además agregué un índice único en MongoDB como segunda barrera contra duties duplicados.
- **Concurrencia en rutas:** pedí probar con dos pestañas a la vez y aparecieron dos errores: una edición pisaba a la otra sin avisar, y borrar una ruta mientras se le asignaba un duty dejaba duties huérfanos. Se corrigieron con control de versión y una segunda comprobación, sin transacciones.
- **Editar duties:** la IA propuso solo crear y eliminar, porque el brief dice «asignar». Decidí permitir la edición, siempre pasando por la misma regla de no-solapamiento.
- **Gestión de unidades:** la IA propuso solo crear y listar, porque el brief no pide gestionarlas. Decidí agregar editar y eliminar; si la unidad tiene duties, la API avisa cuántos son y solo los elimina, liberando sus horarios, si el usuario confirma.

## Interfaz

- **Construir y luego auditar:** acepté que la IA construya la interfaz en una pasada y la audite (accesibilidad, contraste, responsive) en otra, para que no sea la misma pasada la que la da por buena.
- **Accesibilidad del mapa:** acepté mostrar los puntos también como lista en texto, reordenarlos con botones ↑/↓ y explicar el motivo de cada conflicto de horario, porque el mapa no se puede usar con lector de pantalla ni con teclado.
- **Corregí el formulario de rutas:** el mapa numeraba los puntos distinto que la lista y «Agregar punto» dejaba puntos vacíos; ahora el número coincide y el clic en el mapa ubica el punto pendiente.
- **Horas siempre en a. m. / p. m.:** la interfaz mostraba algunas horas en formato de 24 h ("15:30") y otras con a. m. / p. m. Le sugerí a la IA normalizarlas para mejorar la experiencia: ahora todas pasan por una sola utilidad de formato con reloj de 12 horas ("3:30 p. m.").
- **Rutas en línea recta:** la IA estudió que la ruta siguiera las calles con Routes API; decidí no hacerlo porque cobra por consulta y el brief define la ruta como una lista ordenada de puntos.
- **Validación de puntos simplificada al mar:** la IA propuso comprobar si cada clic cae cerca de una calle con las APIs de Google (Roads o Geocoding). Decidí no agregar tanta validación: no quiero que el mapa cobre nada, así que solo se rechazan los clics en el mar, comprobados sin conexión con datos públicos de Natural Earth.
