import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const verifyPassword = (p: string, hash: string) => bcrypt.compare(p, hash);

/** 6 xonali tasodifiy raqamli parol */
export const generatePassword = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
