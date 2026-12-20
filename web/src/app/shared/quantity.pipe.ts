import { Pipe, type PipeTransform } from '@angular/core';
import { formatQuantity, type Unit } from '@vorratswart/shared';

/** Formats a quantity with its unit, e.g. "3 Portionen". */
@Pipe({ name: 'quantity' })
export class QuantityPipe implements PipeTransform {
  transform(quantity: number, unit: Unit): string {
    return formatQuantity(quantity, unit);
  }
}
