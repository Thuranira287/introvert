import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaType } from '@prisma/client';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { MediaService, UploadedMediaFile } from './media.service';

jest.mock('axios');

describe('MediaService', () => {
  const mockedPost = axios.post as jest.Mock;
  const prisma = {
    profile: { upsert: jest.fn() },
    mediaPost: { create: jest.fn(), findMany: jest.fn() },
  };
  const configValues: Record<string, string> = {
    CLOUDINARY_CLOUD_NAME: 'test-cloud',
    CLOUDINARY_API_KEY: 'test-key',
    CLOUDINARY_API_SECRET: 'test-secret',
  };
  const service = new MediaService(
    prisma as unknown as PrismaService,
    { get: (key: string) => configValues[key] } as unknown as ConfigService,
  );
  const file = (mimetype: string, size = 1024): UploadedMediaFile => ({
    buffer: Buffer.from('media'),
    mimetype,
    size,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockedPost.mockResolvedValue({
      data: { secure_url: 'https://res.cloudinary.com/test/media.mp4', public_id: 'posts/test' },
    });
  });

  it('uploads supported videos through the signed Cloudinary video endpoint and records the post', async () => {
    prisma.mediaPost.create.mockResolvedValue({ id: 'post1', mediaType: MediaType.VIDEO });

    await service.createPost('user1', file('video/mp4'), 'A quiet moment');

    expect(mockedPost).toHaveBeenCalledWith(
      'https://api.cloudinary.com/v1_1/test-cloud/video/upload',
      expect.any(FormData),
      { timeout: 30_000 },
    );
    expect(prisma.mediaPost.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user1',
          caption: 'A quiet moment',
          mediaType: MediaType.VIDEO,
          mediaUrl: 'https://res.cloudinary.com/test/media.mp4',
        }),
      }),
    );
  });

  it('stores the Cloudinary profile photo URL on the user profile', async () => {
    mockedPost.mockResolvedValue({
      data: { secure_url: 'https://res.cloudinary.com/test/avatar.jpg', public_id: 'avatars/test' },
    });
    prisma.profile.upsert.mockResolvedValue({
      userId: 'user1',
      avatarUrl: 'https://res.cloudinary.com/test/avatar.jpg',
    });

    await service.updateAvatar('user1', file('image/jpeg'));

    expect(mockedPost).toHaveBeenCalledWith(
      'https://api.cloudinary.com/v1_1/test-cloud/image/upload',
      expect.any(FormData),
      { timeout: 30_000 },
    );
    expect(prisma.profile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user1' },
        create: { userId: 'user1', avatarUrl: 'https://res.cloudinary.com/test/avatar.jpg' },
        update: { avatarUrl: 'https://res.cloudinary.com/test/avatar.jpg' },
      }),
    );
  });

  it('rejects videos larger than 10 MB before contacting Cloudinary', async () => {
    await expect(service.createPost('user1', file('video/mp4', 10 * 1024 * 1024 + 1))).rejects.toThrow(
      BadRequestException,
    );
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('rejects profile photos larger than 5 MB', async () => {
    await expect(service.updateAvatar('user1', file('image/jpeg', 5 * 1024 * 1024 + 1))).rejects.toThrow(
      BadRequestException,
    );
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('rejects unsupported media formats', async () => {
    await expect(service.createPost('user1', file('application/pdf'))).rejects.toThrow(BadRequestException);
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('reports an actionable service error when Cloudinary is not configured', async () => {
    const unconfigured = new MediaService(
      prisma as unknown as PrismaService,
      { get: () => undefined } as unknown as ConfigService,
    );

    await expect(unconfigured.createPost('user1', file('image/jpeg'))).rejects.toThrow(ServiceUnavailableException);
    expect(mockedPost).not.toHaveBeenCalled();
  });
});
