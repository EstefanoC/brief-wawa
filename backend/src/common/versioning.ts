// NestJS
import { ConflictException } from '@nestjs/common';

// Optimistic concurrency for routes and units: an edit is ONE conditional update that matches only
// the version the client loaded and bumps it, so concurrent edits get a 409 instead of overwriting.

// Filter for the loaded version. Documents saved before `version` existed count as version 0.
export function atVersion(version: number) {
  return version === 0 ? { $in: [0, null] } : version;
}

// The 409 for an edit based on an old version. `what` completes the sentence: "esta ruta".
export function changedConflict(errorCode: string, what: string) {
  return new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    errorCode,
    message: `Otra persona modificó ${what} mientras la editabas. Carga la versión actual y vuelve a aplicar tus cambios`,
  });
}
