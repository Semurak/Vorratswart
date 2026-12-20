import type { Unit } from '@vorratswart/shared/contracts';

/**
 * Domain events written to the outbox in the same transaction as the change that caused them.
 * Integrations (shopping list, Alexa, notifications) subscribe to these topics instead of
 * being called by the stock module directly.
 *
 * Add new events here; the payload type is checked wherever an event is enqueued or handled.
 */
export interface DomainEvents {
  'stock.stored': {
    entryId: number;
    containerId: number;
    productId: number;
    quantity: number;
    unit: Unit;
  };
  'stock.checked_out': {
    entryId: number;
    containerId: number;
    productId: number;
    productName: string;
    kind: 'consumed' | 'discarded';
    quantity: number;
    unit: Unit;
    remainingQuantity: number;
    /** True when the container is empty afterwards. */
    closed: boolean;
  };
  'stock.movement_reverted': {
    entryId: number;
    movementId: number;
  };
  'shopping.item_added': {
    itemId: number;
    name: string;
  };
}

export type EventTopic = keyof DomainEvents;
