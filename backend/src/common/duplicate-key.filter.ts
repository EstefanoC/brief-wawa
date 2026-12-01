// NestJS
import { BaseExceptionFilter } from '@nestjs/core';
import { Catch, ConflictException, type ArgumentsHost } from '@nestjs/common';

// Libraries
import { mongo } from 'mongoose';

const DUPLICATE_KEY = 11000;

/** A unique index refused the write: answer 409 naming the field, instead of a 500. */
@Catch(mongo.MongoServerError)
export class DuplicateKeyFilter extends BaseExceptionFilter {
  catch(error: mongo.MongoServerError, host: ArgumentsHost) {
    if (error.code !== DUPLICATE_KEY) {
      return super.catch(error, host);
    }
    const fields = Object.keys(error.keyValue ?? {});
    super.catch(
      new ConflictException(
        `Ya existe un registro con ese ${fields.join(', ') || 'valor'}`,
        {
          errorCode: 'DUPLICATE_KEY',
        },
      ),
      host,
    );
  }
}
