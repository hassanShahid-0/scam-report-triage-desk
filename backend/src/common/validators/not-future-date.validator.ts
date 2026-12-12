import { ValidationOptions, registerDecorator } from 'class-validator';

/** Rejects ISO dates later than today (server time, compared by calendar day). */
export function IsNotFutureDate(options?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isNotFutureDate',
      target: object.constructor,
      propertyName,
      options: { message: `${propertyName} cannot be in the future`, ...options },
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string') return false;
          const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
          if (Number.isNaN(date.getTime())) return false;
          const tomorrow = new Date();
          tomorrow.setUTCHours(0, 0, 0, 0);
          tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
          return date.getTime() < tomorrow.getTime();
        },
      },
    });
  };
}
