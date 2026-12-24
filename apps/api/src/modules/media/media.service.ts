import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaType, PostAudience, Prisma } from '@prisma/client';
import axios from 'axios';
import { createHash } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

const MAX_VIDEO_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);

export interface UploadedMediaFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

interface CloudinaryUpload {
  secure_url: string;
  public_id: string;
}

interface CloudinaryDelete {
  result: string;
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async updateAvatar(userId: string, file?: UploadedMediaFile) {
    this.validateImage(file, MAX_IMAGE_BYTES);
    const uploaded = await this.uploadToCloudinary(file, 'introvert-corner/avatars', 'image');
    return this.prisma.profile.upsert({
      where: { userId },
      create: { userId, avatarUrl: uploaded.secure_url },
      update: { avatarUrl: uploaded.secure_url },
      select: { avatarUrl: true },
    });
  }

  async createPost(
    userId: string,
    file: UploadedMediaFile | undefined,
    data: { caption?: string; audience?: PostAudience } = {},
  ) {
    const caption = data.caption?.trim() || null;
    if (!file && !caption) throw new BadRequestException('Write a note or choose a photo or short video');

    const resourceType = file ? this.validatePostFile(file) : undefined;
    const uploaded = file && resourceType
      ? await this.uploadToCloudinary(file, 'introvert-corner/posts', resourceType)
      : undefined;

    return this.prisma.mediaPost.create({
      data: {
        userId,
        caption,
        audience: data.audience ?? PostAudience.PUBLIC,
        mediaUrl: uploaded?.secure_url,
        publicId: uploaded?.public_id,
        mediaType: resourceType === 'video' ? MediaType.VIDEO : resourceType ? MediaType.IMAGE : null,
        fileSize: file?.size,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });
  }

  async getFeed(
    viewerId: string,
    query: { tab?: 'for-you' | 'following' | 'latest'; cursor?: string; limit?: number },
  ) {
    const limit = query.limit ?? 10;
    const visibleToViewer: Prisma.MediaPostWhereInput = {
      OR: [
        { userId: viewerId },
        {
          audience: PostAudience.PUBLIC,
          user: { profile: { is: { isPublic: true } } },
        },
        {
          audience: PostAudience.FOLLOWERS,
          user: { followers: { some: { followerId: viewerId } } },
        },
      ],
    };
    const feedFilters: Prisma.MediaPostWhereInput[] = [
      { user: { isActive: true, isEmailVerified: true } },
      visibleToViewer,
    ];
    if (query.tab === 'following') {
      feedFilters.push({
        OR: [
          { userId: viewerId },
          { user: { followers: { some: { followerId: viewerId } } } },
        ],
      });
    } else if (query.tab === 'for-you') {
      feedFilters.push({
        NOT: { user: { followers: { some: { followerId: viewerId } } } },
      });
    }
    const where: Prisma.MediaPostWhereInput = { AND: feedFilters };

    if (query.cursor) {
      const cursor = await this.prisma.mediaPost.findFirst({
        where: { AND: [where, { id: query.cursor }] },
        select: { id: true },
      });
      if (!cursor) throw new BadRequestException('Feed cursor is invalid or no longer available');
    }

    const posts = await this.prisma.mediaPost.findMany({
      where,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
        likes: { where: { userId: viewerId }, select: { id: true } },
        _count: { select: { likes: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = posts.length > limit;
    const page = posts.slice(0, limit);

    return {
      items: page.map(({ likes, _count, ...post }) => ({
        ...post,
        likeCount: _count.likes,
        likedByMe: likes.length > 0,
      })),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  }

  async getPost(postId: string, viewerId: string) {
    const post = await this.prisma.mediaPost.findUnique({
      where: { id: postId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            isActive: true,
            isEmailVerified: true,
            profile: { select: { avatarUrl: true, isPublic: true } },
          },
        },
        likes: { where: { userId: viewerId }, select: { id: true } },
        _count: { select: { likes: true } },
      },
    });
    if (!post || !post.user.isActive || !post.user.isEmailVerified) {
      throw new NotFoundException('Post not found');
    }

    const isOwner = post.userId === viewerId;
    const isFollowing = isOwner
      ? false
      : Boolean(await this.prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewerId, followingId: post.userId } },
          select: { id: true },
        }));
    const isVisible = isOwner
      || (post.audience === PostAudience.PUBLIC && post.user.profile?.isPublic === true)
      || (post.audience === PostAudience.FOLLOWERS && isFollowing);
    if (!isVisible) throw new NotFoundException('Post not found');

    const { likes, _count, user, ...postData } = post;
    const { isActive: _isActive, isEmailVerified: _isEmailVerified, profile, ...author } = user;
    return {
      ...postData,
      user: profile
        ? { ...author, profile: { avatarUrl: profile.avatarUrl } }
        : { ...author, profile: null },
      likeCount: _count.likes,
      likedByMe: likes.length > 0,
    };
  }

  async updatePost(
    postId: string,
    userId: string,
    data: { caption?: string; audience?: PostAudience },
  ) {
    const post = await this.prisma.mediaPost.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.userId !== userId) throw new ForbiddenException('You can only edit your own posts');

    const caption = data.caption === undefined ? post.caption : data.caption.trim() || null;
    if (!caption && !post.mediaUrl) throw new BadRequestException('A post must include text or media');

    return this.prisma.mediaPost.update({
      where: { id: postId },
      data: {
        ...(data.caption !== undefined && { caption }),
        ...(data.audience !== undefined && { audience: data.audience }),
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });
  }

  async deletePost(postId: string, userId: string) {
    const post = await this.prisma.mediaPost.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Post not found');
    if (post.userId !== userId) throw new ForbiddenException('You can only delete your own posts');

    if (post.publicId && post.mediaType) {
      await this.deleteFromCloudinary(post.publicId, post.mediaType === MediaType.VIDEO ? 'video' : 'image');
    }
    await this.prisma.mediaPost.delete({ where: { id: postId } });
  }

  async toggleLike(postId: string, userId: string) {
    const post = await this.prisma.mediaPost.findUnique({ where: { id: postId }, select: { id: true } });
    if (!post) throw new NotFoundException('Post not found');

    const where = { userId_postId: { userId, postId } };
    const existing = await this.prisma.like.findUnique({ where });
    if (existing) {
      await this.prisma.like.delete({ where });
      return { liked: false };
    }

    await this.prisma.like.create({ data: { userId, postId } });
    return { liked: true };
  }

  async getUserPosts(userId: string, viewerId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { isPublic: true },
    });
    if (!profile) throw new NotFoundException('User not found');

    const isOwner = userId === viewerId;
    const isFollowing = isOwner
      ? false
      : Boolean(await this.prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewerId, followingId: userId } },
          select: { id: true },
        }));
    if (!profile.isPublic && !isOwner && !isFollowing) throw new NotFoundException('User not found');

    const audienceFilters: Prisma.MediaPostWhereInput[] = [];
    if (isOwner) audienceFilters.push({ userId });
    if (profile.isPublic) audienceFilters.push({ audience: PostAudience.PUBLIC });
    if (isFollowing) audienceFilters.push({ audience: PostAudience.FOLLOWERS });

    const posts = await this.prisma.mediaPost.findMany({
      where: {
        userId,
        user: { isActive: true, isEmailVerified: true },
        OR: audienceFilters,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
        likes: { where: { userId: viewerId }, select: { id: true } },
        _count: { select: { likes: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
    });
    return posts.map(({ likes, _count, ...post }) => ({
      ...post,
      likeCount: _count.likes,
      likedByMe: likes.length > 0,
    }));
  }

  private validateImage(file: UploadedMediaFile | undefined, maxBytes: number): asserts file is UploadedMediaFile {
    if (!file) throw new BadRequestException('Choose an image to upload');
    if (!IMAGE_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Profile photos must be JPG, PNG, or WebP images');
    }
    if (file.size > maxBytes) throw new BadRequestException('Profile photos must be 5 MB or smaller');
  }

  private validatePostFile(file: UploadedMediaFile | undefined): 'image' | 'video' {
    if (!file) throw new BadRequestException('Choose a photo or short video to post');
    if (file.size > MAX_VIDEO_BYTES) throw new BadRequestException('Photos and videos must be 10 MB or smaller');
    if (IMAGE_TYPES.has(file.mimetype)) return 'image';
    if (VIDEO_TYPES.has(file.mimetype)) return 'video';
    throw new BadRequestException('Posts must be JPG, PNG, WebP, MP4, or WebM files');
  }

  private async deleteFromCloudinary(publicId: string, resourceType: 'image' | 'video') {
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException('Media uploads are not configured');
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = createHash('sha1')
      .update(`public_id=${publicId}&timestamp=${timestamp}${apiSecret}`)
      .digest('hex');
    const form = new FormData();
    form.append('public_id', publicId);
    form.append('api_key', apiKey);
    form.append('timestamp', timestamp);
    form.append('signature', signature);

    let response: { data: CloudinaryDelete };
    try {
      response = await axios.post<CloudinaryDelete>(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/destroy`,
        form,
        { timeout: 30_000 },
      );
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      this.logger.error(`Cloudinary ${resourceType} deletion failed${status ? ` (HTTP ${status})` : ''}`);
      throw new BadGatewayException('Media deletion failed. Please try again.');
    }
    if (response.data.result !== 'ok' && response.data.result !== 'not found') {
      throw new BadGatewayException('Media deletion failed. Please try again.');
    }
  }

  private async uploadToCloudinary(file: UploadedMediaFile, folder: string, resourceType: 'image' | 'video') {
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException('Media uploads are not configured');
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(signaturePayload).digest('hex');
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), 'upload');
    form.append('api_key', apiKey);
    form.append('timestamp', timestamp);
    form.append('folder', folder);
    form.append('signature', signature);

    try {
      const response = await axios.post<CloudinaryUpload>(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`,
        form,
        { timeout: 30_000 },
      );
      if (!response.data.secure_url || !response.data.public_id) {
        throw new Error('Cloudinary returned an incomplete upload response');
      }
      return response.data;
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      this.logger.error(`Cloudinary ${resourceType} upload failed${status ? ` (HTTP ${status})` : ''}`);
      throw new BadGatewayException('Media upload failed. Please try again.');
    }
  }
}
