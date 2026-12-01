// NestJS
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

// Libraries
import { z } from 'zod';

// Common
import { objectId, openApi } from '@common/validation.js';

// Duties
import { DutiesService } from '@duties/duties.service.js';
import {
  dutyInputSchema,
  dutyOverlapSchema,
  dutyResponseSchema,
} from '@duties/duties.schemas.js';

@ApiTags('duties')
@Controller('duties')
export class DutiesController {
  constructor(private readonly duties: DutiesService) {}

  @Get()
  @ApiOperation({
    summary:
      'Lista duties en orden de inicio, opcionalmente de una ruta o de una unidad',
  })
  @ApiOkResponse({ schema: openApi(z.array(dutyResponseSchema)) })
  findAll(
    @Query('routeId', { schema: objectId.optional() }) routeId?: string,
    @Query('unitId', { schema: objectId.optional() }) unitId?: string,
  ) {
    return this.duties.findAll({ routeId, unitId });
  }

  @Post()
  @ApiOperation({
    summary: 'Asigna un duty: ruta + unidad + ventana [inicio, fin)',
    description:
      'Una unidad no puede tener dos duties con ventanas solapadas. La regla se aplica de forma atómica, ' +
      'también ante solicitudes simultáneas. Ventanas contiguas (una termina 10:00, otra empieza 10:00) son válidas.',
  })
  @ApiCreatedResponse({ schema: openApi(dutyResponseSchema) })
  @ApiBadRequestResponse({
    description: 'Datos inválidos (p. ej. fin anterior al inicio)',
  })
  @ApiNotFoundResponse({ description: 'La ruta o la unidad no existe' })
  @ApiConflictResponse({
    description: 'La unidad ya tiene un duty solapado',
    schema: openApi(dutyOverlapSchema),
  })
  create(@Body({ schema: dutyInputSchema }) body: DutyInput) {
    return this.duties.create(body);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Edita un duty: reemplaza ruta, unidad y ventana',
    description:
      'Pasa por la misma regla que la creación: la nueva ventana no puede solaparse con otro duty de la unidad ' +
      '(sí con la anterior del propio duty). Si otra solicitud editó el duty a la vez, responde 409 DUTY_CHANGED.',
  })
  @ApiOkResponse({ schema: openApi(dutyResponseSchema) })
  @ApiBadRequestResponse({
    description: 'Datos inválidos (p. ej. fin anterior al inicio)',
  })
  @ApiNotFoundResponse({
    description: 'El duty, la ruta o la unidad no existe',
  })
  @ApiConflictResponse({
    description:
      'Solapamiento (DUTY_OVERLAP) o edición simultánea (DUTY_CHANGED)',
    schema: openApi(dutyOverlapSchema),
  })
  update(
    @Param('id', { schema: objectId }) id: string,
    @Body({ schema: dutyInputSchema }) body: DutyInput,
  ) {
    return this.duties.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Elimina un duty y libera su ventana en la unidad' })
  @ApiNoContentResponse({ description: 'Eliminado' })
  @ApiNotFoundResponse({ description: 'El duty no existe' })
  remove(@Param('id', { schema: objectId }) id: string) {
    return this.duties.remove(id);
  }
}
