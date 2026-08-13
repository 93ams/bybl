import { ContactReadModel, ContactEvent } from './types';

export function applyContactEventToReadModel(
  currentReadModel: ContactReadModel | null,
  event: ContactEvent
): ContactReadModel {
  const { eventType, payload, aggregateId, createdAt } = event;

  switch (eventType) {
    case 'ContactRegistered':
      if (currentReadModel !== null) {
        throw new Error('Contact already registered');
      }
      if ('name' in payload) {
         return {
           id: aggregateId,
           name: payload.name,
           section: payload.section ?? 'General',
           createdAt: createdAt,
         };
      }
      throw new Error('Invalid payload for ContactRegistered');

    case 'ContactUpdated':
      if (currentReadModel === null) {
        throw new Error('Contact not registered');
      }
      if ('name' in payload) {
         return {
           ...currentReadModel,
           name: payload.name,
           section: payload.section ?? 'General',
         };
      }
      throw new Error('Invalid payload for ContactUpdated');

    case 'ContactDeleted':
      if (currentReadModel === null) {
        throw new Error('Contact not registered');
      }
      // Note: Typically soft delete or just handled by repository
      return {
        ...currentReadModel,
      };

    default:
      throw new Error(`Unhandled contact event type: ${eventType}`);
  }
}
