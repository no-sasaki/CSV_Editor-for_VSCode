import { describe, it, expect } from 'vitest';
import type { HostToWebviewMessage } from './protocol';

describe('Protocol Message Types', () => {
  it('initメッセージが正しい型構造を持つこと', () => {
    const msg: HostToWebviewMessage = {
      type: 'init',
      fileName: 'test.csv',
    };
    expect(msg.type).toBe('init');
    expect(msg.fileName).toBe('test.csv');
  });
});
