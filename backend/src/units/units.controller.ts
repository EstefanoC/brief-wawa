// NestJS
import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

// Libraries
import { z } from 'zod';

// Common
import { openApi } from '@common/validation.js';

// Units
import { UnitsService } from '@units/units.service.js';
import { createUnitSchema, unitResponseSchema } from '@units/units.schemas.js';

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
}
