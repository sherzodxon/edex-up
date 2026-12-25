import { afterEach, describe, expect, it, vi } from 'vitest';
import { seal, secretBoxReady } from '../lib/secret-box';
import { openPassword, passwordWrites } from './passwords';

const db = { userPassword: { deleteMany: vi.fn(), createMany: vi.fn() } };
const write = () => passwordWrites(db as never, [{ id: 'u1', password: 'sir-123' }]);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('admin ko\'radigan parollar', () => {
  it('bazaga ochiq matn tushmaydi, qayta ochiladi', () => {
    write();
    const [row] = db.userPassword.createMany.mock.calls[0][0].data;
    expect(row.sealed).not.toContain('sir-123');
    expect(openPassword(row.sealed)).toBe('sir-123');
  });

  it("kalit yaroqsiz bo'lsa eski nusxa o'chadi, yangisi yozilmaydi, xato chiqmaydi", () => {
    vi.stubEnv('FACE_SECRET_KEY', 'qisqa');
    expect(secretBoxReady()).toBe(false);
    write();
    expect(db.userPassword.deleteMany).toHaveBeenCalledWith({ where: { userId: { in: ['u1'] } } });
    expect(db.userPassword.createMany).toHaveBeenCalledWith({ data: [] });
  });

  it('kalit almashsa null', () => {
    const s = seal('x');
    vi.stubEnv('FACE_SECRET_KEY', Buffer.alloc(32, 7).toString('base64'));
    expect(openPassword(s)).toBeNull();
  });
});
