/**
 * Notices controllers (admin): publish and withdraw the announcement, turn the maintenance on and off
 *
 * The handlers run on the memory store. What they answer, what they save and what they tell the players.
 */

import { jest } from '@jest/globals';
import {
  getNotices,
  publishAnnouncement,
  withdrawAnnouncement,
  setMaintenance,
} from '../../src/controllers/admin.controller.js';
import { createMemoryStore } from '../../src/db/store.js';
import { loadNotices, stopNoticeTimers } from '../../src/services/notices.service.js';

describe('notices controllers', () => {
  let store;
  let gameState;
  let emitted;
  let io;
  let errorSpy;

  const call = (handler, { body = {}, playerId = 'p9' } = {}) =>
    new Promise((resolve, reject) => {
      const res = {
        status: (code) => {
          res.code = code;
          return res;
        },
        json: (payload) => {
          resolve({ code: res.code, ...payload });
          return res;
        },
      };
      handler({ params: {}, body, query: {}, store, gameState, io, auth: { playerId, role: 'admin' } }, res, reject);
    });

  beforeEach(async () => {
    store = createMemoryStore();
    gameState = { games: {}, players: {} };
    await loadNotices(store, gameState);
    emitted = [];
    io = { emit: (event, data) => emitted.push({ event, data: JSON.parse(JSON.stringify(data)) }), to: () => ({ emit: () => {} }) };
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    stopNoticeTimers();
    errorSpy.mockRestore();
  });

  test('getNotices answers the full state of both, with who changed them last', async () => {
    await call(publishAnnouncement, { body: { message: 'Ciao', severity: 'info' } });

    const res = await call(getNotices);

    expect(res.data.announcement).toMatchObject({ id: expect.any(Number), active: true, message: 'Ciao', updatedBy: 'p9' });
    expect(res.data.announcement).not.toHaveProperty('version');
    expect(res.data.maintenance).toMatchObject({ active: false, message: '' });
  });

  describe('inCorso: whether the players see the announcement now (the stored flag does not follow the clock)', () => {
    afterEach(() => jest.useRealTimers());

    test('is true while the window is open, false before it starts and after it ends', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-01T09:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
      await call(publishAnnouncement, {
        body: { message: 'Alle 22 manutenzione', severity: 'info', startsAt: new Date('2026-12-01T10:00:00Z'), endsAt: new Date('2026-12-01T12:00:00Z') },
      });

      expect((await call(getNotices)).data.announcement).toMatchObject({ active: true, inCorso: false });
      jest.setSystemTime(new Date('2026-12-01T11:00:00Z'));
      expect((await call(getNotices)).data.announcement).toMatchObject({ active: true, inCorso: true });
      jest.setSystemTime(new Date('2026-12-01T12:00:01Z'));
      expect((await call(getNotices)).data.announcement).toMatchObject({ active: true, inCorso: false });
    });

    test('stato says where the announcement is: nessuno, programmato, in_corso or scaduto (what the admin screen locks or frees)', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-01T09:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
      expect((await call(getNotices)).data.announcement).toMatchObject({ stato: 'nessuno', inCorso: false });

      await call(publishAnnouncement, {
        body: { message: 'Alle 22 manutenzione', severity: 'info', startsAt: new Date('2026-12-01T10:00:00Z'), endsAt: new Date('2026-12-01T12:00:00Z') },
      });
      expect((await call(getNotices)).data.announcement).toMatchObject({ stato: 'programmato', inCorso: false, active: true });
      jest.setSystemTime(new Date('2026-12-01T11:00:00Z'));
      expect((await call(getNotices)).data.announcement).toMatchObject({ stato: 'in_corso', inCorso: true });
      jest.setSystemTime(new Date('2026-12-01T12:00:01Z'));
      expect((await call(getNotices)).data.announcement).toMatchObject({ stato: 'scaduto', inCorso: false, active: true });

      await call(withdrawAnnouncement);
      expect((await call(getNotices)).data.announcement).toMatchObject({ stato: 'nessuno', active: false });
    });

    test('an announcement with no window is in_corso at once, and the answers of publishing and withdrawing carry the stato', async () => {
      const published = await call(publishAnnouncement, { body: { message: 'Ciao', severity: 'info' } });
      expect(published.data.announcement.stato).toBe('in_corso');

      const withdrawn = await call(withdrawAnnouncement);
      expect(withdrawn.data.announcement.stato).toBe('nessuno');
    });

    test('the answers of publishing and withdrawing carry it too', async () => {
      const published = await call(publishAnnouncement, { body: { message: 'Ciao', severity: 'info' } });
      expect(published.data.announcement.inCorso).toBe(true);

      const withdrawn = await call(withdrawAnnouncement);
      expect(withdrawn.data.announcement).toMatchObject({ active: false, inCorso: false });
    });
  });

  test('publishing answers with the announcement, saves it with the caller as the actor and tells the players', async () => {
    const res = await call(publishAnnouncement, {
      body: { message: 'Alle 22 manutenzione', severity: 'importante', startsAt: new Date('2026-12-01T10:00:00Z'), endsAt: new Date('2026-12-01T12:00:00Z') },
    });

    expect(res.data.announcement).toMatchObject({
      id: expect.any(Number), severity: 'importante', startsAt: '2026-12-01T10:00:00.000Z', endsAt: '2026-12-01T12:00:00.000Z',
    });
    const [audit] = await store.listAuditEvents();
    expect(audit).toMatchObject({ action: 'announcement_published', actorId: 'p9' });
    expect(emitted.some((e) => e.event === 'avviso')).toBe(true);
  });

  test('a message with a script tag is saved and answered exactly as written', async () => {
    const res = await call(publishAnnouncement, { body: { message: '<script>alert(1)</script>', severity: 'info' } });

    expect(res.data.announcement.message).toBe('<script>alert(1)</script>');
    expect((await store.getAnnouncement()).message).toBe('<script>alert(1)</script>');
  });

  test('the actor is the caller, never the body', async () => {
    await call(publishAnnouncement, { playerId: 'p9', body: { message: 'x', severity: 'info', actor: { type: 'player', id: 'p1' }, updatedBy: 'p1' } });

    expect((await store.getAnnouncement()).updatedBy).toBe('p9');
  });

  test('withdrawing answers with the announcement switched off, and tells the players there is none', async () => {
    await call(publishAnnouncement, { body: { message: 'x', severity: 'info' } });

    const res = await call(withdrawAnnouncement);

    expect(res.data.announcement).toMatchObject({ id: null, active: false, inCorso: false });
    expect(emitted.at(-1)).toEqual({ event: 'avviso', data: { announcement: null } });
  });

  test('turning the maintenance on and off says whether it changed', async () => {
    const on = await call(setMaintenance, { body: { active: true, message: 'Torno alle 22', endsAt: new Date('2026-12-01T22:00:00Z') } });
    const again = await call(setMaintenance, { body: { active: true, message: 'Torno alle 22', endsAt: new Date('2026-12-01T22:00:00Z') } });
    const off = await call(setMaintenance, { body: { active: false } });

    expect(on.data).toMatchObject({ changed: true, maintenance: { active: true, message: 'Torno alle 22', endsAt: '2026-12-01T22:00:00.000Z' } });
    expect(again.data.changed).toBe(false);
    expect(off.data).toMatchObject({ changed: true, maintenance: { active: false } });
    expect(emitted.filter((e) => e.event === 'manutenzione').map((e) => e.data.maintenance?.active ?? null)).toEqual([true, null]);
  });

  test('when the store cannot write the answer is 503', async () => {
    store.publishAnnouncement = async () => { throw new Error('down'); };

    await expect(call(publishAnnouncement, { body: { message: 'x', severity: 'info' } })).rejects.toMatchObject({ statusCode: 503 });
  });
});
