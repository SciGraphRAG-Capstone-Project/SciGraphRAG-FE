import { isRecord } from '@/shared/lib/response';

export function hasSavedSnapshot(value: unknown): boolean {
  if (!isRecord(value) || !Object.keys(value).length) return false;
  // Core currently serializes some JsonNode objects as bean properties. These
  // describe a JSON container, not the immutable research result stored in it.
  return !(
    value.nodeType === 'OBJECT' &&
    value.object === true &&
    value.containerNode === true &&
    typeof value.array === 'boolean'
  );
}
