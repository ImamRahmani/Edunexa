import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as fsp from 'node:fs/promises';
import * as path from 'node:path';
import { sanitizeStorageKey, ValidatedExtension } from './file-validator.util';

export type StorageCategory = 'pdfs' | 'images';

@Injectable()
export class StorageService {
  private readonly rootDir: string;

  constructor(private readonly configService: ConfigService) {
    const configured = this.configService.get<string>('STORAGE_ROOT') || '/data/edunexa_storage';
    this.rootDir = path.resolve(configured);
  }

  private getCategoryDir(category: StorageCategory): string {
    return path.join(this.rootDir, category);
  }

  private resolveSafePath(category: StorageCategory, storageKey: string): string {
    const safeKey = sanitizeStorageKey(storageKey);
    const categoryDir = this.getCategoryDir(category);
    const targetPath = path.resolve(categoryDir, safeKey);

    if (!targetPath.startsWith(categoryDir + path.sep)) {
      throw new Error('Akses path di luar direktori penyimpanan ditolak.');
    }

    return targetPath;
  }

  async ensureDirectories(): Promise<void> {
    await fsp.mkdir(this.getCategoryDir('pdfs'), { recursive: true });
    await fsp.mkdir(this.getCategoryDir('images'), { recursive: true });
  }

  async saveFile(
    category: StorageCategory,
    buffer: Buffer,
    extension: ValidatedExtension,
  ): Promise<string> {
    await this.ensureDirectories();
    const storageKey = `${randomUUID()}.${extension}`;
    const targetPath = this.resolveSafePath(category, storageKey);
    await fsp.writeFile(targetPath, buffer);
    return storageKey;
  }

  exists(category: StorageCategory, storageKey: string): boolean {
    const targetPath = this.resolveSafePath(category, storageKey);
    return fs.existsSync(targetPath);
  }

  createReadStream(category: StorageCategory, storageKey: string): fs.ReadStream {
    const targetPath = this.resolveSafePath(category, storageKey);
    return fs.createReadStream(targetPath);
  }

  async deleteFile(category: StorageCategory, storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(category, storageKey);
    try {
      await fsp.unlink(targetPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  async checkWritable(): Promise<boolean> {
    const probeFile = path.join(this.rootDir, `.healthcheck-${randomUUID()}`);
    try {
      await this.ensureDirectories();
      await fsp.writeFile(probeFile, 'ok');
      await fsp.unlink(probeFile);
      return true;
    } catch {
      try {
        await fsp.unlink(probeFile);
      } catch {
        // ignore cleanup error
      }
      return false;
    }
  }
}
