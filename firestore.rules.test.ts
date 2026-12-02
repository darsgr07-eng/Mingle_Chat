/**
 * Verification suite for the "Dirty Dozen" adversarial payloads defined in security_spec.md.
 * Documents expected PERMISSION_DENIED outcomes against firestore.rules.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow Field Injection on User',
    collection: 'users/uid_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'uid_1', isAdmin: true },
  },
  {
    id: 'DD-02',
    name: 'Identity Spoofing on Chat',
    collection: 'chats/chat_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { chatId: 'chat_1', ownerId: 'victim_uid', participantIds: ['uid_1'] },
  },
  {
    id: 'DD-03',
    name: 'Oversized ID Poisoning',
    collection: `chats/${'a'.repeat(150)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { chatId: 'a'.repeat(150) },
  },
  {
    id: 'DD-04',
    name: 'Unbounded Participant Array',
    collection: 'chats/chat_2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { participantIds: Array.from({ length: 30 }, (_, i) => `u_${i}`) },
  },
  {
    id: 'DD-05',
    name: 'Client Timestamp Forgery',
    collection: 'chats/chat_1/messages/msg_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-06',
    name: 'Cross-User PII Snooping',
    collection: 'users/victim_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 'DD-07',
    name: 'UserLookup Collection Scraping',
    collection: 'userLookup',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 'DD-08',
    name: 'Blanket Chat List Without Membership Filter',
    collection: 'chats',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 'DD-09',
    name: 'Immutable OwnerId Tampering',
    collection: 'chats/chat_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'attacker_uid' },
  },
  {
    id: 'DD-10',
    name: 'Terminal Call State Reversal',
    collection: 'calls/call_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'ringing' },
  },
  {
    id: 'DD-11',
    name: 'Value Type Poisoning on UnreadCount',
    collection: 'chats/chat_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { unreadCount: 'poison_string' },
  },
  {
    id: 'DD-12',
    name: 'Unverified Email Bypass',
    collection: 'users/unverified_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'unverified_uid' },
  },
];
