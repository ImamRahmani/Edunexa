import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

function flattenValidationErrors(
  errors: ValidationError[],
  prefix = '',
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const error of errors) {
    const fieldPath = prefix ? `${prefix}.${error.property}` : error.property;
    if (error.constraints) {
      const firstMessage = Object.values(error.constraints)[0];
      if (firstMessage) {
        result[fieldPath] = firstMessage;
      }
    }
    if (error.children && error.children.length > 0) {
      Object.assign(result, flattenValidationErrors(error.children, fieldPath));
    }
  }

  return result;
}

export function createGlobalValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
    exceptionFactory: (errors: ValidationError[]) => {
      const fieldErrors = flattenValidationErrors(errors);
      return new BadRequestException({
        errorCode: 'VALIDATION_ERROR',
        message: 'Data yang dikirim tidak valid. Periksa kembali isian formulir.',
        fieldErrors,
      });
    },
  });
}
