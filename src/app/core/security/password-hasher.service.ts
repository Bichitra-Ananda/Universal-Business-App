import { InjectionToken, Injectable, inject } from '@angular/core';
import { argon2Verify, argon2id } from 'hash-wasm';
import { AppError } from '../errors/app-error.model';

/**
 * Argon2id work-factor parameters.
 * Defaults follow OWASP minimum interactive Argon2id guidance (19 MiB, 2 iterations, p=1).
 */
export interface Argon2CostConfig {
  readonly memorySize: number;
  readonly iterations: number;
  readonly parallelism: number;
  readonly hashLength: number;
  readonly saltLength: number;
}

export const DEFAULT_ARGON2_CONFIG: Argon2CostConfig = {
  memorySize: 19456,
  iterations: 2,
  parallelism: 1,
  hashLength: 32,
  saltLength: 16,
};

export const ARGON2_COST_CONFIG = new InjectionToken<Argon2CostConfig>('ARGON2_COST_CONFIG');

export interface HashedPasswordResult {
  readonly hash: string;
  readonly algorithm: 'argon2id';
}

/**
 * Cryptographic password hashing and verification service using Argon2id.
 *
 * Security:
 * - Generates a fresh cryptographically random salt per password via `crypto.getRandomValues`.
 * - Produces PHC-encoded Argon2id strings (`$argon2id$...`) embedding parameters and salt.
 * - Never logs, caches, or returns plaintext passwords.
 */
@Injectable({ providedIn: 'root' })
export class PasswordHasherService {
  private readonly config: Argon2CostConfig =
    inject(ARGON2_COST_CONFIG, { optional: true }) ?? DEFAULT_ARGON2_CONFIG;

  /**
   * Hashes a plaintext password using Argon2id with a fresh random salt.
   */
  async hashPassword(plaintext: string): Promise<HashedPasswordResult> {
    if (!plaintext) {
      throw new AppError('VALIDATION_ERROR', 'Password cannot be empty.');
    }

    const salt = this.generateRandomSalt(this.config.saltLength);
    const hash = await argon2id({
      password: plaintext,
      salt,
      iterations: this.config.iterations,
      parallelism: this.config.parallelism,
      memorySize: this.config.memorySize,
      hashLength: this.config.hashLength,
      outputType: 'encoded',
    });

    return {
      hash,
      algorithm: 'argon2id',
    };
  }

  /**
   * Verifies a plaintext password against a stored PHC-encoded Argon2id hash.
   */
  async verifyPassword(plaintext: string, encodedHash: string): Promise<boolean> {
    if (!plaintext || !encodedHash || !encodedHash.startsWith('$argon2')) {
      return false;
    }

    try {
      return await argon2Verify({
        password: plaintext,
        hash: encodedHash,
      });
    } catch {
      return false;
    }
  }

  private generateRandomSalt(byteLength: number): Uint8Array {
    if (typeof globalThis.crypto?.getRandomValues !== 'function') {
      throw new AppError(
        'PLATFORM_UNSUPPORTED',
        'Secure cryptographic random number generator is unavailable.',
      );
    }
    const salt = new Uint8Array(byteLength);
    globalThis.crypto.getRandomValues(salt);
    return salt;
  }
}
