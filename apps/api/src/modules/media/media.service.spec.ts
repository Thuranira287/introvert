import { BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaType } from '@prisma/client';
import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { MediaService, UploadedMediaFile } from './media.service';

jest.mock('axios');

describe('MediaService', () => {
  const mockedPost = axios.post as jest.Mock;
  const prisma = {
    profile: { findUnique: jest.fn(), upsert: jest.fn() },
    follow: { findUnique: jest.fn() },
    like: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    mediaPost: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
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

    await service.createPost('user1', file('video/mp4'), { caption: 'A quiet moment' });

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
          audience: 'PUBLIC',
          mediaType: MediaType.VIDEO,
          mediaUrl: 'https://res.cloudinary.com/test/media.mp4',
        }),
      }),
    );
  });

  it('creates a text-only post without requiring media storage configuration', async () => {
    prisma.mediaPost.create.mockResolvedValue({ id: 'post2', caption: 'A quiet thought' });
    const unconfigured = new MediaService(
      prisma as unknown as PrismaService,
      { get: () => undefined } as unknown as ConfigService,
    );

    await unconfigured.createPost('user1', undefined, { caption: ' A quiet thought ' });

    expect(prisma.mediaPost.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          caption: 'A quiet thought',
          audience: 'PUBLIC',
          mediaUrl: undefined,
          mediaType: null,
        }),
      }),
    );
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('rejects empty posts', async () => {
    await expect(service.createPost('user1', undefined, { caption: '  ' })).rejects.toThrow(BadRequestException);
    expect(prisma.mediaPost.create).not.toHaveBeenCalled();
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

  it('limits the following feed to visible posts from followed authors and the viewer', async () => {
    prisma.mediaPost.findMany.mockResolvedValue([]);

    await service.getFeed('viewer1', { tab: 'following', limit: 5 });

    expect(prisma.mediaPost.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: expect.arrayContaining([
                { userId: 'viewer1' },
                { user: { followers: { some: { followerId: 'viewer1' } } } },
              ]),
            }),
          ]),
        }),
        take: 6,
      }),
    );
  });

  it('keeps the For You feed focused on authors the viewer does not already follow', async () => {
    prisma.mediaPost.findMany.mockResolvedValue([]);

    await service.getFeed('viewer1', { tab: 'for-you' });

    expect(prisma.mediaPost.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              NOT: { user: { followers: { some: { followerId: 'viewer1' } } } },
            }),
          ]),
        }),
      }),
    );
  });

  it('does not expose posts to users who do not follow a private profile', async () => {
    prisma.profile.findUnique.mockResolvedValue({ isPublic: false });
    prisma.follow.findUnique.mockResolvedValue(null);

    await expect(service.getUserPosts('author1', 'viewer1')).rejects.toThrow(NotFoundException);
    expect(prisma.mediaPost.findMany).not.toHaveBeenCalled();
  });

  it('only lets the post owner delete a post', async () => {
    prisma.mediaPost.findUnique.mockResolvedValue({ id: 'post1', userId: 'author1' });

    await expect(service.deletePost('post1', 'viewer1')).rejects.toThrow(ForbiddenException);
    expect(prisma.mediaPost.delete).not.toHaveBeenCalled();
  });

  it('toggles a persisted post like', async () => {
    prisma.mediaPost.findUnique.mockResolvedValue({ id: 'post1' });
    prisma.like.findUnique.mockResolvedValue(null);
    prisma.like.create.mockResolvedValue({});

    await expect(service.toggleLike('post1', 'viewer1')).resolves.toEqual({ liked: true });
    expect(prisma.like.create).toHaveBeenCalledWith({ data: { userId: 'viewer1', postId: 'post1' } });
  });

  it('removes an existing post like on the next toggle', async () => {
    prisma.mediaPost.findUnique.mockResolvedValue({ id: 'post1' });
    prisma.like.findUnique.mockResolvedValue({ id: 'like1', userId: 'viewer1', postId: 'post1' });
    prisma.like.delete.mockResolvedValue({});

    await expect(service.toggleLike('post1', 'viewer1')).resolves.toEqual({ liked: false });
    expect(prisma.like.delete).toHaveBeenCalledWith({
      where: { userId_postId: { userId: 'viewer1', postId: 'post1' } },
    });
  });

  it('does not disclose private posts through a shared post link', async () => {
    prisma.mediaPost.findUnique.mockResolvedValue({
      id: 'post1',
      userId: 'author1',
      audience: 'PRIVATE',
      user: {
        isActive: true,
        isEmailVerified: true,
        profile: { isPublic: true },
      },
    });
    prisma.follow.findUnique.mockResolvedValue(null);

    await expect(service.getPost('post1', 'viewer1')).rejects.toThrow(NotFoundException);
  });
});
