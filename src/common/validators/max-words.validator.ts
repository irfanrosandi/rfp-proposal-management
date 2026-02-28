import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ async: false })
export class MaxWordsConstraint implements ValidatorConstraintInterface {
  validate(text: string): boolean {
    if (!text) return true;
    const wordCount = text.trim().split(/\s+/).length;
    return wordCount <= 1000;
  }

  defaultMessage(): string {
    return 'Summary must not exceed 1000 words';
  }
}

export function MaxWords(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: MaxWordsConstraint,
    });
  };
}
