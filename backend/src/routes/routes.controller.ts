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
} from '@nestjs/common';
import {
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

// Routes
import { RoutesService } from '@routes/routes.service.js';
import {
  routeInputSchema,
  routeResponseSchema,
  routeUpdateSchema,
} from '@routes/routes.schemas.js';

@ApiTags('routes')
@Controller('routes')
export class RoutesController {
  constructor(private readonly routes: RoutesService) {}

  @Get()
  @ApiOperation({ summary: 'Lista las rutas, la más reciente primero' })
  @ApiOkResponse({ schema: openApi(z.array(routeResponseSchema)) })
  findAll() {
    return this.routes.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de una ruta con sus puntos en orden' })
  @ApiOkResponse({ schema: openApi(routeResponseSchema) })
  @ApiNotFoundResponse({ description: 'La ruta no existe' })
  findOne(@Param('id', { schema: objectId }) id: string) {
    return this.routes.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Crea una ruta' })
  @ApiCreatedResponse({ schema: openApi(routeResponseSchema) })
  create(@Body({ schema: routeInputSchema }) body: RouteInput) {
    return this.routes.create(body);
  }

  @Put(':id')
  @ApiOperation({
    summary:
      'Edita una ruta: reemplaza el nombre y la lista ordenada de puntos',
    description:
      'Envía la `version` que leíste. Si otra persona guardó la ruta antes, responde 409 ROUTE_CHANGED y no cambia nada.',
  })
  @ApiOkResponse({ schema: openApi(routeResponseSchema) })
  @ApiNotFoundResponse({ description: 'La ruta no existe' })
  @ApiConflictResponse({
    description: 'La ruta cambió desde que la leíste (ROUTE_CHANGED)',
  })
  update(
    @Param('id', { schema: objectId }) id: string,
    @Body({ schema: routeUpdateSchema }) body: RouteUpdateInput,
  ) {
    return this.routes.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Elimina una ruta sin duties' })
  @ApiNoContentResponse({ description: 'Eliminada' })
  @ApiNotFoundResponse({ description: 'La ruta no existe' })
  @ApiConflictResponse({
    description: 'La ruta tiene duties asignados (ROUTE_HAS_DUTIES)',
  })
  remove(@Param('id', { schema: objectId }) id: string) {
    return this.routes.remove(id);
  }
}
