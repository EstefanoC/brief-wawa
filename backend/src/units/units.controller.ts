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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

// Libraries
import { z } from 'zod';

// Common
import { objectId, openApi } from '@common/validation.js';

// Units
import { UnitsService } from '@units/units.service.js';
import {
  cascadeSchema,
  createUnitSchema,
  unitHasDutiesSchema,
  unitResponseSchema,
  updateUnitSchema,
} from '@units/units.schemas.js';

@ApiTags('units')
@Controller('units')
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista las unidades (vehículos)' })
  @ApiOkResponse({ schema: openApi(z.array(unitResponseSchema)) })
  findAll() {
    return this.units.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Registra una unidad' })
  @ApiCreatedResponse({ schema: openApi(unitResponseSchema) })
  @ApiConflictResponse({
    description: 'Ya existe una unidad con ese código (DUPLICATE_KEY)',
  })
  create(@Body({ schema: createUnitSchema }) body: CreateUnitInput) {
    return this.units.create(body);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Edita una unidad: reemplaza el código y la descripción',
    description:
      'Envía la `version` que leíste. Si otra persona guardó la unidad antes, responde 409 UNIT_CHANGED y no cambia nada. ' +
      'Sus duties y horarios ocupados no se modifican.',
  })
  @ApiOkResponse({ schema: openApi(unitResponseSchema) })
  @ApiNotFoundResponse({ description: 'La unidad no existe' })
  @ApiConflictResponse({
    description:
      'Código ya usado por otra unidad (DUPLICATE_KEY) o la unidad cambió desde que la leíste (UNIT_CHANGED)',
  })
  update(
    @Param('id', { schema: objectId }) id: string,
    @Body({ schema: updateUnitSchema }) body: UpdateUnitInput,
  ) {
    return this.units.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Elimina una unidad',
    description:
      'Sin cascade: si la unidad tiene duties no borra nada y responde 409 UNIT_HAS_DUTIES con cuántos son y el aviso para el usuario. ' +
      'Con cascade=true (el usuario confirmó): elimina la unidad y sus duties, y sus horarios quedan libres.',
  })
  @ApiQuery({
    name: 'cascade',
    required: false,
    enum: ['true', 'false'],
    description: 'true = eliminar también sus duties',
  })
  @ApiNoContentResponse({ description: 'Eliminada' })
  @ApiNotFoundResponse({ description: 'La unidad no existe' })
  @ApiConflictResponse({
    description:
      'La unidad tiene duties (UNIT_HAS_DUTIES); el cuerpo trae cuántos (`duties`) y el aviso (`message`)',
    schema: openApi(unitHasDutiesSchema),
  })
  remove(
    @Param('id', { schema: objectId }) id: string,
    @Query('cascade', { schema: cascadeSchema }) cascade: boolean,
  ) {
    return this.units.remove(id, cascade);
  }
}
